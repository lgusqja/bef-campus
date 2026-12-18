/* 베프캠퍼스 관리자 웹 (장애학생지원센터) */
import { $, esc, uid, ago, fmtDate, DAYS, onBus, DB, say, toast, AI, pipe, run, PLACE_NAME, OFFICIAL } from './core.js';
import { PL, loadCampus, createMap, buildBlocks } from './map.js';
import { recommend, FLOW } from './matchcore.js';
import { certHTML, nextCertNo } from './cert.js';
import { ACCESS, SRC_A, PAST_CLOSURES } from './access.js';

let reports, matches, helpers, supports, sos, closures, meetups;
const reload = () => { reports = DB.load('reports'); matches = DB.load('matches'); helpers = DB.load('helpers'); supports = DB.load('supports'); sos = DB.load('sos'); closures = DB.load('closures') || []; meetups = DB.load('meetups') || [] };
reload();
const SEVT = ['', '불편', '우회 필요', '통행 불가'];
const ST = Object.fromEntries(FLOW);
const when = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${DAYS[d.getDay()]}) ${d.toTimeString().slice(0, 5)}` };
const nm = s => String(s || '').replace(/\s+/g, '');
const hName = id => helpers.find(h => h.id === id)?.name || '-';

function tab(v) { document.querySelectorAll('nav.side [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); document.querySelectorAll('section.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v)); history.replaceState(null, '', '#' + v); if (v === 'dash') requestAnimationFrame(() => map.fit()) }
const VIEWS = ['dash', 'bld', 'match', 'sup', 'cert', 'rep'];
document.querySelector('nav.side').onclick = e => { const b = e.target.closest('[role=tab]'); if (b) { if (b.getAttribute('aria-selected') === 'true' && openId[b.dataset.v]) { openId[b.dataset.v] = null; renderAll() } tab(b.dataset.v); scrollTo(0, 0) } };
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.includes(v)) tab(v) });
/* 숫자 1~6으로 메뉴 이동 (입력 중에는 무시) */
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  const v = VIEWS[+e.key - 1]; if (v && !$('adminShell').hidden) { tab(v); scrollTo(0, 0) }
});
/* 대시보드 할 일 카드와 다른 화면의 이동 버튼 */
document.addEventListener('click', e => { const b = e.target.closest('[data-goto]'); if (!b) return; if (b.dataset.mf) mf = b.dataset.mf; if (b.dataset.sf) sf = b.dataset.sf; openId[b.dataset.goto] = null; renderAll(); tab(b.dataset.goto); scrollTo(0, 0) });

/* ---------- SOS 실시간 ---------- */
function renderSOS() {
  const act = sos.filter(a => a.status === 'active');
  $('sosBox').innerHTML = act.map(a => `<div class="sosbar" role="alert"><span class="sosk">SOS</span><div style="flex:1">${esc(a.who)} (${esc(a.type)}) · ${esc(a.where)} · ${ago(a.t)}${a.ack ? ' · 출동 중' : ''}${a.guardian ? `<div style="font-weight:500">보호자 ${esc(a.guardian)}</div>` : ''}</div>${a.ack ? '' : `<button class="btn sm sos-go" data-sos-go="${a.id}">출동 처리</button>`}<button class="btn sm sos-done" data-sos-done="${a.id}">해결 완료</button></div>`).join('');
}
$('sosBox').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const a = sos.find(x => x.id === (b.dataset.sosGo || b.dataset.sosDone));
  if (b.dataset.sosGo) { a.handler = '센터 담당자'; a.ack = Date.now(); toast('출동 처리: 근처 도우미와 담당자에게 위치를 공유했어요') }
  if (b.dataset.sosDone) { a.status = 'resolved'; a.resolved = Date.now() }
  DB.save('sos', sos); renderAll();
};

/* ---------- 대시보드 ---------- */
const map = createMap($('map'));
$('zIn').onclick = () => map.zoom(.7); $('zOut').onclick = () => map.zoom(1.4); $('zFit').onclick = () => map.fit();
function heat() { const h = {}; reports.forEach(r => { if (r.open) h[r.place] = (h[r.place] || 0) + r.sev + (r.likes || 0) / 5 }); return h }
function renderDash() {
  const week = Date.now() - 7 * 864e5, open = reports.filter(r => r.open);
  const resp = matches.filter(m => m.log?.length).map(m => m.log[0].t - m.created).filter(x => x > 0);
  const avgH = resp.length ? resp.reduce((a, b) => a + b, 0) / resp.length / 36e5 : 0;
  const k = [[reports.filter(r => r.t > week).length, '7일 신규 제보'], [reports.reduce((a, r) => a + (r.likes || 0), 0), '총 공감'], [avgH ? avgH.toFixed(1) + 'h' : '-', '평균 매칭 응답'], [open.length, '미해결 제보']];
  const nOpen = matches.filter(m => m.status === 'open').length, nSup = supports.filter(s => s.status === '접수' || s.status === '검토 중').length, nCert = matches.filter(m => m.status === 'done' && !approved(m)).length, nRisk = open.filter(r => r.sev >= 3).length;
  const todo = [[nRisk, '통행 불가 제보', 'dash', 'r', 'repH'], [nOpen, '배정할 동행', 'match', '', '', 'open'], [nSup, '검토할 지원', 'sup', '', '', '', 'todo'], [nCert, '승인할 활동', 'cert']].filter(t => t[0]);
  $('todo').innerHTML = todo.map(([n, t, v, c, anchor, f, sfv]) => anchor ? `<a class="${c}" href="#${anchor}" data-scroll="${anchor}" onclick="event.preventDefault();document.getElementById('${anchor}').scrollIntoView({behavior:'smooth'})"><b>${n}</b><span>${t}</span></a>` : `<button class="${c}" data-goto="${v}"${f ? ` data-mf="${f}"` : ''}${sfv ? ` data-sf="${sfv}"` : ''}><b>${n}</b><span>${t}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>`).join('') || '<p class="todo-none">지금 처리할 일이 없어요</p>';
  $('kpis').innerHTML = k.map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  const h = heat(), max = Math.max(1, ...Object.values(h));
  /* 이동에 영향 있는 곳: 학교 통제 + 학생 제보(우회 필요 이상). 엘리베이터가 원래 없는 건물은 따로 한 줄로 */
  const bys = dioBadges(), moving = Object.entries(bys).map(([p, a]) => [p, a.filter(x => x[1] !== 'm')]).filter(([, a]) => a.length);
  const noEl = Object.entries(bys).filter(([, a]) => a.some(x => x[1] === 'm')).map(([p]) => PLACE_NAME[p]);
  $('affect').innerHTML = moving.map(([p, a]) => `<button class="prow" data-bld="${p}"><span class="pm"><b>${esc(PLACE_NAME[p])}</b></span><span class="tgs">${a.map(([t, k]) => `<span class="sev ${k === 'r' ? 'sev3' : 'sev2'}">${esc(t)}</span>`).join('')}</span>${CHEV}</button>`).join('') || '<div class="empty">지금 이동에 영향 있는 곳 없음</div>';
  $('noElev').textContent = noEl.length ? `엘리베이터 없음: ${noEl.join(', ')}` : '';
  $('hot').innerHTML = Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, v], i) => { const rs = open.filter(r => r.place === p); return `<div class="card"><div class="row"><b style="font-size:20px">${i + 1}</b><b style="flex:1">${esc(PLACE_NAME[p])}</b><span class="note">제보 ${rs.length} · 공감 ${rs.reduce((a, r) => a + (r.likes || 0), 0)}</span></div><div class="bar" style="margin:8px 0"><i style="width:${v / max * 100}%"></i></div><div class="note">${rs.map(r => esc(r.cat)).join(', ')}</div></div>` }).join('') || '';
  $('hotH').hidden = !$('hot').innerHTML;
  $('known').innerHTML = ACCESS.filter(x => x.place !== 'hakseul').map(x => `<tr><td class="nw">${esc(PLACE_NAME[x.place])}</td><td class="nw"><b>${esc(x.cat)}</b></td><td>${esc(x.text)}</td></tr>`).join('') + PAST_CLOSURES.map(c => `<tr><td class="nw">정문·중문</td><td class="nw"><b>지난 통제</b><div class="note">${esc(c.period)}</div></td><td>${esc(c.label)}. ${esc(c.text)} <span class="note">(${c.src.name} ${c.src.date} · 현재 상태 확인 필요)</span></td></tr>`).join('');
  $('repT').innerHTML = open.sort((a, b) => b.sev - a.sev || (b.likes || 0) - (a.likes || 0)).map(r => `<div class="prow"><span class="sev sev${r.sev}">${SEVT[r.sev]}</span><span class="pm"><span class="pt"><b>${esc(PLACE_NAME[r.place])}</b><span class="who2">${esc(r.cat)}</span></span><span class="ps">${esc(r.summary)}${r.advice ? ` · 대안: ${esc(r.advice)}` : ''}</span></span><span class="pr">공감 ${r.likes || 0}<br>${ago(r.t)}</span><button class="btn alt sm" data-fix="${r.id}">해결 처리</button></div>`).join('') || '<div class="empty">미해결 제보 없음</div>';
  map.reports = reports; map.sos = sos; map.heat = h; map.blocks = buildBlocks(reports, closures); map.draw();
}
/* ---------- 건물 상태: 요약 숫자 + 모든 건물 목록(바로 켜고 끄기) + 건물 상세 ---------- */
/* 켜면 closures에 통제를 하나 추가하고, 끄면 그 건물·종류의 통제에 off 시각을 남긴다(기존 필드 그대로) */
const TG = [['elevator', '엘리베이터 고장', '엘리베이터 운행 중지'], ['construction', '공사·점검', '공사·시설 점검'], ['barrier', '출입구 폐쇄', '통로 폐쇄']];
const liveCl = () => { const now = Date.now(); return closures.filter(c => !c.off && !(c.until && c.until < now)) };
const noElev = p => ACCESS.some(a => a.place === p && a.cat === '엘리베이터 없음');
const fmtT = t => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const BIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4"/></svg>';
let bfil = 'all';
/* 건물 하나의 지금 상태 */
function bstate(p) {
  const cs = liveCl().filter(c => c.place === p), rs = reports.filter(r => r.open && r.place === p), fixed = ACCESS.filter(x => x.place === p);
  const has = k => cs.filter(c => c.kind === k);
  const lvl = cs.some(c => c.kind !== 'construction') ? 'bad' : cs.length || rs.length ? 'warn' : fixed.length ? 'note' : 'ok';
  return { cs, rs, fixed, has, lvl, elev: noElev(p) ? ['m', '엘리베이터 없음'] : has('elevator').length ? ['r', '엘리베이터 고장'] : ['ok', '엘리베이터 정상'] };
}
const BF = [['all', '전체', () => true], ['live', '통제 중', s => s.cs.length], ['rep', '학생 제보', s => s.rs.length], ['fixed', '상시 장벽', s => s.fixed.length]];
function renderBld() {
  const all = OFFICIAL.map(([no, id, n]) => ({ no, id, n, s: bstate(id) })), live = liveCl();
  $('nb-bld').hidden = !live.length; $('nb-bld').textContent = live.length; $('nb-bld').setAttribute('aria-label', `통제 중 ${live.length}건`);
  const cntK = k => new Set(live.filter(c => c.kind === k).map(c => c.place)).size;
  $('bk').innerHTML = [[new Set(live.map(c => c.place)).size, '통제 중인 건물', 'live'], [cntK('elevator'), '엘리베이터 고장', 'live'], [cntK('construction'), '공사·점검', 'live'], [cntK('barrier'), '출입구 폐쇄', 'live'], [all.filter(b => noElev(b.id)).length, '엘리베이터 없는 건물', 'fixed']]
    .map(([n, t, f], i) => `<button data-bf="${f}" class="${i && i < 4 && n ? 'hot' : ''}"><b>${n}</b><span>${t}</span></button>`).join('');
  $('bf').innerHTML = BF.map(([k, t, f]) => `<button class="chip" data-bf="${k}" aria-pressed="${k === bfil}">${t} <span class="cn">${all.filter(b => f(b.s)).length}</span></button>`).join('');
  const q = nm($('bq').value), pass = BF.find(x => x[0] === bfil)[2];
  $('bldL').innerHTML = all.filter(b => pass(b.s) && (!q || nm(b.n).includes(q) || String(b.no) === q)).sort((a, b) => ({ bad: 0, warn: 1, note: 2, ok: 3 }[a.s.lvl] - { bad: 0, warn: 1, note: 2, ok: 3 }[b.s.lvl]) || a.no - b.no).map(b => {
    const { cs, rs, fixed, elev, lvl } = b.s;
    const chips = [...cs.map(c => `<span class="sev ${c.kind === 'construction' ? 'sev2' : 'sev3'}">${esc(TG.find(t => t[0] === c.kind)[1])}${c.sample ? ' · 예시' : ''}</span>`), rs.length ? `<span class="sev sev2">제보 ${rs.length}</span>` : '', ...[...new Set(fixed.map(x => x.cat))].map(c => `<span class="sev sevm">${esc(c)}</span>`)].join('');
    return `<div class="prow brow ${lvl}"><span class="bic">${BIC}</span><button class="bname" data-bopen="${b.id}"><span class="pt"><b>${esc(b.n)}</b><span class="who2">${b.no < 38 ? b.no + '번' : ''}</span></span><span class="bchips">${chips || '<span class="okt">이동 문제 없음</span>'}</span></button><span class="tgs" role="group" aria-label="${esc(b.n)} 상태 바꾸기">${TG.map(([k, t]) => k === 'elevator' && noElev(b.id) ? '' : `<button class="tg" data-tg="${b.id}:${k}" aria-pressed="${!!b.s.has(k).length}">${t}</button>`).join('')}</span></div>`;
  }).join('') || '<div class="empty">해당하는 건물이 없어요</div>';
  /* 상세 */
  const p = openId.bld; if (p && !PLACE_NAME[p]) openId.bld = null; showDet('bld'); if (!openId.bld) return;
  const s = bstate(p), mine = closures.filter(c => c.place === p).sort((a, b) => b.t - a.t);
  const st = (k, on, off) => s.has(k).length ? `<span class="sev ${k === 'construction' ? 'sev2' : 'sev3'}">${on}</span> ${s.has(k).map(c => `<span class="note">${esc(c.label.replace(PLACE_NAME[p] + ' ', ''))}${c.until ? ' · ' + fmtT(c.until) + '까지' : ''}</span>`).join(' ')}` : `<span class="okt">${off}</span>`;
  $('bld-det').innerHTML = `${backBtn('bld')}<article class="det"><div class="tags"><span class="${s.lvl === 'bad' ? 'r' : s.lvl === 'warn' ? 'y' : 'ok'}">${{ bad: '통행 막힘', warn: '주의', note: '상시 장벽 있음', ok: '정상' }[s.lvl]}</span></div>
    <h2 tabindex="-1">${esc(PLACE_NAME[p])}</h2>
    ${kv([['엘리베이터', noElev(p) ? '<span class="sev sevm">엘리베이터 없음</span>' : st('elevator', '운행 중지', '정상')], ['출입구·통로', st('barrier', '폐쇄', '정상')], ['공사·점검', st('construction', '진행 중', '없음')], ['학생 제보', s.rs.length ? `${s.rs.length}건` : '<span class="okt">없음</span>']])}
    <h3>지금 상태 바꾸기</h3><div class="tgs big">${TG.map(([k, t]) => k === 'elevator' && noElev(p) ? '' : `<button class="tg" data-tg="${p}:${k}" aria-pressed="${!!s.has(k).length}">${t}</button>`).join('')}</div>
    <h3>안내 문구·기한 넣어 등록</h3><form class="dform" data-place="${p}"><select name="kind" aria-label="종류">${TG.filter(([k]) => !(k === 'elevator' && noElev(p))).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><input type="text" name="note" aria-label="안내 문구" placeholder="예: 정기 점검"><input type="datetime-local" name="until" aria-label="끝나는 시각(선택)"><button class="btn">등록</button></form>
    ${s.fixed.length ? `<h3>확인된 상시 장벽</h3><ul class="fx">${s.fixed.map(x => `<li><b>${esc(x.cat)}</b> ${esc(x.text)}${x.advice ? `<div class="note">대안: ${esc(x.advice)}</div>` : ''}</li>`).join('')}</ul><p class="note">출처: <a href="${SRC_A.url}" target="_blank" rel="noopener">${esc(SRC_A.name)} (${SRC_A.date})</a> · 이후 개선됐을 수 있어요</p>` : ''}
    ${s.rs.length ? `<h3>학생 제보</h3><div class="plist">${s.rs.map(r => `<div class="prow"><span class="sev sev${r.sev}">${SEVT[r.sev]}</span><span class="pm"><b>${esc(r.cat)}</b><span class="ps">${esc(r.summary)}</span></span><span class="pr">공감 ${r.likes || 0}<br>${ago(r.t)}</span><button class="btn alt sm" data-fix="${r.id}">해결 처리</button></div>`).join('')}</div>` : ''}
    ${mine.length ? `<h3>통제 기록</h3><ol class="tl">${mine.slice(0, 12).map(c => `<li><b>${esc(c.label.replace(PLACE_NAME[p] + ' ', ''))}</b>${c.sample ? ' <span class="status">예시</span>' : ''} <span class="note">${fmtT(c.t)} 등록 · ${c.off ? fmtT(c.off) + ' 해제' : c.until && c.until < Date.now() ? fmtT(c.until) + ' 종료' : c.until ? fmtT(c.until) + '까지' : '진행 중'}</span></li>`).join('')}</ol>` : ''}</article>`;
}
$('bq').oninput = () => renderBld();
$('v-bld').addEventListener('click', e => {
  const f = e.target.closest('[data-bf]'); if (f) { bfil = f.dataset.bf; renderBld(); return }
  const o = e.target.closest('[data-bopen]'); if (o) { openId.bld = o.dataset.bopen; renderBld(); scrollTo(0, 0); $('bld-det').querySelector('h2')?.focus(); return }
  const x = e.target.closest('[data-fix]'); if (x) { reports.find(r => r.id === x.dataset.fix).open = false; DB.save('reports', reports); renderAll(); toast('해결 처리했어요. 학생 앱 경로 계산에서도 빠져요'); return }
  const b = e.target.closest('[data-tg]'); if (!b) return;
  const [place, kind] = b.dataset.tg.split(':'), t = TG.find(x => x[0] === kind), cur = liveCl().filter(c => c.place === place && c.kind === kind);
  if (cur.length) { cur.forEach(c => c.off = Date.now()); toast(`${PLACE_NAME[place]} ${t[1]} 해제했어요`) }
  else {
    const ll = PL[place]?.ll; if (!ll) return toast('지도 데이터에 이 건물 위치가 없어요', 'err');
    closures.unshift({ id: uid('c'), kind, place, ll, label: `${PLACE_NAME[place]} ${t[2]}`, until: null, t: Date.now() }); toast(`${PLACE_NAME[place]} ${t[1]} 등록했어요. 학생 앱 경로에 바로 반영돼요`);
  }
  DB.save('closures', closures, 'closure'); renderAll(); document.querySelector(`#v-bld:not([hidden]) [data-tg="${b.dataset.tg}"]`)?.focus();
});
$('v-bld').addEventListener('submit', e => {
  const f = e.target.closest('.dform'); if (!f) return; e.preventDefault();
  const place = f.dataset.place, kind = f.kind.value, t = TG.find(x => x[0] === kind), note = f.note.value.trim(), ll = PL[place]?.ll;
  if (!ll) return toast('지도 데이터에 이 건물 위치가 없어요', 'err');
  closures.unshift({ id: uid('c'), kind, place, ll, label: `${PLACE_NAME[place]} ${t[2]}${note ? ' (' + note + ')' : ''}`, until: f.until.value ? new Date(f.until.value).getTime() : null, t: Date.now() });
  DB.save('closures', closures, 'closure'); renderAll(); toast('통제를 등록했어요. 학생 앱 경로에 바로 반영돼요');
});
$('repT').onclick = e => { const b = e.target.closest('[data-fix]'); if (!b) return; reports.find(r => r.id === b.dataset.fix).open = false; DB.save('reports', reports); renderAll(); toast('해결 처리했어요. 학생 앱 경로 계산에서도 빠져요') };

