/* 역할 B: 길 찾기 화면의 지도를 팀 디오라마(/3d/diorama.html)로 바꾸고,
   디오라마 안에 있던 길찾기 조작(이동 유형, 출발·도착, 내 위치, 미리보기, 음성 안내, 단계별 안내)을
   지도 바깥 패널로 꺼낸다. 경로 계산과 안내는 디오라마가 하고, 이 파일은 같은 출처의
   postMessage로 명령을 보내고 상태를 받아 그린다. */
import { esc } from '../js/core.js';

const norm = s => String(s || '').replace(/\s+/g, '');
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  normal: svg('<circle cx="13" cy="4" r="2"/><path d="m9 21 2-6 3 2v4M7 12l3-4 4 1 3 3M10 8l-1 5"/>'),
  wheel: svg('<circle cx="10" cy="4" r="2"/><path d="M10 7v6h6l2 6"/><path d="M8 10a6 6 0 1 0 7 8"/>'),
  senior: svg('<circle cx="11" cy="4" r="2"/><path d="m8 21 2-6 3 2v4M8 12l2-4 3 1 2 4M17 11v10"/>'),
  blind: svg('<circle cx="8" cy="4" r="2"/><path d="m6 21 2-6 3 2v4M5 12l3-4 4 2M12 10l8 11"/>'),
  deaf: svg('<path d="M6 9a6 6 0 1 1 10 4.5c-1.5 1.2-2 2-2 3.5a3 3 0 0 1-6 0"/><path d="M10 9a2 2 0 1 1 3 1.7M3 3l18 18"/>'),
  mind: svg('<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V6a3 3 0 0 0-3-2zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>'),
  here: svg('<path d="m3 11 18-8-8 18-2-8z"/>'),
  swap: svg('<path d="M7 4v16M3 8l4-4 4 4M17 20V4M21 16l-4 4-4-4"/>'),
  play: svg('<path d="M7 4v16l13-8z"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>'),
  speak: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'),
  clear: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  map: svg('<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>')
};

