import { voiceScreen } from './voice-screen.js';
import { compact, routeRequest, usableFix, routeWarning, readStep, classText, voiceHelp } from './voice-guide.js';
import { accountClasses, guestTransfer, issue, compare } from './timetable.js';
import { detectText } from './timetable-view.js';
import { jobCommand } from './jobs.js';
import { jobView } from './job-view.js';
import { volunteerCommand } from './volunteers.js';
import { volunteerView } from './volunteer-view.js';
import { campusClock, classCommand, upcoming, week } from './timetable.js';
import { timetableView } from './timetable-view.js';
/* 베프캠퍼스 사용자 앱 */
import { $, esc, store, uid, DAYS, nowHM, ago, fmtDate, onBus, emit, DB, PROFILES, NEEDS, SKILLS, getUser, setUser, isHelper, voice, say, hush, toast, S, AI, saveSettings, pipe, run, lastPipe, shrink, toImg, placeOptions, PLACE_NAME, DIORAMA_VIEW } from './core.js';
import { PLACES, PL, OSM, loadCampus, createMap, routeTo, routeSummary, MODE_LABEL, dist, source, buildBlocks, offRoute, routePoints, buildingAt } from './map.js';
import { retrieve, KB } from './rag.js';
import { certHTML } from './cert.js';
import { ACCESS, accessFor, SRC_A, WELL } from './access.js';
import { elevatorAdvice, indoorInfo, ELEVATORS, LINKS, SRC_INDOOR, parseTrip, indoorPlan, ALIAS } from './indoor.js';
import { score, recommend as recommendAll, FLOW, NEED2SKILL } from './matchcore.js';

let user = getUser();
if (user?.id?.startsWith('demo-') || user?.sample) { localStorage.removeItem('bef.user'); localStorage.removeItem('bef.timetable'); user = null }   /* 예전 버전의 예시 계정은 로그아웃 */
let reports = DB.load('reports'), matches = DB.load('matches'), helpers = DB.load('helpers'), supports = DB.load('supports'), posts = DB.load('posts'), sos = DB.load('sos'), closures = DB.load('closures') || [], meetups = DB.load('meetups') || [];
// 기존 시간표는 현재 사용자에게 한 번만 이관하고, 이후 게스트와 계정별로 구분한다.
const ttKey = () => user?.email ? 'timetable.' + user.email.toLowerCase() : 'timetable.guest';
function savedClasses() {
  return accountClasses(store.get(ttKey(), null));
}
if (store.get(ttKey(),null) === null && store.get('timetable',null)) {
  store.set(ttKey(),store.get('timetable',[]));
  if (store.get(ttKey(),null)) localStorage.removeItem('bef.timetable');
}
let TT = savedClasses();
const reload = () => { reports = DB.load('reports'); matches = DB.load('matches'); helpers = DB.load('helpers'); supports = DB.load('supports'); posts = DB.load('posts'); sos = DB.load('sos'); closures = DB.load('closures') || []; meetups = DB.load('meetups') || [] };
const openReps = () => reports.filter(r => r.open);
const myType = () => user?.type || store.get('gtype', 'wheel');
const prof = () => PROFILES[myType()];
const meHelper = () => helpers.find(h => h.id === user?.hid);

/* ================= 공통: 아이콘, 빈 화면, 시트 ================= */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  heart: svg('<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6.5 5 5 0 0 1 21.5 12C19 16.5 12 21 12 21z"/>'),
  map: svg('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>'),
  doc: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M14 3v5h5"/>'),
  flag: svg('<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18v.5"/>'),
  chev: svg('<path d="m9 6 6 6-6 6"/>'),
  pin: svg('<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.800 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  star: svg('<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z"/>'),
  brief: svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>'),
};
const emptyHTML = (icon, text, btn) => `<div class="empty"><span class="eic">${IC[icon]}</span><p>${text}</p>${btn || ''}</div>`;
const sheet = id => { const d = $(id); if (!d.open) d.showModal(); return d };
document.addEventListener('click', e => { const x = e.target.closest('[data-close]'); if (x) x.closest('dialog').close() });
document.querySelectorAll('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close() }));

/* ================= 공통: 탭, 헤더 ================= */
/* 아래 탭은 5개 묶음이고, 묶음 안에 하위 화면이 있으면 위쪽에 작은 전환 버튼을 띄운다 */
const GROUPS = { home: [['home', '홈']], together: [['together', '행사']], help: [['match', '도움'], ['volunteer', '교외 봉사'], ['support', '편의지원']], way: [['assist', '길 찾기']], report: [['report', '제보']], me: [['profile', '내 활동'], ['timetable', '시간표'], ['jobs', '채용정보']] };
const VIEWS = Object.values(GROUPS).flat().map(x => x[0]);
const groupOf = v => Object.keys(GROUPS).find(g => GROUPS[g].some(x => x[0] === v)) || 'home';
const volunteers = volunteerView(() => TT);
const jobs = jobView();
function tab(v, filters) {
  if (document.body.classList.contains('vmode-on')) return;
  if (GROUPS[v]) v = GROUPS[v][0][0];
  const g = groupOf(v);
  if (v === 'timetable') schedule.render();
  if (v === 'profile') renderProfile();
  if (v === 'home') renderHome();
  document.querySelectorAll('nav.tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.g === g));
  $('repBtn').setAttribute('aria-pressed', v === 'report');
  $('repBtn').setAttribute('aria-pressed', v === 'report');
  document.querySelectorAll('section.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  const subs = GROUPS[g]; $('subnav').hidden = subs.length < 2; document.body.classList.toggle('has-sub', subs.length > 1);
  $('subnav').innerHTML = subs.map(([id, t]) => `<button role="tab" data-sv="${id}" aria-selected="${id === v}">${t}</button>`).join('');
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  document.body.classList.toggle('on-assist', v === 'assist' || v === 'home');
  const way = g === 'way', was = document.body.classList.contains('g-way'); document.body.classList.toggle('g-way', way);
  if (way && !was && typeof map !== 'undefined') requestAnimationFrame(() => { if (map.route && !map.route.fail) map.fitRoute(map.route); else map.fit() });
  window.scrollTo({ top: 0 });
  if (v === 'volunteer') return volunteers.show(filters);
  if (v === 'jobs') return jobs.show(filters);
}
$('repBtn').onclick = () => tab('report');
document.querySelector('nav.tabs').onclick = e => { const b = e.target.closest('[role=tab]'); if (b) tab(b.dataset.g) };
$('repBtn').onclick = () => tab('report');
$('subnav').onclick = e => { const b = e.target.closest('[data-sv]'); if (b) tab(b.dataset.sv) };
function segs(attr, prefix) {
  document.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => showSeg(attr, prefix, b.dataset[attr]));
}
function showSeg(attr, prefix, v) {
  document.querySelectorAll(`[data-${attr}]`).forEach(x => { x.setAttribute('aria-selected', x.dataset[attr] === v); const el = $(prefix + x.dataset[attr]); if (el) el.hidden = x.dataset[attr] !== v });
}
segs('mx', 'mx-');

$('prof').innerHTML = Object.entries(PROFILES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('prof').onchange = () => { if (user) { user.type = $('prof').value; setUser(user) } else store.set('gtype', $('prof').value); voice.set(myType() !== 'deaf'); syncVoice(); syncHeader(); syncV(); renderHome(); if (ROUTE && !ROUTE.fail) showRoute(route(ROUTE.dest), routeCard); say(prof().label + ' 프로필로 바꿨어요. 경로는 ' + MODE_LABEL[prof().mode] + ' 기준이에요.') };
const syncVoice = () => { $('voiceBtn').setAttribute('aria-pressed', voice.on); $('voiceBtn').textContent = voice.on ? '켜짐' : '꺼짐' };
$('voiceBtn').onclick = () => { voice.set(!voice.on); syncVoice() };
syncVoice();
$('meBtn').onclick = () => user ? tab('profile') : openLogin();
function syncHeader() {
  $('pfOut').hidden = !user;
  $('meAv').textContent = user?.name?.[0] || ''; $('meAv').hidden = !user; $('meName').textContent = user ? user.name : '회원가입'; document.body.classList.toggle('guest', !user); $('inBtn').hidden = !!user; $('meBtn').setAttribute('aria-label', user ? '내 활동' : '회원가입 또는 로그인');
  $('prof').value = myType(); $('aiStat').textContent = AI.checking ? '확인 중' : AI.mode() === 'demo' ? 'AI 미연결 · 다시 시도' : 'AI 연결됨'; $('aiStat').classList.toggle('demo', AI.mode() === 'demo'); $('aiStat').title = AI.label(); $('pModel').textContent = AI.label();
  $('sRep').textContent = openReps().length; $('sAi').textContent = AI.stats.calls; $('sMs').textContent = AI.stats.ms ? (AI.stats.ms / 1000).toFixed(1) + '초' : '-';
}
const srcs = ['동국대학교 공식 캠퍼스맵 건물 목록']; const showSrcs = () => $('srcs').textContent = srcs.join(', ');

/* ================= 로그인 ================= */
function openLogin() {
  $('lgType').innerHTML = Object.entries(PROFILES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  const role = () => document.querySelector('[name=role]:checked').value;
  const sync = () => { const h = role() === 'helper'; $('lgNeedsT').textContent = h ? '제공할 수 있는 도움' : '필요한 도움'; $('lgNeeds').innerHTML = (h ? SKILLS : NEEDS).map(n => `<label><input type="checkbox" value="${n}">${n}</label>`).join(''); $('lgType').value = h ? 'none' : 'wheel' };
  document.querySelectorAll('[name=role]').forEach(r => r.onchange = sync); sync();
  $('login').showModal();
}
const authPost = async body => { const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); return { ok: r.ok, ...d } };
/* 이메일 인증 없이 이름과 이메일만으로 시작한다(인증 코드 API는 api/auth.js에 남아 있다) */
$('loginForm').onsubmit = e => {
  e.preventDefault(); const email = $('lgEmail').value.trim();
  const role = document.querySelector('[name=role]:checked').value, picks = [...$('lgNeeds').querySelectorAll('input:checked')].map(i => i.value);
  user = { id: uid('u'), name: $('lgName').value.trim(), email, role, type: $('lgType').value, needs: role === 'student' ? picks : [], skills: role === 'helper' ? picks : [], verified: false, joined: Date.now() };
  if (role === 'helper') { const h = { id: uid('h'), name: user.name, dept: '동국대학교', skills: picks, manner: 5, hours: 0, done: 0, rate: 1, verified: false, near: 'newEng' }; helpers.push(h); DB.save('helpers', helpers); user.hid = h.id }
  const acc = store.get('accounts', {}); acc[email.toLowerCase()] = user; store.set('accounts', acc);
  finishLogin();
};
/* 로그인: 이 기기에서 가입했던 이메일로 프로필을 다시 불러온다(비밀번호 없음, 기기에만 저장) */
$('inBtn').onclick = () => { $('inNote').hidden = true; $('signin').showModal(); $('inEmail').focus() };
$('inJoin').onclick = () => { $('signin').close(); openLogin() };
$('signin').addEventListener('click', e => { if (e.target.closest('[data-close]')) $('signin').close() });
$('signinForm').onsubmit = e => {
  e.preventDefault(); const u = store.get('accounts', {})[$('inEmail').value.trim().toLowerCase()];
  if (!u) { $('inNote').textContent = '가입된 이메일이 없어요. 회원가입을 해 주세요'; $('inNote').hidden = false; return }
  user = u; if (user.hid && !helpers.some(h => h.id === user.hid)) { helpers.push({ id: user.hid, name: user.name, dept: '동국대학교', skills: user.skills || [], manner: 5, hours: 0, done: 0, rate: 1, verified: false, near: 'newEng' }); DB.save('helpers', helpers) }
  $('signin').close(); finishLogin();
};
function finishLogin() {
  const transfer = guestTransfer(store.get('timetable.guest', null), store.get(ttKey(), null));
  if (user.type !== 'blind' && transfer && confirm('이 브라우저의 비회원 시간표를 내 계정으로 옮길까요?')) {
    store.set(ttKey(), transfer);
    if(store.get(ttKey(),null)) localStorage.removeItem('bef.timetable.guest');
  }
  setUser(user);
  switchAccount();
  voice.set(user.type !== 'deaf');
  syncVoice();
  $('login').close();
  renderAll();
  syncV();
  if (!screenVoice.active) say(`${user.name}님, 베프캠퍼스에 오신 걸 환영해요.`);
  else if (transfer) {
    vConfirm('이 기기의 비회원 시간표를 내 계정으로 옮길까요?', () => {
      if (JSON.stringify(store.get('timetable.guest', null)) !== JSON.stringify(transfer) || store.get(ttKey(), null) !== null) return '시간표가 변경돼서 옮기지 않았어요.';
      if (!saveSchedule(transfer)) return '저장에 실패했어요.';
      localStorage.removeItem('bef.timetable.guest');
      return '시간표를 옮겼어요. 목적지를 말해 주세요.';
    });
  }
}

/* ================= 홈 ================= */
const ICON = {
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>',
  hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-3 3-5 6-5s6 2 6 5M12 20c0-3 3-5 6-5 1.5 0 3 .5 4 1.5"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M14 3v5h5"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18v.5"/></svg>',
};
const todayTT = () => TT.filter(c => c.d === week[campusClock().day]).sort((a,b)=>a.t.localeCompare(b.t));
const nextClass = () => upcoming(TT);
function saveSchedule(rows) {
  try { localStorage.setItem('bef.' + ttKey(),JSON.stringify(rows)) }
  catch { return false }
  TT=rows;
  renderHome();
  return true;
}
const schedule = timetableView(()=>TT, saveSchedule, c=>afterReply(classReply(c,true)), () => store.get(ttKey(), null) !== null);
// 도우미용 설정으로 교체된 폼을 계정 전환 시 원래의 도움 요청 양식으로 복원한다.
const requestFormMarkup = $('mForm').innerHTML;
function switchAccount() {
  voicePreview = false;
  screenVoice.show(false);
  clearVoiceRoute();
  VP = null;
  $('mDlg').close();
  $('mForm').innerHTML = requestFormMarkup;
  $('mRec').replaceChildren();
  $('pfDialog').close();
  $('pfForm').reset();
  $('pfNeeds').replaceChildren();
  activityType = '전체';
  TT=savedClasses();
  schedule.reset();
  if ($('v-volunteer').classList.contains('on')) volunteers.render();
  if(routeCard?.dataset.classRoom) { navStop(); ROUTE=null; map.route=null; map.dest=null; map.draw() }
  PENDING=null;
  $('chat').replaceChildren();
  HIST=[];
}
/* 홈: 인사, 말하기 버튼, 지금 알아 둘 것 몇 줄, 큰 메뉴 카드. 피드는 두지 않는다 */
/* 학사일정: 동국대 학사일정 페이지를 한 번 가져와 저장해 둔 것(public/data/academic.json). 실시간 연동이 아니다 */
let ACAD = { items: [] };
/* 홈 메뉴 카드의 공고 수: 한 번만 가져와 탭을 닫을 때까지 기억한다. 못 가져오면 고정 문구가 나온다 */
const HOMEN = { vol: null, job: null };
for (const [k, url] of [['vol', '/api/volunteers'], ['job', '/api/jobs']]) {
  let c = null; try { c = sessionStorage.getItem('homeN_' + k) } catch { }
  if (c != null) { HOMEN[k] = +c; continue }
  fetch(url).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !Array.isArray(j.items)) return;
    HOMEN[k] = j.items.filter(v => !j.today || !v.deadline || v.deadline >= j.today).length;
    try { sessionStorage.setItem('homeN_' + k, HOMEN[k]) } catch { }
    renderHome();
  }).catch(() => { });
}
fetch('/data/academic.json').then(r => r.json()).then(j => { ACAD = j; renderHome(); renderTogether() }).catch(() => { });
const acadDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
function acadNext(n) { const t = new Date(); t.setHours(0, 0, 0, 0); return ACAD.items.filter(a => acadDay(a.e) >= t).sort((a, b) => { const k = v => acadDay(v.s) <= t ? acadDay(v.e) : acadDay(v.s); return (acadDay(a.s) <= t ? 0 : 1) - (acadDay(b.s) <= t ? 0 : 1) || k(a) - k(b) }).slice(0, n) }
function acadRow(a) {
  const t = new Date(); t.setHours(0, 0, 0, 0); const s = acadDay(a.s), e = acadDay(a.e), on = s <= t, d = on ? e : s, md = x => `${x.getMonth() + 1}.${x.getDate()}`;
  const left = Math.round((d - t) / 864e5), when = a.s === a.e ? md(s) : `${md(s)} ~ ${md(e)}`;
  return `<div class="erow acad"><span class="date"><b>${d.getDate()}</b><small>${d.getMonth() + 1}월</small></span><span class="body"><b>${esc(a.t)}</b><small>${when}${a.o ? ' · ' + esc(a.o) : ''}</small></span><span class="acc ${on ? 'good' : ''}">${on ? (a.s === a.e ? '오늘' : left ? `${left}일 남음` : '오늘까지') : `${left}일 뒤`}</span></div>`;
}
function renderAcad(box, head, n) { const l = acadNext(n); $(box).innerHTML = l.map(acadRow).join(''); $(head).hidden = !l.length }
/* 길 찾기 타일의 한 줄: 이동 프로필마다 다르다 */
const WAYSUB = { wheel: '계단 없는 길', blind: '음성으로 안내', deaf: '글자로 안내', walk: '계단 적은 길', none: '가장 빠른 길' };
function renderHome() {
  { const nEv = meetups.filter(e => e.when > Date.now()).length, nOpen = matches.filter(m => m.status === 'open').length;   /* 인사말 대신 지금 캠퍼스에 있는 것을 제목으로 */
    $('h-home').textContent = isHelper(user) ? (nOpen ? `도움을 기다리는 요청 ${nOpen}건` : '지금은 열린 요청이 없어요') : (nEv ? `다가오는 행사 ${nEv}개` : '오늘의 캠퍼스') }
  const tile = (act, icon, t, s, main) => `<button class="tile${main ? ' main' : ''}" data-act="${act}"><span class="ic">${IC[icon]}</span><b>${t}</b><small>${s}</small></button>`;
  const nOpen = matches.filter(m => m.status === 'open').length;
  $('homeCta').innerHTML = isHelper(user)
    ? tile('helplist', 'heart', '도와주기', nOpen ? `요청 ${nOpen}건` : '요청 보기', 1) + tile('way', 'map', '길 찾기', WAYSUB[myType()] || '나에게 맞는 길')
    : tile('newhelp', 'heart', '도움 요청', '동행 · 대필 · 읽기', 1) + tile('way', 'map', '길 찾기', WAYSUB[myType()] || '나에게 맞는 길');
  const rows = [];
  const mine = matches.filter(m => !m.sample && m.status !== 'done' && m.status !== 'open' && (m.by === user?.name || (user?.hid && m.helper === user.hid)));
  if (mine.length) rows.push(`<button data-go="match" data-seg="mine"><span class="dot"></span><span><b>${esc(mine[0].title)}</b><small>${FLOW.find(f => f[0] === mine[0].status)[1]} 단계${mine.length > 1 ? ` · 외 ${mine.length - 1}건` : ''}</small></span>${IC.chev}</button>`);
  const c = nextClass(); if (c) rows.push(`<button data-next-class><span class="dot b"></span><span><b>${esc(c.c)}</b><small>${esc(c.when)} · ${esc(c.room)}</small></span>${IC.chev}</button>`);
  $('homeStatus').innerHTML = rows.join(''); $('homeStatus').hidden = !rows.length;
  /* 메뉴 카드: 안쪽 화면을 홈에서 한 번에 열고, 지금 있는 정보 한 줄을 붙인다 */
  { const c = nextClass(), n = k => HOMEN[k] != null ? `모집 ${HOMEN[k].toLocaleString()}건` : null;
    $('homeQuick').innerHTML = [['volunteer', 'star', '교외 봉사', n('vol') || '1365 공고'], ['timetable', 'cal', '시간표', c ? `${esc(c.when)} ${esc(c.c)}` : '내 수업 보기'], ['support', 'doc', '편의지원', '지원 신청'], ['jobs', 'brief', '채용정보', n('job') || '채용 공고']]
      .map(q => `<button data-go="${q[0]}"><span class="ic">${IC[q[1]]}</span><span class="tx"><b>${q[2]}</b><small>${q[3]}</small></span></button>`).join('') }
  /* 도움 게시판 미리보기: 대기중을 먼저, 세 줄만 */
  const board = [...matches.filter(m => m.status === 'open').sort((a, b) => a.when - b.when), ...matches.filter(m => m.status !== 'open').sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.created - a.created)].slice(0, 3);
  $('homeHelp').innerHTML = board.map(m => { const [lab, cls] = M_STATE(m), d = new Date(m.when); return `<button data-go="match" data-mid="${m.id}"><span class="status ${cls}">${lab}</span><b>${esc(m.title)}</b><small>${d.getMonth() + 1}/${d.getDate()}</small>${IC.chev}</button>` }).join('') || '<p class="note">올라온 요청이 없어요</p>';
  const ev = recMeetups().slice(0, 3);
  renderAcad('homeAcad', 'homeAcadH', 3);
  $('homeEvents').innerHTML = ev.map(x => eventRow(x.m)).join('') || emptyHTML('cal', '등록된 행사가 없어요', '<button class="btn sm alt" data-act="newevent">행사 등록</button>');
}
$('v-home').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'homeTalk') { tab('assist'); micToggle(); return }
  if (b.dataset.ev) return openEvent(b.dataset.ev);
  if (b.dataset.mid) { mOpen.add(b.dataset.mid); tab('match'); showSeg('mx', 'mx-', 'find'); mFilt = '전체'; renderMatch(); $('mList').querySelector(`[data-mid="${b.dataset.mid}"]`)?.scrollIntoView({ block: 'center' }); return }
  if (b.dataset.act === 'newhelp') return openHelpForm();
  if (b.dataset.act === 'helplist') { tab('match'); showSeg('mx', 'mx-', 'find'); return }
  if (b.dataset.act === 'way') return tab('assist');
  if (b.dataset.act === 'newevent') return openEventForm();
  if (b.hasAttribute('data-next-class')) return afterReply(classReply(nextClass(),true));
  if (b.dataset.go) { tab(b.dataset.go); if (b.dataset.seg) showSeg('mx', 'mx-', b.dataset.seg) }
});