/* ---------- 게시글 목록 · 상세 공통 ---------- */
/* 각 메뉴는 한 줄짜리 목록을 보여 주고, 하나를 누르면 그 자리에서 상세를 연다 */
const openId = { bld: null, match: null, sup: null, cert: null };
const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const prow = (sec, id, top, sub, right, cls = '', lead = '') => `<button class="prow ${cls}" data-open="${sec}:${id}">${lead}<span class="pm"><span class="pt">${top}</span><span class="ps">${sub}</span></span><span class="pr">${right}</span>${CHEV}</button>`;
/* 줄 앞 동그라미: 글자 1~2자 + 상태 색(o 주황 대기, b 파랑 진행, g 초록 완료, m 회색) */
const lead = (t, c) => `<span class="lead ${c}" aria-hidden="true">${esc(t)}</span>`;
const STC = { open: 'o', matched: 'b', schedule: 'b', progress: 'g', ended: 'm', done: 'm' };
/* 날짜 묶음 머리: 지난 일정 / 오늘 / 내일 / 이번 주 / 다음 주 이후 */
const dayKey = t => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const diff = Math.floor((t - d0) / 864e5); return diff < 0 ? '지난 일정' : diff === 0 ? '오늘' : diff === 1 ? '내일' : diff < 7 ? '이번 주' : '다음 주 이후' };
const grouped = (list, key, row) => { let last = ''; return list.map(x => { const k = key(x), h = k !== last ? `<div class="ghead">${k} <span>${list.filter(y => key(y) === k).length}</span></div>` : ''; last = k; return h + row(x) }).join('') };
const backBtn = sec => `<button class="back" data-back="${sec}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>목록</button>`;
const kv = rows => `<dl class="kv">${rows.filter(r => r && r[1] !== '' && r[1] != null).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
function showDet(sec) {
  const id = openId[sec]; $(sec + '-list').hidden = !!id; $(sec + '-det').hidden = !id;
  document.querySelector(`#v-${sec} > h1`).hidden = !!id;
}
document.addEventListener('click', e => {
  const bl = e.target.closest('[data-bld]'); if (bl) { openId.bld = bl.dataset.bld; renderBld(); tab('bld'); scrollTo(0, 0); return }
  const o = e.target.closest('[data-open]'); if (o) { const [sec, id] = o.dataset.open.split(':'); openId[sec] = id; renderAll(); scrollTo(0, 0); $(sec + '-det').querySelector('h2')?.focus(); return }
  const b = e.target.closest('[data-back]'); if (b) { const sec = b.dataset.back; const id = openId[sec]; openId[sec] = null; renderAll(); document.querySelector(`[data-open="${sec}:${id}"]`)?.focus() }
});
addEventListener('keydown', e => { if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; const sec = document.querySelector('section.view.on')?.id.slice(2); if (openId[sec]) document.querySelector(`#${sec}-det [data-back]`)?.click() });