export function mountWay({ box, onFrom } = {}) {
  if (!box) return null;
  const frame = document.createElement('iframe');
  frame.className = 'dway-frame';
  frame.title = '동국대 3D 캠퍼스 지도';
  frame.allow = 'geolocation; fullscreen';
  box.classList.add('dway-box');
  box.prepend(frame);
  // The 3D scene sizes its camera on load, so load it only once the map is on screen
  // (the map column is hidden outside the 길 찾기 tab).
  const src = '/3d/diorama.html?embed=1&routes=1';
  const load = () => { if (!frame.src && frame.clientWidth > 0 && frame.clientHeight > 0) { frame.src = src; ro.disconnect() } };
  const ro = new ResizeObserver(load);
  ro.observe(frame);
  load();

  const panel = document.createElement('div');
  panel.className = 'dway';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', '길찾기');
  // 지도 선 색의 범례라 지도와 같은 색을 쓴다.
  panel.innerHTML = `
    <div class="dway-key" aria-label="지도 범례"><span><i style="background:#1bce69"></i>도보</span><span><i style="background:#ffc400"></i>계단</span><span><i style="background:#00844b"></i>차도</span><span class="dway-tip">${ICON.map}장소 이름을 누르면 출발 → 도착</span></div>
    <div class="dway-modes" role="radiogroup" aria-label="이동 유형"></div>
    <div class="dway-route">
      <div class="dway-row from"><i class="dot" aria-hidden="true"></i><label><span>출발</span><select data-k="from"></select></label>
        <button type="button" class="dway-here" data-cmd="here" aria-pressed="false" aria-label="내 위치에서 출발 (GPS)">${ICON.here}<span>내 위치</span></button></div>
      <div class="dway-row to"><i class="dot" aria-hidden="true"></i><label><span>도착</span><select data-k="to"></select></label></div>
      <button type="button" class="dway-swap" data-cmd="swap" aria-label="출발지와 도착지 바꾸기">${ICON.swap}</button>
    </div>
    <div class="dway-res" aria-live="polite"></div>
    <div class="dway-tools" hidden>
      <button type="button" class="btn sm" data-cmd="preview" aria-pressed="false"></button>
      <button type="button" class="btn alt sm" data-cmd="speak" aria-pressed="false">${ICON.speak}<span>음성 안내</span></button>
      <button type="button" class="btn alt sm" data-cmd="clear">${ICON.clear}<span>지우기</span></button>
    </div>
    <details class="dway-detail" hidden><summary><span>단계별 안내</span><small></small></summary><ol class="dway-steps"></ol></details>`;
  box.after(panel);

  const $ = s => panel.querySelector(s);
  const send = (cmd, value) => frame.contentWindow?.postMessage({ bef: 'way', cmd, value }, location.origin);
  let state = null, built = '', stepsKey = '', ready = false, pendingTo = null, pendingFrom = null;

  panel.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.mode) send('mode', b.dataset.mode);
    else if (b.dataset.cmd) send(b.dataset.cmd);
    else if (b.dataset.step != null) send('step', +b.dataset.step);
  });
  panel.addEventListener('change', e => {
    const k = e.target.dataset.k;
    if (k) send(k, e.target.value);
  });
  // 모드 버튼은 화살표 키로도 고른다(radiogroup).
  $('.dway-modes').addEventListener('keydown', e => {
    const list = [...panel.querySelectorAll('[data-mode]')], i = list.indexOf(document.activeElement);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (i < 0 || !step) return;
    e.preventDefault();
    const next = list[(i + step + list.length) % list.length];
    next.focus(); next.click();
  });

  function render(s) {
    state = s;
    // Lists and mode buttons are built once; later renders only update values.
    const key = JSON.stringify([s.places, s.modes]);
    if (key !== built) {
      built = key;
      for (const sel of panel.querySelectorAll('select')) {
        const isFrom = sel.dataset.k === 'from';
        sel.innerHTML = `<option value="">${isFrom ? '출발지 선택' : '도착지 선택'}</option>` + s.places
          .filter(g => isFrom || g.names.every(([v]) => v !== '@me'))
          .map(g => `<optgroup label="${esc(g.group)}">${g.names.filter(([v]) => v).map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</optgroup>`).join('');
      }
      $('.dway-modes').innerHTML = s.modes.map(m => `<button type="button" role="radio" data-mode="${esc(m.id)}" title="${esc(m.title)}" aria-checked="false" tabindex="-1">${ICON[m.id] || ''}<span>${esc(m.label)}</span></button>`).join('');
    }
    $('[data-k=from]').value = s.from;
    $('[data-k=to]').value = s.to;
    for (const b of panel.querySelectorAll('[data-mode]')) {
      const on = b.dataset.mode === s.mode;
      b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
    }
    $('.dway-here').setAttribute('aria-pressed', s.here);
    panel.classList.toggle('has-route', s.route);
    const chips = s.chips.map(c => `<span class="${c.warn ? 'warn' : c.stair ? 'stair' : ''}">${esc(c.text)}</span>`).join('');
    $('.dway-res').innerHTML = s.route
      ? `<div class="dway-time"><b>${esc(s.time)}</b><span>${esc(s.line)}</span></div><div class="dway-chips">${chips}</div>`
      : s.status ? `<p class="dway-wait">${esc(s.status)}</p>` : '';
    $('.dway-tools').hidden = !s.route;
    const pv = $('[data-cmd=preview]');
    pv.setAttribute('aria-pressed', s.preview);
    pv.innerHTML = s.preview ? `${ICON.stop}<span>멈춤</span>` : `${ICON.play}<span>미리보기</span>`;
    const sp = $('[data-cmd=speak]');
    sp.setAttribute('aria-pressed', s.speaking); sp.hidden = !s.canSpeak;
    $('.dway-detail').hidden = !s.steps.length;
    $('.dway-detail small').textContent = s.steps.length ? s.steps.length + '단계' : '';
    const sk = JSON.stringify(s.steps.map(t => [t.text, t.kind]));
    if (sk !== stepsKey) {
      stepsKey = sk;
      $('.dway-steps').innerHTML = s.steps.map((t, i) => `<li><button type="button" class="${esc(t.kind)}" data-step="${i}"><b>${t.kind.startsWith('start') ? '출' : t.kind.startsWith('end') ? '도' : i}</b><span>${esc(t.text)}</span></button></li>`).join('');
    }
    panel.querySelectorAll('[data-step]').forEach((b, i) => b.setAttribute('aria-current', s.steps[i]?.current ? 'step' : 'false'));
    onFrom?.(s.from);
  }

  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || e.data?.bef !== 'way-state') return;
    const first = !ready;
    ready = true;
    render(e.data.state);
    if (first) {
      if (pendingFrom && !e.data.state.from) send('from', pendingFrom);
      if (pendingTo) send('to', pendingTo);
      pendingFrom = pendingTo = null;
    }
  });

  // Places in the diorama are named like the official list but may differ in spacing.
  const match = name => {
    for (const g of state?.places || []) for (const [v] of g.names) if (v && norm(v) === norm(name)) return v;
    return null;
  };
  return {
    // Show a destination picked elsewhere in the app (voice, chat, timetable).
    to(name) { if (!ready) { pendingTo = name; return } const v = match(name); if (v) send('to', v) },
    // Default start: the building the app already uses as its starting point.
    from(name) { if (!ready) { pendingFrom = name; return } const v = match(name); if (v && !state.from) send('from', v) },
    get state() { return state }
  };
}