/* ================= 지도 ================= */
const map = createMap($('map'), { d3: store.get('d3', true) });
$('z3d').setAttribute('aria-pressed', map.d3); $('z3d').textContent = map.d3 ? '2D' : '3D';
$('z3d').onclick = () => { map.set3d(!map.d3); store.set('d3', map.d3); $('z3d').setAttribute('aria-pressed', map.d3); $('z3d').textContent = map.d3 ? '2D' : '3D'; $('z3d').setAttribute('aria-label', map.d3 ? '위에서 보는 2D 지도로 바꾸기' : '입체 3D 지도로 바꾸기') };
map.onPick = p => { if (p) navTo(p) };
$('zIn').onclick = () => map.zoom(.7); $('zOut').onclick = () => map.zoom(1.4); $('zFit').onclick = () => map.fit();
// 길 찾기 지도는 팀 디오라마(3D)로 그리고, 길찾기 조작은 지도 바깥 패널에 둔다(public/3d/way-panel.js).
// 기존 SVG 지도는 다른 기능이 계속 쓰도록 숨겨만 둔다.
let WAY = null;
const wayReady = import('../3d/way-panel.js').then(m => { WAY = m.mountWay({ box: document.querySelector('.ai .mapbox'), onFrom: v => { if (v && v !== '@me') store.set('dioFrom', v) } }); WAY?.from(store.get('dioFrom', '') || (PL[store.get('startB', 'newEng')] || PL.newEng).name); return WAY }).catch(() => null);
const LAYERS = { steps: '계단', elevator: '엘리베이터', entrance: '출입구·화장실', reports: '제보' };
$('layers').innerHTML = Object.entries(LAYERS).map(([k, v]) => `<label><input type="checkbox" data-layer="${k}" checked>${v}</label>`).join('');
$('layers').onchange = e => { map.layers[e.target.dataset.layer] = e.target.checked; map.draw() };
let GPS = null, ROUTE = null, routeCard = null, stepIdx = -1, gpsOn = false;
const blocks = () => buildBlocks(reports, closures);
/* GPS 점은 지도에 그대로 표시하되(길에 붙이지 않는다), 건물 안이나 오차 범위 안에 건물이 있으면 그 건물에 있는 것으로 본다 */
const gpsPlace = () => GPS ? buildingAt(GPS, Math.min(Math.max(gpsAcc, 10), 40)) : null;
function startLL() { if (NAV.on && POS) return POS; const v = $('startSel').value; if (v === 'gps' && GPS) return gpsPlace()?.place.ll || GPS; return (PL[v] || PL.newEng)?.ll || null }
const route = (dest, mode) => routeTo(dest, { start: startLL(), mode: mode || prof().mode, speed: vOn() ? PROFILES.blind.speed : prof().speed, clock: vOn() || user?.type === 'blind', blocks: blocks() });
function refreshSelects() {
  $('repPlace').innerHTML = placeOptions($('repPlace').value || 'main');
  const sv = $('startSel').value || store.get('startB', 'newEng');
  $('startSel').innerHTML = `<option value="gps">현재 위치 (자동)</option>` + PLACES.filter(p => p.ll || !OSM).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  $('startSel').value = PL[sv] || sv === 'gps' ? sv : 'newEng';
  map.me = startLL();
}
$('startSel').onchange = () => { navStop(); const v = $('startSel').value; manualStart = v !== 'gps'; if (v !== 'gps') { map.meAcc = 0; store.set('startB', v); gpsNote('고른 건물을 출발점으로 써요') } if (v === 'gps') { gpsOn && GPS ? gpsNote(`현재 위치를 출발점으로 쓰고 있어요 (오차 약 ${gpsAcc}m)`) : startGPS() } map.me = startLL(); if (ROUTE && !ROUTE.fail) showRoute(route(ROUTE.dest, ROUTE.mode), routeCard); map.draw() };
/* 위치는 알아서 잡는다: 권한이 있으면 켜자마자, 없으면 처음 묻거나 마이크를 누를 때 한 번 요청한다.
   캠퍼스 안에서 잡히면 출발점을 자동으로 "현재 위치"로 바꾸고, 못 잡거나 캠퍼스 밖이면 고른 건물(또는 "여기 어디야")을 쓴다.
   사용자가 출발 건물을 직접 고르면 그 선택을 존중해 자동으로 덮어쓰지 않는다. */
let manualStart = false, gpsAcc = 0, gpsAt = 0;
const gpsNote = t => { const el = $('gpsNote'); if (el) el.textContent = t };
function startGPS(quiet) {
  if (!navigator.geolocation) { if (!quiet) say('이 기기에서는 위치를 쓸 수 없어요.'); return gpsNote('이 기기는 위치를 지원하지 않아요') }
  if (gpsOn) return; gpsOn = true; gpsNote('위치 확인 중…');
  navigator.geolocation.watchPosition(p => {
    const ll = [p.coords.latitude, p.coords.longitude]; gpsAcc = Math.round(p.coords.accuracy || 0);
    gpsAt = p.timestamp || Date.now();
    if (dist(ll, [37.558, 126.999]) < 1500) {
      GPS = ll; const bp = gpsPlace(), big = gpsAcc > 60;
      /* 오차가 60m를 넘으면(와이파이 위치 등) 출발점으로 쓰지 않는다. 좋아지면 그때 바꾼다 */
      if (!big && !manualStart && !NAV.on && $('startSel').value !== 'gps') { $('startSel').value = 'gps'; if (ROUTE && !ROUTE.fail) showRoute(route(ROUTE.dest, ROUTE.mode), routeCard) }
      const using = $('startSel').value === 'gps';
      if (using || !manualStart) { map.me = ll; map.meAcc = gpsAcc }
      gpsNote(big && !using ? `위치 오차가 약 ${gpsAcc}m로 커서 고른 건물을 출발점으로 써요. 와이파이 위치거나 실내일 수 있어요` : using ? `${bp ? bp.place.name + (bp.inside ? ' 안' : ' 바로 옆') + '으로 보고' : '현재 위치를'} 출발점으로 쓰고 있어요 (오차 약 ${gpsAcc}m)` : `위치 확인됨 (오차 약 ${gpsAcc}m)`);
      if (!NAV.sim) onPos(ll);
    } else { gpsAt = 0; GPS = null; gpsNote('지금은 캠퍼스 밖이라 고른 건물을 출발점으로 써요'); if ($('startSel').value === 'gps') { $('startSel').value = store.get('startB', 'newEng'); map.me = startLL(); map.draw() } if (!quiet) say('지금 위치가 캠퍼스 밖이라 고른 건물을 출발점으로 쓸게요.') }
  }, e => { gpsOn = false; gpsAt = 0; GPS = null; gpsNote(e.code === 1 ? '위치 권한이 꺼져 있어요. 설정에서 위치 권한을 허용해 주세요' : '위치를 잡지 못해 고른 건물을 출발점으로 써요. 실내라면 "여기 어디야"로 맞출 수 있어요'); if ($('startSel').value === 'gps' && !GPS) { $('startSel').value = store.get('startB', 'newEng'); map.me = startLL(); map.draw() } if (!quiet) say('위치를 잡지 못해 고른 건물을 출발점으로 쓸게요.') }, { enableHighAccuracy: true, maximumAge: 5000 });
}
function autoGPS() { if (gpsOn || !navigator.geolocation) return; if (navigator.permissions?.query) navigator.permissions.query({ name: 'geolocation' }).then(s => { if (s.state === 'granted') startGPS(true) }).catch(() => { }); }
async function initMap() {
  const ok = await loadCampus();
  $('mapSrc').textContent = ok ? source : ''; if (!ok) { $('mapSrc').innerHTML = '지도를 불러오지 못했어요 <button class="btn alt sm" id="mapRetry">다시 시도</button>'; $('mapRetry').onclick = () => { $('mapSrc').textContent = '지도 불러오는 중'; initMap().then(() => { if (ROUTE) map.draw(); renderTogether() }) } } $('mapSrc').title = ok ? `건물 ${OSM.buildings.length} · 길 ${OSM.ways.length} · 공식 건물 ${PLACES.filter(p => p.ll).length}/${PLACES.length} 연결` : '';
  if (ok) { srcs.push(source.includes('추출본') ? '팀 디오라마 OSM 추출본' : '오픈스트리트맵 건물·보행로·계단·출입구'); showSrcs() }
  refreshSelects(); map.reports = reports; map.sos = sos; map.blocks = blocks(); map.fit();
}
async function loadFac() {
  try {
    const r = await fetch('/api/facilities?q=' + encodeURIComponent('동국대학교')); if (!r.ok) return; const j = await r.json(); FAC = j.items || []; if (!FAC.length) return;
    $('facPanel').hidden = false; $('facList').innerHTML = FAC.map(f => `<div><b>${esc(f.name)}</b><div class="tags">${f.facilities.slice(0, 12).map(x => `<span>${esc(x)}</span>`).join('') || '<span>편의시설 정보 없음</span>'}</div></div>`).join('');
    srcs.push('한국사회보장정보원 장애인편의시설 현황'); showSrcs();
  } catch (e) { }
}
let FAC = [];
const norm = s => String(s || '').replace(/동국대학교|동국대|\s|\(.*?\)/g, '');
const facFor = p => FAC.find(f => f.name && norm(f.name).includes(norm(p.name)));
const placeInfo = p => { const f = facFor(p), ac = accessFor(p.id); return [p.amen && '편의시설: ' + p.amen, p.osm, ac.length && `현장 기록(${SRC_A.date} 보도): ` + ac.map(a => a.text).join(' '), WELL.includes(p.id) && '센터 설명: 시설이 비교적 잘 갖춰진 건물', indoorInfo(p.id) && `실내 동선(${SRC_INDOOR}): ` + indoorInfo(p.id), f && f.facilities.length ? '공공데이터: ' + f.facilities.slice(0, 8).join(', ') : ''].filter(Boolean).join('. ') };

const QA = [['시험시간 연장', '시험 2주 전까지'], ['강의자료 사전 제공', '대체자료 포함'], ['학습보조기기 대여', '확대기·노트북 등'], ['속기·수어통역 지원', '수업·특강'], ['이동 지원', '강의실 변경 포함'], ['개인별 교육지원계획 상담', '학기 초 일괄 신청']];
/* ================= 통합 음성 비서 "베프" =================
   길 안내, 편의지원 행정 안내(RAG), 제보, 동행, SOS를 한 대화에서 처리한다. 지도 탭과 지원 탭의 입력창,
   어느 화면에서나 뜨는 마이크 버튼이 모두 같은 비서와 같은 대화 기록(HIST)을 쓴다. */
const SYS_ASSIST = () => `너는 동국대학교 서울캠퍼스 장애학생을 돕는 음성 비서 "베프"다. 길 안내, 편의지원 행정 안내, 배리어 제보, 동행 매칭, 긴급 호출을 한 대화에서 처리한다.
규칙:
- 답은 ${user?.type === 'deaf' ? '화면에 글로 보인다. 2~3문장' : '소리로 읽힌다. 1~2문장, 꼭 필요한 사실만'}. 인사, 맞장구, "도와드릴게요", 되묻기 없이 바로 답한다. 최근 대화를 이어받아 "거기", "그 건물" 같은 말을 이해한다.
- 지금 어디 있는지 묻는 말(여기 어디야, 내 위치 알려 줘, GPS로 어디인지)은 intent를 where로 한다. 앱이 GPS로 답한다.
- intent는 하나만 고른다: navigate(어디로 가고 싶다) | info(건물·시설 정보) | support(시험 편의, 강의자료, 보조기기, 속기·수어, 이동 지원, 장학, 봉사시간 등 제도·행정 질문) | report(고장·공사·막힌 길 제보) | where(여기가 어딘지 모르겠다) | match(이동 동행·대필 같은 도움이 필요하다) | together(축제, 공연, 특강 같은 학교 행사에 가고 싶다) | sos(위급하다) | other.
- navigate, info: 목적지는 장소 목록의 id에서만 고른다. 경로를 설명하지 않는다(앱이 실제 지도로 계산하고 거리와 첫 안내를 바로 읽는다). navigate의 reply는 목적지 주의 사항이 있을 때만 한 문장, 없으면 빈 문자열이다. 통제(고장·공사)가 목적지나 가는 길에 관련되면 반드시 경고한다.
- support: 반드시 [검색된 문서] 안의 내용만 근거로 답한다. 문서에 없는 기한, 금액, 연락처는 지어내지 않고 "센터 확인이 필요해요"라고 말한다. "학교 절차" 문서는 예시 규정일 수 있으니 최종 확인은 센터에서 한다고 한 번만 짧게 덧붙인다. 해야 할 일을 steps에, 신청이 필요한 제도면 apply에 신청 종류(${QA.map(q => q[0]).join(', ')} 중 하나)를, 근거로 쓴 문서 id를 cite에 넣는다.
- 층을 말하면(예: 신공학관 5층) 장소 정보의 엘리베이터 운행 층을 보고 어느 엘리베이터를 타야 하는지, 타면 안 되는 엘리베이터는 무엇인지 알려 준다. 건물 사이 실내 연결이 도움이 되면 알려 주되, 계단 연결은 휠체어·보행 보조 사용자에게 권하지 않는다.
- 장소 정보와 실내 동선 메모를 그대로 읽지 않는다. 질문에 필요한 것만 골라 사용자 상황(프로필, 출발 층, 도착 층)에 맞는 행동 순서로 바꿔 말한다. [앱이 계산한 층 이동 방법]이 있으면 그 내용을 따르고 어긋나게 말하지 않는다. 그 안의 outdoor가 true면 intent는 navigate, false면 info로 한다.
- 모르는 사실은 지어내지 않는다. 사용자 프로필(${prof().label})에 맞춰 말한다: ${prof().needs}.
- 반드시 아래 JSON 하나만 출력한다.
{"reply":"답","intent":"navigate","destination":"장소 id 또는 null","warnings":["주의 사항"],"steps":["할 일"],"apply":null,"cite":["문서 id"]}`;
let HIST = [];
const stu = () => `학생: ${user?.name || '익명'}, 이동 프로필 ${prof().label}, 필요한 도움 ${(user?.needs || []).join(', ') || '미등록'}`;
function docsCtx(docs) { return docs.map(d => `<문서 id="${d.id}" 종류="${d.kind}" 출처="${d.src}">\n${d.title}\n${d.text}\n</문서>`).join('\n') }
const whereNow = () => NAV.on && POS ? '실시간 위치 추적 중' : $('startSel').value === 'gps' ? '현재 GPS 위치' : (PL[$('startSel').value]?.name || '신공학관') + ' 근처';
function tripPlan(q) {
  const t = parseTrip(q, PLACES); if (!t || !(t.to.floor || t.from?.floor)) return null;
  const wheel = prof().mode === 'wheel', plan = indoorPlan(t, wheel, id => PLACE_NAME[id]);
  /* 보도로 확인된 '엘리베이터 없음' 건물은 휠체어로 위층에 갈 수 없다고 분명히 말한다 */
  const noEl = accessFor(t.to.id).find(a => a.cat === '엘리베이터 없음');
  if (noEl && t.to.floor > 1 && (!plan || plan.unknown)) return { outdoor: !wheel, dest: t.to.id, text: wheel ? `${PLACE_NAME[t.to.id]}에는 엘리베이터가 없어서 휠체어로는 ${t.to.floor}층에 갈 수 없어요(${SRC_A.name} ${SRC_A.date} 기준). 수업이 있다면 접근 가능한 강의실로 바꿔 달라고 센터에 이동 지원을 신청할 수 있어요. "이동 지원 신청"이라고 말해 보세요.` : `${PLACE_NAME[t.to.id]}에는 엘리베이터가 없어서 ${t.to.floor}층은 계단으로 올라가야 해요(${SRC_A.name} ${SRC_A.date} 기준). 출입구까지 안내할게요.` };
  return plan;
}
const assistUser = (q, docs, plan) => `${HIST.length ? '최근 대화:\n' + HIST.map(h => `사용자: ${h.q}\n베프: ${h.a}`).join('\n') + '\n\n' : ''}현재 시각: ${nowHM()} (${DAYS[new Date().getDay()]}요일)
${stu()}
현재 위치: ${whereNow()}${ROUTE && !ROUTE.fail ? ` / 안내 중인 목적지: ${ROUTE.dest.name}` : ''}
오늘 시간표: ${todayTT().map(c => `${c.t}-${c.e} ${c.c} (${c.room}, id=${c.p})`).join(' / ') || '없음'}
장소(id=이름: 정보): ${PLACES.map(p => `${p.id}=${p.name}${placeInfo(p) ? ': ' + placeInfo(p) : ''}`).join(' / ')}
통제 중(고장·공사): ${blocks().map(b => `${b.label} (${b.src}${b.until ? ', ' + new Date(b.until).toTimeString().slice(0, 5) + '까지' : ''})`).join(' / ') || '없음'}
열린 제보: ${openReps().map(r => `${PLACE_NAME[r.place]}: ${r.cat}, ${r.summary}. 대안: ${r.advice}`).join(' / ') || '없음'}
${plan ? `\n[앱이 계산한 층 이동 방법]\n${JSON.stringify({ text: plan.text, outdoor: plan.outdoor, destination: plan.dest })}\n` : ''}
[검색된 문서]
${docsCtx(docs) || '(관련 문서 없음)'}

질문: ${q}`;
const RE_SUP = /신청|시험|연장|편의|강의자료|자료를|ppt|속기|수어|통역|안 ?들려|보조기기|빌리|장학|봉사시간|확인서|학점|규정|제도|권리|차별|상담|기숙사|수강/i;
function demoAssist(q, docs, plan) {
  const base = { warnings: [], steps: [], apply: null, cite: [], destination: null };
  const mk = (p, lead) => { const w = blocks().filter(b => b.place === p.id).map(b => `${b.label} (${b.src})`); return { ...base, reply: `${lead}${w.length ? ' 주의하세요. ' + w.join(', ') + '.' : ''}`, intent: 'navigate', destination: p.id, warnings: w } };
  if (plan) return { ...base, reply: plan.text, intent: plan.outdoor ? 'navigate' : 'info', destination: plan.dest };
  const last = HIST[HIST.length - 1];
  const al = Object.keys(ALIAS).sort((a, b) => b.length - a.length).find(k => q.includes(k));
  const hit = (/거기|그 ?건물|그곳/.test(q) && last?.dest && PL[last.dest]) || PLACES.slice().sort((a, b) => b.name.length - a.name.length).find(p => q.includes(p.name) || q.includes(p.name.replace(/관$/, '')) || (p.name.length > 3 && q.includes(p.name.replace(/[A-Z0-9]$/, '')))) || (al && PL[ALIAS[al]]) || null;
  if (/수업|강의실|다음 ?교시/.test(q) && !RE_SUP.test(q)) { const c = nextClass(); if (c && PL[c.p]) return mk(PL[c.p], `다음 수업은 ${c.when} ${c.c}, ${c.room}이에요.`) }
  if (/고장|제보|막혔|공사/.test(q)) return { ...base, reply: '제보 화면을 열게요. 사진과 설명을 올리면 다른 학생들의 경로가 바로 그 지점을 피해 가요.', intent: 'report' };
  if (/축제|공연|행사|특강|체육대회|전시|콘서트/.test(q)) { const ms = recMeetups().slice(0, 2); return { ...base, reply: ms.length ? `곧 열리는 행사는 ${ms.map(x => `${x.m.sample?'예시 행사, ':''}${x.m.title}(${PLACE_NAME[x.m.place]}, ${isBF(x.m) ? '배리어프리 행사' : ACC_LABEL[x.a]})`).join(', ')}예요. 가고 싶으면 행사 카드에서 '가고 싶어요'를 누르면 동행해 줄 학생과 이어져요.` : '지금 등록된 학교 행사가 없어요.', intent: 'together' } }
  if (/동행|도와줄|도우미 ?(구|찾|필요)|대필|데려다|같이 ?가/.test(q)) return { ...base, reply: '도움 요청을 쓰면 AI가 잘 맞는 학생을 추천해요. 도와준 학생은 센터 승인 후 봉사시간으로 인정받아요.', intent: 'match' };
  if (RE_SUP.test(q) && docs[0] && !(hit && /가는 ?길|어디|안내/.test(q))) {
    const d = docs[0], sent = d.text.split(/(?<=다\.)\s*/).slice(0, 3).join(' ');
    return { ...base, reply: `${/거기|그 ?건물/.test(q) && last?.dest ? PLACE_NAME[last.dest] + '에서 따로 하지 않고 앱에서 바로 신청할 수 있어요. ' : ''}「${d.title}」에 따르면, ${sent}${d.kind === '학교 절차' ? ' 이 절차는 예시라 최종 확인은 센터에서 해 주세요.' : ''}`, intent: 'support', steps: d.apply ? ['신청서 초안 만들기', '내용 확인 후 센터에 제출', '센터 검토 후 교수님께 협조 요청 발송'] : [], apply: d.apply || null, cite: [d.id] };
  }
  const fl = +(q.match(/(\d{1,2}) ?층/) || [])[1] || 0;
  if (hit && fl && ELEVATORS[hit.id]) { const lk = LINKS.find(l => (l.a === hit.id && l.af.includes(fl)) || (l.b === hit.id && l.bf.includes(fl))); return { ...base, reply: elevatorAdvice(hit.id, fl, hit.name) + (lk ? ` 참고로 ${lk.note}${prof().mode === 'wheel' ? '. 다만 계단이라 휠체어로는 갈 수 없어요' : ''}.` : ''), intent: 'info', destination: hit.id } }
  if (/지름길|연결 ?통로|이어져|건너/.test(q)) { const ls = LINKS.filter(l => !hit || l.a === hit.id || l.b === hit.id); return { ...base, reply: ls.length ? ls.map(l => l.note).join('. ') + (prof().mode === 'wheel' ? '. 계단이라 휠체어로는 이용할 수 없어요.' : '.') : '등록된 실내 연결 정보가 없어요.', intent: 'info', destination: hit?.id || null } }
  if (hit && /엘리베이터|경사로|휠체어|접근|계단/.test(q) && !/가는 ?길|안내/.test(q)) { const ac = accessFor(hit.id); return { ...base, reply: ac.length ? `${ac.map(x => x.text).join(' ')} ${ac.find(x => x.advice)?.advice || ''} (${SRC_A.name} ${SRC_A.date} 기준)` : indoorInfo(hit.id) ? `${hit.name}: ${indoorInfo(hit.id)}.` : `${hit.name}의 접근성 현장 기록은 아직 없어요.${placeInfo(hit) ? ' ' + placeInfo(hit) + '.' : ''}`, intent: 'info', destination: hit.id } }
  if (/화장실/.test(q)) return mk(PL.lib, '장애인 화장실은 중앙도서관, 혜화관, 신공학관 등에 있어요. 가까운 중앙도서관으로 안내할게요.');
  if (/엘리베이터/.test(q) && !hit) { const b = blocks().filter(b => b.kind === 'elevator'); return { ...base, reply: b.length ? `${b.map(x => x.label).join(', ')} 상태예요. 휠체어 경로는 그 지점을 피해서 계산해요.` : '지금 고장으로 등록된 엘리베이터는 없어요.', intent: 'info' } }
  if (/밥|식당|점심|학식/.test(q)) return mk(PL.sangrok, '학생식당 상록원으로 안내할게요.');
  if (/프린트|프린터|인쇄|복사/.test(q)) return mk(PL.lib, '중앙도서관 B1층에 복사실이 있어요.');
  if (/증명서|발급/.test(q)) return mk(PL.hyehwa, '무인발급기는 혜화관 1층, 본관 3층, 신공학관 9층, 문화관 1층, 중앙도서관 입구에 있어요. 혜화관으로 안내할게요.');
  if (hit) return mk(hit, `${hit.name}으로 안내할게요.`);
  if (/거기|그 ?건물|그곳/.test(q) && last?.dest) return mk(PL[last.dest], `${PLACE_NAME[last.dest]}으로 다시 안내할게요.`);
  if (/누구|뭐 ?할 ?수|기능|도움말/.test(q)) return { ...base, reply: '저는 베프예요. 계단 없는 길 안내, 시험 편의 같은 지원 제도 안내와 신청서 작성, 막힌 길 제보, 같이 갈 친구 찾기, 긴급 호출을 말로 도와드려요.', intent: 'other' };
  return { ...base, reply: '잘 이해하지 못했어요. "중앙도서관 가는 길", "시험시간 연장 어떻게 신청해", "여기 어디야"처럼 말해 주세요.', intent: 'other' };
}
const addMsg = (box, who, html) => { const d = document.createElement('div'); d.className = 'msg ' + who; d.innerHTML = html; $(box).prepend(d); return d };
const modeBtns = m => `<div class="modes2" role="group" aria-label="경로 조건">${Object.entries(MODE_LABEL).map(([k, v]) => `<button data-mode="${k}" aria-pressed="${k === m}">${v}</button>`).join('')}</div>`;
function routeHTML(R) {
  if (!R) return `<div class="note">지도를 불러오는 중이에요</div>`;
  if (R.fail) return `<div class="route"><div class="sum">${esc(routeSummary(R))}</div>${modeBtns(R.mode)}</div>`;
  const reps = openReps().filter(x => x.place === R.dest.id);
  return `<div class="route"><div class="sum">${esc(routeSummary(R))}</div>${R.avoided.length ? `<div class="tags">${R.avoided.map(b => `<span class="r">우회: ${esc(b.label)} · ${b.src}</span>`).join('')}</div>` : ''}${reps.length ? `<div class="warn">${reps.map(r => esc(r.cat + ': ' + r.advice)).join('<br>')}</div>` : ''}${accessFor(R.dest.id).map(a => `<div class="fact"><b>${esc(a.cat)}</b> ${esc(a.text)}${a.advice ? ' <b>' + esc(a.advice) + '.</b>' : ''} <a href="${SRC_A.url}" target="_blank" rel="noopener">${SRC_A.name} ${SRC_A.date}</a></div>`).join('')}<ol>${R.steps.map((s, i) => `<li data-i="${i}">${esc(s.t)}</li>`).join('')}</ol>${modeBtns(R.mode)}<div class="row" style="margin-top:8px"><button class="btn sm" data-go="start">안내 시작</button><button class="btn alt sm" data-go="sim">미리 걸어 보기</button><button class="btn alt sm" data-go="stop">끝</button>${DIORAMA_VIEW[R.dest.id] ? `<button class="btn alt sm" data-go="3d">3D</button>` : ''}<button class="btn alt sm" data-go="match">동행 요청</button></div><div class="note navstat" aria-live="polite"></div></div>`;
}
function showRoute(R, card) {
  if (routeCard && routeCard !== card) {
    routeCard.querySelectorAll('.go-route button').forEach(b=>b.disabled=true);
    if(PENDING?.card===routeCard) PENDING=null;
  }
  ROUTE = R; stepIdx = -1; routeCard = card; map.route = R; map.stepAt = null; map.dest = R?.dest || map.dest; const box = card?.querySelector('.go-route'); if (box) box.innerHTML = routeHTML(R); if (R && !R.fail) map.fitRoute(R); else map.draw() }