/* ---------- 매칭 관리 ---------- */
let mf = 'all', sf = 'todo', cf = 'wait';
const late = m => m.status === 'open' && m.when < Date.now();
function renderMatch() {
  const cnt = s => matches.filter(m => m.status === s).length;
  const hrs = matches.filter(m => m.status === 'done').reduce((a, m) => a + (m.hours || 0), 0);
  $('mk').innerHTML = [[cnt('open'), '배정 필요'], [cnt('matched') + cnt('schedule'), '매칭·일정 조율'], [cnt('progress'), '활동 진행'], [cnt('done'), '종료'], [hrs, '인정 봉사시간']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  $('mf').innerHTML = [['all', '전체'], ...FLOW].map(([k, v]) => { const n = k === 'all' ? matches.length : cnt(k); return n || k === mf || k === 'all' ? `<button class="chip" data-mf="${k}" aria-pressed="${k === mf}">${v} <span class="cn">${n}</span></button>` : '' }).join('');
  const q = $('mq').value.trim().toLowerCase();
  const list = matches.filter(m => (mf === 'all' || m.status === mf) && (!q || [m.title, m.cat, m.by, hName(m.helper), PLACE_NAME[m.place]].join(' ').toLowerCase().includes(q))).sort((a, b) => (a.status === 'open' ? -1 : 0) - (b.status === 'open' ? -1 : 0) || a.when - b.when);
  const DR = { '오늘': 0, '내일': 1, '이번 주': 2, '다음 주 이후': 3, '지난 일정': 4 };
  list.sort((a, b) => DR[dayKey(a.when)] - DR[dayKey(b.when)] || (dayKey(a.when) === '지난 일정' ? b.when - a.when : a.when - b.when));
  $('mT').innerHTML = grouped(list, m => dayKey(m.when), m => prow('match', m.id,
    `<span class="status st-${STC[m.status]}">${ST[m.status]}</span><b>${esc(m.title)}</b>${m.sample ? '<span class="status">예시</span>' : ''}`,
    `${esc(m.cat)} · ${esc(m.by)} · ${esc(PLACE_NAME[m.place])}${m.needs?.length ? ' · ' + m.needs.map(esc).join(', ') : ''}`,
    `${when(m.when).replace(/^\d+\/\d+/, x => x)}${late(m) ? '<br><span class="warn">시간 지남</span>' : m.helper ? '<br>' + esc(hName(m.helper)) : '<br><span class="note">미배정</span>'}`, late(m) ? 'late' : '', lead(m.cat.slice(0, 2), STC[m.status]))) || '<div class="empty">해당하는 매칭이 없어요</div>';
  const m = matches.find(x => x.id === openId.match); if (!m) openId.match = null; showDet('match'); if (!m) return;
  const top = m.status === 'open' ? recommend(helpers, m).slice(0, 3) : [];
  const LOG = { ...ST, rejected: '센터 반려' };
  $('match-det').innerHTML = `${backBtn('match')}<article class="det"><div class="tags"><span class="status">${ST[m.status]}</span><span class="y">${esc(m.cat)}</span>${m.sample ? '<span>예시</span>' : ''}${late(m) ? '<span class="r">시간 지남</span>' : ''}</div><h2 tabindex="-1">${esc(m.title)}</h2>
    ${kv([['요청 학생', esc(m.by)], ['일시', when(m.when)], ['장소', `${esc(PLACE_NAME[m.place])} · ${m.dur}분`], ['필요한 도움', m.needs.map(esc).join(', ') || '-'], ['도우미', m.helper ? esc(hName(m.helper)) : '<span class="warn">미배정</span>'], ['메모', esc(m.note || '')]])}
    ${top.length ? `<h3>AI 추천 도우미</h3><div class="rec">${top.map(t => `<div class="h"><span class="av2">${esc(t.h.name[0])}</span><div><b>${esc(t.h.name)}</b> <span class="note">${esc(t.h.dept)} · ${t.h.skills.map(esc).join(', ')} · 매너 ${t.h.manner} · 완료율 ${Math.round(t.h.rate * 100)}% · 약 ${t.d}m</span></div><div style="text-align:center"><div class="sc">${t.score}</div><button class="btn sm" data-give="${m.id}" data-h="${t.h.id}">배정</button></div></div>`).join('')}</div>` : ''}
    ${m.log?.length ? `<h3>진행 기록</h3><ol class="tl">${m.log.map(l => `<li><b>${LOG[l.s] || esc(l.s)}</b> <span class="note">${when(l.t)}${l.by ? ' · ' + esc(l.by) : ''}</span></li>`).join('')}</ol>` : ''}</article>`;
  if (top.length) pipe([{ t: '추천 점수 계산', d: '필요한 도움 충족 40 + 매너 25 + 완료율 20 + 거리 10 + 학교 인증 5', st: 'done' }, { t: '후보', pre: top.map(t => `${t.h.name} ${t.score}점 (${JSON.stringify(t.parts)})`).join('\n'), st: 'done' }]);
}
$('mf').onclick = e => { const b = e.target.closest('[data-mf]'); if (b) { mf = b.dataset.mf; renderMatch() } };
$('mq').oninput = () => renderMatch();
$('match-det').onclick = e => {
  const b = e.target.closest('[data-give]'); if (!b) return;
  const m = matches.find(x => x.id === b.dataset.give); m.status = 'matched'; m.helper = b.dataset.h; m.log = [...(m.log || []), { t: Date.now(), s: 'matched', by: '센터' }]; DB.save('matches', matches); renderAll(); toast(`${hName(m.helper)}님을 배정했어요. 학생 앱에 바로 보여요`);
};

/* ---------- 편의지원 검토 ---------- */
const SF = [['todo', '처리 필요', s => s.status === '접수' || s.status === '검토 중'], ['all', '전체', () => true], ['ok', '승인', s => s.status === '승인'], ['sent', '발송 완료', s => s.status === '발송 완료']];
function renderSup() {
  const done2 = supports.filter(s => s.sent && s.t), avgD = done2.length ? done2.reduce((a, s) => a + (s.sent - s.t), 0) / done2.length / 864e5 : 0;
  $('sk').innerHTML = [[supports.filter(s => s.status === '접수').length, '새 신청'], [supports.filter(s => s.status === '검토 중').length, '검토 중'], [supports.filter(s => s.status === '승인').length, '승인'], [supports.filter(s => s.status === '발송 완료').length, '교수님께 발송'], [done2.length ? (avgD < 1 ? Math.round(avgD * 24) + '시간' : avgD.toFixed(1) + '일') : '-', '평균 처리 시간']].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join('');
  $('sf').innerHTML = SF.map(([k, t, f]) => `<button class="chip" data-sf="${k}" aria-pressed="${k === sf}">${t} <span class="cn">${supports.filter(f).length}</span></button>`).join('');
  const pass = SF.find(x => x[0] === sf)[2];
  $('supL').innerHTML = supports.filter(pass).sort((a, b) => (a.status === '접수' ? -1 : 1) - (b.status === '접수' ? -1 : 1) || b.t - a.t).map(s => prow('sup', s.id,
    `<span class="status ${esc(s.status.split(' ')[0])}">${esc(s.status)}</span><b>${esc(s.type)}</b><span class="who2">${esc(s.student)}</span>${s.sample ? '<span class="status">예시</span>' : ''}`,
    `${esc(s.course)} · ${esc(s.detail)}`, ago(s.t), s.status === '접수' ? 'new' : '', lead(s.type.slice(0, 2), { '접수': 'o', '검토 중': 'b', '승인': 'g', '발송 완료': 'm' }[s.status] || 'm'))).join('') || '<div class="empty">해당하는 신청이 없어요</div>';
  const s = supports.find(x => x.id === openId.sup); if (!s) openId.sup = null; showDet('sup'); if (!s) return;
  const done = s.status === '발송 완료';
  const main = s.status === '접수' ? ['검토 중', '검토 시작'] : !done ? (s.draft ? ['발송 완료', '승인하고 교수님께 발송'] : s.status !== '승인' ? ['승인', '승인'] : null) : null;
  $('sup-det').innerHTML = `${backBtn('sup')}<article class="det"><div class="tags"><span class="status ${esc(s.status.split(' ')[0])}">${esc(s.status)}</span><span class="y">${esc(s.type)}</span>${s.sample ? '<span>예시</span>' : ''}</div>
    <h2 tabindex="-1">${esc(s.student)} · ${esc(s.course)}</h2>
    ${kv([['신청', ago(s.t)], ['받는 사람', esc(s.prof || '담당 교수')], ['발송', s.sent ? when(s.sent) : '']])}
    <p class="body">${esc(s.detail)}</p>
    ${s.draft ? `<h3>신청서</h3><textarea data-f="form" aria-label="신청서" rows="7">${esc(s.draft.form)}</textarea>
    <h3>교수님께 보낼 메일</h3><input type="text" data-f="subject" aria-label="메일 제목" value="${esc(s.draft.subject)}"><textarea data-f="body" aria-label="메일 본문" rows="8">${esc(s.draft.body)}</textarea>` : ''}
    <h3>학생에게 보낼 답변</h3><input type="text" data-f="reply" aria-label="학생에게 보낼 답변" value="${esc(s.reply || '')}" placeholder="예: 승인됐어요">
    <div class="acts">${main ? `<button class="btn" data-st="${s.id}" data-to="${main[0]}">${main[1]}</button>` : ''}${s.draft && !done && s.status !== '승인' && main?.[0] !== '승인' ? `<button class="btn alt" data-st="${s.id}" data-to="승인">승인만</button>` : ''}<span class="sp"></span>${s.draft ? `<button class="btn alt" data-polish="${s.id}">AI로 다듬기</button><button class="btn alt" data-copy="${s.id}">메일 복사</button>` : ''}</div></article>`;
}
$('sf').onclick = e => { const b = e.target.closest('[data-sf]'); if (b) { sf = b.dataset.sf; renderSup() } };
$('sup-det').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const card = $('sup-det'), s = supports.find(x => x.id === (b.dataset.st || b.dataset.polish || b.dataset.copy)); if (!s) return;
  const read = () => { card.querySelectorAll('[data-f]').forEach(i => { if (i.dataset.f === 'reply') s.reply = i.value; else if (s.draft) s.draft[i.dataset.f] = i.value }) };
  if (b.dataset.st) { read(); s.status = b.dataset.to; if (b.dataset.to === '발송 완료') { s.sent = Date.now(); if (!s.reply) s.reply = '승인되어 담당 교수님께 협조 요청을 보냈어요.' } DB.save('supports', supports); renderAll(); toast(b.dataset.to === '발송 완료' ? '발송 처리했어요. 메일 복사로 직접 보내 주세요' : `${b.dataset.to} 처리했어요`) }
  if (b.dataset.copy) {
    read(); const txt = `제목: ${s.draft.subject}\n\n${s.draft.body}`;
    try { await navigator.clipboard.writeText(txt); toast('메일 제목과 본문을 복사했어요') } catch (err) { toast('복사하지 못했어요. 직접 선택해 복사해 주세요', 'err') }
  }
  if (b.dataset.polish) {
    read(); b.disabled = true; b.textContent = '다듬는 중…';
    const { out } = await run({ input: `${s.type} 신청 초안 다듬기`, system: '너는 대학 장애학생지원센터 담당자를 돕는 문서 비서다. 신청서와 교수 협조 이메일을 공문 톤으로 다듬는다. 사실을 더하거나 빼지 않는다. 학생의 장애 정보는 필요한 최소한만 남긴다. 반드시 JSON 하나만 출력한다. {"form":"","subject":"","body":""}', user: `신청서:\n${s.draft.form}\n\n이메일 제목: ${s.draft.subject}\n이메일 본문:\n${s.draft.body}`, demo: () => ({ form: s.draft.form, subject: s.draft.subject.replace(/^\[.*?\]\s*/, '[장애학생지원센터] '), body: s.draft.body.replace(/^.*?께,/, (s.prof || '교수') + '님께,\n\n장애학생지원센터입니다.') }) });
    Object.assign(s.draft, { form: out.form || s.draft.form, subject: out.subject || s.draft.subject, body: out.body || s.draft.body }); DB.save('supports', supports); renderSup(); toast('초안을 다듬었어요. 확인 후 발송하세요');
  }
};

