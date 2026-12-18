/* 베프캠퍼스 관리자 웹 (장애학생지원센터) */
import { $, esc, uid, ago, fmtDate, DAYS, onBus, DB, say, toast, AI, pipe, run, PLACE_NAME, placeOptions } from './core.js';
import { PL, loadCampus, createMap, buildBlocks } from './map.js';
import { recommend, FLOW } from './matchcore.js';
import { certHTML, nextCertNo } from './cert.js';
import { ACCESS, SRC_A, PAST_CLOSURES } from './access.js';

let reports, matches, helpers, supports, sos, closures, meetups;
const reload = () => { reports = DB.load('reports'); matches = DB.load('matches'); helpers = DB.load('helpers'); supports = DB.load('supports'); sos = DB.load('sos'); closures = DB.load('closures') || []; meetups = DB.load('meetups') || [] };
reload();
const SEVC = ['', '#0047c8', '#e08a00', '#c4161c'], SEVT = ['', '불편', '우회 필요', '통행 불가'];
const ST = Object.fromEntries(FLOW);
const when = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${DAYS[d.getDay()]}) ${d.toTimeString().slice(0, 5)}` };
const hName = id => helpers.find(h => h.id === id)?.name || '-';

function tab(v) { document.querySelectorAll('nav.side [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.v === v)); document.querySelectorAll('section.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v)); history.replaceState(null, '', '#' + v); if (v === 'dash') requestAnimationFrame(() => map.fit()) }
document.querySelector('nav.side').onclick = e => { const b = e.target.closest('[role=tab]'); if (b) tab(b.dataset.v) };

/* ---------- SOS 실시간 ---------- */
function renderSOS() {
  const act = sos.filter(a => a.status === 'active');
  $('sosBox').innerHTML = act.map(a => `<div class="sosbar" role="alert"><span style="font-size:28px">SOS</span><div style="flex:1">${esc(a.who)} (${esc(a.type)}) · ${esc(a.where)} · ${ago(a.t)}${a.guardian ? `<div style="font-weight:500">보호자 ${esc(a.guardian)}</div>` : ''}</div><button class="btn sm" style="background:#fff;color:#c4161c;border-color:#fff" data-sos-go="${a.id}">출동 처리</button><button class="btn sm" style="background:transparent;border-color:#fff" data-sos-done="${a.id}">해결 완료</button></div>`).join('');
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
  const k = [[reports.filter(r => r.t > week).length, '신규 제보', '최근 7일'], [reports.reduce((a, r) => a + (r.likes || 0), 0), '총 공감', '학생 체감도'], [matches.filter(m => m.status === 'open').length + supports.filter(s => s.status === '접수').length, '도움 요청 대기', `동행 ${matches.filter(m => m.status === 'open').length} · 편의지원 ${supports.filter(s => s.status === '접수').length}`], [avgH ? avgH.toFixed(1) + 'h' : '-', '평균 매칭 응답', '요청→매칭'], [open.length, '미해결 제보', `통행 불가 ${open.filter(r => r.sev >= 3).length}건`]];
  $('kpis').innerHTML = k.map(([b, s, m]) => `<div><b>${b}</b><span>${s}</span><small>${m}</small></div>`).join('');
  const h = heat(), max = Math.max(1, ...Object.values(h));
  $('hot').innerHTML = Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, v], i) => { const rs = open.filter(r => r.place === p); return `<div class="card"><div class="row"><b style="font-size:20px">${i + 1}</b><b style="flex:1">${esc(PLACE_NAME[p])}</b><span class="note">제보 ${rs.length} · 공감 ${rs.reduce((a, r) => a + (r.likes || 0), 0)}</span></div><div class="bar" style="margin:8px 0"><i style="width:${v / max * 100}%"></i></div><div class="note">${rs.map(r => esc(r.cat)).join(', ')}</div></div>` }).join('') || '<div class="empty">미해결 제보가 없어요</div>';
  $('known').innerHTML = ACCESS.filter(x => x.place !== 'hakseul').map(x => `<tr><td>${esc(PLACE_NAME[x.place])}</td><td><b>${esc(x.cat)}</b></td><td>${esc(x.text)}</td></tr>`).join('') + PAST_CLOSURES.map(c => `<tr><td>정문·중문</td><td><b>지난 통제</b><div class="note">${esc(c.period)}</div></td><td>${esc(c.label)}. ${esc(c.text)} <span class="note">(${c.src.name} ${c.src.date}, 현재 상태는 확인 필요. 아직 통제 중이면 위에서 등록하세요)</span></td></tr>`).join('');
  $('repT').innerHTML = `<tr><th>심각도</th><th>건물</th><th>내용</th><th>영향</th><th>공감</th><th>접수</th><th></th></tr>` + open.sort((a, b) => b.sev - a.sev || (b.likes || 0) - (a.likes || 0)).map(r => `<tr><td><span class="tags"><span style="background:${SEVC[r.sev]};color:#fff;border-color:${SEVC[r.sev]}">${SEVT[r.sev]}</span></span></td><td>${esc(PLACE_NAME[r.place])}</td><td><b>${esc(r.cat)}</b><div>${esc(r.summary)}</div><div class="note">대안: ${esc(r.advice)}</div></td><td>${r.who.map(esc).join(', ')}</td><td>${r.likes || 0}</td><td>${ago(r.t)}</td><td><button class="btn alt sm" data-fix="${r.id}">해결 처리</button></td></tr>`).join('');
  map.reports = reports; map.sos = sos; map.heat = h; map.blocks = buildBlocks(reports, closures); map.draw();
  const KIND = { elevator: '엘리베이터 운행 중지', construction: '공사 구간', barrier: '출입구·통로 폐쇄' }, now = Date.now();
  const live = closures.filter(c => !c.off && !(c.until && c.until < now)), fromRep = map.blocks.filter(b => b.src === '제보');
  $('clList').innerHTML = [...live.map(c => `<div class="card"><div class="row"><span class="tags" style="margin:0"><span class="r">${KIND[c.kind]}</span></span><b style="flex:1">${esc(c.label)}</b><button class="btn alt sm" data-cl-off="${c.id}">해제</button></div><div class="note">학교 등록 · ${ago(c.t)} · ${c.until ? new Date(c.until).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '까지' : '해제할 때까지'}</div></div>`),
    ...fromRep.map(b => `<div class="card"><div class="row"><span class="tags" style="margin:0"><span class="r">${b.kind === 'elevator' ? '엘리베이터' : '공사·막힘'}</span></span><b style="flex:1">${esc(b.label)}</b></div><div class="note">학생 제보</div></div>`)].join('') || '<div class="empty">지금 통제 중인 곳이 없어요</div>';
}
$('clPlace').innerHTML = placeOptions('wonheung');
map.onPoint = ll => { map.pin = ll; map.draw(); $('clPin').innerHTML = `<b>지도에서 고른 지점으로 등록해요</b> (${ll.map(v => v.toFixed(5)).join(', ')}) <button type="button" class="btn alt sm" id="clPinX">지점 지우기</button>`; $('clPinX').onclick = () => { map.pin = null; map.draw(); $('clPin').textContent = '지도를 눌러 지점을 고를 수 있어요' } };
$('clForm').onsubmit = e => {
  e.preventDefault(); const kind = $('clKind').value, place = $('clPlace').value, ll = map.pin || PL[place]?.ll;
  if (!ll) return toast('지도 데이터에 이 건물 위치가 없어요. 지도에서 지점을 눌러 주세요', 'err');
  const name = { elevator: '엘리베이터 운행 중지', construction: '공사', barrier: '통로 폐쇄' }[kind];
  closures.unshift({ id: uid('c'), kind, place, ll, label: `${PLACE_NAME[place]} ${name}${$('clNote').value.trim() ? ' (' + $('clNote').value.trim() + ')' : ''}`, until: $('clUntil').value ? new Date($('clUntil').value).getTime() : null, t: Date.now() });
  DB.save('closures', closures, 'closure'); map.pin = null; e.target.reset(); $('clPlace').value = place; renderAll(); toast('통제를 등록했어요. 학생 앱 경로에 바로 반영돼요');
};
$('clList').onclick = e => { const b = e.target.closest('[data-cl-off]'); if (!b) return; closures.find(c => c.id === b.dataset.clOff).off = Date.now(); DB.save('closures', closures, 'closure'); renderAll(); toast('통제를 해제했어요') };
$('repT').onclick = e => { const b = e.target.closest('[data-fix]'); if (!b) return; reports.find(r => r.id === b.dataset.fix).open = false; DB.save('reports', reports); renderAll(); toast('해결 처리했어요. 학생 앱 경로 계산에서도 빠져요') };

/* ---------- 매칭 관리 ---------- */
let mf = 'all';
function renderMatch() {
  const cnt = s => matches.filter(m => m.status === s).length;
  const hrs = matches.filter(m => m.status === 'done').reduce((a, m) => a + (m.hours || 0), 0);
  $('mk').innerHTML = [[cnt('open'), '배정 필요'], [cnt('matched') + cnt('schedule'), '매칭·일정 조율'], [cnt('progress'), '활동 진행'], [cnt('done'), '종료'], [hrs, '인정 봉사시간']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  $('mf').innerHTML = [['all', '전체'], ...FLOW].map(([k, v]) => `<button class="chip" data-mf="${k}" aria-pressed="${k === mf}">${v}</button>`).join('');
  const list = matches.filter(m => mf === 'all' || m.status === mf).sort((a, b) => (a.status === 'open' ? -1 : 0) - (b.status === 'open' ? -1 : 0) || a.when - b.when);
  $('mT').innerHTML = `<tr><th>상태</th><th>활동</th><th>요청 학생</th><th>일시·장소</th><th>도우미</th><th></th></tr>` + list.map(m => `<tr><td><span class="status">${ST[m.status]}</span></td><td><b>${esc(m.cat)}</b>${m.sample ? ' <span class="status">예시</span>' : ''}<div>${esc(m.title)}</div><div class="note">${m.needs.map(esc).join(', ')}</div></td><td>${esc(m.by)}</td><td>${when(m.when)}<div class="note">${esc(PLACE_NAME[m.place])} · ${m.dur}분</div></td><td>${m.helper ? esc(hName(m.helper)) : '<span class="warn">미배정</span>'}</td><td>${m.status === 'open' ? `<button class="btn y sm" data-assign="${m.id}">AI 추천 배정</button>` : ''}</td></tr><tr hidden id="as-${m.id}"><td colspan="6"></td></tr>`).join('');
}
$('mf').onclick = e => { const b = e.target.closest('[data-mf]'); if (b) { mf = b.dataset.mf; renderMatch() } };
$('mT').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.assign) {
    const m = matches.find(x => x.id === b.dataset.assign), row = $('as-' + m.id), top = recommend(helpers, m).slice(0, 3);
    row.hidden = false;
    pipe([{ t: '추천 점수 계산', d: '필요한 도움 충족 40 + 매너 25 + 완료율 20 + 거리 10 + 학교 인증 5', st: 'done' }, { t: '후보', pre: top.map(t => `${t.h.name} ${t.score}점 (${JSON.stringify(t.parts)})`).join('\n'), st: 'done' }]);
    row.firstElementChild.innerHTML = `<div class="rec">${top.map(t => `<div class="h"><span class="av2">${esc(t.h.name[0])}</span><div><b>${esc(t.h.name)}</b> <span class="note">${esc(t.h.dept)} · ${t.h.skills.join(', ')} · 매너 ${t.h.manner} · 완료율 ${Math.round(t.h.rate * 100)}% · 약 ${t.d}m</span></div><div style="text-align:center"><div class="sc">${t.score}</div><button class="btn sm" data-give="${m.id}" data-h="${t.h.id}">배정</button></div></div>`).join('')}</div>`;
  }
  if (b.dataset.give) { const m = matches.find(x => x.id === b.dataset.give); m.status = 'matched'; m.helper = b.dataset.h; m.log = [...(m.log || []), { t: Date.now(), s: 'matched', by: '센터' }]; DB.save('matches', matches); renderAll(); toast(`${hName(m.helper)}님을 배정했어요. 학생 앱에 바로 보여요`) }
};

/* ---------- 편의지원 검토 ---------- */
function renderSup() {
  $('supL').innerHTML = supports.slice().sort((a, b) => (a.status === '접수' ? -1 : 1) - (b.status === '접수' ? -1 : 1) || b.t - a.t).map(s => `<div class="mc"><div class="top"><span class="cat">${esc(s.type)}</span><span class="status ${esc(s.status.split(' ')[0])}">${esc(s.status)}</span><b>${esc(s.student)}</b>${s.sample ? '<span class="status">예시</span>' : ''}<span class="note">${esc(s.course)} · ${ago(s.t)}</span></div><div>${esc(s.detail)}</div>
  ${s.draft ? `<details ${s.status === '접수' ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">AI 초안 보기·고치기</summary><div class="grid2" style="margin-top:8px"><label>신청서<textarea data-f="form" style="min-height:200px">${esc(s.draft.form)}</textarea></label><div><label>이메일 제목<input type="text" data-f="subject" value="${esc(s.draft.subject)}"></label><label style="margin-top:8px">이메일 본문 (받는 사람: ${esc(s.prof || '담당 교수')})<textarea data-f="body" style="min-height:150px">${esc(s.draft.body)}</textarea></label></div></div></details>` : ''}
  <label style="margin-top:4px">학생에게 보낼 답변<input type="text" data-f="reply" value="${esc(s.reply || '')}" placeholder="예: 승인되었습니다. 시험 당일 별도 고사실(명진관 101호)로 오세요."></label>
  <div class="row">${s.status === '접수' ? `<button class="btn sm" data-st="${s.id}" data-to="검토 중">검토 시작</button>` : ''}${s.status !== '발송 완료' && s.status !== '승인' ? `<button class="btn y sm" data-st="${s.id}" data-to="승인">승인</button>` : ''}${s.draft && s.status !== '발송 완료' ? `<button class="btn sm" data-st="${s.id}" data-to="발송 완료">승인하고 교수님께 발송</button>` : ''}${s.draft ? `<button class="btn alt sm" data-polish="${s.id}">AI로 문장 다듬기</button>` : ''}</div></div>`).join('') || '<div class="empty">신청이 없어요</div>';
}
$('supL').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const card = b.closest('.mc'), s = supports.find(x => x.id === (b.dataset.st || b.dataset.polish));
  const read = () => { card.querySelectorAll('[data-f]').forEach(i => { if (i.dataset.f === 'reply') s.reply = i.value; else if (s.draft) s.draft[i.dataset.f] = i.value }) };
  if (b.dataset.st) { read(); s.status = b.dataset.to; if (b.dataset.to === '발송 완료') { s.sent = Date.now(); if (!s.reply) s.reply = '승인되어 담당 교수님께 협조 요청을 보냈어요.' } DB.save('supports', supports); renderAll(); toast(b.dataset.to === '발송 완료' ? '발송 처리했어요. 메일 연동 전이라 초안을 복사해 직접 보내 주세요' : `${b.dataset.to} 처리했어요`) }
  if (b.dataset.polish) {
    read(); b.disabled = true; b.textContent = '다듬는 중…';
    const { out } = await run({ input: `${s.type} 신청 초안 다듬기`, system: '너는 대학 장애학생지원센터 담당자를 돕는 문서 비서다. 신청서와 교수 협조 이메일을 공문 톤으로 다듬는다. 사실을 더하거나 빼지 않는다. 학생의 장애 정보는 필요한 최소한만 남긴다. 반드시 JSON 하나만 출력한다. {"form":"","subject":"","body":""}', user: `신청서:\n${s.draft.form}\n\n이메일 제목: ${s.draft.subject}\n이메일 본문:\n${s.draft.body}`, demo: () => ({ form: s.draft.form, subject: s.draft.subject.replace(/^\[.*?\]\s*/, '[장애학생지원센터] '), body: s.draft.body.replace(/^.*?께,/, (s.prof || '교수') + '님께,\n\n장애학생지원센터입니다.') }) });
    Object.assign(s.draft, { form: out.form || s.draft.form, subject: out.subject || s.draft.subject, body: out.body || s.draft.body }); DB.save('supports', supports); renderSup(); toast('초안을 다듬었어요. 확인 후 발송하세요');
  }
};

/* ---------- 활동확인서 ---------- */
const approved = m => !!(m.approved || m.cert);
function renderCert() {
  const done = matches.filter(m => m.status === 'done'), ok = done.filter(approved), hrs = ok.reduce((a, m) => a + (m.hours || 0), 0);
  const ended = matches.filter(m => m.status === 'ended').length;
  $('ck').innerHTML = [[hrs, '승인된 봉사시간'], [ok.length, '승인 완료'], [done.length - ok.length, '승인 대기'], [ended, '도움받은 학생 확인 대기'], [new Set(ok.map(m => m.helper)).size, '참여한 도운 학생']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  $('cT').innerHTML = `<tr><th>도운 학생</th><th>활동</th><th>기록</th><th>시간</th><th>상태</th><th></th></tr>` + done.sort((a, b) => approved(a) - approved(b) || b.when - a.when).map(m => {
    const far = m.start?.d != null && m.start.d > 300;
    return `<tr><td><b>${esc(hName(m.helper))}</b><div class="note">${esc(helpers.find(h => h.id === m.helper)?.dept || '')}</div></td><td>${esc(m.cat)} · ${esc(m.title)}${m.sample ? ' <span class="status">예시</span>' : ''}<div class="note">도움받은 학생 ${esc(m.by)}${m.confirmedBy ? ' · 확인함' : ''}</div></td><td>${m.start ? `${new Date(m.start.t).toTimeString().slice(0, 5)}~${m.end ? new Date(m.end.t).toTimeString().slice(0, 5) : ''}` : fmtDate(m.when)}<div class="note ${far ? 'warn' : ''}">${m.start?.d != null ? `시작 위치: 약속 장소에서 ${m.start.d}m${far ? ' (확인 필요)' : ''}` : '위치 기록 없음'}</div></td><td>${m.hours || 0}h</td><td>${approved(m) ? `<span class="status 승인">승인 ${esc(m.cert?.no || '')}</span>` : '<span class="status 검토">승인 대기</span>'}</td><td><div class="row">${approved(m) ? `<button class="btn alt sm" data-view="${m.id}">확인서</button>` : `<button class="btn y sm" data-issue="${m.id}">승인하고 확인서 발급</button><button class="btn alt sm" data-reject="${m.id}">반려</button>`}</div></td></tr>`;
  }).join('');
  /* 배리어프리 행사 실적: 주최별 */
  const isBF = e => (e.prep || []).length >= 2 && !(ACCESS.some(a => a.place === e.place && a.cat === '엘리베이터 없음') && /([2-9]|1\d)\s*층/.test(e.floor || ''));
  const by = {}; for (const e of meetups) { const o = by[e.host] ||= { n: 0, bf: 0, req: 0, done: 0 }; o.n++; if (isBF(e)) o.bf++; const r = matches.filter(m => m.eventId === e.id); o.req += r.length; o.done += r.filter(m => m.status === 'done').length }
  $('bfT').innerHTML = `<tr><th>주최</th><th>등록 행사</th><th>배리어프리 행사</th><th>동행 요청</th><th>동행 완료</th><th>인증</th></tr>` + (Object.entries(by).sort((a, b) => b[1].bf - a[1].bf).map(([h, o]) => `<tr><td><b>${esc(h)}</b></td><td>${o.n}</td><td>${o.bf}</td><td>${o.req}</td><td>${o.done}</td><td>${o.bf >= 2 ? '<span class="status 승인">배리어프리 인증 주최</span>' : `<span class="note">배리어프리 행사 ${2 - o.bf}번 더</span>`}</td></tr>`).join('') || '<tr><td colspan="6" class="note">등록된 행사가 없어요</td></tr>');
}
$('cT').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const m = matches.find(x => x.id === (b.dataset.issue || b.dataset.view || b.dataset.reject));
  if (b.dataset.issue) {
    m.approved = Date.now(); m.cert = { no: m.sample ? 'DEMO-'+m.id : nextCertNo(matches), t: Date.now() };
    const h = helpers.find(x => x.id === m.helper); if (h) { h.hours = Math.round((h.hours + (m.hours || 0)) * 10) / 10; h.done++; DB.save('helpers', helpers) }
    DB.save('matches', matches); renderAll(); toast('승인했어요. 봉사시간이 쌓이고 확인서가 도운 학생에게 보여요');
  }
  if (b.dataset.reject) { if (!confirm('이 활동을 반려할까요? 도운 학생에게 다시 확인을 요청해요.')) return; m.status = 'ended'; m.log = [...(m.log || []), { t: Date.now(), s: 'rejected', by: '센터' }]; DB.save('matches', matches); renderAll(); toast('반려했어요') }
  if (b.dataset.view) { $('certBox').innerHTML = certHTML(m, helpers.find(h => h.id === m.helper)); $('certDlg').showModal() }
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
  $('repOut').innerHTML = `<div class="report printable"><div class="note" style="color:#555">베프캠퍼스 · 동국대학교 장애학생지원센터 · 작성 ${fmtDate(Date.now())}</div><h1 style="margin-top:8px">${esc(F.period)} 장애학생 지원 운영 리포트</h1>
  <h2>AI 월간 핵심 요약</h2><p>${esc(out.summary)}</p>
  <h2>지표</h2><table class="t"><tr><th>접근성 제보</th><th>해결률</th><th>공감</th><th>동행 완료</th><th>봉사시간</th><th>편의지원 신청</th><th>SOS</th></tr><tr><td>${F.reports.total}건</td><td>${F.reports.solveRate}%</td><td>${F.reports.likes}</td><td>${F.matching.done}건</td><td>${F.matching.hours}h</td><td>${F.support.total}건</td><td>${F.sos.total}건 (해결 ${F.sos.resolved})</td></tr></table>
  <h2>개선 우선순위</h2><ol>${(out.priorities || []).map(p => `<li><b>${esc(p.title)}</b>: ${esc(p.why)}<br>조치: ${esc(p.action)}</li>`).join('')}</ol>
  <h2>미해결 고위험 제보</h2>${F.highRiskOpen.length ? `<ul>${F.highRiskOpen.map(r => `<li>${esc(r.building)} · ${esc(r.cat)} · ${esc(r.summary)} (${r.days}일째, 공감 ${r.likes})</li>`).join('')}</ul>` : '<p>없음</p>'}
  <h2>건물별 반복 이슈</h2><table class="t"><tr><th>건물</th><th>제보</th><th>미해결</th><th>공감</th><th>유형</th></tr>${F.buildings.map(b => `<tr><td>${esc(b.building)}</td><td>${b.reports}</td><td>${b.open}</td><td>${b.likes}</td><td>${b.cats.map(esc).join(', ')}</td></tr>`).join('')}</table>
  <h2>동행 매칭 운영</h2><p>${esc(out.matching_note)}</p>
  <h2>시설팀 전달 문구</h2><pre style="background:#f3f3f3;color:#111">${esc(out.facility_request)}</pre></div>`;
  $('genRep').disabled = false; $('genRep').textContent = 'AI 월간 리포트 다시 만들기'; $('printRep').disabled = false; say('월간 리포트를 만들었어요.');
};
$('printRep').onclick = () => print();

/* ---------- 공통 ---------- */
function renderAll() {
  $('demoNotice').hidden = ![reports,matches,helpers,supports,meetups].some(group=>group.some(x=>x.sample));
  renderSOS(); renderDash(); renderMatch(); renderSup(); renderCert(); $('aiStat').textContent = AI.label(); $('pModel').textContent = AI.label() }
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
const h0 = location.hash.slice(1); if (['dash', 'match', 'sup', 'cert', 'rep'].includes(h0)) tab(h0);
/* 관리자 암호: 서버의 ADMIN_CODE와 맞아야 화면을 연다. 설정되지 않았으면 열되 경고를 보여 준다 */
async function gate(code) { const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'admin', code }) }); return r.json().catch(() => ({})) }
function openAdmin(warn) { $('adminShell').hidden = false; $('gateWarn').hidden = !warn; if ($('gate').open) $('gate').close(); AI.init().then(renderAll); loadCampus().then(() => map.fit()) }
(async () => {
  try { const r = await gate(sessionStorage.getItem('bef.admin') || ''); if (r.ok) return openAdmin(r.open) } catch (e) { return openAdmin(true) }
  $('gate').showModal(); $('gate').addEventListener('cancel', e => e.preventDefault());
})();
$('gateForm').onsubmit = async e => { e.preventDefault(); const code = $('gateCode').value; const r = await gate(code).catch(() => ({})); if (r.ok) { sessionStorage.setItem('bef.admin', code); openAdmin(false) } else $('gateNote').textContent = '암호가 맞지 않아요' };