/* 말로 읽는 길 안내는 짧게: 거리·시간, 있을 때만 계단·차도 수, 그리고 지금 할 행동 하나 */
const meters = t => String(t).replace(/(\d+)m 이동/g, '$1미터').replace(/(\d+)\s?m(?![a-z])/g, '$1미터');
const spokenRoute = R => !R ? '' : R.fail ? routeSummary(R) + '.' : `${R.dest.name}${R.partial ? ' 근처' : ''}까지 ${Math.max(5, Math.round(R.total / 5) * 5)}미터, ${R.min}분.${R.nSteps ? ` 계단 ${R.nSteps}곳.` : ''}${R.nRoad ? ` 차도 ${R.nRoad}곳.` : ''}`;
/* 첫 단계는 앞 단계가 없어 "출발해서"로만 나오므로 경로 방향을 방위로 바꿔 말한다 */
const COMPASS = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽'];
function spokenStep(s, R = ROUTE, i = R?.steps.indexOf(s)) {
  let t = String(s?.t || '');
  const nx = R?.steps[i + 1];
  if (i === 0 && nx && s.at && nx.at) { const deg = (Math.atan2((nx.at[1] - s.at[1]) * Math.cos(s.at[0] * Math.PI / 180), nx.at[0] - s.at[0]) * 180 / Math.PI + 360) % 360; t = t.replace(/^출발해서/, COMPASS[Math.round(deg / 45) % 8] + '으로') }
  return meters(t);
}
/* 위치를 잠깐(최대 2.5초) 기다려 GPS로 출발점을 잡는다. 시각장애 학생은 고른 건물보다 현재 위치를 먼저 쓴다 */
async function gpsFix(ms = 2500) {
  if (!navigator.geolocation) return false;
  if (manualStart && !vOn()) return false;
  startGPS(true);
  for (let t = 0; t < ms && gpsOn && !(GPS && gpsAcc <= 60); t += 200) await new Promise(r => setTimeout(r, 200));
  const ok = !!GPS && gpsAcc <= 60;
  if (ok && !manualStart) $('startSel').value = 'gps';
  return ok;
}
/* 가고 싶은 곳이 정해지면 "시작"을 기다리지 않고 바로 GPS로 따라가며 안내한다.
   위치를 못 잡으면 고른 출발점에서 시작하고, GPS가 잡히는 대로 경로를 벗어난 것으로 보고 현재 위치에서 다시 찾는다 */
/* 같은 길을 길 찾기 화면의 3D 디오라마에도 그린다. 현재 위치에서 출발하면 디오라마도 GPS로 따라간다.
   디오라마는 보통·휠체어 두 가지라, 계단을 피하는 프로필(휠체어, 보행 보조, 시각장애)은 계단 없는 길로 그린다 */