/* ---------- 활동확인서 ---------- */
const approved = m => !!(m.approved || m.cert);
const farStart = m => m.start?.d != null && m.start.d > 300;
/* 도움받은 학생이 확인했고 시작 위치가 약속 장소 근처인 활동: 한 번에 승인해도 되는 것 */
const easy = m => m.status === 'done' && !approved(m) && m.confirmedBy && !farStart(m);
function approve(m) {
  m.approved = Date.now(); m.cert = { no: m.sample ? 'DEMO-' + m.id : nextCertNo(matches), t: Date.now() };
  const h = helpers.find(x => x.id === m.helper); if (h) { h.hours = Math.round((h.hours + (m.hours || 0)) * 10) / 10; h.done++ }
}
const CF = [['wait', '승인 대기', m => !approved(m)], ['ok', '승인 완료', approved], ['all', '전체', () => true]];
function renderCert() {
  const done = matches.filter(m => m.status === 'done'), ok = done.filter(approved), hrs = ok.reduce((a, m) => a + (m.hours || 0), 0);
  const ended = matches.filter(m => m.status === 'ended').length;
  $('ck').innerHTML = [[hrs, '승인된 봉사시간'], [ok.length, '승인 완료'], [done.length - ok.length, '승인 대기'], [ended, '도움받은 학생 확인 대기'], [new Set(ok.map(m => m.helper)).size, '참여한 도운 학생']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  $('cf').innerHTML = CF.map(([k, t, f]) => `<button class="chip" data-cf="${k}" aria-pressed="${k === cf}">${t} <span class="cn">${done.filter(f).length}</span></button>`).join('');
  const pass = CF.find(x => x[0] === cf)[2];
  $('cT').innerHTML = done.filter(pass).sort((a, b) => approved(a) - approved(b) || b.when - a.when).map(m => prow('cert', m.id,
    `${approved(m) ? '<span class="status 승인">승인</span>' : '<span class="status 검토">승인 대기</span>'}<b>${esc(hName(m.helper))}</b><span class="who2">${esc(m.cat)} · ${esc(m.title)}</span>${m.sample ? '<span class="status">예시</span>' : ''}`,
    `도움받은 학생 ${esc(m.by)}${m.confirmedBy ? ' · 확인함' : ''}${farStart(m) ? ' · <span class="warn">위치 확인 필요</span>' : ''}`,
    `${fmtDate(m.start?.t || m.when)}<br><b>${m.hours || 0}시간</b>`, farStart(m) && !approved(m) ? 'late' : '', lead(hName(m.helper).replace(/^예시·/, '')[0] || '?', approved(m) ? 'g' : 'o'))).join('') || '<div class="empty">해당하는 활동이 없어요</div>';
  const ez = matches.filter(easy).length; $('bulkOk').hidden = !ez; $('bulkOk').textContent = `확인된 ${ez}건 한 번에 승인`;
  /* 배리어프리 행사 실적: 주최별 */
  const isBF = e => (e.prep || []).length >= 2 && !(ACCESS.some(a => a.place === e.place && a.cat === '엘리베이터 없음') && /([2-9]|1\d)\s*층/.test(e.floor || ''));
  const by = {}; for (const e of meetups) { const o = by[e.host] ||= { n: 0, bf: 0, req: 0, done: 0 }; o.n++; if (isBF(e)) o.bf++; const r = matches.filter(m => m.eventId === e.id); o.req += r.length; o.done += r.filter(m => m.status === 'done').length }
  $('bfT').innerHTML = `<tr><th>주최</th><th>등록 행사</th><th>배리어프리 행사</th><th>동행 요청</th><th>동행 완료</th><th>인증</th></tr>` + (Object.entries(by).sort((a, b) => b[1].bf - a[1].bf).map(([h, o]) => `<tr><td class="nw"><b>${esc(h)}</b></td><td>${o.n}</td><td>${o.bf}</td><td>${o.req}</td><td>${o.done}</td><td class="nw">${o.bf >= 2 ? '<span class="status 승인">배리어프리 인증 주최</span>' : `<span class="note">${2 - o.bf}번 더</span>`}</td></tr>`).join('') || '<tr><td colspan="6" class="note">등록된 행사가 없어요</td></tr>');
  const m = matches.find(x => x.id === openId.cert); if (!m) openId.cert = null; showDet('cert'); if (!m) return;
  const h = helpers.find(x => x.id === m.helper), far = farStart(m), t5 = t => new Date(t).toTimeString().slice(0, 5);
  $('cert-det').innerHTML = `${backBtn('cert')}<article class="det"><div class="tags">${approved(m) ? `<span class="ok">승인 ${esc(m.cert?.no || '')}</span>` : '<span class="y">승인 대기</span>'}<span>${esc(m.cat)}</span>${m.sample ? '<span>예시</span>' : ''}</div>
    <h2 tabindex="-1">${esc(m.title)}</h2>
    ${kv([['도운 학생', `${esc(hName(m.helper))}${h?.dept ? ` <span class="note">${esc(h.dept)}</span>` : ''}`], ['도움받은 학생', `${esc(m.by)}${m.confirmedBy ? ' · 확인함' : ' · <span class="warn">확인 전</span>'}`], ['활동일', fmtDate(m.start?.t || m.when)], ['시간', m.start ? `${t5(m.start.t)}~${m.end ? t5(m.end.t) : ''}` : ''], ['인정 시간', `<b>${m.hours || 0}시간</b>`], ['시작 위치', m.start?.d != null ? `약속 장소에서 ${m.start.d}m${far ? ' <span class="warn">확인 필요</span>' : ''}` : '기록 없음'], ['장소', esc(PLACE_NAME[m.place] || '')]])}
    <div class="acts">${approved(m) ? `<button class="btn" data-view="${m.id}">확인서 보기</button>` : `<button class="btn" data-issue="${m.id}">승인하고 확인서 발급</button><button class="btn alt" data-reject="${m.id}">반려</button>`}</div></article>`;
}
$('cf').onclick = e => { const b = e.target.closest('[data-cf]'); if (b) { cf = b.dataset.cf; renderCert() } };
$('cert-det').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const m = matches.find(x => x.id === (b.dataset.issue || b.dataset.view || b.dataset.reject)); if (!m) return;
  if (b.dataset.issue) { approve(m); DB.save('helpers', helpers); DB.save('matches', matches); renderAll(); toast('승인했어요. 봉사시간이 쌓이고 확인서가 도운 학생에게 보여요') }
  if (b.dataset.reject) { if (!confirm('이 활동을 반려할까요? 도운 학생에게 다시 확인을 요청해요.')) return; m.status = 'ended'; m.log = [...(m.log || []), { t: Date.now(), s: 'rejected', by: '센터' }]; DB.save('matches', matches); openId.cert = null; renderAll(); toast('반려했어요') }
  if (b.dataset.view) { $('certBox').innerHTML = certHTML(m, helpers.find(h => h.id === m.helper)); $('certDlg').showModal() }
};
$('bulkOk').onclick = () => {
  const list = matches.filter(easy); if (!list.length) return;
  if (!confirm(`도움받은 학생이 확인하고 위치 기록에 문제가 없는 활동 ${list.length}건을 승인할까요?`)) return;
  list.forEach(approve); DB.save('helpers', helpers); DB.save('matches', matches); renderAll(); toast(`${list.length}건을 승인했어요`);
};
/* 드림패스 마일리지·봉사시간 등록용 파일. 학교 시스템 양식에 맞춰 열을 바꿔 쓰면 된다 */
$('csvDream').onclick = () => {
  const rows = [['확인서번호', '학생 이름', '학과', '활동 구분', '활동 내용', '활동일', '시작', '종료', '인정 시간', '도움받은 학생 확인', '센터 승인일']];
  for (const m of matches.filter(m => !m.sample && m.status === 'done' && approved(m))) { const h = helpers.find(x => x.id === m.helper); rows.push([m.cert?.no || '', h?.name || '', h?.dept || '', '장애학생 지원(베프캠퍼스)', `${m.cat} · ${m.title}`, fmtDate(m.when), m.start ? new Date(m.start.t).toTimeString().slice(0, 5) : '', m.end ? new Date(m.end.t).toTimeString().slice(0, 5) : '', m.hours || 0, m.confirmedBy ? '예' : '', fmtDate(m.approved || m.cert?.t || Date.now())]) }
  if (rows.length < 2) return toast('승인된 활동이 아직 없어요');
  const csv = '\ufeff' + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `베프캠퍼스_드림패스_봉사_${fmtDate(Date.now()).replace(/\./g, '')}.csv`; a.click();
  toast(`승인된 활동 ${rows.length - 1}건을 파일로 내려받았어요`);
};

