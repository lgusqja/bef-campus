/* 베프캠퍼스 공통 모듈: 저장소, 사용자, AI 연결, 음성, 처리 과정 패널, 탭 간 실시간 알림 */
export const $ = i => document.getElementById(i);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const store = {
  get(k, d) { try { const v = localStorage.getItem('bef.' + k); return v ? JSON.parse(v) : d } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem('bef.' + k, JSON.stringify(v)) } catch (e) { } }
};
export const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const DAYS = '일월화수목금토';
export const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') };
export function ago(t) { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? '방금' : m < 60 ? m + '분 전' : m < 1440 ? Math.round(m / 60) + '시간 전' : Math.round(m / 1440) + '일 전' }
export function fmtDate(t) { const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}` }

/* 사용자 앱과 관리자 웹이 같은 브라우저 저장소를 함께 쓴다. 다른 탭의 변경은 BroadcastChannel로 바로 반영한다. */
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('bef-campus') : null;
const listeners = [];
export function onBus(fn) { listeners.push(fn) }
export function emit(type, data) { bc?.postMessage({ type, data }); listeners.forEach(f => f({ type, data, local: true })) }
bc && (bc.onmessage = e => listeners.forEach(f => f(e.data)));
addEventListener('storage', e => { if (e.key?.startsWith('bef.')) listeners.forEach(f => f({ type: 'storage', data: e.key.slice(4) })) });

/* ---------- 데이터 묶음 (시드 + 저장) ---------- */
import { SEED, SEED_VERSION } from './seed.js';
/* 시드가 바뀌면 예전 시연 데이터(지어낸 제보 등)를 지운다. 로그인과 설정은 남긴다 */
if (store.get('seedv', 0) !== SEED_VERSION) { Object.keys(SEED).forEach(k => localStorage.removeItem('bef.' + k)); store.set('seedv', SEED_VERSION) }
export const DB = {
  load(k) { return store.get(k, null) ?? structuredClone(SEED[k]) },
  save(k, v, why) { store.set(k, v); emit('db', { k, why }); push(k, v) },
  reset() { Object.keys(SEED).forEach(k => { localStorage.removeItem('bef.' + k); push(k, structuredClone(SEED[k])) }); emit('db', { k: '*' }) },
  shared: false,
  /* 둘러보기용 예시 데이터를 넣거나(sample 표시) 지운다 */
  /* 예시(sample: true) 항목만 지운다. 넣는 건 scripts/seed-demo.mjs */
  clearSample() { for (const k of ['reports', 'matches', 'helpers', 'supports', 'posts', 'sos', 'closures', 'meetups']) { const v = this.load(k) || []; if (v.some(x => x.sample)) this.save(k, v.filter(x => !x.sample)) } }
};
/* 기기 간 공유: 서버(/api/db)에 저장소가 있으면 저장할 때 올리고 3초마다 바뀐 것을 받아 온다.
   서버가 없거나 저장소가 없으면 조용히 브라우저 저장소만 쓴다(같은 브라우저의 탭끼리는 BroadcastChannel로 공유). */
const SHARED = ['reports', 'matches', 'helpers', 'supports', 'posts', 'sos', 'closures', 'meetups'];
let ver = store.get('dbver', {}), pushing = 0;
async function push(k, v) {
  if (!DB.shared || !SHARED.includes(k)) return;
  pushing++;
  try { const r = await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, value: v }) }); const j = await r.json(); if (j.v) { ver[k] = j.v; store.set('dbver', ver) } } catch (e) { }
  pushing--;
}
async function pull(first) {
  if (pushing) return;
  try {
    const r = await fetch('/api/db'); if (!r.ok) return; const j = await r.json(); if (!j.persistent) return;
    DB.shared = true; let changed = false;
    for (const k of SHARED) {
      if (j.v[k] === undefined) { if (first) push(k, DB.load(k)); continue }   /* 서버가 비어 있으면 이 기기의 데이터를 올린다 */
      if (j.v[k] !== ver[k]) { store.set(k, j.d[k]); ver[k] = j.v[k]; changed = true }
    }
    if (changed) { store.set('dbver', ver); listeners.forEach(f => f({ type: 'db', data: { k: '*' } })) }
    if (first) emit('shared', true);
  } catch (e) { }
}
pull(true).then(() => setInterval(pull, 3000));

/* ---------- 사용자 ---------- */
export const PROFILES = {
  wheel: { label: '휠체어 이용', needs: '계단 없는 길, 경사로와 엘리베이터, 단차 경고', mode: 'wheel', speed: 1 },
  blind: { label: '시각장애', needs: '화면 대신 음성, 계단과 차도 경고, 방향은 시계 방향으로', mode: 'safe', speed: .8 },
  deaf: { label: '청각장애', needs: '모든 안내를 글자로, 소리 신호 대신 화면 표시', mode: 'short', speed: 1.2 },
  walk: { label: '보행 보조', needs: '계단과 급경사 최소화, 쉬어 갈 곳', mode: 'wheel', speed: .7 },
  none: { label: '일반(도우미)', needs: '특별한 이동 제약 없음', mode: 'short', speed: 1.2 },
};
export const NEEDS = ['휠체어 이동 보조', '시각 안내', '청각·수어', '필기 도우미', '의료적 지원', '대독·대필'];
export const SKILLS = ['휠체어 이동 보조', '시각 안내', '수어 가능', '필기 도우미', '대독·대필', '응급처치 교육 이수'];
export function getUser() { return store.get('user', null) }
export function setUser(u) { store.set('user', u); if (u?.email) { const a = store.get('accounts', {}); a[u.email.toLowerCase()] = u; store.set('accounts', a) } emit('user', u) }
export const isHelper = u => (u || getUser())?.role === 'helper';

/* ---------- 음성 ---------- */
let voiceOn = store.get('voice', true), lastSpeech = '';
export const voice = { get on() { return voiceOn }, set(v) { voiceOn = v; store.set('voice', v); if (!v) hush() }, get last() { return lastSpeech } };
const koVoice = () => window.speechSynthesis?.getVoices?.().find(v => /ko/i.test(v.lang));
/* 말하기 속도: 예전 1.05의 1.5배. 짧은 안내를 빨리 듣고 다음 말을 할 수 있게 한다 */
const RATE = 1.05 * 1.5;
/* 읽기가 끝나면 풀리는 Promise를 돌려준다(연속 음성 대화에서 다음 듣기를 시작할 때 쓴다) */
export function say(text) {
  lastSpeech = text; const live = $('sayLive'); if (live) live.textContent = text;
  if (!voiceOn || !text || !window.speechSynthesis) return Promise.resolve();
  return new Promise(res => {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; const v = koVoice(); if (v) u.voice = v; u.rate = RATE; u.onend = u.onerror = () => res(); speechSynthesis.speak(u); setTimeout(res, Math.min(20000, 1200 + text.length * 110)) } catch (e) { res() }
  });
}
export function hush() { try { speechSynthesis.cancel() } catch (e) { } }

export function toast(msg, kind = '') {
  let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t) }
  t.className = 'toast on ' + kind; t.textContent = msg; clearTimeout(t._h); t._h = setTimeout(() => t.className = 'toast', 3800);
}

/* ---------- AI 연결: 배포 서버(키는 서버 환경변수) → 없으면 데모 ---------- */
/* 시간 제한이 있는 fetch: 응답이 없으면 ms 뒤에 끊는다(멈춘 화면 대신 실패로 처리해 다시 시도할 수 있게) */
export const tfetch = (url, opt = {}, ms = 8000) => fetch(url, { ...opt, signal: AbortSignal.timeout(ms) });
/* API 키는 브라우저에 저장하지 않는다. 개발자 설정에서 넣은 키는 이 탭이 열려 있는 동안만 쓴다 */
export const S = { ...store.get('settings', { prov: 'auto', base: 'https://api.openai.com/v1', model: '' }), key: '' };
if (store.get('settings', null)?.key !== undefined) { const { key, ...rest } = store.get('settings', {}); store.set('settings', rest) }
let server = null;
export const AI = {
  stats: store.get('aistats', { calls: 0, ms: 0 }),
  checking: true,
  async init() { this.checking = true; emit('ai', this.label()); try { const r = await tfetch('/api/ai', {}, 7000); if (r.ok) server = await r.json() } catch (e) { } this.checking = false; emit('ai', this.label()) },
  mode() { if (S.prov === 'auto' || S.prov === 'server') return server?.ok ? 'server' : 'demo'; if (S.prov !== 'demo' && !S.key) return 'demo'; return S.prov },
  label() { return { server: '서버 AI · ' + (server?.model || ''), openai: 'OpenAI 호환 · ' + (S.model || '모델 미지정'), anthropic: 'Anthropic · ' + (S.model || 'claude-haiku-5-5'), gemini: 'Gemini · ' + (S.model || ''), demo: 'AI 미연결 (기본 응답)' }[this.mode()] },
  async ask(system, user, img) {
    const m = this.mode();
    if (m === 'server') {
      const r = await tfetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system, user, image: img ? { mime: img.mime, b64: img.b64 } : null }) }, 30000);
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || ('서버 ' + r.status)); return j.text;
    }
    if (m === 'openai') {
      const content = img ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: img.url } }] : user;
      const r = await fetch(S.base.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.key }, body: JSON.stringify({ model: S.model || 'gpt-4o-mini', temperature: .3, messages: [{ role: 'system', content: system }, { role: 'user', content }] }) });
      if (!r.ok) throw new Error('API ' + r.status); const j = await r.json(); return j.choices[0].message.content;
    }
    if (m === 'anthropic') {
      const content = img ? [{ type: 'image', source: { type: 'base64', media_type: img.mime, data: img.b64 } }, { type: 'text', text: user }] : user;
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': S.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: S.model || 'claude-haiku-5-5', max_tokens: 1200, system, messages: [{ role: 'user', content }] }) });
      if (!r.ok) throw new Error('API ' + r.status); const j = await r.json(); return j.content.map(c => c.text || '').join('');
    }
    if (m === 'gemini') {
      const parts = [{ text: user }]; if (img) parts.push({ inline_data: { mime_type: img.mime, data: img.b64 } });
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${S.model || 'gemini-2.5-flash'}:generateContent?key=${encodeURIComponent(S.key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents: [{ parts }], generationConfig: { temperature: .3, responseMimeType: 'application/json' } }) });
      if (!r.ok) throw new Error('API ' + r.status); const j = await r.json(); return j.candidates[0].content.parts.map(p => p.text).join('');
    }
    throw new Error('demo');
  }
};
export function saveSettings(v) { Object.assign(S, v); const { key, ...rest } = S; store.set('settings', rest); emit('ai', AI.label()) }
export function parseJSON(t) { const s = String(t).replace(/```json|```/g, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); return JSON.parse(s.slice(a, b + 1)) }

/* 처리 과정 패널: 입력 → 맥락(검색 결과 등) → 모델 응답을 단계별로 보여 준다 */
export function pipe(steps) {
  const el = $('pipe'); if (!el) return;
  el.innerHTML = steps.map((s, i) => `<div class="step ${s.st || ''}"><i>${s.st === 'done' ? '✓' : i + 1}</i><div><b>${esc(s.t)}</b>${s.pre ? `<pre>${esc(s.pre)}</pre>` : s.html || esc(s.d || '')}</div></div>`).join('');
}
export let lastPipe = [];
export async function run({ input, context = [], system, user, img, demo, label }) {
  const mode = AI.mode(), t0 = performance.now();
  const base = [{ t: '입력', d: String(input).slice(0, 160), st: 'done' }, ...context.map(c => ({ ...c, st: 'done' }))];
  pipe([...base, { t: AI.label() + '에 요청 중', d: label || '정해진 JSON 형식으로 답하도록 지시했어요', st: 'run' }]);
  let out, used = mode, err = '';
  try { if (mode === 'demo') throw new Error('demo'); out = parseJSON(await AI.ask(system, user, img)) }
  catch (e) { if (e.message !== 'demo') err = e.message; used = 'demo'; await new Promise(r => setTimeout(r, 400)); out = demo() }
  const ms = Math.round(performance.now() - t0);
  AI.stats.calls++; AI.stats.ms = ms; store.set('aistats', AI.stats); emit('aistat', AI.stats);
  lastPipe = [...base, { t: (used === 'demo' ? '기본 응답' : AI.label() + ' 응답') + (err ? ` (AI 연결 실패: ${err})` : '') + ` · ${(ms / 1000).toFixed(1)}초`, pre: JSON.stringify(out, null, 2), st: 'done' }];
  pipe(lastPipe);
  return { out, used, ms };
}

/* ---------- 이미지 ---------- */
export async function toImg(blob) { const url = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob) }); return { blob, url, mime: blob.type || 'image/jpeg', b64: url.split(',')[1] } }
export async function shrink(file) { const bmp = await createImageBitmap(file); const w = Math.min(1024, bmp.width), h = Math.round(w * bmp.height / bmp.width); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h); return toImg(await new Promise(r => c.toBlob(r, 'image/jpeg', .8))) }

/* ---------- 동국대 공식 캠퍼스맵 건물 목록 ---------- */
export const OFFICIAL = [
  [1, 'myungjin', '명진관', '프린터 1층, 라운지, 화장실'], [2, 'main', '본관', '카페, 무인발급기 3층, 화장실'], [3, 'manhae', '만해관', '프린터 2층'],
  [4, 'law', '법학관', '편의점, 프린터'], [5, 'jeonggak', '정각원', ''], [6, 'hyehwa', '혜화관', '카페, 편의점, 무인발급기 1층, 화장실'],
  [7, 'hyehwaAnnex', '혜화별관', ''], [8, 'biz', '경영관', '식당 B1층, 편의점, 화장실'], [9, 'social', '사회과학관', '라운지, 복사실 2층, ATM, 화장실'],
  [10, 'culture', '문화관', '편의점, 무인발급기 1층'], [11, 'hakseul', '학술관', '화장실'], [12, 'museum', '박물관', ''], [13, 'dahyang', '다향관', '세미나실, 화장실'],
  [14, 'geumgang', '금강관', ''], [15, 'gym', '체육관', ''], [16, 'hakrim', '학림관', '편의점, 복사실 B1층, ATM, 화장실'], [17, 'gyesanA', '계산관A', ''],
  [18, 'gyesanB', '계산관B', ''], [19, 'student', '학생회관', '라운지'], [20, 'jungboQ', '정보문화관Q', '화장실'], [21, 'jungbo', '정보문화관P', '복사실 3층, 화장실'],
  [22, 'wonheung', '원흥관', '편의점, 라운지, 화장실'], [24, 'wonheungAnnex', '원흥별관', ''], [25, 'dorm', '남산학사', '편의점, 식당, ATM'],
  [26, 'newEng', '신공학관', '무인발급기 9층, 샤워실, 화장실'], [27, 'science', '과학관', '화장실'], [28, 'lib', '중앙도서관', '편의점, 복사실 B1층, 무인발급기, 화장실'],
  [29, 'sangrok', '상록원', '학생식당, 편의점, 문구점'], [30, 'banya', '반야관', ''], [31, 'myungsim', '명심관', ''], [37, 'field', '대운동장', ''],
  [39, 'gate', '정문', ''], [40, 'hyehwamun', '혜화문', ''], [41, 'back', '후문', '']];
export const PLACE_NAME = Object.fromEntries(OFFICIAL.map(([, id, n]) => [id, n]));
export const placeOptions = sel => OFFICIAL.map(([no, id, n]) => `<option value="${id}"${id === sel ? ' selected' : ''}>${no < 38 ? no + '. ' : ''}${esc(n)}</option>`).join('');
/* 팀 3D 디오라마에 시점이 있는 장소 */
export const DIORAMA_VIEW = { myungjin: '명진관', jeonggak: '정각원', main: '본관', lib: '중앙도서관', field: '대운동장', dorm: '남산학사', student: '학생회관', newEng: '남산학사', gate: '108계단' };