const toDiorama = (p, from) => wayReady.then(w => w?.route?.(from, p.name, prof().mode === 'short' ? 'normal' : 'wheel'));
async function guideTo(p, card, lead = '', fromId = null) {
  navStop(); map.dest = p;
  if (!OSM) await mapReady;
  /* "정문에서 학림관까지"처럼 출발지를 말하면 그곳에서 계산하고, 따라가기는 "시작"이라고 할 때 켠다 */
  if (fromId) { manualStart = true; $('startSel').value = fromId; store.set('startB', fromId) }
  const live = fromId ? false : await gpsFix();
  const origin = live ? '' : (PL[$('startSel').value] || PL.newEng).name;
  toDiorama(p, live ? '@me' : origin);
  const R = route(p); showRoute(R, card);
  if (!R || R.fail) return { R, text: `${lead} ${spokenRoute(R)}`.trim() };
  if (fromId) { PENDING = { kind: 'nav', card }; return { R, live, text: `${lead} ${origin}에서 ${spokenRoute(R)} ${spokenStep(R.steps[0], R, 0)}. 시작이라고 하면 따라가요.`.replace(/\s+/g, ' ').trim() } }
  navStart(card, false, true);
  return { R, live, text: `${lead} ${spokenRoute(R)}${origin ? ` 위치를 못 잡아 ${origin}에서 출발해요.` : ''} ${spokenStep(R.steps[0], R, 0)}`.replace(/\s+/g, ' ').trim() };
}
function navTo(p) {
  if (!p) return; tab('assist'); navStop(); wayReady.then(w => w?.to(p.name));
  const card = addMsg('chat', 'a', `<div>${esc(p.name)}으로 안내할게요.</div><div class="go"><b>${esc(p.name)}까지 길 안내</b><div class="go-route"></div></div>`);
  const R = route(p); showRoute(R, card); HIST = [...HIST, { q: p.name + ' 가는 길', a: routeSummary(R), dest: p.id }].slice(-6);
  pipe([{ t: '목적지 선택', d: p.name, st: 'done' }, { t: '통제 지점 반영', d: blocks().map(b => b.label).join(', ') || '없음', st: 'done' }, { t: '실제 지도로 경로 계산', d: R && !R.fail ? routeSummary(R) : '경로를 찾지 못했어요', st: 'done' }]);
  say(R && !R.fail ? routeSummary(R) : `${p.name} 위치를 지도에 표시했어요.`);
}
// 수업 선택은 서울 시각과 저장된 시간표만 사용한다. 실내 호실을 지도 좌표로 추정하지 않는다.
async function classReply(c, navigate, question) {
  hush();
  PENDING=null;
  tab('assist');
  if(question) addMsg('chat','u',esc(question));
  const tell=(text,link=false)=>{
    const card=addMsg('chat','a',esc(text)+(link?'<div><button class="btn alt" data-jump="timetable">내 시간표 열기</button></div>':''));
    card.scrollIntoView({block:'nearest'});
    return say(text);
  };
  if(!c) return tell('등록한 수업이 없어요. 내 시간표에서 사진을 불러오거나 수업을 추가해 주세요.',true);
  const when=(c.when||c.d+'요일 '+c.t).replace(/(\d+):(\d+)/,(_,h,m)=>Number(h)+'시'+(+m?' '+Number(m)+'분':''));
  const intro=`${when}에 ${c.c} 수업이 있어요.${c.room?' 장소는 '+c.room+'입니다.':''}`;
  if(!navigate) return tell(intro);
  const dest=PL[c.p];
  if(!dest) return tell(intro+' 내 시간표에서 이 수업의 건물을 먼저 선택해 주세요.',true);
  navStop();
  if(!OSM) await mapReady;
  await gpsFix();
  if(!dest.ll) return tell(intro+' 지도에서 이 건물의 위치를 확인할 수 없어요.');
  const R=route(dest);
  if(!R || R.fail) return tell(intro+' 현재 출발점에서 연결되는 경로를 찾지 못했어요. 출발지를 확인해 주세요.');
  const origin=$('startSel').value==='gps' && GPS ? '현재 위치' : (PL[$('startSel').value]||PL.newEng).name;
  const note=`${origin}에서 ${R.partial?dest.name+' 근처':'건물 입구'}까지 안내해요.`;
  const card=addMsg('chat','a',`<b>${esc(intro)}</b><p>${esc(note)} 실내 호실까지의 경로는 제공되지 않아요.</p><div class="go"><div class="go-route"></div></div>`);
  card.dataset.classRoom=c.room||dest.name;
  showRoute(R,card);
  toDiorama(dest, $('startSel').value==='gps' && GPS ? '@me' : (PL[$('startSel').value]||PL.newEng).name);
  PENDING={kind:'nav',card};
  HIST=[...HIST,{q:question||'수업 길 안내',a:intro,dest:c.p}].slice(-6);
  card.scrollIntoView({block:'start'});
  // 위치가 잡혀 있으면 묻지 않고 바로 GPS로 따라가며 안내한다. 못 잡았으면 미리 보기만 권한다
  if(GPS && gpsAcc<=60 && $('startSel').value==='gps') { navStart(card,false,true); return say(`${intro} ${spokenRoute(R)} ${spokenStep(ROUTE.steps[0],ROUTE,0)}`) }
  return say(`${intro} ${spokenRoute(R)} 위치를 못 잡았어요. 미리 들으려면 미리 보기라고 말하세요.`);
}
/* 모델을 부르지 않고 바로 처리하는 짧은 명령 */
function quickCommand(q) {
  const s = q.replace(/\s/g, '');
  if (/^(다음|다음안내|다음단계)(이야|줘|요)?$/.test(s)) { goStep(stepIdx + 1); return true }
  if (/^(다시|다시말해줘|다시들려줘|뭐라고)/.test(s)) { say(voice.last); return true }
  if (/^(그만|멈춰|조용|안내끝|안내종료|대화끝)/.test(s)) { hush(); navStop(); setConvo(false); toast('안내와 연속 대화를 멈췄어요'); return true }
  if (/살려|위급|응급|쓰러|SOS|에스오에스|긴급호출/i.test(s)) { $('sosBtn').click(); return true }
  if (/여기(가|는)?어디|내위치|지금어디|현재위치|어디(에)?있(어|는지|냐)|위치(알려|확인|가어디)/.test(s)) { whereAmI(); return true }
  return false;
}
/* "여기 어디야": 먼저 GPS로 가장 가까운 건물을 말로 답한다. 위치가 안 잡힐 때만 카메라 확인을 권한다(자동으로 켜지 않는다) */
async function whereAmI() {
  const box = $('v-support').classList.contains('on') ? 'supChat' : 'chat';
  let ll = (NAV.on && POS) || GPS;
  if (!ll && navigator.geolocation) { startGPS(true); for (let i = 0; i < 12 && !GPS; i++) await new Promise(r => setTimeout(r, 400)); ll = GPS }
  let text, cam = false, brief = '';
  if (ll) {
    const near = PLACES.filter(p => p.ll).map(p => ({ p, d: Math.round(dist(p.ll, ll)) })).sort((a, b) => a.d - b.d);
    const [a, b] = near, acc = gpsAcc && !NAV.sim ? ` 위치 오차는 약 ${gpsAcc}m예요.` : '';
    const bp = buildingAt(ll, NAV.sim ? 8 : Math.min(Math.max(gpsAcc, 10), 40));
    if (bp) { text = bp.inside ? `지금 ${bp.place.name} 안에 있는 것으로 보여요.` : `지금 ${bp.place.name} 바로 옆(약 ${Math.max(5, Math.round(bp.d / 5) * 5)}m)이에요.`; if (a.p === bp.place) near.shift() }
    else text = `지금 ${a.p.name}에서 약 ${Math.round(a.d / 5) * 5}m 떨어진 곳이에요.`;
    brief = text + (gpsAcc > 40 && !NAV.sim ? ' 오차가 커요.' : '');
    const nx = bp ? near[0] : b; if (nx && nx.d < 120) text += ` ${bp ? '가까운' : '다음으로 가까운'} 건물은 ${nx.p.name}(약 ${Math.round(nx.d / 5) * 5}m)이에요.`;
    text += acc + (gpsAcc > 40 ? ' 오차가 커서 정확하지 않을 수 있어요. 간판을 찍어 확인할 수도 있어요.' : '');
    cam = gpsAcc > 40; map.me = ll; map.meAcc = NAV.sim ? 0 : gpsAcc; map.focus(ll, .35);
    pipe([{ t: '위치 확인 (GPS)', d: `${ll.map(v => v.toFixed(5)).join(', ')}${gpsAcc ? ' · 오차 ' + gpsAcc + 'm' : ''}`, st: 'done' }, { t: '가까운 건물 찾기', d: near.slice(0, 3).map(x => `${x.p.name} ${x.d}m`).join(', '), st: 'done' }]);
  } else { text = `위치를 잡지 못했어요. 실내이거나 위치 권한이 꺼져 있을 수 있어요. 지금은 ${PL[$('startSel').value]?.name || '신공학관'}을 출발점으로 쓰고 있어요.`; }
  addMsg(box, 'a', `<div>${esc(text)}</div>`);
  HIST = [...HIST, { q: '여기 어디야', a: text }].slice(-6);
  afterReply(say(meters(brief || '위치를 잡지 못했어요.')));
}
function openWhere() { tab('eye'); setCamMode('where'); say('여기 어디야 모드예요. 건물 간판이나 안내판이 보이게 찍어 주세요.').then(() => { if (stream) $('snap').click() }) }
async function assist(q, box) {
  q = (q || '').trim(); if (!q) return;
  const intent=classCommand(q);
  if(intent==='open') { tab('timetable'); return afterReply(say('내 시간표를 열었어요.')) }
  if(intent) return afterReply(classReply(nextClass(),intent==='route',q));
  hush(); if (!manualStart) startGPS(true);
  box ||= $('v-support').classList.contains('on') ? 'supChat' : 'chat';
  addMsg(box, 'u', esc(q));
  if (quickCommand(q)) return afterReply(Promise.resolve());
  const docs = retrieve(q, 3), plan = tripPlan(q);
  const { out, used } = await run({
    input: q, context: [
      ...(plan ? [{ t: '층 이동 방법 계산 (등록된 엘리베이터·실내 연결)', d: plan.text }] : []),
      { t: `규정 검색 (BM25 · 문서 ${KB.length}건 중 상위 ${docs.length}건)`, html: docs.length ? `<ol style="margin:4px 0 0;padding-left:20px">${docs.map(d => `<li>${esc(d.title)} <span class="note">· ${esc(d.kind)} · 점수 ${d.score}</span></li>`).join('')}</ol>` : '관련 문서 없음' },
      { t: '함께 넣은 맥락', d: `최근 대화 ${HIST.length}턴, ${stu()}, 위치 ${whereNow()}, 시간표 ${todayTT().length}개, 건물 ${PLACES.length}곳${FAC.length ? ' + 공공데이터 편의시설' : ''}, 통제 ${blocks().length}곳, 열린 제보 ${openReps().length}건` }],
    system: SYS_ASSIST(), user: assistUser(q, docs, plan), demo: () => demoAssist(q, docs, plan)
  });
  if (out.intent === 'where') return whereAmI();
  const p = PL[out.destination], sup = out.intent === 'support';
  HIST = [...HIST, { q, a: String(out.reply || '').slice(0, 240), dest: p?.id || HIST[HIST.length - 1]?.dest }].slice(-6);
  let h = `<div>${esc(out.reply)}</div>`;
  const nav = out.intent === 'navigate' && p;
  if (nav && box !== 'chat') { tab('assist'); box = 'chat'; addMsg(box, 'u', esc(q)) }
  if (nav) h += `<div class="go"><b>${esc(p.name)}까지 길 안내</b>${(out.warnings || []).length ? `<ul>${out.warnings.map(w => `<li class="warn">${esc(w)}</li>`).join('')}</ul>` : ''}<div class="go-route"></div></div>`;
  if (sup) {
    const steps = (out.steps || []).filter(Boolean), cites = docs.filter(d => (out.cite || []).includes(d.id));
    h += `${steps.length ? `<ol style="margin:8px 0 0;padding-left:20px">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${out.apply ? `<div class="row" style="margin-top:12px"><button class="btn y sm" data-apply-type="${esc(out.apply)}">${esc(out.apply)} 신청서 만들기</button></div>` : ''}<details class="src" open><summary>근거 문서 ${(cites.length ? cites : docs).length}건</summary><ol>${(cites.length ? cites : docs).map(d => `<li><b>${esc(d.title)}</b> · ${esc(d.src)}</li>`).join('')}</ol></details>`;
  }
  if (out.intent === 'match') h += `<div class="row" style="margin-top:8px"><button class="btn y sm" data-jump="match">도움 요청 쓰기</button></div>`;
  if (out.intent === 'together') h += `<div class="row" style="margin-top:8px"><button class="btn y sm" data-jump="together">함께하기 열기</button></div>`;
  if (used === 'demo') h += `<div class="meta">AI 연결이 끊겨 기본 응답으로 답했어요</div>`;
  const card = addMsg(box, 'a', h);
  let done;
  if (nav) {
    /* 가고 싶은 곳을 말하면 묻지 않고 바로 GPS로 따라가며 안내한다. 말은 지금 막힌 곳(고장·공사 등, 있을 때만), 거리·시간, 첫 행동만 */
    const fact = prof().mode === 'wheel' ? accessFor(p.id).filter(a => a.sev >= 2).map(a => a.text).join(' ') : '';
    const lead = [plan ? out.reply : (out.warnings || []).find(w => /고장|공사|통제|막혀|막힌|폐쇄|우회|점검|침수|결빙/.test(w)), fact && !String(out.reply).includes('엘리베이터') ? fact : ''].filter(Boolean).map(t => String(t).trim().replace(/[.。]*$/, '.')).join(' ');
    const trip = parseTrip(q, PLACES), fromId = !/지금|현재|내\s*위치|여기/.test(q) && trip?.from?.id && trip.from.id !== p.id && PL[trip.from.id] ? trip.from.id : null;
    PENDING = null;
    const { R, live, text } = await guideTo(p, card, lead, fromId);
    if (R && !R.fail) pipe([...lastPipe, { t: '통제 지점 반영', d: blocks().map(b => b.label).join(', ') || '없음', st: 'done' }, { t: '실제 지도로 경로 계산', d: routeSummary(R), st: 'done' }, { t: '안내 시작', d: live ? `GPS로 따라가기 (오차 약 ${gpsAcc}m)` : '위치를 못 잡아 고른 출발점에서 시작', st: 'done' }]);
    done = say(text);
  } else {
    if (out.intent === 'info' && p) { map.dest = p; map.focus(p.ll) }
    done = say(meters(out.reply) + (sup && out.apply ? ' 신청서 만들까요?' : ''));
    PENDING = sup && out.apply ? { kind: 'apply', type: out.apply } : null;
  }
  if (out.intent === 'report') { tab('report'); $('repText').value = q; if (p) $('repPlace').value = p.id }
  if (out.intent === 'sos') $('sosBtn').click();
  afterReply(done);
}
/* 직전 답에 이어지는 한마디: "시작", "신청서 만들어 줘" */
let PENDING = null;
function followUp(q) {
  const s = q.replace(/\s/g, ''); if (!PENDING) return false;
  if (PENDING.kind === 'nav' && PENDING.card.dataset.classRoom && /^(미리보기|미리걸어|시작|안내시작|출발|가자|응|네|그래)/.test(s)) {
    navStart(PENDING.card, s.startsWith('미리'));
    return true;
  }
  if (PENDING.kind === 'nav' && /^(시작|안내시작|출발|가자|응|네|그래)/.test(s)) { const c = PENDING.card; PENDING = null; navStart(c, !navigator.geolocation || location.hostname === 'localhost'); return true }
  if (PENDING.kind === 'apply' && /신청서|만들어|응|네|그래/.test(s)) { const t = PENDING.type; PENDING = null; tab('support'); applyForm(t); say(`${t} 신청서 양식을 열었어요. 과목과 필요한 내용을 적으면 초안을 써 드려요.`); return true }
  return false;
}
const askSupport = q => assist(q, 'supChat');
function goStep(i, quiet) { if (!ROUTE || ROUTE.fail) return; stepIdx = Math.max(0, Math.min(ROUTE.steps.length - 1, i)); routeCard?.querySelectorAll('.route li').forEach(li => { const on = +li.dataset.i === stepIdx; li.classList.toggle('cur', on); if (on) li.scrollIntoView({ block: 'nearest' }) }); const s = ROUTE.steps[stepIdx]; map.stepAt = s.at; map.draw(); if (!quiet) say(stepIdx > 0 ? nowStep(s) : spokenStep(s, ROUTE, stepIdx)) }

/* ---------- 실시간 위치 따라가기 ----------
   GPS(또는 미리 걸어 보기) 위치가 들어올 때마다: 다음 안내 지점 10m 안이면 자동으로 다음 단계,
   경로에서 30m 넘게 두 번 연속 벗어나면 현재 위치에서 다시 계산, 도착지 12m 안이면 도착 처리 */
const NAV = { on: false, sim: null, off: 0, pts: null, seg: 0, t: 0 };
let POS = null;
const navStat = t => { const el = routeCard?.querySelector('.navstat'); if (el) el.textContent = t };
function navStart(card, sim, quiet) {
  if (!ROUTE || ROUTE.fail) return;
  if(card?.dataset.classRoom && !sim && !vOn()) {
    startGPS(true);
    if(!GPS || gpsAcc>60) {
      const note='현재 위치를 확인하지 못했어요. 위치 권한을 확인하거나 미리 보기를 이용해 주세요.';
      navStat(note); say(note); return;
    }
    $('startSel').value='gps';
    manualStart=false;
    const live=route(ROUTE.dest,ROUTE.mode);
    if(!live || live.fail) { say('현재 위치에서 경로를 찾지 못했어요.'); return }
    showRoute(live,card);
  }
  PENDING=null;
  navStop(); routeCard = card; NAV.on = true; NAV.off = 0; NAV.talk = null; NAV.owe = null; NAV.accWarned = false; keepAwake(!sim); map.meLabel = '현재 위치'; POS = ROUTE.start; map.me = POS;
  if (sim) { simReset(); NAV.sim = setInterval(simTick, 500); navStat('미리 걸어 보는 중: 경로를 따라 위치가 움직여요') }
  else { $('startSel').value = 'gps'; startGPS(quiet); navStat('GPS로 위치를 따라가는 중이에요. 화면을 켜 두세요') }
  goStep(0, quiet);
}
function navStop() { if (!NAV.on) return; NAV.on = false; keepAwake(false); clearInterval(NAV.sim); NAV.sim = null; map.meLabel = '출발'; navStat('안내를 끝냈어요'); POS = null; map.me = startLL(); map.draw() }
function simReset() { NAV.pts = routePoints(ROUTE); NAV.seg = 0; NAV.t = 0 }
function simTick() {
  if (!NAV.on || !NAV.pts) return; let move = 7;
  while (move > 0 && NAV.seg < NAV.pts.length - 1) { const a = NAV.pts[NAV.seg], b = NAV.pts[NAV.seg + 1], L = dist(a, b) || .01, left = L * (1 - NAV.t); if (move >= left) { move -= left; NAV.seg++; NAV.t = 0 } else { NAV.t += move / L; move = 0 } }
  const a = NAV.pts[NAV.seg], b = NAV.pts[Math.min(NAV.seg + 1, NAV.pts.length - 1)];
  onPos([a[0] + (b[0] - a[0]) * NAV.t, a[1] + (b[1] - a[1]) * NAV.t]);
}
/* 걷는 동안 GPS로 계속 말해 준다(사용자가 "그만"이라고 하거나 새 목적지를 말할 때까지):
   다음 꺾는 곳·계단·차도 30m 앞에서 미리, 꺾는 곳에서 바로(goStep), 긴 직진은 60m마다 남은 거리, 도착 25m 앞에서 한 번.
   사용자가 말하는 중이거나 다른 답을 읽는 중이면 미루고 다음 위치에서 다시 본다 */
const round5 = d => Math.max(5, Math.round(d / 5) * 5);
function turnOf(s) {
  const t = String(s?.t || ''); let m;
  if ((m = t.match(/^(오른쪽|왼쪽) (\d+)시 방향으로/))) return `${m[1]} ${m[2]}시 방향으로 꺾으세요`;
  if ((m = t.match(/^(살짝 )?(오른쪽|왼쪽)으로/))) return `${m[1] || ''}${m[2]}으로 꺾으세요`;
  return /^뒤로 돌아/.test(t) ? '뒤로 돌아서 가세요' : '';
}
const KIND_AHEAD = { steps: '계단이에요', road: '차도 구간이에요', link: '건물 안 지름길이에요' };
function aheadText(s, d) {
  const turn = turnOf(s), kind = KIND_AHEAD[s.k] || '';
  if (turn) return `${round5(d)}미터 앞에서 ${turn}.${kind ? ' 그다음 ' + kind + '.' : ''}`;
  return kind ? `${round5(d)}미터 앞부터 ${kind}.` : '';
}
/* 꺾는 곳에 왔을 때: "지금 오른쪽 3시 방향으로 꺾으세요. 그다음 15미터." */
function nowStep(s) {
  const turn = turnOf(s), rest = meters(String(s.t).replace(/^(오른쪽|왼쪽) \d+시 방향으로 |^(살짝 )?(오른쪽|왼쪽)으로 |^뒤로 돌아 |^직진 /, ''));
  if (s.k === 'link' || s.k === 'end') return meters(s.t);
  return turn ? `지금 ${turn}. 그다음 ${rest}.` : `직진, ${rest}.`;
}
function navTalk(ll, left) {
  if (!NAV.on || !ROUTE || ROUTE.fail) return;
  const busy = listening || window.speechSynthesis?.speaking || screenVoice.busy;
  if (NAV.owe != null && !busy) { const i = NAV.owe; NAV.owe = null; if (i === stepIdx) return say(nowStep(ROUTE.steps[i])) }
  if (!NAV.sim && gpsAcc > 40 && !NAV.accWarned && !busy) { NAV.accWarned = true; return say('위치 오차가 커서 안내가 늦을 수 있어요.') }
  const i = stepIdx + 1, next = ROUTE.steps[i]; if (!next) return;
  const d = dist(ll, next.at);
  if (NAV.talk?.R !== ROUTE || NAV.talk.i !== i) NAV.talk = { R: ROUTE, i, start: d, keep: d, pre: false, end: false };
  const T = NAV.talk;
  if (busy) return;
  if (next.k === 'end') { if (left <= 25 && left >= 12 && !T.end) { T.end = true; return say(`${ROUTE.dest.name} 출입구까지 ${round5(left)}미터 남았어요.`) } }
  else if (!T.pre && d <= 30 && d > 12 && T.start >= 40) { const t = aheadText(next, d); T.pre = true; if (t) return say(t) }
  if (d > 60 && T.keep - d >= 60) { T.keep = d; say(`계속 직진하세요. 다음 안내까지 ${Math.round(d / 10) * 10}미터.`) }
}
/* 안내 중에는 화면이 꺼지지 않게 한다(꺼지면 GPS와 음성이 멈춘다). 다른 앱에 다녀오면 다시 켠다 */
async function keepAwake(on) {
  try {
    if (on && !NAV.lock && navigator.wakeLock && document.visibilityState === 'visible') { NAV.lock = await navigator.wakeLock.request('screen'); NAV.lock.addEventListener('release', () => { NAV.lock = null }) }
    else if (!on && NAV.lock) { const l = NAV.lock; NAV.lock = null; await l.release() }
  } catch (e) { }
}
document.addEventListener('visibilitychange', () => { if (NAV.on && !NAV.sim && document.visibilityState === 'visible') keepAwake(true) });
function onPos(ll) {
  if (screenVoice.active && NAV.on) {
    if (!usableFix(ll, gpsAcc, gpsAt)) return;
    if (NAV.accWarned) { NAV.accWarned = false; POS = ll; return reroute('위치를 다시 찾았어요.') }
  }
  POS = ll; map.me = ll; map.meAcc = NAV.sim ? 0 : gpsAcc;
  if (!NAV.on || !ROUTE || ROUTE.fail) return map.draw();
  const left = Math.round(dist(ll, ROUTE.end));
  if (left < 12 && (!screenVoice.active || gpsAcc <= 12)) { goStep(ROUTE.steps.length - 1, true); const name = ROUTE.dest.name; navStop(); say(`${name}에 도착했어요.${routeCard?.dataset.classRoom?' 수업 장소는 '+routeCard.dataset.classRoom+'입니다.':''}`); return }
  if (offRoute(ROUTE, ll) > 30) { if (++NAV.off >= 2) { NAV.off = 0; return reroute('길을 벗어나 다시 찾았어요.') } } else NAV.off = 0;
  /* 꺾는 곳 10m 안이면 다음 단계. 사용자가 말하는 중이면 단계만 넘기고 말은 끝난 뒤에 한다 */
  for (let i = ROUTE.steps.length - 2; i > stepIdx; i--) if (dist(ll, ROUTE.steps[i].at) < 10) { goStep(i, listening); NAV.owe = listening ? i : null; break }
  navTalk(ll, left);
  navStat(`${NAV.sim ? '미리 걸어 보기' : 'GPS'} 추적 중 · 도착까지 직선 ${left}m`); map.draw();
}
function reroute(msg) {
  if (!ROUTE || ROUTE.fail) return; const was = NAV.on, sim = !!NAV.sim, card = routeCard;
  if (was && vOn() && !usableFix(GPS,gpsAcc,gpsAt)) return;
  const R = route(ROUTE.dest, ROUTE.mode);
  if (was && vOn() && R?.steps && dist(POS, R.steps[0].at) > 30) {
    clearVoiceRoute();
    return say('현재 위치에서 보행로 연결을 확인하기 어려워 안내를 중단했어요.');
  }
  if (screenVoice.active && routeWarning(R)) { clearVoiceRoute(); say(routeWarning(R)); return }
  showRoute(R, card);
  if (was && R && !R.fail) { if (sim) simReset(); goStep(0, true) }
  say(was && R && !R.fail ? `${msg} ${spokenStep(R.steps[0], R, 0)}` : `${msg} ${spokenRoute(R)}`); toast(msg);
}
/* 제보나 학교 통제가 바뀌면 지금 경로를 다시 확인하고, 달라졌으면 바꿔서 알려 준다 */
function recheckRoute() {
  map.blocks = blocks();
  if (!ROUTE || ROUTE.fail) return map.draw();
  /* 걷는 중이면 출발점이 달라져 있으니, 새 경로가 기존 경로의 남은 부분과 같은지로 판단한다 */
  const R = route(ROUTE.dest, ROUTE.mode), same = R && !R.fail && R.path.slice(1).every(id => ROUTE.path.includes(id));
  if (vOn() && routeWarning(R)) { clearVoiceRoute(); say(routeWarning(R)); return }
  if (R && !same) reroute(R.avoided?.length ? `통제 정보가 바뀌어 경로를 바꿨어요.` : '통제가 풀려 더 짧은 길로 바꿨어요.'); else map.draw();
}
$('chat').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const card = b.closest('.msg');
  if (b.dataset.mode && ROUTE) { navStop(); const R = route(ROUTE.dest, b.dataset.mode); showRoute(R, card); say(routeSummary(R)) }
  if (b.dataset.go === 'start') navStart(card, false);
  if (b.dataset.go === 'sim') navStart(card, true);
  if (b.dataset.go === 'stop') { navStop(); hush() }
  if (b.dataset.go === 'next') { routeCard = card; goStep(stepIdx + 1) }
  if (b.dataset.go === '3d') open3D(ROUTE?.dest?.id, 'eye');
  if (b.dataset.go === 'match') { openHelpForm(); $('mPlace').value = ROUTE?.dest?.id || 'lib'; $('mCat').value = '수업 이동' }
  if (b.dataset.applyType) { tab('support'); applyForm(b.dataset.applyType) }
  if (b.dataset.jump === 'timetable') tab('timetable');
  if (b.dataset.jump === 'match') openHelpForm();
  if (b.dataset.jump === 'together') tab('together');
});
['다음 강의실까지 경로 안내해 줘', '공강에 할 봉사활동 찾아줘', '명진관 가는 길', '여기 어디야', '신공학관 5층 엘리베이터', '시험시간 연장 신청'].forEach(c => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = c; b.onclick = () => ask(c); $('chips').append(b) });
function ask(q,box) {
  if (screenVoice.active) return voiceCommand(q, () => screenVoice.active);
  const jobFilters = jobCommand(q || '');
  const filters = jobFilters || volunteerCommand(q || '');
  if (filters && !VP) {
    hush();
    const view = jobFilters ? 'jobs' : 'volunteer';
    return afterReply(tab(view, filters).then(text => {
      if ($('v-' + view).classList.contains('on')) return say(text);
    }));
  }

  if (classCommand(q) || !followUp(q)) return assist(q,box);
  addMsg(box || ($('v-support').classList.contains('on') ? 'supChat' : 'chat'), 'u', esc(q));
  if (convo && !NAV.on) afterReply(quiet());
}
$('askForm').onsubmit = e => { e.preventDefault(); ask($('askIn').value, 'chat'); $('askIn').value = '' };
/* 홈의 입력창: 길 찾기 화면으로 넘어가 같은 대화에 이어서 묻는다 */
$('homeAsk').onsubmit = e => { e.preventDefault(); const q = $('homeIn').value.trim(); if (!q) return; $('homeIn').value = ''; tab('assist'); ask(q, 'chat') };

/* 음성 입력: 어느 화면에서나 스페이스 바 또는 마이크 버튼. 연속 대화를 켜면 답을 다 읽은 뒤 다시 듣는다 */
let rec = null, listening = false, heardTxt = '', convo = store.get('convo', false);
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function setMic(on) { $('micLab').textContent = on ? '듣고 있어요. 다시 누르면 보내요' : '눌러서 말하기'; listening = on; for (const id of ['micBtn', 'asstFab']) { $(id).classList.toggle('live', on); $(id).setAttribute('aria-label', on ? '말하기 멈추기' : '베프에게 말하기') } }
function setConvo(v) { convo = v; store.set('convo', v); $('convoBtn').setAttribute('aria-pressed', v); $('convoBtn').textContent = v ? '연속 대화 켬' : '연속 대화 끔'; if (!v && listening) micStop() }
const heard = t => { $('heard').textContent = t; if (!$('v-assist').classList.contains('on') && t) toast(t) };
function micStart() {
  if (listening) return; heardTxt = '';
  if (!SR) { heard('이 브라우저는 음성 인식을 지원하지 않아요. 입력창을 써 주세요.'); if (vOn()) say('이 브라우저는 음성 인식을 지원하지 않아요. 크롬에서 열어 주세요.'); return }
  /* 브라우저에 따라 끝났다는 신호(onend)가 오지 않거나 stop이 듣지 않는 경우가 있어, 끝내는 일을 직접 한다:
     말이 확정되면 바로, 말이 1.6초 멈추면, 아무 말이 없으면 5초 뒤, 아무리 길어도 10초 뒤에 끝낸다 */
  const r = rec = new SR(); r.lang = 'ko-KR'; r.interimResults = true;
  let ended = false, quietT = null;
  const finish = () => {
    if (ended) return; ended = true; clearTimeout(quietT); clearTimeout(maxT); r.onresult = r.onend = r.onerror = r.onsoundstart = r.onspeechstart = r.onspeechend = r.onsoundend = null; hearing(false); try { r.abort() } catch (e) { }
    setMic(false); if (vOn()) beep(520);
    if (heardTxt) { heard('들은 말: ' + heardTxt); ask(heardTxt) } else if (convo) heard('말이 없어서 듣기를 멈췄어요. 다시 누르면 들어요');
  };
  const arm = ms => { clearTimeout(quietT); if (!micHold) quietT = setTimeout(finish, ms) };   /* 누르고 있는 동안에는 조용해도 끝내지 않는다 */
  const maxT = setTimeout(finish, micHold ? 20000 : 10000);
  r.onresult = e => { let f = '', p = ''; for (const x of e.results) (x.isFinal ? f += x[0].transcript : p += x[0].transcript); heardTxt = (f + p).trim(); $('heard').textContent = heardTxt; hearing(true); arm(f && !p ? 900 : 1600) };   /* 사파리는 말하는 도중에도 확정 표시를 보내는 경우가 있어, 확정돼도 잠깐 더 기다린다 */
  /* 소리가 잡히는 동안에는 음성 모드 화면이 빠르게 깜빡인다(말소리 시작·끝 신호와 인식 결과가 올 때) */
  let hearT = null; const hearing = on => { clearTimeout(hearT); $('vmode').classList.toggle('hear', on); if (on) hearT = setTimeout(() => $('vmode').classList.remove('hear'), 1200) };
  r.onsoundstart = r.onspeechstart = () => hearing(true); r.onspeechend = r.onsoundend = () => hearing(false);
  r.onend = finish;
  r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') { heard('마이크를 쓸 수 없어요 (' + e.error + ')'); if (vOn()) say(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? '마이크 권한이 꺼져 있어요. 브라우저에서 마이크를 허용해 주세요.' : '마이크를 쓸 수 없어요.') } finish() };
  micStop = finish;
  micQuiet = () => arm(heardTxt ? 1600 : 5000);
  /* 손을 떼면: 인식기에 그만 듣고 지금까지 들은 말을 확정하라고 한 뒤 바로 처리한다(확정이 안 와도 0.6초 뒤에는 처리) */
  micRelease = () => { clearTimeout(quietT); try { r.stop() } catch (e) { } quietT = setTimeout(finish, 600) };
  try { if (vOn()) beep(880); r.start(); setMic(true); heard('듣고 있어요'); arm(5000) } catch (e) { ended = true; clearTimeout(maxT) }
}
let micStop = () => { }, micQuiet = () => { }, micRelease = () => { }, micHold = false;
function micToggle() { if (listening) return micStop(); hush(); if (!manualStart) startGPS(true); micStart() }
function afterReply(done) { if (convo && vOn()) done.then(() => { if (convo && vOn() && !listening && !document.querySelector('dialog[open]')) micStart() }) }
$('micBtn').onclick = micToggle; $('asstFab').onclick = micToggle;
$('convoBtn').onclick = () => { setConvo(!convo); say(convo ? '연속 대화를 켰어요. 제 말이 끝나면 바로 다시 들어요. 끝내려면 그만이라고 말하세요.' : '연속 대화를 껐어요.').then(() => convo && micStart()) };
setConvo(convo);

/* ================= 음성만으로 쓰기 (시각장애 프로필) =================
   시각장애 계정은 로그인 직후, 비회원은 #voice 주소로 들어온다. 마이크를 누르면 듣고 답을 읽는다.
   도움 요청, 행사 듣고 신청, 내 요청 확인, 완료 확인, 취소, 제보, 편의지원 신청을 말로 하고, 바꾸는 일은 "네"라고 답해야 실행한다. */
const vOn = () => screenVoice.active;
let VP = null;               // 말로 기다리는 것: confirm(실행 확인) | slot(빠진 내용 묻기) | events(행사 번호 고르기)
const V_YES = /^(네|예|응|그래|맞아|좋아|올려|해줘|보내|제출|확인|맞습니다|네맞아요|네해주세요)$/, V_NO = /^(아니|아뇨|취소|안해|하지마|됐어|말고)/;
const KNUM = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12 };
const SUP_KEYS = [[/시험/, '시험시간 연장'], [/강의\s*자료|자료.*(미리|사전)/, '강의자료 사전 제공'], [/기기|대여|확대기/, '학습보조기기 대여'], [/속기|수어|통역/, '속기·수어통역 지원'], [/이동\s*지원|강의실\s*(변경|바꿔)/, '이동 지원']];
function placeIn(q) {
  const al = Object.keys(ALIAS).sort((a, b) => b.length - a.length).find(k => q.includes(k));
  const p = PLACES.slice().sort((a, b) => b.name.length - a.name.length).find(p => q.includes(p.name) || (p.name.length > 2 && q.includes(p.name.replace(/관$/, ''))));
  return p?.id || (al && ALIAS[al]) || null;
}
function parseWhen(q, base = new Date()) {
  if (/^지금(바로)?$/.test(compact(q))) return +base;
  const tm = q.match(/(오전|오후|아침|저녁|밤|낮)?\s*(\d{1,2}|열한|열두|다섯|여섯|일곱|여덟|아홉|한|두|세|네|열)\s*시\s*(반|(\d{1,2})\s*분)?/); if (!tm) return null;
  const d = new Date(base); let h = isNaN(+tm[2]) ? KNUM[tm[2]] : +tm[2]; if (!(h >= 0 && h <= 24)) return null;
  if (tm[1] && /오후|저녁|밤|낮/.test(tm[1]) && h < 12) h += 12; else if (!tm[1] && h >= 1 && h <= 7) h += 12;   // 말로 "두 시"라고 하면 보통 낮이다
  const md = q.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/), wd = q.match(/(다음\s*주\s*)?([일월화수목금토])요일/);
  let day = /모레/.test(q) ? 2 : /내일/.test(q) ? 1 : /오늘|이따|지금/.test(q) ? 0 : null;
  if (wd) day = ('일월화수목금토'.indexOf(wd[2]) - d.getDay() + 7) % 7 + (wd[1] ? 7 : 0);
  if (md) d.setMonth(+md[1] - 1, +md[2]); else d.setDate(d.getDate() + (day || 0));
  d.setHours(h, tm[3] === '반' ? 30 : +tm[4] || 0, 0, 0);
  if (day == null && !md && d < base) d.setDate(d.getDate() + 1);
  if (md && d < base) d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}
const spokenWhen = t => { const d = new Date(t), h = d.getHours(), m = d.getMinutes(); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DAYS[d.getDay()]}요일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}` };
const vSay = text => screenVoice.active ? say(text) : Promise.resolve();
/* 읽기와 제보 분류가 끝날 때까지 기다린다(그 뒤에 다시 듣기 시작) */
const quiet = () => new Promise(res => { let n = 0; const t = setInterval(() => { if (++n > 90 || (n > 2 && !speechSynthesis.speaking && !$('repGo').disabled)) { clearInterval(t); res() } }, 300) });
const vConfirm = (text, run) => { VP = { kind: 'confirm', run }; return vSay(text + ' 네 또는 아니오로 답해 주세요.') };
const vAsk = (slot, d, text) => { VP = { kind: 'slot', slot, d, tries: (VP?.slot === slot ? VP.tries : 0) + 1 }; return vSay(text) };

/* 도움 요청: 말에서 언제·어디·무엇을 뽑고, 빠진 것은 되묻는다 */
const V_CAT = q => /축제|공연|행사|특강|전시/.test(q) ? '행사 동행' : /읽어|낭독/.test(q) ? '자료 읽기' : /필기|대필|받아\s*적/.test(q) ? '대필·필기' : /시험/.test(q) ? '시험 응시 동행' : /도서관|책/.test(q) ? '도서관 이용' : /식당|밥|점심|저녁\s*먹|학식/.test(q) ? '식당 이용' : /수업|강의|이동/.test(q) ? '수업 이동' : '기타';
async function vHelp(q,current) {
  const rule = { cat: V_CAT(q), place: placeIn(q), when: parseWhen(q), title: q.replace(/(해\s*줘|구해\s*줘|찾아\s*줘|올려\s*줘|요청해\s*줘)[.!?\s]*$/, '').trim().slice(0, 40) };
  const now = new Date();
  const { out } = await run({
    input: q, context: [{ t: '말에서 요청 내용 뽑기', d: '언제, 어디서, 어떤 도움인지 뽑아 요청서를 채워요' }],
    system: `너는 시각장애 학생이 말로 한 도움 요청을 요청서로 바꾼다. 말하지 않은 것은 지어내지 않고 null로 둔다. 반드시 JSON 하나만 출력한다. {"title":"요청 제목(20자 이내, 명사형)","cat":"${CATS_M.join('|')}","place":"건물 id 또는 null","when":"YYYY-MM-DDTHH:mm 또는 null","dur":분(숫자)}`,
    user: `지금: ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${DAYS[now.getDay()]}요일 ${now.toTimeString().slice(0, 5)}\n건물 id: ${PLACES.map(p => `${p.id}=${p.name}`).join(', ')}\n말: ${q}`,
    demo: () => ({ title: rule.title, cat: rule.cat, place: rule.place, when: null, dur: 60 })
  });
  if (!current()) return;
  const aiWhen = out.when ? new Date(out.when).getTime() : NaN;
  const d = { cat: CATS_M.includes(out.cat) ? out.cat : rule.cat, title: String(out.title || rule.title).slice(0, 40), place: PL[out.place] ? out.place : rule.place, when: rule.when || (aiWhen > Date.now() ? aiWhen : null), dur: Math.min(240, Math.max(30, +out.dur || 60)) };
  return vHelpNext(d);
}
function vHelpNext(d) {
  if (!d.when) return vAsk('when', d, '언제 도움이 필요한가요? 예를 들어 내일 오후 두 시라고 말해 주세요.');
  if (!d.place) return vAsk('place', d, '어느 건물에서 만날까요?');
  return vConfirm(`${spokenWhen(d.when)}, ${PLACE_NAME[d.place]}, ${d.title}. 이 내용으로 도움 요청을 올릴까요?`, () => {
    matches.unshift({ id: uid('m'), by: user.name, byType: user.type, cat: d.cat, title: d.title, place: d.place, when: d.when, dur: d.dur, needs: user.needs?.length ? user.needs : ['시각 안내'], note: '음성으로 올린 요청', status: 'open', created: Date.now(), log: [] });
    DB.save('matches', matches, 'new'); renderMatch(); renderHome();
    return '도움 요청을 올렸어요. 도와줄 학생이 수락하면 알려 드릴게요.';
  });
}
/* 행사 듣고 번호로 고르기 */
function vEvents() {
  const list = meetups.filter(e => e.when > Date.now()).sort((a, b) => a.when - b.when).slice(0, 3);
  if (!list.length) return vSay('지금 등록된 행사가 없어요.');
  VP = { kind: 'events', list };
  return vSay(`다가오는 행사 ${list.length}개를 알려 드릴게요. ` + list.map((e, i) => `${i + 1}번. ${e.sample?'예시 행사, ':''}${e.title}. ${spokenWhen(e.when)}, ${PLACE_NAME[e.place]} ${e.floor || ''}. ${accOfPlace(e.place) === 'none' && upperFloor(e.floor) ? '엘리베이터가 없는 건물의 위층이라 이동에 도움이 필요해요.' : isBF(e) ? '배리어프리 행사예요.' : ''}${(e.prep || []).length ? ` 준비된 지원은 ${e.prep.join(', ')}.` : ''}`).join(' ') + ' 같이 갈 사람이 필요하면 번호를 말해 주세요.');
}
function vEventPick(e) {
  if(e.sample) return vSay('체험용 행사라 실제 동행 요청은 받지 않아요.');
  if (matches.some(m => m.eventId === e.id && m.by === user.name)) return vSay(`${e.title}은 이미 동행을 요청했어요.`);
  return vConfirm(`${e.title}, ${spokenWhen(e.when)}. 같이 갈 학생을 요청할까요?`, () => {
    matches.unshift({ id: uid('m'), by: user.name, byType: user.type, cat: '행사 동행', eventId: e.id, title: `${e.title} 같이 가기`, place: e.place, when: e.when, dur: 120, needs: user.needs?.length ? user.needs : ['시각 안내'], note: '음성으로 올린 요청', status: 'open', created: Date.now(), log: [] });
    const ev = meetups.find(x => x.id === e.id); if (ev && !ev.members.includes(user.name)) ev.members.push(user.name);
    DB.save('matches', matches, 'new'); DB.save('meetups', meetups); renderTogether(); renderMatch(); renderHome();
    return '동행 요청을 보냈어요. 수락하면 알려 드릴게요.';
  });
}
/* 내 요청 상태 읽기, 완료 확인, 취소 */
const vHelperName = m => helpers.find(h => h.id === m.helper)?.name || '도와주는 학생';
const vStatus = m => ({ open: '도와줄 학생을 기다리고 있어요', matched: `${vHelperName(m)}님이 수락했어요`, schedule: `${vHelperName(m)}님과 일정이 확정됐어요`, progress: `${vHelperName(m)}님과 활동 중이에요`, ended: '활동이 끝났어요. 완료 확인이라고 말하면 확인해 드려요', done: m.approved ? '센터 승인까지 끝났어요' : '확인을 마쳤고 센터 승인을 기다려요' }[m.status] || '');
const vMine = () => matches.filter(m => !m.sample && m.by === user.name).sort((a, b) => b.created - a.created);
function vMyStatus() {
  const mine = vMine().filter(m => !m.approved).slice(0, 3), sup = supports.filter(s => !s.sample && s.student === user.name).slice(0, 2);
  if (!mine.length && !sup.length) return vSay('올린 요청이 없어요. 도움이 필요하면, 내일 두 시에 도서관 같이 갈 사람 구해 줘, 처럼 말해 주세요.');
  return vSay([...mine.map(m => `${m.title}, ${spokenWhen(m.when)}. ${vStatus(m)}.`), ...sup.map(s => `편의지원 ${s.type} 신청은 ${s.status} 상태예요.`)].join(' '));
}
function vDone() {
  const m = vMine().find(m => m.status === 'ended'); if (!m) return vSay('확인할 활동이 없어요.');
  return vConfirm(`${m.title}, ${vHelperName(m)}님과 한 활동을 완료로 확인할까요?`, () => { const x = matches.find(x => x.id === m.id); if (!x || x.status !== 'ended') return '확인할 수 없는 상태예요.'; advance(x, 'done'); renderMatch(); renderHome(); return '확인했어요. 센터에 승인을 요청했어요.' });
}
function vCancel() {
  const m = vMine().find(m => m.status === 'open'); if (!m) return vSay('취소할 수 있는 요청이 없어요.');
  return vConfirm(`${m.title}, ${spokenWhen(m.when)} 요청을 취소할까요?`, () => { matches = matches.filter(x => x.id !== m.id); DB.save('matches', matches); renderMatch(); renderHome(); return '요청을 취소했어요.' });
}
/* 배리어 제보: 말한 내용 그대로 제보 화면에 넣고 AI 분류에 넘긴다 */
function vReport(d) {
  if (!d.place) { const b = GPS && buildingAt(GPS, 15); d.place = b?.id && PL[b.id] ? b.id : null }
  if (!d.place) return vAsk('rplace', d, '어느 건물인가요?');
  return vConfirm(`${PLACE_NAME[d.place]}. ${d.text}. 이 내용으로 제보할까요?`, current => submitReport(d.text, d.place, null, current));
}
/* 편의지원 신청: 종류, 과목, 필요한 내용을 차례로 묻고 초안을 만들어 센터에 낸다 */
function vSupNext(d) {
  if (!d.type) return vAsk('stype', d, `어떤 지원이 필요한가요? ${SUP_KEYS.map(k => k[1]).join(', ')} 가운데 말해 주세요.`);
  if (!d.course) return vAsk('course', d, '어느 과목인가요?');
  if (!d.detail) return vAsk('detail', d, '필요한 내용을 한 문장으로 말해 주세요.');
  return vConfirm(`${d.course} 과목, ${d.type}. ${d.detail}. 이 내용으로 센터에 신청할까요?`, async current => {
    const docs = retrieve(d.type, 2);
    const { out } = await run({
      input: `${d.type} 신청 · ${d.course}`, context: [{ t: '절차 문서 검색', d: docs.map(x => x.title).join(' / ') }, { t: '학생 맥락', d: stu() }], system: SYS_DRAFT,
      user: `${stu()}\n신청 종류: ${d.type}\n과목: ${d.course}\n담당 교수: (미입력)\n학생이 쓴 내용: ${d.detail}\n\n[검색된 문서]\n${docsCtx(docs)}`,
      demo: () => ({ form: `[편의지원 신청서]\n신청인: ${user.name}\n과목: ${d.course}\n신청 편의: ${d.type}\n필요 사유: ${d.detail}\n요청 기간: 이번 학기`, email_subject: `[장애학생 편의지원 협조 요청] ${d.course} · ${d.type}`, email_body: `교수님께,\n\n${d.course} 수업을 듣는 ${user.name}입니다. 장애학생지원센터를 통해 ${d.type}을(를) 요청드립니다.\n${d.detail}\n이 요청은 센터 담당자의 확인을 거쳐 발송됩니다. 감사합니다.\n\n${user.name} 드림` })
    });
    if (!current()) return;
    supports.unshift({ id: uid('s'), student: user.name, email: user.email, type: d.type, course: d.course, prof: '', detail: d.detail, status: '접수', t: Date.now(), draft: { form: String(out.form || ''), subject: String(out.email_subject || ''), body: String(out.email_body || '') } });
    DB.save('supports', supports, 'new'); renderSup();
    return '신청서와 교수님께 보낼 메일 초안을 만들어 센터에 냈어요. 센터가 확인하면 진행 상황을 알려 드릴게요.';
  });
}
const V_HELP = '길 안내는 중앙도서관 가는 길, 처럼 말하세요. 도움 요청, 행사, 내 요청 확인, 완료 확인, 제보, 편의지원 신청도 말로 돼요. 위급하면 살려 줘.';

/* 말 한마디를 받아 위 기능 가운데 하나로 보낸다. 해당하는 게 없으면 false(기존 비서가 길 안내·질문을 맡는다) */
function vAct(q,current) {
  q = (q || '').trim(); if (!vOn() || !q) return false;
  const s = q.replace(/[\s.!?,]/g, ''), go = p => Promise.resolve(p());
  if (VP) {
    const p = VP;
    if (V_NO.test(s)) { VP = null; return go(() => vSay('취소했어요.')) }
    if (p.kind === 'confirm' && V_YES.test(s)) { VP = null; return go(async () => { const t = await p.run(current); if (t && current()) await vSay(t) }) }
    if (p.kind === 'events') { const n = s.match(/([123])번?|(첫|두|세)번/), i = n ? (n[1] ? +n[1] - 1 : '첫두세'.indexOf(n[2])) : p.list.findIndex(e => s.includes(e.title.replace(/\s/g, ''))); if (p.list[i]) { VP = null; return go(() => vEventPick(p.list[i])) } }
    if (p.kind === 'slot') {
      const d = p.d, v = { when: () => parseWhen(q), place: () => placeIn(q), rplace: () => placeIn(q), stype: () => SUP_KEYS.find(k => k[0].test(q))?.[1], course: () => q.replace(/(이야|이에요|예요|입니다|요)$/, '').slice(0, 30), detail: () => q.slice(0, 200) }[p.slot]();
      if (!v && p.tries >= 2) { VP = null; return go(() => vSay('알아듣지 못해서 멈췄어요. 처음부터 다시 말해 주세요.')) }
      if (!v) return go(() => vAsk(p.slot, d, '알아듣지 못했어요. 다시 말해 주세요.'));
      VP = null; d[{ rplace: 'place', stype: 'type' }[p.slot] || p.slot] = v;
      return go(() => p.slot === 'rplace' ? vReport(d) : ['stype', 'course', 'detail'].includes(p.slot) ? vSupNext(d) : vHelpNext(d));
    }
    VP = null;
  }
  if (/^(일반화면으로전환|음성모드종료)$/.test(s)) { vScreen(true); return go(() => vSay('화면 모드로 바꿨어요.')) }
  if (/음성모드/.test(s)) { vScreen(false); return go(() => vSay('음성 모드로 바꿨어요. 화면 어디든 누르고 말하세요.')) }
  if (/뭐(를)?할수있|무엇을할수|도움말|사용법|어떻게(써|사용)/.test(s)) return go(() => vSay(V_HELP));
  if (/(완료|끝났|마쳤).*확인|확인.*완료|도움(잘)?받았어/.test(s)) return go(vDone);
  if (/(요청|신청|동행).*(취소|지워|삭제)/.test(s)) return go(vCancel);
  if (/(내|제|나의)?(요청|신청|매칭).*(어떻게|어찌|상태|됐|진행|수락)|누가(도와|수락)/.test(s)) return go(vMyStatus);
  if (/(사람|도우미|학생|친구).*(구해|찾아|필요|불러)|(도움|동행).*(요청|올려|구해|필요)|(같이|함께).*(갈|가줄|가 줄).*(구해|찾아|필요|사람)/.test(s) || /(같이|함께)(가|갈)(줄|사람)/.test(s)) return go(() => vHelp(q,current));
  if (/제보|신고/.test(s) || /(고장났|고장이났|막혀있|막혔어|공사중이|부서졌|파손됐)/.test(s) && !/(어디|있어\??$|알려)/.test(s)) return go(() => vReport({ place: placeIn(q), text: q.replace(/\s*(제보|신고)(해|좀)?\s*(줘|주세요)?[.!?\s]*$/, '').trim() || q }));
  const st = SUP_KEYS.find(k => k[0].test(q))?.[1];
  if (/편의지원.*(신청|받고|필요)/.test(s) || st && /신청|요청|받고싶|해줘/.test(s)) return go(() => vSupNext({ type: st || null }));
  if (/(행사|축제|공연|특강|전시|체육대회).*(뭐|무슨|어떤|있어|있나|알려|읽어|들려)/.test(s)) return go(vEvents);
  return false;
}

/* 화면 전체가 말하기 버튼. 누르면 듣고, 말하는 중에 누르면 멈추고 듣는다 */
function beep(f = 880, ms = 110) { try { const c = beep.c ||= new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = .12; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + ms / 1000) } catch (e) { } }
let voicePreview = location.hash === '#voice';
let voiceList = [], voiceIndex = 0, voiceTrip = null;
const screenVoice = voiceScreen({
  command: voiceCommand, exit: () => vScreen(true),
  onListen: on => { listening = on; if (on) beep(880) },
  cancel: () => { VP = null; voiceTrip = null }
});
function clearVoiceRoute() {
  navStop();
  ROUTE = routeCard = map.route = map.dest = PENDING = null;
  stepIdx = -1;
  voiceTrip = null;
  voiceList = [];
  manualStart = false;
}
function vScreen(exit) {
  voicePreview = !exit;
  syncV(exit);
  if (exit) { tab('home'); $('meBtn').focus(); say('일반 화면으로 돌아왔어요.') }
}
function syncV(exit = false) {
  const blind = user?.type === 'blind';
  const on = !exit && (blind || voicePreview);
  $('vToggle').hidden = on || !blind;
  if (on && !screenVoice.active) {
    if (rec && listening) { heardTxt = ''; micStop() }
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    clearVoiceRoute();
    setConvo(false);
    history.replaceState(null, '', '#voice');
  }
  screenVoice.show(on);
  if (!on && exit) clearVoiceRoute();
  clearInterval(syncV.t);
  if (!on) return;
  let seen = new Map(matches.map(m => [m.id,m.status]));
  syncV.t = setInterval(() => {
    if (NAV.on && !usableFix(GPS, gpsAcc, gpsAt) && !NAV.accWarned && !listening && !window.speechSynthesis?.speaking) {
      NAV.accWarned = true;
      say('위치 신호가 불안정해 이동 안내를 잠시 멈췄어요.');
    }
    if (!user || listening || screenVoice.busy || window.speechSynthesis?.speaking) return;
    for (const m of vMine()) {
      const prev = seen.get(m.id);
      seen.set(m.id, m.status);
      if (prev && prev !== m.status) { vSay(`${m.title}. ${vStatus(m)}.`); break }
    }
  }, 1000);
}
$('vToggle').onclick = () => vScreen(false);