/* ---------- AI 월간 리포트 ---------- */
function facts() {
  const open = reports.filter(r => r.open), byB = {};
  reports.forEach(r => { (byB[r.place] ||= { n: 0, likes: 0, open: 0, cats: new Set() }); const x = byB[r.place]; x.n++; x.likes += r.likes || 0; if (r.open) x.open++; x.cats.add(r.cat) });
  const cats = {}; reports.forEach(r => cats[r.cat] = (cats[r.cat] || 0) + 1);
  const done = matches.filter(m => m.status === 'done');
  return {
    period: `${new Date().getFullYear()}년 ${new Date().getMonth() + 1}월`,
    reports: { total: reports.length, open: open.length, solved: reports.length - open.length, solveRate: Math.round((reports.length - open.length) / Math.max(1, reports.length) * 100), likes: reports.reduce((a, r) => a + (r.likes || 0), 0), byCategory: cats },
    highRiskOpen: open.filter(r => r.sev >= 3).map(r => ({ building: PLACE_NAME[r.place], cat: r.cat, summary: r.summary, likes: r.likes || 0, days: Math.round((Date.now() - r.t) / 864e5) })),
    buildings: Object.entries(byB).map(([p, x]) => ({ building: PLACE_NAME[p], reports: x.n, open: x.open, likes: x.likes, cats: [...x.cats] })).sort((a, b) => b.reports + b.likes / 5 - a.reports - a.likes / 5),
    matching: { requests: matches.length, open: matches.filter(m => m.status === 'open').length, done: done.length, hours: done.reduce((a, m) => a + (m.hours || 0), 0), byCategory: matches.reduce((o, m) => (o[m.cat] = (o[m.cat] || 0) + 1, o), {}) },
    support: { total: supports.length, byType: supports.reduce((o, s) => (o[s.type] = (o[s.type] || 0) + 1, o), {}), pending: supports.filter(s => s.status === '접수' || s.status === '검토 중').length },
    sos: { total: sos.length, resolved: sos.filter(a => a.status === 'resolved').length }
  };
}
$('genRep').onclick = async () => {
  const F = facts(); $('genRep').disabled = true; $('genRep').textContent = 'AI가 리포트를 쓰는 중…';
  const { out } = await run({
    input: `${F.period} 운영 리포트`, context: [{ t: '집계한 운영 데이터', pre: JSON.stringify(F, null, 1).slice(0, 1800) }],
    system: '너는 대학 장애학생지원센터의 운영 보고서를 쓰는 AI다. 주어진 집계 데이터만 근거로 쓴다. 숫자를 바꾸거나 지어내지 않는다. 문장은 공문 톤으로 짧게. 반드시 JSON 하나만 출력한다. {"summary":"월간 핵심 요약 3~4문장","priorities":[{"title":"개선 우선순위","why":"근거 수치 포함 한 문장","action":"구체 조치"}],"facility_request":"시설팀에 보낼 개선 요청 문구(받는 이, 대상 건물, 요청 사항, 기한 제안 포함)","matching_note":"동행 매칭 운영 평가 2문장"}',
    user: JSON.stringify(F),
    demo: () => {
      const top = F.buildings[0], hr = F.highRiskOpen;
      return {
        summary: `${F.period} 접근성 제보는 총 ${F.reports.total}건이며 해결률은 ${F.reports.solveRate}%입니다. 학생 공감은 ${F.reports.likes}건으로, ${top ? top.building + '(제보 ' + top.reports + '건, 공감 ' + top.likes + '건)' : '특정 건물'}에 체감 불편이 집중되었습니다. 동행 매칭은 ${F.matching.requests}건 접수, ${F.matching.done}건 완료되어 봉사시간 ${F.matching.hours}시간이 인정되었습니다. 편의지원 신청 ${F.support.total}건 중 ${F.support.pending}건이 처리 대기 중입니다.`,
        priorities: [...hr.map(r => ({ title: `${r.building} ${r.cat}`, why: `통행 불가 등급으로 ${r.days}일째 미해결, 공감 ${r.likes}건`, action: '시설팀 긴급 보수 요청 및 우회 안내문 게시' })), ...F.buildings.filter(b => b.open && !hr.some(r => r.building === b.building)).slice(0, 2).map(b => ({ title: `${b.building} 반복 제보`, why: `제보 ${b.reports}건(${b.cats.join(', ')}), 공감 ${b.likes}건`, action: '현장 점검 후 원인별 개선 계획 수립' }))].slice(0, 4),
        facility_request: `수신: 시설관리팀\n제목: 장애학생 이동 접근성 개선 요청 (${F.period})\n\n베프캠퍼스 제보 집계 결과 다음 시설의 개선을 요청드립니다.\n${hr.map(r => `- ${r.building}: ${r.cat} (${r.summary})`).join('\n') || '- 통행 불가 등급 미해결 건 없음'}\n${F.buildings.filter(b => b.open).slice(0, 3).map(b => `- ${b.building}: 반복 제보 ${b.reports}건 현장 점검`).join('\n')}\n\n통행 불가 항목은 2주 안에 조치 계획을 회신해 주시기 바랍니다.\n장애학생지원센터`,
        matching_note: `동행 요청은 ${Object.entries(F.matching.byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v + '건').slice(0, 3).join(', ')} 순으로 많았습니다. 미배정 ${F.matching.open}건은 AI 추천 배정으로 응답 시간을 줄일 필요가 있습니다.`
      }
    }
  });
  $('repOut').innerHTML = `<div class="report printable"><div class="note">베프캠퍼스 · 동국대학교 장애학생지원센터 · 작성 ${fmtDate(Date.now())}</div><h1 style="margin-top:8px">${esc(F.period)} 장애학생 지원 운영 리포트</h1>
  <h2>AI 월간 핵심 요약</h2><p>${esc(out.summary)}</p>
  <h2>지표</h2><div class="kpis rk">${[[F.reports.total + '건', '접근성 제보'], [F.reports.solveRate + '%', '해결률'], [F.reports.likes, '공감'], [F.matching.done + '건', '동행 완료'], [F.matching.hours + 'h', '봉사시간'], [F.support.total + '건', '편의지원 신청'], [`${F.sos.total}건`, `SOS (해결 ${F.sos.resolved})`]].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join('')}</div>
  <h2>개선 우선순위</h2>${(out.priorities || []).length ? `<ol>${out.priorities.map(p => `<li><b>${esc(p.title)}</b>: ${esc(p.why)}<br>조치: ${esc(p.action)}</li>`).join('')}</ol>` : '<p>없음</p>'}
  <h2>미해결 고위험 제보</h2>${F.highRiskOpen.length ? `<ul>${F.highRiskOpen.map(r => `<li>${esc(r.building)} · ${esc(r.cat)} · ${esc(r.summary)} (${r.days}일째, 공감 ${r.likes})</li>`).join('')}</ul>` : '<p>없음</p>'}
  <h2>건물별 반복 이슈</h2><table class="t"><tr><th>건물</th><th>제보</th><th>미해결</th><th>공감</th><th>유형</th></tr>${F.buildings.map(b => `<tr><td>${esc(b.building)}</td><td>${b.reports}</td><td>${b.open}</td><td>${b.likes}</td><td>${b.cats.map(esc).join(', ')}</td></tr>`).join('')}</table>
  <h2>동행 매칭 운영</h2><p>${esc(out.matching_note)}</p>
  <h2>시설팀 전달 문구</h2><pre class="memo">${esc(out.facility_request)}</pre></div>`;
  $('genRep').disabled = false; $('genRep').textContent = 'AI 월간 리포트 다시 만들기'; $('printRep').disabled = false; say('월간 리포트를 만들었어요.');
};
$('printRep').onclick = () => print();