/* 카메라 눈 */
const MODES = [
  { id: 'path', t: '길 살피기', s: '문, 계단, 장애물', sys: '사진은 시각장애 학생이 들고 있는 카메라의 앞 모습이다. 걷기에 필요한 것만 말한다: 문과 입구, 계단과 단차, 엘리베이터, 장애물, 사람. 위치는 "정면", "왼쪽", "오른쪽 2시 방향"처럼, 거리는 "약 3미터"처럼 말한다. 위험이 있으면 가장 먼저 말한다.' },
  { id: 'read', t: '글자 읽기', s: '표지판, 호실, 안내문', sys: '사진 속 글자(표지판, 호실 번호, 안내문)를 읽어 준다. 중요한 것부터, 위치와 함께 말한다. 읽을 수 없으면 카메라를 어떻게 움직이라고 말한다.' },
  { id: 'scene', t: '주변 설명', s: '여기가 어떤 곳인지', sys: '사진 속 장소가 어떤 곳인지 2~3문장으로 설명한다. 이동에 필요한 정보를 우선한다.' },
];
MODES.push({ id: 'where', t: '여기 어디야', s: '간판으로 위치 확인', sys: '사진 속 간판, 건물 이름, 호실 번호, 안내판으로 사용자가 캠퍼스 어디에 있는지 추정한다. speech에는 어디인지와 그렇게 본 근거를 말한다. 건물을 알아냈으면 place에 그 건물 id를, 층을 알면 floor에 넣는다. 확신이 없으면 place는 null로 두고 간판이 보이게 다시 찍어 달라고 말한다.' });
let camMode = 'path', stream = null, autoT = null, lastImg = null, eyeBusy = false;
$('modes').innerHTML = MODES.map(m => `<button data-m="${m.id}" aria-pressed="${m.id === camMode}">${m.t}<small>${m.s}</small></button>`).join('');
function setCamMode(id) { camMode = id;[...$('modes').children].forEach(x => x.setAttribute('aria-pressed', x.dataset.m === id)) }
$('modes').onclick = e => { const b = e.target.closest('button'); if (!b) return; setCamMode(b.dataset.m); say(MODES.find(m => m.id === camMode).t + ' 모드') };
const EYE_FMT = '\n반드시 아래 JSON 하나만 출력한다.\n{"speech":"읽어 줄 2문장 이내 안내","hazards":["위험 요소, 없으면 빈 배열"],"text_found":["읽은 글자, 없으면 빈 배열"],"next":"사용자가 다음에 할 행동 한 줄"}';
const NO_AI = { speech: 'AI에 연결되지 않아 사진을 읽지 못했어요. 잠시 뒤에 다시 시도해 주세요.', hazards: [], text_found: [], next: '' };
const DEMO_EYE = { path: NO_AI, read: NO_AI, scene: NO_AI, where: { ...NO_AI, place: null, floor: null } };
async function grab(v = $('vid')) { const w = Math.min(1024, v.videoWidth || 1024), h = Math.round(w * (v.videoHeight || 768) / (v.videoWidth || 1024)); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h); return toImg(await new Promise(r => c.toBlob(r, 'image/jpeg', .8))) }
async function look(img) {
  if (eyeBusy) return; eyeBusy = true; lastImg = img; const m = MODES.find(x => x.id === camMode);
  $('eyeOut').hidden = false; $('eyeOut').innerHTML = '<div class="big">살펴보는 중이에요…</div>';
  const { out } = await run({ input: '카메라 사진 · ' + m.t, context: [{ t: '함께 넣은 맥락', d: '사진 1장 + 모드별 지시' + (map.dest ? ` + 목적지 ${map.dest.name}` : '') }], system: '너는 장애학생의 눈이 되어 주는 캠퍼스 비서다. ' + m.sys + (map.dest ? ` 사용자는 ${map.dest.name}을 찾아가는 중이다.` : '') + EYE_FMT + (camMode === 'where' ? `\n위 JSON에 "place":"건물 id 또는 null","floor":"층 또는 null" 을 더한다. 건물 id 목록: ${PLACES.map(p => p.id + '=' + p.name).join(', ')}` : ''), user: '모드: ' + m.t + '. 이 사진을 보고 안내해 줘.', img, demo: () => DEMO_EYE[camMode] });
  $('eyeOut').innerHTML = `<div class="big">${esc(out.speech)}</div>${(out.hazards || []).length ? `<div class="hz">${out.hazards.map(h => `<span>${esc(h)}</span>`).join('')}</div>` : ''}${(out.text_found || []).length ? `<p style="margin:8px 0 0">읽은 글자: ${out.text_found.map(esc).join(', ')}</p>` : ''}${out.next ? `<p style="margin:8px 0 0"><b>다음 행동:</b> ${esc(out.next)}</p>` : ''}<div class="note">${esc(AI.label())}</div>`;
  let fix = '';
  if (camMode === 'where' && PL[out.place]?.ll) {
    /* 사진으로 알아낸 건물을 현재 위치로 삼는다: 실내처럼 GPS가 안 잡히는 곳의 보완 */
    const p = PL[out.place]; navStop(); $('startSel').value = p.id; store.set('startB', p.id); manualStart = true; gpsNote(`사진으로 확인한 ${p.name}을 출발점으로 써요`); map.me = p.ll;
    fix = ` 현재 위치를 ${p.name}${out.floor ? ' ' + out.floor : ''}(으)로 맞췄어요.`;
    $('eyeOut').insertAdjacentHTML('beforeend', `<div class="tags"><span class="y">위치 확인: ${esc(p.name)}${out.floor ? ' ' + esc(out.floor) : ''}</span></div>`);
    pipe([...lastPipe, { t: '사진으로 위치 확정', d: `${p.name} → 지도 출발점 갱신${ROUTE && !ROUTE.fail ? ', 경로 재계산' : ''}`, st: 'done' }]);
    if (ROUTE && !ROUTE.fail) { showRoute(route(ROUTE.dest, ROUTE.mode), routeCard); fix += ' ' + routeSummary(ROUTE) } else { map.focus(p.ll, .4) }
  }
  say(out.speech + (camMode === 'where' ? fix : out.next ? ' ' + out.next : '')); eyeBusy = false;
}
$('camOn').onclick = async () => {
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; $('vid').hidden = true; $('camPh').hidden = false; $('camTag').textContent = '카메라 꺼짐'; $('camOn').textContent = '카메라 켜기'; $('snap').disabled = true; $('autoBtn').disabled = true; stopAuto(); return }
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1280 } }); $('vid').srcObject = stream; $('vid').hidden = false; $('shot').hidden = true; $('camPh').hidden = true; $('camTag').textContent = '실시간'; $('camOn').textContent = '카메라 끄기'; $('snap').disabled = false; $('autoBtn').disabled = false; say('카메라를 켰어요. 앞을 비추고 읽어 줘 버튼을 누르세요.') }
  catch (e) { $('camPh').textContent = '이 화면에서는 카메라를 켤 수 없어요. "사진 올리기"로 찍은 사진을 넣어 주세요.'; say('카메라를 켤 수 없어요. 사진 올리기를 이용해 주세요.') }
};
$('snap').onclick = async () => { if (stream) look(await grab()); else if (lastImg) look(lastImg) };
$('camFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const img = await shrink(f); $('shot').src = img.url; $('shot').hidden = false; $('vid').hidden = true; $('camPh').hidden = true; $('camTag').textContent = '사진'; $('snap').disabled = false; look(img) };
function stopAuto() { clearInterval(autoT); autoT = null; $('autoBtn').setAttribute('aria-pressed', 'false'); $('autoBtn').textContent = '자동 안내 끔' }
$('autoBtn').onclick = () => { if (autoT) return stopAuto(); autoT = setInterval(async () => { if (stream && !eyeBusy && !(window.speechSynthesis?.speaking)) look(await grab()) }, 6000); $('autoBtn').setAttribute('aria-pressed', 'true'); $('autoBtn').textContent = '자동 안내 켬 (6초마다)'; say('6초마다 자동으로 안내할게요.') };

/* 배리어 제보 */
let repImg = null;
$('repFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; repImg = await shrink(f); $('repThumb').src = repImg.url; $('repThumb').style.display = 'block' };
const CATS = ['엘리베이터 고장', '공사 구간', '계단·단차', '경사로 막힘', '점자블록 훼손', '출입문 문제', '기타'];
const SYS_REP = `너는 캠퍼스 접근성 제보를 분류하는 AI다. 사진과 설명을 보고 분류한다.
- cat은 다음 중 하나: ${CATS.join(', ')}
- sev: 1(불편) 2(우회 필요) 3(통행 불가)
- who: 영향을 받는 학생 유형 배열. "휠체어","시각장애","청각장애","보행 보조" 중에서 고른다.
- summary: 다른 학생에게 읽어 줄 한 문장. advice: 우회 방법 한 줄.
반드시 JSON 하나만 출력한다. {"cat":"","sev":1,"who":[],"summary":"","advice":""}`;
function demoRep(text, place) {
  const p = PLACE_NAME[place]; const pick = (re, c, s, w, a) => re.test(text) && { cat: c, sev: s, who: w, summary: (text.includes(p) ? '' : p + ' ') + text.replace(/\s+/g, ' ').slice(0, 60), advice: a };
  return pick(/엘리베이터|승강기/, '엘리베이터 고장', 3, ['휠체어', '보행 보조', '시각장애'], '가까운 건물 엘리베이터와 연결 통로로 우회') || pick(/공사|펜스|가림막/, '공사 구간', 2, ['시각장애', '휠체어'], '공사 구간 반대편 보행로 이용')
    || pick(/계단|턱|단차/, '계단·단차', 2, ['휠체어', '보행 보조'], '경사로가 있는 다른 입구 이용') || pick(/점자|블록/, '점자블록 훼손', 2, ['시각장애'], '벽을 따라 이동하거나 도움 요청')
    || pick(/경사로|자전거|막/, '경사로 막힘', 3, ['휠체어', '보행 보조'], '다른 입구 이용, 관리실에 연락') || pick(/문/, '출입문 문제', 2, ['휠체어', '시각장애'], '옆 출입문 이용')
    || { cat: '기타', sev: 1, who: ['시각장애', '휠체어'], summary: `${p}: ${text.slice(0, 40)}`, advice: '현장 확인 전까지 주의해서 이동' };
}
$('repForm').onsubmit = async e => {
  e.preventDefault(); if (!user) return openLogin(); const text = $('repText').value.trim(), place = $('repPlace').value;
  const author = user;
  return submitReport(text, place, repImg, () => user === author);
};
async function submitReport(text, place, img, current) {
  if (!text && !img) { $('repText').focus(); say('사진이나 설명을 하나 이상 넣어 주세요.'); return }
  $('repGo').disabled = true; $('repGo').textContent = 'AI가 분류하는 중…';
  let out;
  try { ({ out } = await run({ input: text || '사진 제보', context: [{ t: '함께 넣은 맥락', d: `${img ? '사진 1장 + ' : ''}장소 ${PLACE_NAME[place]}` }], system: SYS_REP, user: `장소: ${PLACE_NAME[place]}\n설명: ${text || '(설명 없음, 사진을 보고 판단)'}`, img, demo: () => demoRep(text || '사진 제보', place) })) }
  finally { $('repGo').disabled = false; $('repGo').textContent = 'AI로 분류하고 올리기' }
  if (!current()) return;
  const r = { id: uid('r'), place, cat: CATS.includes(out.cat) ? out.cat : '기타', sev: Math.min(3, Math.max(1, +out.sev || 1)), who: Array.isArray(out.who) ? out.who.slice(0, 4).map(String) : [], summary: String(out.summary || text), advice: String(out.advice || ''), t: Date.now(), open: true, likes: 0, by: user?.name, ll: (NAV.on && POS) || ($('startSel').value === 'gps' && GPS) || null };
  reports.unshift(r); DB.save('reports', reports, 'new');
  if (!vOn()) { $('repForm').reset(); repImg = null; $('repThumb').style.display = 'none' }
  renderReps(); syncHeader();
  await say(`${r.cat}, 심각도 ${r.sev}로 분류했어요. ${r.summary}. 길 안내와 센터 대시보드에 반영했어요.`); recheckRoute();
};
const SEVC = ['', '#0047c8', '#e08a00', '#c4161c'], SEVT = ['', '불편', '우회 필요', '통행 불가'];
function renderReps() {
  $('repCount').textContent = `열린 제보 ${openReps().length}건`;
  $('repList').innerHTML = reports.map(r => `<div class="rc" style="${r.open ? '' : 'opacity:.55'}"><div class="sev" style="background:${SEVC[r.sev]}"></div><div><h3>${r.sample?'예시 · ':''}${esc(PLACE_NAME[r.place])} · ${esc(r.cat)}</h3><div>${esc(r.summary)}</div>${r.advice ? `<div><b>대안:</b> ${esc(r.advice)}</div>` : ''}<div class="tags"><span>${SEVT[r.sev]}</span>${r.who.map(w => `<span>${esc(w)}</span>`).join('')}<span>${ago(r.t)}</span>${r.open ? '' : '<span class="ok">해결됨</span>'}</div><div class="row" style="margin-top:8px"><button class="btn alt sm" data-like="${r.id}">공감 ${r.likes || 0}</button></div></div></div>`).join('');
}
$('repList').onclick = e => { const b = e.target.closest('[data-like]'); if (!b) return; const r = reports.find(x => x.id === b.dataset.like); r.likes = (r.likes || 0) + 1; DB.save('reports', reports); renderReps() };

/* 3D: 팀 디오라마(전경·눈높이), 지형 모형, 실내 3DGS 뷰어 */
let dioPlace = null;
function open3D(placeId, kind = 'diorama') { dioPlace = placeId; $('dio').showModal(); set3D(kind) }
function set3D(kind) {
  document.querySelectorAll('#dioTabs [data-d]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === kind));
  const v = DIORAMA_VIEW[dioPlace], q = new URLSearchParams();
  let url, note;
  if (kind === 'diorama') { q.set('routes', '1'); if (v) q.set('view', v); url = '/3d/diorama.html?' + q; note = `팀 디오라마(동국대 3D 모형)에 교내 보행로를 겹쳐 보여요. 밝은 초록은 보행로·계단, 진초록은 차도예요.${v ? ` ${v} 시점으로 열었어요.` : ''}` }
  else if (kind === 'eye') { q.set('view', v || '팔정도'); q.set('eye', '1'); url = '/3d/diorama.html?' + q; note = `${v || '팔정도'} 앞을 사람 눈높이에서 봐요. 드래그로 시선을 돌리고 휠로 확대해요. 방문 전에 입구 모양과 계단 위치를 미리 확인할 수 있어요.` }
  else if (kind === 'terrain') { url = '/3d/terrain.html'; note = '지형 표고를 반영한 3D 모형이에요. 등고선·지형 단면으로 후문, 만해광장, 팔정도 사이 경사를 볼 수 있어요. 추정 표고라 휠체어 통행 판정에는 쓰지 않아요.' }
  else { url = '/3d/splat.html' + (dioPlace ? '?place=' + encodeURIComponent(PLACE_NAME[dioPlace] || '') : ''); note = '실내를 영상으로 찍어 만든 Gaussian Splatting 장면(.ply/.splat)을 띄우는 뷰어예요. 촬영본이 아직 없어 공개 샘플 장면으로 기술을 보여 주고, 접근성 정보(복도 폭, 단차, 엘리베이터)를 함께 표시해요.' }
  $('dioNote').textContent = note; if ($('dioFrame').dataset.src !== url) { $('dioFrame').src = url; $('dioFrame').dataset.src = url }
}
$('dioTabs').onclick = e => { const b = e.target.closest('[data-d]'); if (b) set3D(b.dataset.d) };
$('dioBtn').onclick = () => open3D(map.dest?.id || null, 'diorama');

/* ================= 함께: 학교 행사에 같이 가기 ================= */
const KINDS = ['축제', '공연', '특강', '체육대회', '전시', '기타'];
const PREP = ['휠체어석', '앞자리 배정', '수어통역', '문자통역(속기)', '자막 화면', '자료 미리 제공', '점자·큰 글씨 자료', '안내 도우미 배치'];
const ACC_LABEL = { good: '시설 좋음', warn: '경사·단차 주의', none: '엘리베이터 없음', unk: '접근성 기록 없음' };
const accOfPlace = id => accessFor(id).some(a => a.cat === '엘리베이터 없음') ? 'none' : accessFor(id).some(a => a.sev >= 2) ? 'warn' : WELL.includes(id) ? 'good' : 'unk';
const upperFloor = f => /([2-9]|1\d)\s*층/.test(f || '');
/* 배리어프리 행사: 접근성 지원을 2개 이상 준비했고, 엘리베이터 없는 건물의 위층이 아닐 것 */
const isBF = e => (e.prep || []).length >= 2 && !(accOfPlace(e.place) === 'none' && upperFloor(e.floor));
const bfHosts = () => { const c = {}; for (const e of meetups) if (isBF(e)) c[e.host] = (c[e.host] || 0) + 1; return c };
/* 배리어프리 인증 주최: 배리어프리 행사를 2번 이상 연 주최 측 */
const isBFHost = host => (bfHosts()[host] || 0) >= 2;
/* 접근성 카드: 보도·제보로 확인된 건물 정보 + 정문에서 계단 없는 길 계산 + 주최 측이 준비한 지원. 지어낸 값은 넣지 않는다 */
function accessCard(e) {
  const a = accOfPlace(e.place), p = PL[e.place], lines = [];
  if (a === 'none') lines.push(upperFloor(e.floor) ? `${p.name}에는 엘리베이터가 없어 ${e.floor}에 휠체어로 갈 수 없어요` : `${p.name}에는 엘리베이터가 없어요. 행사 장소가 1층인지 확인하세요`);
  else if (ELEVATORS[e.place]) lines.push(`${p.name} 엘리베이터: ${ELEVATORS[e.place].map(x => x.name).join(', ')}`);
  for (const f of accessFor(e.place).filter(f => f.cat !== '엘리베이터 없음')) lines.push(f.text.replace(/다\.$/, '다'));
  /* 캠퍼스 가운데(본관 앞) 기준. 정문 좌표는 지도 데이터에서 위치가 불확실해 쓰지 않는다 */
  const start = PL.main?.ll;
  if (OSM && p?.ll && start && e.place !== 'main') { const R = routeTo(p, { start, mode: 'wheel', speed: 1, blocks: blocks() }); if (R && !R.fail) lines.push(`본관 앞에서 계단 없는 길 약 ${Math.round(R.total / 10) * 10}m, ${R.min}분${R.partial ? ' (마지막 구간은 현장 확인 필요)' : ''}`) }
  if (OSM && !p?.ll) lines.push('지도 데이터에 이 장소의 위치가 없어 경로를 계산하지 못했어요')
  if (!lines.length) lines.push('이 건물의 접근성 기록은 아직 없어요');
  return { a, lines };
}
let tgFilt = '전체';
function recMeetups() {
  const now = Date.now();
  return meetups.filter(m => m.when > now - 3600e3).map(m => ({ m, a: accOfPlace(m.place) })).sort((x, y) => (isBF(y.m) - isBF(x.m)) || x.m.when - y.m.when);
}
/* 목록에서는 한 줄, 누르면 상세 시트 */
function eventRow(e) {
  const d = new Date(e.when), a = accOfPlace(e.place), mine = matches.some(m => m.eventId === e.id && m.by === user?.name);
  return `<button class="erow" data-ev="${e.id}"><span class="date"><b>${d.getDate()}</b><small>${d.getMonth() + 1}월</small></span><span class="body"><b>${esc(e.title)}</b><small>${esc(e.kind)} · ${esc(PLACE_NAME[e.place])} · ${d.toTimeString().slice(0, 5)}</small><span class="tags">${e.sample ? '<span>예시</span>' : ''}${isBF(e) ? '<span class="ok">배리어프리</span>' : a !== 'unk' && a !== 'good' ? `<span class="${a === 'none' ? 'r' : ''}">${ACC_LABEL[a]}</span>` : ''}${mine ? '<span class="y">동행 요청함</span>' : ''}</span></span>${IC.chev}</button>`;
}
function eventDetail(e) {
  const { a, lines } = accessCard(e), d = new Date(e.when);
  const reqs = matches.filter(m => m.eventId === e.id), mine = reqs.find(m => m.by === user?.name), open = reqs.filter(m => m.status === 'open').length;
  let act;
  if (!isHelper(user)) act = mine ? `<button class="btn alt" data-go-help="1">동행 요청 ${FLOW.find(f => f[0] === mine.status)[1]} 단계</button>` : `<button class="btn" data-want="${e.id}">가고 싶어요</button>`;
  else act = open ? `<button class="btn" data-go-help="1">동행 요청 ${open}건 보기</button>` : '';
  if(e.sample) act='<span class="note">예시 행사예요. 가는 길을 미리 볼 수 있어요.</span>';
  return `<div class="evd"><div class="tags"><span class="y">${esc(e.kind)}</span>${e.sample ? '<span>예시</span>' : ''}${isBF(e) ? '<span class="ok">배리어프리 행사</span>' : ''}${isBFHost(e.host) ? '<span class="ok">인증 주최</span>' : ''}</div>
  <h2>${esc(e.title)}</h2>
  <ul class="facts"><li>${IC.clock}<span>${when(e.when)}</span></li><li>${IC.pin}<span>${esc(PLACE_NAME[e.place])} ${esc(e.floor || '')}</span></li><li>${IC.heart}<span>${esc(e.host)}</span></li></ul>
  ${e.note ? `<p class="desc">${esc(e.note)}</p>` : ''}
  <div class="accbox"><div class="row"><b>접근성</b><span class="acc ${a}">${ACC_LABEL[a]}</span></div><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>${(e.prep || []).length ? `<div class="tags">${e.prep.map(p => `<span class="ok">${esc(p)}</span>`).join('')}</div>` : ''}</div>
  <div class="wantbox"></div>
  <div class="actions">${act}<button class="btn alt" data-tg-nav="${e.place}">가는 길</button></div></div>`;
}
function openEvent(id) { const e = meetups.find(x => x.id === id); if (!e) return; $('evBox').innerHTML = eventDetail(e); $('evBox').dataset.id = id; sheet('evDlg') }
function openEventForm() { if (!user) return openLogin(); previewEvent(); sheet('tgDlg') }
$('tgNew').onclick = openEventForm;
/* 달력: 날짜에 점으로 표시하고, 날짜를 누르면 그날 일정만 아래에 보인다 */
let tgMonth = null, tgDay = null;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function calendarHTML(list) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  tgMonth ??= new Date(t.getFullYear(), t.getMonth(), 1); tgDay ??= ymd(t);
  const y = tgMonth.getFullYear(), mo = tgMonth.getMonth(), first = tgMonth.getDay(), days = new Date(y, mo + 1, 0).getDate();
  const evOn = k => list.filter(e => ymd(new Date(e.when)) === k), acOn = k => tgFilt === '전체' ? ACAD.items.filter(a => a.s === k || a.e === k) : [];   /* 긴 기간은 시작일과 마감일에만 표시 */
  let cells = '<span></span>'.repeat(first);
  for (let d = 1; d <= days; d++) {
    const k = ymd(new Date(y, mo, d)), ne = evOn(k).length, na = acOn(k).length;
    cells += `<button class="cday${k === ymd(t) ? ' today' : ''}" data-day="${k}" aria-pressed="${k === tgDay}" aria-label="${mo + 1}월 ${d}일${ne ? `, 행사 ${ne}개` : ''}${na ? `, 학사일정 ${na}개` : ''}"><b>${d}</b><span class="dots">${ne ? '<i class="e"></i>' : ''}${na ? '<i></i>' : ''}</span></button>`;
  }
  const sel = acadDay(tgDay), evs = evOn(tgDay).sort((a, b) => a.when - b.when), acs = acOn(tgDay), md = x => { const v = acadDay(x); return `${v.getMonth() + 1}.${v.getDate()}` };
  return `<div class="cal"><div class="calhead"><button class="calnav prev" data-cal="-1" aria-label="이전 달">${IC.chev}</button><b>${y}년 ${mo + 1}월</b><button class="calnav" data-cal="1" aria-label="다음 달">${IC.chev}</button></div>
  <div class="calgrid" aria-hidden="true">${[...DAYS].map(d => `<span class="dow">${d}</span>`).join('')}</div><div class="calgrid">${cells}</div>
  <div class="callegend"><span><i class="e"></i>행사</span><span><i></i>학사일정</span>${ACAD.url ? `<a class="link" href="${esc(ACAD.url)}" target="_blank" rel="noopener">학사일정 출처</a>` : ''}</div></div>
  <div class="sechead"><h2>${sel.getMonth() + 1}월 ${sel.getDate()}일 (${DAYS[sel.getDay()]})</h2></div>
  ${evs.map(eventRow).join('')}${acs.map(a => `<div class="crow"><b>${esc(a.t)}</b><small>${a.s === a.e ? md(a.s) : `${md(a.s)} ~ ${md(a.e)} · ${a.s === tgDay ? '시작' : '마감'}`}${a.o ? ' · ' + esc(a.o) : ''}</small></div>`).join('')}${evs.length || acs.length ? '' : '<p class="note calnone">이 날은 일정이 없어요</p>'}`;
}
function renderTogether() {
  $('tgFilter').innerHTML = ['전체', ...KINDS].map(k => `<button class="chip" data-tf="${k}" aria-pressed="${k === tgFilt}">${k}</button>`).join('');
  const list = meetups.filter(m => tgFilt === '전체' || m.kind === tgFilt);
  $('tgAcad').innerHTML = ''; $('tgAcadH').hidden = true; if (ACAD.url) { $('tgAcadSrc').href = ACAD.url; $('tgAcadSrc').textContent = `출처 ${ACAD.source} · ${ACAD.fetched.replace(/-/g, '.')} 기준` }
  $('tgList').innerHTML = calendarHTML(list);
  if (!$('tgKind').options.length) { $('tgKind').innerHTML = KINDS.map(k => `<option>${k}</option>`).join(''); $('tgPlace').innerHTML = placeOptions('student'); $('tgPrep').innerHTML = PREP.map(p => `<label><input type="checkbox" value="${p}">${p}</label>`).join(''); const d = new Date(Date.now() + 3 * 864e5); d.setHours(18, 0, 0, 0); $('tgWhen').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
  if ($('evDlg').open && $('evBox').dataset.id) { const e = meetups.find(x => x.id === $('evBox').dataset.id); if (e) $('evBox').innerHTML = eventDetail(e) }
}
function draftEvent() { return { kind: $('tgKind').value, host: $('tgHost').value.trim(), title: $('tgTitle').value.trim(), place: $('tgPlace').value, floor: $('tgFloor').value.trim(), when: new Date($('tgWhen').value).getTime(), prep: [...$('tgPrep').querySelectorAll('input:checked')].map(i => i.value), note: $('tgNote').value.trim() } }
function previewEvent() {
  if (!$('tgPlace').value) return; const e = draftEvent(), { a, lines } = accessCard(e), bad = a === 'none' && upperFloor(e.floor);
  $('tgPreview').innerHTML = `<div class="row"><b>접근성</b><span class="acc ${a}">${ACC_LABEL[a]}</span>${isBF(e) ? '<span class="acc good">배리어프리 행사</span>' : ''}</div>${bad ? '<p class="warn">휠체어로 갈 수 없는 층이에요</p>' : `<ul>${lines.slice(0, 3).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`}`;
}
$('tgPlace').addEventListener('change', previewEvent); $('tgFloor').addEventListener('input', previewEvent); $('tgPrep').addEventListener('change', previewEvent);
$('tgForm').onsubmit = e => {
  e.preventDefault(); if (!user) return openLogin();
  const ev = { id: uid('g'), ...draftEvent(), members: [], by: user.name, t: Date.now() };
  meetups.unshift(ev); DB.save('meetups', meetups, 'new'); e.target.reset(); $('tgKind').innerHTML = ''; $('tgDlg').close(); renderTogether(); renderHome();
  toast(isBF(ev) ? '배리어프리 행사로 등록했어요' : '행사를 등록했어요'); say(`${ev.title}를 등록했어요.`);
};
function eventClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tf) { tgFilt = b.dataset.tf; renderTogether() }
  if (b.dataset.ev) openEvent(b.dataset.ev);
  if (b.dataset.day) { tgDay = b.dataset.day; renderTogether(); $('tgList').querySelector('.cday[aria-pressed=true]')?.focus() }
  if (b.dataset.cal) { const t = new Date(); tgMonth = new Date(tgMonth.getFullYear(), tgMonth.getMonth() + +b.dataset.cal, 1); tgDay = ymd(tgMonth.getFullYear() === t.getFullYear() && tgMonth.getMonth() === t.getMonth() ? t : tgMonth); renderTogether(); $('tgList').querySelector(`.calnav[data-cal="${b.dataset.cal}"]`)?.focus() }
  if (b.dataset.act === 'newevent') openEventForm();
  if (b.dataset.goHelp) { $('evDlg').close(); tab('match'); showSeg('mx', 'mx-', isHelper(user) ? 'find' : 'mine') }
  if (b.dataset.tgNav) { $('evDlg').close(); tab('assist'); navTo(PL[b.dataset.tgNav]) }
  if (b.dataset.want) {
    if (!user) return openLogin();
    b.closest('.evd').querySelector('.wantbox').innerHTML = `<form class="f want" data-wantf="${b.dataset.want}"><b>필요한 도움</b><div class="checks">${NEEDS.map(n => `<label><input type="checkbox" value="${n}" ${(user.needs || []).includes(n) ? 'checked' : ''}>${n}</label>`).join('')}</div><input type="text" name="note" placeholder="만날 곳 (예: 정문)" aria-label="만날 곳"><button class="btn">동행 요청 보내기</button></form>`;
    b.hidden = true;
  }
}
function eventSubmit(e) {
  const f = e.target.closest('[data-wantf]'); if (!f) return; e.preventDefault();
  const ev = meetups.find(x => x.id === f.dataset.wantf);
  const m = { id: uid('m'), by: user.name, byType: user.type, cat: '행사 동행', eventId: ev.id, title: `${ev.title} 같이 가기`, place: ev.place, when: ev.when, dur: 120, needs: [...f.querySelectorAll('input:checked')].map(i => i.value), note: f.note.value.trim(), status: 'open', created: Date.now(), log: [] };
  matches.unshift(m); if (!ev.members.includes(user.name)) ev.members.push(user.name);
  DB.save('matches', matches, 'new'); DB.save('meetups', meetups); renderTogether(); renderMatch(); renderHome();
  toast('동행 요청을 보냈어요'); say('동행 요청을 보냈어요. 수락하면 알려 드릴게요.');
}
for (const id of ['v-together', 'evDlg']) { $(id).addEventListener('click', eventClick); $(id).addEventListener('submit', eventSubmit) }

/* ================= 매칭 ================= */
const when = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${DAYS[d.getDay()]}) ${d.toTimeString().slice(0, 5)}` };
const CATS_M = ['행사 동행', '수업 이동', '도서관 이용', '대필·필기', '자료 읽기', '시험 응시 동행', '식당 이용', '기타'];
const recommend = m => recommendAll(helpers, m);
const recommendFor = h => h ? matches.filter(m => m.status === 'open').map(m => ({ m, ...score(h, m) })).sort((a, b) => b.score - a.score) : [];
function flowHTML(s) { const i = FLOW.findIndex(f => f[0] === s); return `<div class="flow" aria-label="진행 단계: ${FLOW[i]?.[1]}">${FLOW.map((f, j) => `<div class="${j < i ? 'on' : j === i ? 'cur' : ''}">${f[1]}</div>`).join('')}</div>` }
function trust(h) { return h ? `${h.verified ? '<span class="badge">✓ 이메일 인증</span> ' : ''}<span class="badge" style="border-color:var(--ink);color:var(--ink)">매너 ${h.manner.toFixed(1)}</span> <span class="badge" style="border-color:var(--ink);color:var(--ink)">봉사 ${h.hours}시간</span>` : '' }
let mFilt = '전체';
function matchCard(m, opts = {}) {
  const h = helpers.find(x => x.id === m.helper), mine = !m.sample && (m.by === user?.name || (m.helper && m.helper === user?.hid));
  const fit = isHelper(user) && m.status === 'open' ? score(meHelper() || helpers[0], m) : null;
  let act = '';
  if (isHelper(user)) {
    if (m.status === 'open') act = `<button class="btn sm" data-apply="${m.id}">도와줄게요</button>`;
  } else if (m.by === user?.name && m.status === 'open') act = `<button class="btn alt sm" data-rec="${m.id}">추천 보기</button>`;
  if (mine) {
    if (m.status === 'matched') act += `<button class="btn sm" data-adv="${m.id}" data-to="schedule">일정 확정</button>`;
    if (m.status === 'schedule') act += `<button class="btn sm" data-adv="${m.id}" data-to="progress">만나서 활동 시작</button>`;
    if (m.status === 'progress') act += `<button class="btn sm" data-adv="${m.id}" data-to="ended">활동 종료</button>`;
    if (m.status === 'ended') act += m.by === user?.name ? `<button class="btn y sm" data-adv="${m.id}" data-to="done">도움받았어요, 확인</button>` : `<span class="note">${esc(m.by)}님 확인 대기</span>`;
    if (m.status === 'done') act += m.cert ? `<button class="btn alt sm" data-cert="${m.id}">활동확인서 보기</button>` : `<span class="note">센터 승인 대기</span>`;
    if (m.helper && !['done', 'ended'].includes(m.status)) act += ``;
  }
  if(m.sample) act='';
  /* 게시판 상세: 색 칩 없이 항목 이름과 값만 */
  const rows = [['분류', esc(m.cat) + (m.sample ? ' (예시)' : '')], ['일시', `${when(m.when)} · ${m.dur}분`], ['장소', esc(PLACE_NAME[m.place]) + (m.to ? ' → ' + esc(PLACE_NAME[m.to]) : '')], ['요청', esc(m.by)]];
  if (m.needs.length) rows.push(['필요한 도움', m.needs.map(esc).join(', ')]);
  if (h) rows.push(['도우미', `${esc(h.name)} (${esc(h.dept)})`]);
  if (m.end) rows.push(['기록', `${m.hours}시간`]);
  if (fit) rows.push(['적합도', `${fit.score}점`]);
  return `<article class="mc ${mine ? 'mine' : ''}"><dl class="bd">${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>${m.note ? `<p class="bnote">${esc(m.note)}</p>` : ''}
  ${opts.flow ? flowHTML(m.status) : ''}<div class="row">${act}</div><div class="recbox"></div></article>`;
}
/* 게시판처럼 제목과 상태만 보이고, 누르면 세부 내용(matchCard)이 펼쳐진다 */
const mOpen = new Set();
const M_STATE = m => m.status === 'open' ? ['대기중', '검토'] : m.status === 'done' ? ['처리 완료', '승인'] : ['진행 중', ''];
function matchRow(m, opts) {
  const [lab, cls] = M_STATE(m), mine = !m.sample && (m.by === user?.name || (m.helper && m.helper === user?.hid));
  return `<details class="brd${mine ? ' mine' : ''}" data-mid="${m.id}"${mOpen.has(m.id) ? ' open' : ''}><summary><span class="status ${cls}">${lab}</span><b>${esc(m.title)}</b><small>${new Date(m.when).getMonth() + 1}/${new Date(m.when).getDate()}</small>${IC.chev}</summary>${matchCard(m, opts)}</details>`;
}
$('v-match').addEventListener('toggle', e => { const d = e.target.closest?.('details.brd'); if (d) mOpen[d.open ? 'add' : 'delete'](d.dataset.mid) }, true);
function renderMatch() {
  $('mxNew').textContent = isHelper(user) ? '내 도움 설정' : '도움 요청'; $('mDlgH').textContent = $('mxNew').textContent;
  const cats = ['전체', ...CATS_M.filter(c => matches.some(m => m.cat === c))];
  $('mFilter').innerHTML = cats.map(c => `<button class="chip" data-mf="${c}" aria-pressed="${c === mFilt}">${c}</button>`).join('');
  const inCat = m => mFilt === '전체' || m.cat === mFilt;
  let open = matches.filter(m => m.status === 'open' && inCat(m));
  if (isHelper(user)) { const me = meHelper() || helpers[0]; open = open.sort((a, b) => score(me, b).score - score(me, a).score) } else open.sort((a, b) => a.when - b.when);
  /* 대기중을 위에, 그 아래로 진행 중, 처리 완료 순서 */
  const rest = matches.filter(m => m.status !== 'open' && inCat(m)).sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.created - a.created);
  $('mList').innerHTML = [...open, ...rest].map(m => matchRow(m)).join('') || emptyHTML('heart', '올라온 요청이 없어요', isHelper(user) ? '' : '<button class="btn sm" data-act="newhelp">도움 요청</button>');
  const mine = matches.filter(m => user
    ? !m.sample && (m.by === user.name || (user.hid && m.helper === user.hid))
    : m.sample && !['open','done'].includes(m.status)).sort((a,b)=>b.created-a.created);
  /* 내 진행 건이 없으면 빈 화면 대신 예시 두 건으로 진행 단계가 어떻게 보이는지 보여 준다 */
  const demo = user && !mine.length ? matches.filter(m => m.sample && !['open', 'done'].includes(m.status)).slice(0, 2) : [];
  $('mMine').innerHTML = mine.map(m => matchRow(m, { flow: true })).join('') || (demo.length ? `<p class="note">아직 내 진행 건이 없어요. 아래는 예시예요.</p>${demo.map(m => matchRow(m, { flow: true })).join('')}` : emptyHTML('heart', '진행 중인 도움이 없어요'));
  if (isHelper(user)) {
    $('mForm').innerHTML = `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:700;font-size:15px;margin-bottom:8px">제공 가능한 도움</legend><div class="checks">${SKILLS.map(s => `<label><input type="checkbox" value="${s}" ${(meHelper()?.skills || []).includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div></fieldset><label>주로 있는 건물<select id="hNear">${placeOptions(meHelper()?.near || 'newEng')}</select></label><label>가능한 시간<input type="text" id="hTime" value="${esc(meHelper()?.time || '월·수 13:00~15:00, 금 오후')}"></label><button class="btn y">등록하기</button>`;
  }
}
const fillForm = () => { if (isHelper(user)) return; $('mCat').innerHTML = CATS_M.map(c => `<option>${c}</option>`).join(''); $('mPlace').innerHTML = placeOptions('lib'); $('mNeeds').innerHTML = NEEDS.map(n => `<label><input type="checkbox" value="${n}" ${(user?.needs || []).includes(n) ? 'checked' : ''}>${n}</label>`).join(''); const d = new Date(Date.now() + 864e5); d.setHours(13, 0, 0, 0); $('mWhen').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) };
$('mForm').onsubmit = async e => {
  e.preventDefault();
  if (isHelper(user)) { const h = meHelper(); if (h) { h.skills = [...$('mForm').querySelectorAll('input:checked')].map(i => i.value); h.near = $('hNear').value; h.time = $('hTime').value; DB.save('helpers', helpers) } toast('저장했어요'); $('mDlg').close(); renderMatch(); return }
  const m = { id: uid('m'), by: user.name, byType: user.type, cat: $('mCat').value, title: $('mTitle').value.trim(), place: $('mPlace').value, when: new Date($('mWhen').value).getTime(), dur: +$('mDur').value || 60, needs: [...$('mNeeds').querySelectorAll('input:checked')].map(i => i.value), note: $('mNote').value.trim(), status: 'open', created: Date.now(), log: [] };
  matches.unshift(m); DB.save('matches', matches, 'new');
  $('mForm').hidden = true; $('mDlgH').textContent = '요청을 올렸어요'; $('mRec').innerHTML = `<div class="recbox"></div><button class="btn alt" data-close style="width:100%;margin-top:12px">나중에 고르기</button>`;
  showRec(m, $('mRec').querySelector('.recbox')); renderMatch(); renderHome(); toast('도움 요청을 올렸어요');
};
async function showRec(m, box) {
  const top = recommend(m).slice(0, 3);
  if(!top.length) { box.innerHTML='<p class="note">아직 활동 가능한 도우미가 없어요. 요청은 목록에 올라가 있어요.</p>'; return }
  box.innerHTML = '<p class="note">추천을 찾는 중…</p>';
  const ctx = top.map(t => `${t.h.id}: ${t.h.name}, ${t.h.dept}, 역량 ${t.h.skills.join('/')}, 매너 ${t.h.manner}, 완료율 ${Math.round(t.h.rate * 100)}%, 활동 ${t.h.done}회, 요청 장소까지 약 ${t.d}m, 점수 ${t.score}`).join('\n');
  const { out } = await run({
    input: '동행 요청: ' + m.title, context: [{ t: '추천 점수 계산', d: '필요한 도움 충족 40 + 매너 25 + 완료율 20 + 거리 10 + 학교 인증 5' }, { t: '후보 상위 3명', pre: ctx }],
    system: '너는 장애학생 동행 매칭 도우미다. 점수가 계산된 후보를 보고 각 후보를 추천하는 이유를 요청 학생에게 한 문장으로 설명한다. 점수 순서를 바꾸지 않는다. 사실만 쓴다. 반드시 JSON 하나만 출력한다. {"picks":[{"id":"후보 id","why":"한 문장"}],"tip":"요청 학생에게 한 줄 팁"}',
    user: `요청: ${m.cat} / ${m.title} / 필요한 도움 ${m.needs.join(', ') || '없음'} / 장소 ${PLACE_NAME[m.place]} / ${when(m.when)}\n후보:\n${ctx}`,
    demo: () => ({ picks: top.map(t => ({ id: t.h.id, why: `${t.h.skills.filter(s => m.needs.some(n => (NEED2SKILL[n] || n) === s)).join(', ') || '여러 활동'} 경험이 있고, 완료율 ${Math.round(t.h.rate * 100)}%, 요청 장소에서 약 ${t.d}m 거리에 있어요.` })), tip: '시간과 만날 장소를 구체적으로 적으면 수락이 빨라요.' })
  });
  const why = Object.fromEntries((out.picks || []).map(p => [p.id, p.why]));
  box.innerHTML = `<h3>추천</h3><div class="rec">${top.map(t => `<div class="h"><span class="av2">${esc(t.h.name[0])}</span><div><b>${esc(t.h.name)}</b> <span class="note">${esc(t.h.dept)}</span><div style="font-size:14px">${esc(why[t.h.id] || '')}</div><div style="margin-top:4px">${trust(t.h)}</div></div><div style="text-align:center"><div class="sc">${t.score}</div><button class="btn sm" data-pick="${m.id}" data-h="${t.h.id}">요청</button></div></div>`).join('')}</div>${top.length ? '' : '<p class="note">아직 도와줄 학생이 없어요. 요청은 목록에 올라가 있어요.</p>'}`;
}
/* 시작·종료 때 시간과 위치를 남긴다. 인정 시간은 실제 활동 시간을 30분 단위로 올림하고, 봉사시간 반영은 센터 승인 때 한다 */
function stamp() { const ll = (NAV.on && POS) || GPS || null; return { t: Date.now(), ll } }
function advance(m, to, helperId) {
  m.status = to; if (helperId) m.helper = helperId; m.log = [...(m.log || []), { t: Date.now(), s: to, by: user?.name }];
  if (to === 'progress') { const s = stamp(); m.start = { ...s, d: s.ll && PL[m.place]?.ll ? Math.round(dist(s.ll, PL[m.place].ll)) : null } }
  if (to === 'ended') { m.end = stamp(); m.hours = Math.max(.5, Math.ceil((m.end.t - (m.start?.t || m.end.t)) / 18e5) / 2) }
  if (to === 'done') m.confirmedBy = user?.name;
  DB.save('matches', matches, to);
}
$('v-match').addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return;
  const m = matches.find(x => x.id === (b.dataset.apply || b.dataset.rec || b.dataset.adv || b.dataset.cert || b.dataset.pick || b.dataset.chatm));
  if (b.dataset.mf) { mFilt = b.dataset.mf; renderMatch() }
  if (b.dataset.act === 'newhelp') return openHelpForm();
  if (b.dataset.apply) { if (!user) return openLogin(); if (!user.hid) return toast('도움을 주는 학생으로 가입해야 수락할 수 있어요', 'err'); advance(m, 'matched', user.hid); toast(`${m.by}님과 매칭됐어요. 내 매칭에서 일정을 정해요`); say('매칭됐어요. 내 매칭에서 일정을 정해 주세요.'); renderMatch(); renderHome() }
  if (b.dataset.rec) showRec(m, b.closest('.mc').querySelector('.recbox'));
  if (b.dataset.pick) { advance(m, 'matched', b.dataset.h); toast(`${helpers.find(h => h.id === b.dataset.h).name}님에게 요청을 보냈고 매칭됐어요`); renderMatch(); $('mRec').innerHTML = ''; showSeg('mx', 'mx-', 'mine') }
  if (b.dataset.adv) { advance(m, b.dataset.to); renderMatch(); renderHome(); toast({ schedule: '일정을 확정했어요', progress: '활동을 시작했어요. 시간과 위치를 기록했어요', ended: '활동을 마쳤어요. 도움받은 학생이 확인하면 센터로 넘어가요', done: '확인했어요. 센터 승인을 요청했어요' }[b.dataset.to] || '다음 단계로 넘어갔어요') }
  if (b.dataset.cert) showCert(m);
  if (b.dataset.chatm) { e.preventDefault(); toast('채팅 연결은 준비 중이에요. 지금은 만날 장소와 시간을 요청 글에 적어 주세요') }
});
function openHelpForm() { if (!user) return openLogin(); tab('match'); $('mForm').hidden = false; $('mRec').innerHTML = ''; renderMatch(); sheet('mDlg') }
$('mNewBtn').onclick = openHelpForm;
$('mDlg').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b) return; const m = matches.find(x => x.id === b.dataset.pick); advance(m, 'matched', b.dataset.h); toast('도움을 요청했어요'); $('mDlg').close(); renderMatch(); renderHome(); showSeg('mx', 'mx-', 'mine') });
function showCert(m) { $('certBox').innerHTML = certHTML(m, helpers.find(h => h.id === m.helper)); $('certDlg').showModal() }
$('certPrint').onclick = () => print();

/* ================= 지원: RAG 챗봇 · 빠른 신청 ================= */
$('qa').innerHTML = QA.map(([t, s]) => `<button data-apply-type="${t}">${t}<small>${s}</small></button>`).join('');
function applyForm(type) {
  if (!user) return openLogin();
  const c = todayTT();
  addMsg('supChat', 'a', `<b>${esc(type)} 신청</b><form class="f" data-apform="${esc(type)}" style="margin-top:8px">
    <div class="grid2"><label>과목${c.length ? `<select name="course">${c.map(x => `<option>${esc(x.c)} (${esc(x.room)})</option>`).join('')}<option>전체 과목</option></select>` : '<input type="text" name="course" required placeholder="예: 자료구조">'}</label><label>담당 교수<input type="text" name="prof" placeholder="예: 김OO 교수"></label></div>
    <label>필요한 내용<textarea name="detail" placeholder="예: 기말고사 답안 작성 시간을 1.5배로 늘려 주세요. 손 떨림으로 필기가 느려요."></textarea></label>
    <button class="btn y sm">AI로 신청서 · 이메일 초안 만들기</button></form>`);
}
const SYS_DRAFT = `너는 장애학생지원센터에 낼 편의지원 신청서와 담당 교수에게 보낼 협조 요청 이메일을 쓰는 AI다.
- [검색된 문서]의 절차에 맞춰 쓴다. 학생이 쓴 내용 외의 진단명이나 사실을 지어내지 않는다.
- form: 신청서 본문(항목: 신청인, 과목, 신청 편의, 필요 사유, 요청 기간). 정중하고 간결하게.
- email: 교수에게 보내는 이메일. 존댓말, 6~8문장, 장애 정보는 필요한 만큼만, 센터 확인 후 발송된다는 문장 포함.
반드시 JSON 하나만 출력한다. {"form":"","email_subject":"","email_body":""}`;
$('supChat').addEventListener('submit', async e => {
  const f = e.target.closest('[data-apform]'); if (!f) return; e.preventDefault();
  const type = f.dataset.apform, fd = Object.fromEntries(new FormData(f)), docs = retrieve(type, 2);
  f.querySelector('button').disabled = true; f.querySelector('button').textContent = 'AI가 초안을 쓰는 중…';
  const { out } = await run({
    input: `${type} 신청 · ${fd.course}`, context: [{ t: '절차 문서 검색', d: docs.map(d => d.title).join(' / ') }, { t: '학생 맥락', d: stu() }], system: SYS_DRAFT,
    user: `${stu()}\n신청 종류: ${type}\n과목: ${fd.course}\n담당 교수: ${fd.prof || '(미입력)'}\n학생이 쓴 내용: ${fd.detail || '(없음)'}\n\n[검색된 문서]\n${docsCtx(docs)}`,
    demo: () => ({
      form: `[편의지원 신청서]\n신청인: ${user?.name || ''} (${user?.email || ''})\n과목: ${fd.course}\n담당 교수: ${fd.prof || ''}\n신청 편의: ${type}\n필요 사유: ${fd.detail || prof().label + ' 학생으로 수업 참여에 편의가 필요함'}\n요청 기간: 이번 학기\n\n위와 같이 편의 제공을 신청합니다.`,
      email_subject: `[장애학생 편의지원 협조 요청] ${fd.course.split(' (')[0]} · ${type}`,
      email_body: `${fd.prof || '교수님'}께,\n\n안녕하세요. ${fd.course.split(' (')[0]} 수업을 듣는 ${user?.name || ''}입니다. 장애학생지원센터를 통해 ${type}을(를) 요청드리고자 연락드립니다.\n${fd.detail || ''}\n이 요청은 센터 담당자의 확인을 거쳐 발송되며, 필요하시면 센터에서 관련 안내를 드릴 예정입니다. 바쁘신 중에 살펴봐 주셔서 감사합니다.\n\n${user?.name || ''} 드림`
    })
  });
  f.outerHTML = `<div class="draft" data-type="${esc(type)}" data-course="${esc(fd.course)}" data-prof="${esc(fd.prof)}" data-detail="${esc(fd.detail)}"><label>신청서 초안<textarea class="d-form">${esc(out.form)}</textarea></label><label style="margin-top:8px">교수님께 보낼 이메일 제목<input type="text" class="d-subj" value="${esc(out.email_subject)}"></label><label>이메일 본문<textarea class="d-body">${esc(out.email_body)}</textarea></label><button class="btn y sm" data-submit>센터에 제출</button></div>`;
  say('신청서와 이메일 초안을 만들었어요. 확인하고 제출해 주세요.');
});
$('supChat').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.applyType) applyForm(b.dataset.applyType);
  if (b.hasAttribute('data-submit')) {
    const d = b.closest('.draft');
    supports.unshift({ id: uid('s'), student: user?.name || '익명', email: user?.email, type: d.dataset.type, course: d.dataset.course, prof: d.dataset.prof, detail: d.dataset.detail, status: '접수', t: Date.now(), draft: { form: d.querySelector('.d-form').value, subject: d.querySelector('.d-subj').value, body: d.querySelector('.d-body').value } });
    DB.save('supports', supports, 'new'); d.innerHTML = `<b>제출했어요.</b> 내 신청에서 진행 상황을 볼 수 있어요.`; renderSup(); toast('센터에 제출했어요'); say('센터에 제출했어요.');
  }
});
$('qa').onclick = e => { const b = e.target.closest('[data-apply-type]'); if (b) applyForm(b.dataset.applyType) };
function renderSup() {
  const mine = user ? supports.filter(s => !s.sample && s.student === user.name)
    : supports.filter(s=>s.sample).slice(0,6);
  $('supMine').innerHTML = mine.map(s => `<div class="mc"><div class="top"><span class="cat">${s.sample?'예시 · ':''}${esc(s.type)}</span><span class="status ${esc(s.status.split(' ')[0])}">${esc(s.status)}</span><span class="note">${ago(s.t)}</span></div><b>${esc(s.course)}</b><div>${esc(s.detail)}</div>${s.reply ? `<div class="card" style="margin-top:8px"><b>센터 답변</b><div>${esc(s.reply)}</div></div>` : ''}</div>`).join('') || emptyHTML('doc', '신청 내역이 없어요');
}