/* ---------- 공통 ---------- */
function renderAll() {
  renderSOS(); renderDash(); renderBld(); try { decorateDio() } catch (e) { } renderMatch(); renderSup(); renderCert(); renderBadges(); $('aiStat').textContent = AI.label(); $('pModel').textContent = AI.label() }
/* 메뉴 옆 처리할 일 숫자, 탭 제목에도 합계 */
function renderBadges() {
  const n = { dash: sos.filter(a => a.status === 'active').length + reports.filter(r => r.open && r.sev >= 3).length, match: matches.filter(m => m.status === 'open').length, sup: supports.filter(s => s.status === '접수' || s.status === '검토 중').length, cert: matches.filter(m => m.status === 'done' && !approved(m)).length };
  for (const [k, v] of Object.entries(n)) { const el = $('nb-' + k); el.hidden = !v; el.textContent = v > 99 ? '99+' : v; el.setAttribute('aria-label', `처리할 일 ${v}건`) }
  const sum = Object.values(n).reduce((a, b) => a + b, 0); document.title = (sum ? `(${sum}) ` : '') + '베프캠퍼스 · 장애학생지원센터 관리자';
}
let lastSos = sos.filter(a => a.status === 'active').length;
onBus(ev => {
  if (ev.local) return;
  if (ev.type === 'db' || ev.type === 'storage' || ev.type === 'sos') {
    reload(); renderAll();
    const n = sos.filter(a => a.status === 'active').length;
    if (n > lastSos) { const a = sos[0]; say(`긴급 호출. ${a.who} 학생, ${a.where}`); try { navigator.vibrate?.(400) } catch (e) { } toast('SOS 긴급 호출이 들어왔어요', 'err') }
    lastSos = n;
  }
});
setInterval(renderSOS, 30000);
if (/[?&]debug/.test(location.search)) $('aiPanel').hidden = false;
renderAll();
const h0 = location.hash.slice(1); if (VIEWS.includes(h0)) tab(h0);
/* 관리자 암호: 서버의 ADMIN_CODE와 맞아야 화면을 연다. 설정되지 않았으면 열되 경고를 보여 준다 */
async function gate(code) { const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'admin', code }) }); return r.json().catch(() => ({})) }
/* 대시보드 지도는 학생 앱 길 찾기와 같은 팀 디오라마(/3d/diorama.html). 3D 장면은 화면에 보일 때 크기를 재므로 보일 때 한 번만 불러온다.
   통제·제보 계산(buildBlocks)은 숨긴 SVG 지도 객체로 계속 한다 */