/* ================= 프로필 ================= */
let activityType = '전체';
function logout() {
  localStorage.removeItem('bef.user');
  $('loginForm').reset();
  $('signinForm').reset();
  user = null;
  switchAccount();
  syncV();
  renderAll();
  tab('home');
  toast('로그아웃했어요');
}
$('pfOut').onclick = logout;

function editProfile() {
  const helper = isHelper(user);
  const picked = helper ? meHelper()?.skills || user.skills : user.needs;
  $('pfNeedsTitle').textContent = helper ? '제공할 수 있는 도움' : '필요한 도움';
  $('pfNeeds').innerHTML = (helper ? SKILLS : NEEDS).map(n =>
    `<label><input type="checkbox" value="${esc(n)}" ${picked?.includes(n) ? 'checked' : ''}>${esc(n)}</label>`
  ).join('');
  $('pfContact').hidden = helper;
  $('pfGuard').value = user.guardian || '';
  sheet('pfDialog');
}
$('pfForm').onsubmit = e => {
  e.preventDefault();
  if (!user) return;
  const picks = [...$('pfNeeds').querySelectorAll('input:checked')].map(i => i.value);
  if (isHelper(user)) {
    user.skills = picks;
    const h = meHelper();
    if (h) { h.skills = picks; DB.save('helpers', helpers) }
  } else {
    user.needs = picks;
    user.guardian = $('pfGuard').value.trim();
  }
  setUser(user);
  fillForm();
  renderMatch();
  $('pfDialog').close();
  toast('저장했어요');
};

function renderClassPreview() {
  const c = nextClass();
  $('pfTimetable').innerHTML = `<span class="pfIcon">${IC.cal}</span><span>
    <small>${c ? '다음 수업 · ' + esc(c.when) : '내 시간표'}</small>
    <b>${c ? esc(c.c) : 'AI로 시간표 만들기'}</b>${c?.room ? `<span>${esc(c.room)}</span>` : ''}
  </span>${IC.chev}`;
}

function renderProfile() {
  const helper = isHelper(user), h = meHelper();
  const mine = user ? matches.filter(m => !m.sample && (m.by === user.name || (user.hid && m.helper === user.hid)))
    : matches.filter(m => m.sample && m.status === 'done').sort((a,b) => b.when-a.when).slice(0,4);
  const events = user ? meetups.filter(m => !m.sample && m.members.includes(user.name)) : [];
  const requests = user ? supports.filter(s => !s.sample && s.student === user.name) : [];
  const done = mine.filter(m => m.status === 'done');
  const ok = done.filter(m => m.approved || m.cert);
  const wait = done.length - ok.length + mine.filter(m => m.status === 'ended').length;
  const stats = helper
    ? [['봉사시간', ok.reduce((a,m) => a + Number(m.hours || 0), 0)], ['마일리지 대상', ok.length], ['승인 대기', wait]]
    : [['받은 도움', done.length], ['참여 행사', events.length], ['편의지원 신청', requests.length]];
  const rating = h && Number.isFinite(h.manner) ? `<span class="pfRating" aria-label="매너 별점 5점 만점에 ${h.manner.toFixed(1)}점" role="img"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2 3.15 6.39 7.05 1.02-5.1 4.97 1.2 7.02L12 18.09 5.7 21.4l1.2-7.02-5.1-4.97 7.05-1.02Z"/></svg>${h.manner.toFixed(1)}</span>` : '';
  const identity = user ? `<div class="pfIdentity">
    <span class="pfAvatar" aria-hidden="true">${esc(user.name[0])}</span>
    <div class="pfName"><div class="row"><h2>${esc(user.name)}</h2>${rating}</div><p>${esc(user.email)}</p></div>
    <button class="pfEdit" id="pfEdit" aria-label="프로필 편집" aria-haspopup="dialog">
      ${svg('<path d="M15 5l4 4M4 20l4.5-1L20 7.5a2.83 2.83 0 0 0-4-4L4.5 15Z"/>')}<span>프로필 편집</span></button>
    </div><button class="pfLogout" id="pfMobileOut">${$('pfOut').innerHTML}</button>
    <dl class="pfStats">${stats.map(([title,n]) => `<div><dt>${title}</dt><dd>${n}</dd></div>`).join('')}</dl>`
    : `<div class="pfIdentity"><span class="pfAvatar" aria-hidden="true">${IC.heart}</span>
      <div class="pfName"><h2>내 활동 모아보기</h2><p>로그인하고 활동 기록을 확인하세요.</p></div>
      <button class="btn sm" id="pfLogin">로그인</button></div>`;

  const records = [
    ...mine.map(m => ({
      type:'도움', icon:'heart', title:m.title, time:m.when, detail:m.hours ? m.hours + '시간' : m.cat,
      status:m.status === 'done' ? (m.cert || m.approved ? '승인 완료' : '승인 대기') : FLOW.find(f => f[0] === m.status)?.[1],
      cert:user && m.cert && m.status === 'done' ? m.id : null
    })),
    ...events.map(m => ({type:'행사', icon:'cal', title:m.title, time:m.when, detail:m.kind, status:m.when > Date.now() ? '참여 예정' : '종료'})),
    ...requests.map(s => ({type:'편의지원', icon:'doc', title:s.course || s.type, time:s.t, detail:s.course ? s.type : '', status:s.status}))
  ].sort((a,b) => b.time - a.time);
  const types = ['전체', '도움', '행사', '편의지원'];
  $('pfBox').innerHTML = `<div class="pfSummary card">${identity}</div>
    <button id="pfTimetable"></button>
    ${user || records.length ? `<section class="pfHistory card">
      <h2>활동 내역${user ? '' : ' 예시'}</h2>
      ${user ? `<div class="pfFilters" role="group" aria-label="활동 종류">${types.map(t =>
        `<button data-type="${t}">${t}</button>`).join('')}</div>` : ''}
      <div id="pfList"></div></section>` : ''}
    ${user && DEBUG ? '<button class="btn alt" id="pfSet">개발자 설정</button>' : ''}`;
  if (user) {
    $('pfEdit').onclick = editProfile;
    $('pfMobileOut').onclick = logout;
  } else $('pfLogin').onclick = () => $('inBtn').click();
  if ($('pfSet')) $('pfSet').onclick = openSettings;
  renderClassPreview();
  $('pfTimetable').onclick = () => tab('timetable');
  if (!$('pfList')) return;
  function showRecords(type) {
    activityType = type;
    $('pfBox').querySelectorAll('[data-type]').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === type));
    const items = records.filter(r => type === '전체' || type === r.type);
    const [target, label] = type === '행사' ? ['together','행사 둘러보기'] : type === '편의지원' ? ['support','편의지원 보기'] : ['match','도움 둘러보기'];
    $('pfList').innerHTML = items.map(r => `<div class="pfRecord">
      <span class="pfIcon">${IC[r.icon]}</span><div><b>${esc(r.title)}</b>
      <small>${esc(r.type)} · ${fmtDate(r.time)}${r.detail ? ' · ' + esc(r.detail) : ''}</small></div>
      ${r.cert ? `<button class="btn alt sm" data-cert="${esc(r.cert)}">확인서</button>` : `<span class="status">${esc(r.status)}</span>`}</div>`).join('')
      || `<div class="pfEmpty"><p>아직 ${type === '전체' ? '활동' : type} 내역이 없어요.</p><button class="link" id="pfExplore">${label} ${IC.chev}</button></div>`;
    if ($('pfExplore')) $('pfExplore').onclick = () => tab(target);
    $('pfList').querySelectorAll('[data-cert]').forEach(b => b.onclick = () => showCert(mine.find(m => m.id === b.dataset.cert)));
  }
  $('pfBox').querySelectorAll('[data-type]').forEach(b => b.onclick = () => showRecords(b.dataset.type));
  showRecords(user ? activityType : '전체');
}

/* ================= 설정, 단축키, 실시간 반영 ================= */
function openSettings() { $('prov').value = S.prov; $('base').value = S.base; $('model').value = S.model; $('apikey').value = S.key; $('dlg').showModal() }
/* 개발자 설정은 주소에 ?debug 를 붙였을 때만 열린다. 평소에는 AI 상태를 누르면 연결을 다시 확인한다 */
const DEBUG = /[?&]debug/.test(location.search);
$('aiStat').onclick = () => DEBUG ? openSettings() : AI.init().then(syncHeader); $('aiStat').style.cursor = 'pointer';
$('dlg').onclose = () => { if ($('dlg').returnValue !== 'save') return; saveSettings({ prov: $('prov').value, base: $('base').value || 'https://api.openai.com/v1', model: $('model').value.trim(), key: $('apikey').value.trim() }); syncHeader() };
addEventListener('keydown', e => {
  if (screenVoice.active) {
    if (e.key === 'Escape') screenVoice.stop();
    if (e.code === 'Space' && !e.repeat && !/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); screenVoice.toggle() }
    return;
  }
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  const i = '123456'.indexOf(e.key); if (i >= 0) return tab(['home','together','match','support','assist','report'][i]);
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); micToggle() }
  else if ((e.key === 'c' || e.key === 'C') && $('v-eye').classList.contains('on')) $('snap').click();
  else if (e.key === 'n' || e.key === 'N') goStep(stepIdx + 1);
  else if (e.key === 'r' || e.key === 'R') say(voice.last);
  else if (e.key === 'Escape') hush();
});
onBus(ev => {
  if(ev.type==='storage' && ev.data==='user' && getUser()?.email!==user?.email) {
    user=getUser(); switchAccount(); syncV();
  }
  if(ev.type==='storage' && ev.data===ttKey()) { TT=savedClasses(); schedule.render(); renderHome(); volunteers.render() }
  if (ev.type === 'ai') syncHeader();
  if (ev.type === 'aistat') { AI.stats = ev.data; syncHeader() }
  if ((ev.type === 'db' || ev.type === 'storage') && !ev.local) { reload(); renderAll(); recheckRoute() }
});
function renderAll() { syncHeader(); renderHome(); renderTogether(); renderReps(); fillForm(); renderMatch(); renderSup(); renderProfile(); map.reports = reports; map.sos = sos; map.blocks = blocks(); map.draw() }

if (/[?&]debug/.test(location.search)) $('aiPanel').hidden = false;
renderAll();
const h0 = location.hash.slice(1);
if (user?.type === 'blind' || voicePreview) syncV();
else tab(VIEWS.includes(h0) ? h0 : 'home');
addEventListener('hashchange', () => { const h = location.hash.slice(1); if(h==='voice') return vScreen(false); if(screenVoice.active) return history.replaceState(null,'','#voice'); if (VIEWS.includes(h) && !$('v-' + h).classList.contains('on')) tab(h) });
/* 로그인하지 않아도 둘러볼 수 있다. 누가 했는지 알아야 하는 동작(요청, 수락, 등록, 제보, 신청)을 누를 때만 가입을 안내한다 */

AI.init().then(syncHeader);
const mapReady=initMap().then(() => { if (ROUTE) map.draw(); autoGPS(); renderTogether() });
loadFac();

setInterval(()=>{
  if(document.hidden) return;
  if($('v-timetable').classList.contains('on')) schedule.renderNext();
  if($('v-profile').classList.contains('on')) renderClassPreview();
  if($('v-home').classList.contains('on')) renderHome();
},60000);

/* 음성 전용 화면에서는 탭·대화상자 대신 결과를 말한다. 건물 출발은 미리보기, 실시간은 GPS만 사용한다. */
async function voiceRoute(request, current) {
  const { to, from, room, lead = '', floor } = request;
  clearVoiceRoute();
  const dest = PL[to];
  if (request.trip?.from && floor) {
    const plan = indoorPlan(request.trip, request.mode === 'wheel', id => PLACE_NAME[id]);
    if (plan && !plan.outdoor) return say(plan.text);
  }
  if (!dest) {
    voiceTrip = { from, missing:true };
    return say('어디로 갈까요? 건물 이름을 말해 주세요.');
  }
  if (!OSM) await mapReady;
  if (!current()) return;
  if (!dest.ll || (from && !PL[from]?.ll)) return say(lead + ' 이 건물의 지도 위치를 확인할 수 없어요.');
  if (from === to) return say(lead + ' 출발지와 목적지가 같아요. ' + (elevatorAdvice(to, floor, dest.name) || '실내 경로는 확인할 수 없어요.'));
  if (!from) {
    await gpsFix();
    if (!current()) return;
    if (!usableFix(GPS, gpsAcc, gpsAt)) {
      voiceTrip = request;
      return say(`${lead} ${dest.name}까지 위치를 확인할 수 없어요. 출발할 건물이나 정문을 말해 주세요.`);
    }
  }
  const start = from ? PL[from].ll : GPS;
  const result = routeTo(dest, { start, mode:request.mode || 'safe', speed:PROFILES.blind.speed, clock:true, blocks:blocks() });
  const warning = routeWarning(result);
  if (warning) return say(lead + ' ' + warning);
  const entry = result.steps[0];
  const gap = dist(start, entry.at);
  if (!from && gap > 30) return say('현재 위치에서 보행로까지 연결을 확인할 수 없어요. 가까운 건물에서 출발하는 경로를 요청해 주세요.');
  const card = document.createElement('div');
  if (room) card.dataset.classRoom = room;
  manualStart = !!from;
  $('startSel').value = from || 'gps';
  showRoute(result, card);
  if (!from) navStart(card, false, true);
  else goStep(0, true);
  const alert = result.avoided.length ? '통제 구간을 우회해요.' : '';
  const intro = from ? `${PL[from].name} 출발 미리보기.` : `현재 위치 기준, 오차 약 ${gpsAcc}미터.`;
  const first = readStep(result, 0, spokenStep);
  const info = floor ? elevatorAdvice(to, floor, dest.name) : '';
  return say([lead, intro, spokenRoute(result), alert, first, info,
    from ? '다음 단계 또는 실시간 안내라고 말해 주세요.' : ''].filter(Boolean).join(' '));
}

function voiceBrowse(lines, empty) {
  voiceList = lines;
  voiceIndex = 0;
  if (!lines.length) return say(empty);
  return say(`${lines.length}건. ${lines[0]}${lines.length > 1 ? ' 다음 항목이라고 말하면 이어서 읽어요.' : ''}`);
}

async function voiceCommand(q, current) {
  const s = compact(q);
  if (/^(그만|멈춰|안내끝|안내종료|안내그만|중지|길안내(중지|종료|멈춰|그만)|취소해줘)$/.test(s)) {
    VP = null; clearVoiceRoute(); return say('안내를 멈췄어요.');
  }
  if (/^(다시|반복|다시말해줘|다시들려줘|뭐라고)$/.test(s)) return say(voice.last);
  if (/살려|위급|응급상황|쓰러|SOS|에스오에스|긴급호출/i.test(s)) {
    VP = null;
    voiceTrip = null;
    if (!user || !DB.shared) return say('긴급 신고는 119에 직접 전화해 주세요. 센터 연결을 확인하지 못했어요.');
    return vConfirm('119에 직접 전화해 주세요. 이름과 확인 가능한 위치를 센터 긴급 목록에 등록할까요?', () => {
      const ll = usableFix(GPS,gpsAcc,gpsAt) ? GPS : null;
      sos.unshift({id:uid('sos'),t:Date.now(),who:user.name,type:prof().label,ll,where:ll ? gpsPlace()?.place.name || ll.join(', ') : '위치 미확인',status:'active'});
      DB.save('sos',sos,'sos');
      return '센터 등록을 요청했어요. 수신은 확인되지 않았어요. 119에 자동으로 신고되지는 않아요.';
    });
  }
  if (/^(도움말|사용법|뭐할수있어|메뉴|홈|기능|어떻게써)/.test(s)) { VP = null; voiceTrip = null; return say(voiceHelp) }
  if (/^(음성모드종료|일반화면으로전환)$/.test(s)) return vScreen(true);
  if (/^(취소|아니|아니요|아뇨)$/.test(s)) { VP = null; voiceTrip = null; return say('취소했어요.') }
  if (/^로그아웃/.test(s) && user) return vConfirm('로그아웃할까요?', () => { logout(); return '' });
  if (VP?.kind === 'confirm') {
    if (V_YES.test(s)) return vAct(q,current);
    VP = null;
  }
  if (/^(다음항목|다음공고|다음일정|이전항목|이전공고|다음수업읽기)/.test(s)) {
    const i = voiceIndex + (s.startsWith('이전') ? -1 : 1);
    if (!voiceList[i]) return say('더 읽을 항목이 없어요.');
    voiceIndex = i;
    return say(voiceList[i]);
  }
  if (/^(다음|다음단계|다음안내|이전|이전단계|직전단계|지금단계|현재단계|다음방향)(알려줘|읽어줘|요)?$/.test(s)) {
    if (!ROUTE?.steps) return say('먼저 목적지를 말해 주세요.');
    const delta = s.startsWith('다음') ? 1 : /이전|직전/.test(s) ? -1 : 0;
    const i = Math.min(ROUTE.steps.length - 1, Math.max(0, stepIdx + delta));
    if (!NAV.on) goStep(i, true);
    return say(`${NAV.on && delta ? '미리보기. ' : ''}${i+1}단계. ${readStep(ROUTE,i,spokenStep)}`);
  }
  if (/남은거리|얼마나남|얼마나더|남은시간|도착시간|경로요약/.test(s)) {
    if (!ROUTE?.steps) return say('안내 중인 경로가 없어요.');
    if (!NAV.on) return say('미리보기 경로예요. ' + spokenRoute(ROUTE));
    if (!usableFix(GPS,gpsAcc,gpsAt)) return say('위치 신호를 확인하고 있어요.');
    const remaining = routeTo(ROUTE.dest,{start:GPS,mode:ROUTE.mode,clock:true,speed:PROFILES.blind.speed,blocks:blocks()});
    return say(routeWarning(remaining) || '현재 위치에서 ' + spokenRoute(remaining));
  }
  if (/^(안내시작|시작|실시간안내|따라가기|출발|다시찾아|경로재탐색|계단없는길|최단거리)(해줘|로|로안내해줘)?$/.test(s) && ROUTE?.dest) {
    const mode = s.startsWith('계단') ? 'wheel' : s.startsWith('최단') ? 'short' : ROUTE.mode;
    return voiceRoute({to:ROUTE.dest.id,room:routeCard?.dataset.classRoom,mode}, current);
  }
  if (/^(여기(가|는)?어디|지금어디|내위치|현재위치|위치확인|나는어디)/.test(s) && !/에서|까지|경로|길안내/.test(s)) {
    await gpsFix();
    if (!current()) return;
    if (!usableFix(GPS,gpsAcc,gpsAt)) return say('지금 위치를 확인할 수 없어요. 위치 권한과 GPS 신호를 확인해 주세요.');
    const near = PLACES.filter(p => p.ll).sort((a,b) => dist(a.ll,GPS)-dist(b.ll,GPS))[0];
    return say(`${gpsPlace()?.place.name || near.name} 근처로 추정돼요. 위치 오차는 약 ${gpsAcc}미터예요.`);
  }
  if (user && VP?.kind === 'slot') {
    if (!/길안내|경로|가는길|다음강의|다음수업|시간표|내활동|도움게시판|학사일정|채용정보|교외봉사|카메라|까지안내/.test(s)) return vAct(q,current);
    VP = null;
  }
  if (voiceTrip) {
    const pending = voiceTrip;
    voiceTrip = null;
    if (pending.addClass && /시|:|요일/.test(s) && !/길안내|경로|시간표/.test(s)) return addVoiceClass(q,current);
    const place = parseTrip(s,PLACES)?.to.id;
    if (!pending.addClass && place && !/까지|길안내|가는길|다음강의|제보|도움|동행|신청|등록|시간표/.test(s)) {
      return voiceRoute(pending.missing ? {...pending,missing:false,to:place} : {...pending,from:place}, current);
    }
  }
  if (VP?.kind === 'events' && /번|첫|둘|셋/.test(s)) {
    if (!user) return say('행사 동행은 로그인 후 신청할 수 있어요.');
    if (/길|안내|가자/.test(s)) {
      const event = VP.list[+(s.match(/[123]/)?.[0] || 1)-1];
      VP = null;
      if (event) return voiceRoute({to:event.place,lead:event.title+'.'},current);
    }
    return vAct(q,current);
  }
  VP = null;
  const request = routeRequest(q,PLACES);
  if (request?.classroom || classCommand(q) === 'info') {
    const c = nextClass();
    if (!c) return say('등록된 수업이 없어요. 수업 추가라고 말해 주세요.');
    if (!request?.classroom) return say(classText(c));
    if (!c.p) {
      clearVoiceRoute();
      voiceTrip = {missing:true, from:request.from, room:c.room, lead:classText(c)};
      return say(classText(c) + (c.room?.includes('학술/문화관') ? ' 학술관과 문화관 중 어느 건물로 안내할까요?' : ' 목적지 건물 이름을 말해 주세요.'));
    }
    return voiceRoute({to:c.p,from:request.from,room:c.room,lead:classText(c)},current);
  }
  if (request) return voiceRoute({...request,mode:/계단없|계단피/.test(s) ? 'wheel' : 'safe'},current);
  const jobsFilter = jobCommand(q) || (/^(채용정보|일자리|채용공고)/.test(s) && {});
  const volunteerFilter = volunteerCommand(q) || (/^(교외봉사|봉사활동|봉사공고)/.test(s) && {});
  if (jobsFilter || volunteerFilter) {
    const view = jobsFilter ? jobs : volunteers;
    const message = await view.show(jobsFilter || volunteerFilter);
    if (!current()) return;
    return voiceBrowse(view.spoken(),message);
  }
  if (/학사일정|학사달력|학사정보/.test(s)) return voiceBrowse(acadNext(20).map(a => `${a.t}. ${a.s}부터 ${a.e}까지.`), '다가오는 학사일정이 없어요.');
  if (/(시간표|수업|강의)(에|을|를)?(추가|등록|입력)|시간표에.*넣어/.test(s)) {
    if (!/시|:/.test(s.replace('시간표',''))) {
      voiceTrip = { addClass:true };
      return say('과목과 요일, 시작과 종료 시간, 강의실을 말해 주세요.');
    }
    return addVoiceClass(q,current);
  }
  if (/시간표|오늘수업|내일수업|오늘강의|내일강의|요일수업/.test(s)) {
    const day = /오늘|내일/.test(s) ? week[(campusClock().day + Number(s.includes('내일')))%7] : s.match(/([월화수목금토일])요일/)?.[1];
    const rows = TT.filter(c => !day || c.d === day).sort(compare);
    if (/삭제|지워/.test(s)) {
      const found = rows.filter(c => s.includes(compact(c.c)));
      if (found.length !== 1) return say('삭제할 수업 하나의 요일과 과목명을 함께 말해 주세요.');
      return vConfirm(classText(found[0]) + ' 삭제할까요?', () => saveSchedule(TT.filter(c=>c!==found[0])) ? '삭제했어요.' : '저장하지 못했어요.');
    }
    return voiceBrowse(rows.map(classText), '해당 수업이 없어요. 수업 추가라고 말해 주세요.');
  }
  if (/행사|축제|특강|전시|공연/.test(s) && !/동행|같이|도움요청|등록/.test(s)) return vEvents();
  if (/제보목록|제보현황|제보읽어|통제|공사현황|고장목록|막힌길/.test(s)) {
    const p = placeIn(q);
    return voiceBrowse([...blocks().filter(b=>!p||p===b.place).map(b=>b.label),...openReps().filter(r=>!p||p===r.place).map(r=>PLACE_NAME[r.place]+'. '+r.summary)],'등록된 통제나 제보가 없어요.');
  }
  if (/카메라|표지판읽|간판읽|글자읽|앞에뭐|주변설명/.test(s)) {
    return vConfirm('카메라로 사진 한 장을 찍어 AI로 보낼까요?', next => voicePhoto(s,next));
  }
  if (/도움게시판|도움목록|열린요청|요청목록/.test(s)) {
    return voiceBrowse(matches.filter(m=>m.status==='open').map(m=>`${m.sample?'예시. ':''}${m.title}. ${PLACE_NAME[m.place]}, ${spokenWhen(m.when)}.`),'진행 중인 요청이 없어요.');
  }
  if (/내활동|내정보|프로필|설정|봉사시간조회|활동확인서/.test(s)) {
    if (!user) return say('내 활동은 로그인 후 들을 수 있어요.');
    const mine = matches.filter(m=>!m.sample && (m.by===user.name || (user.hid && m.helper===user.hid)));
    const done = mine.filter(m=>m.status==='done' && (m.approved||m.cert));
    const events = meetups.filter(m=>!m.sample && m.members.includes(user.name));
    return say(`${user.name}님. ${prof().label} 프로필. 도움 활동 ${mine.length}건, 행사 ${events.length}건, 승인된 활동 ${done.length}건. ${isHelper(user)?'인정 시간 '+done.reduce((n,m)=>n+Number(m.hours||0),0)+'시간.':''} 내 요청 상태도 물어보세요.`);
  }
  if (/편의지원.*(내역|결과|상태)|신청내역/.test(s)) {
    return voiceBrowse(supports.filter(a=>user && !a.sample && a.student===user.name).map(a=>`${a.course}. ${a.type}. ${a.status}. ${a.reply||''}`),'확인할 편의지원 신청이 없어요.');
  }
  if (/^(도움|도움요청|동행|편의지원|제보)$/.test(s)) return say(s==='제보' ? '건물과 불편한 점을 말하고 제보해 줘라고 해 주세요.' : s==='편의지원' ? '시험 시간 연장, 강의자료 사전 제공, 이동 지원 등을 신청할 수 있어요.' : '언제, 어디서, 어떤 도움이 필요한지 말해 주세요. 예를 들어 내일 두 시에 도서관 동행을 구해 줘.');
  if (user) {
    const act = vAct(q,current);
    if (act) return act;
  } else if (/요청|신청|제보|동행/.test(s)) return say('개인 요청은 로그인 후 이용할 수 있어요.');
  const place = parseTrip(s,PLACES)?.to;
  if (place) {
    const info = elevatorAdvice(place.id,place.floor,PLACE_NAME[place.id]) || placeInfo(PL[place.id]);
    return say(PLACE_NAME[place.id] + '. ' + (info || '등록된 시설 정보가 없어요.'));
  }
  const doc = retrieve(q,1)[0];
  if (doc?.score > 0) return say(doc.title + '. ' + doc.text);
  return say('다시 말씀해 주세요. 가능한 기능을 들으려면 도움말이라고 말해 주세요.');
}

async function addVoiceClass(q,current) {
  let classes;
  try { classes = await detectText(q) }
  catch (err) { if (current()) return say(err.message); return }
  if (!current()) return;
  if (classes.length > 4) return say('한 번에 네 수업까지 나눠 말해 주세요.');
  const problem = classes.map(c=>issue(c,[...TT,...classes])).find(Boolean);
  if (problem) return say(problem + '. 과목, 시간과 요일을 확인하고 다시 말해 주세요.');
  return vConfirm(classes.map(classText).join(' ') + ' 시간표에 추가할까요?', () => {
    const merged = [...TT,...classes].sort(compare);
    if (merged.some(c=>issue(c,merged))) return '기존 수업과 겹쳐 저장하지 않았어요.';
    return saveSchedule(merged) ? '시간표에 추가했어요.' : '저장하지 못했어요.';
  });
}

async function voicePhoto(s,current) {
  if (!navigator.mediaDevices?.getUserMedia || AI.mode()==='demo') return '카메라 또는 AI 연결을 확인해 주세요.';
  let camera;
  const video = document.createElement('video');
  video.muted = video.playsInline = true;
  try {
    camera = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}});
    if (!current()) return;
    video.srcObject = camera;
    await video.play();
    if (!current()) return;
    const img = await grab(video);
    camera.getTracks().forEach(t=>t.stop());
    if (!current()) return;
    const mode = MODES.find(m => m.id === (/간판|글자|표지판/.test(s) ? 'read' : 'scene'));
    const {out} = await run({input:'주변 읽기',system:mode.sys+EYE_FMT, user:'사진을 설명해 주세요. 이동 가능 여부는 단정하지 마세요.',img,demo:()=>NO_AI});
    if (current()) return out.speech || '다시 촬영해 주세요.';
  } catch { return '카메라 권한과 연결을 확인해 주세요.' }
  finally { camera?.getTracks().forEach(t=>t.stop()); video.srcObject = null }
}