function loadDio() { const f = $('dioFrame'); if (!f.src && f.clientWidth > 0) { f.src = '/3d/diorama.html?embed=1'; f.addEventListener('load', () => { decorateDio(); setInterval(decorateDio, 3000) }, { once: true }) } }
new ResizeObserver(loadDio).observe($('dioFrame'));
/* 디오라마의 건물 라벨(같은 출처 iframe 안의 HTML 버튼) 위에 장애학생 이동에 영향을 주는 상태를 배지로 붙인다.
   디오라마 파일은 건드리지 않고, 라벨을 이름으로 찾아 그 위에 얹는다. 3초마다 다시 맞춘다(라벨이 다시 그려져도 따라감) */
/* 배지 색은 bef.css 변수(밝은 값)를 읽어 쓴다. 디오라마는 밝은 화면이라 밝은 테마 값으로 고정 */
const cssColor = v => { const e = document.createElement('i'); e.style.cssText = `color-scheme:light;color:var(${v})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c };
const SEVK = {}; const sevk = k => SEVK[k] ||= cssColor({ r: '--red', w: '--warn', m: '--mute' }[k]);
function dioBadges() {
  const live = liveCl(), by = {};
  const add = (p, t, k) => (by[p] ||= []).push([t, k]);
  for (const c of live) add(c.place, { elevator: '엘리베이터 고장', construction: '공사·점검', barrier: '출입구 폐쇄' }[c.kind], c.kind === 'construction' ? 'w' : 'r');
  for (const p of new Set(reports.filter(r => r.open && r.sev >= 2).map(r => r.place))) { const n = reports.filter(r => r.open && r.place === p).length; add(p, `제보 ${n}`, 'w') }
  for (const a of ACCESS) if (a.cat === '엘리베이터 없음' && !(by[a.place] || []).some(x => x[0] === '엘리베이터 없음')) add(a.place, '엘리베이터 없음', 'm');
  return by;
}
let dioLayer = null, dioLoop = 0, dioWin = null;
const dioLinks = [];
function decorateDio() {
  const f = $('dioFrame'), d = f.contentDocument, w = f.contentWindow;
  if (!f.src || !d?.body || !/diorama/.test(w.location.pathname)) return;
  if (dioWin !== w) { dioWin = w; dioLoop = 0; dioLayer = null }
  if (!d.getElementById('bf-badge-css')) { const st = d.createElement('style'); st.id = 'bf-badge-css'; st.textContent = `#bf-layer{position:fixed;inset:0;pointer-events:none;z-index:50}.bf-bd{position:fixed;transform:translate(-50%,calc(-100% - 4px));display:flex;gap:3px;pointer-events:auto;white-space:nowrap}.bf-bd button{border:0;border-radius:999px;padding:3px 10px;font:800 12px/1.4 "NanumSquare Neo",sans-serif;color:#fff;cursor:pointer;box-shadow:0 2px 6px rgb(0 0 0/.25)}`; d.head.append(st) }
  if (!dioLayer || !dioLayer.isConnected) { dioLayer = d.createElement('div'); dioLayer.id = 'bf-layer'; d.body.append(dioLayer) }
  const by = dioBadges(), byName = {}; for (const [p, arr] of Object.entries(by)) byName[nm(PLACE_NAME[p])] = [p, arr];
  const labs = d.querySelectorAll('button.glass'), sig = JSON.stringify(by) + labs.length;
  if (dioLayer.dataset.sig === sig && dioLinks.every(([l]) => l.isConnected)) return; dioLayer.dataset.sig = sig;
  dioLayer.textContent = ''; dioLinks.length = 0;
  for (const lab of labs) {
    const hit = byName[nm(lab.textContent)]; if (!hit) continue;
    const box = d.createElement('div'); box.className = 'bf-bd';
    box.innerHTML = hit[1].map(([t, k]) => `<button type="button" style="background:${sevk(k)}" title="${esc(PLACE_NAME[hit[0]])} 상태 보기">${esc(t)}</button>`).join('');
    box.onclick = e => { e.stopPropagation(); openId.bld = hit[0]; renderBld(); tab('bld'); scrollTo(0, 0) };
    dioLayer.append(box); dioLinks.push([lab, box]);
  }
  /* 라벨은 카메라가 움직일 때마다 자리를 바꾸므로 매 프레임 라벨 위로 따라 붙인다 */
  if (!dioLoop) { const step = () => { for (const [lab, box] of dioLinks) { const r = lab.getBoundingClientRect(), vis = lab.isConnected && r.width > 0 && getComputedStyle(lab).display !== 'none' && getComputedStyle(lab).visibility !== 'hidden'; box.style.display = vis ? 'flex' : 'none'; if (vis) { box.style.left = r.left + r.width / 2 + 'px'; box.style.top = r.top + 'px' } } dioLoop = w.requestAnimationFrame(step) }; dioLoop = w.requestAnimationFrame(step) }
}
function openAdmin(warn) { $('adminShell').hidden = false; $('gateWarn').hidden = !warn; if ($('gate').open) $('gate').close(); AI.init().then(renderAll); loadCampus().then(() => map.fit()) }
(async () => {
  try { const r = await gate(sessionStorage.getItem('bef.admin') || ''); if (r.ok) return openAdmin(r.open) } catch (e) { return openAdmin(true) }
  $('gate').showModal(); $('gate').addEventListener('cancel', e => e.preventDefault());
})();
$('gateForm').onsubmit = async e => { e.preventDefault(); const code = $('gateCode').value; const r = await gate(code).catch(() => ({})); if (r.ok) { sessionStorage.setItem('bef.admin', code); openAdmin(false) } else $('gateNote').textContent = '암호가 맞지 않아요' };
