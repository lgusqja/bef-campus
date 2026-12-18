/* 역할 B: 길 찾기 화면의 지도를 팀 디오라마(/3d/diorama.html)로 바꾸고,
   디오라마 안에 있던 길찾기 조작(이동 유형, 출발·도착, 내 위치, 미리보기, 음성 안내, 단계별 안내)을
   지도 바깥 패널로 꺼낸다. 경로 계산과 안내는 디오라마가 하고, 이 파일은 같은 출처의
   postMessage로 명령을 보내고 상태를 받아 그린다. */
import { esc } from '../js/core.js';

const norm = s => String(s || '').replace(/\s+/g, '');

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
  panel.setAttribute('aria-label', '길찾기');
  panel.innerHTML = `
    <div class="dway-modes" role="radiogroup" aria-label="이동 유형"></div>
    <button type="button" class="btn alt sm dway-here" data-cmd="here" aria-pressed="false">내 위치에서 출발 (GPS)</button>
    <div class="dway-pair">
      <label><span>출발</span><select data-k="from" aria-label="출발지"></select></label>
      <button type="button" class="btn alt sm dway-swap" data-cmd="swap" aria-label="출발지와 도착지 바꾸기">⇅</button>
      <label><span>도착</span><select data-k="to" aria-label="도착지"></select></label>
    </div>
    <div class="dway-sum" aria-live="polite"></div>
    <div class="row dway-tools" hidden>
      <button type="button" class="btn sm" data-cmd="preview" aria-pressed="false">미리보기</button>
      <button type="button" class="btn alt sm" data-cmd="speak" aria-pressed="false">음성 안내</button>
      <button type="button" class="btn alt sm" data-cmd="clear">지우기</button>
    </div>
    <details class="dway-detail" hidden><summary>단계별 안내</summary><ol class="dway-steps"></ol></details>`;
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
      $('.dway-modes').innerHTML = s.modes.map(m => `<button type="button" class="chip" role="radio" data-mode="${esc(m.id)}" title="${esc(m.title)}" aria-checked="false" aria-pressed="false">${esc(m.label)}</button>`).join('');
    }
    $('[data-k=from]').value = s.from;
    $('[data-k=to]').value = s.to;
    for (const b of panel.querySelectorAll('[data-mode]')) {
      const on = b.dataset.mode === s.mode;
      b.setAttribute('aria-checked', on); b.setAttribute('aria-pressed', on);
    }
    $('.dway-here').setAttribute('aria-pressed', s.here);
    const chips = s.chips.map(c => `<span class="dway-chip${c.warn ? ' warn' : ''}${c.stair ? ' stair' : ''}">${esc(c.text)}</span>`).join('');
    $('.dway-sum').innerHTML = s.route
      ? `<b>${esc(s.time)}</b> <span>${esc(s.line)}</span><div class="dway-chips">${chips}</div>`
      : `<p class="note">${esc(s.status || (s.from ? '지도에서 도착할 곳을 누르거나 목록에서 고르세요' : '지도에서 장소를 누르면 출발지, 한 번 더 누르면 도착지예요'))}</p>`;
    $('.dway-tools').hidden = !s.route;
    const [pv, sp] = [$('[data-cmd=preview]'), $('[data-cmd=speak]')];
    pv.setAttribute('aria-pressed', s.preview); pv.textContent = s.preview ? '멈춤' : '미리보기';
    sp.setAttribute('aria-pressed', s.speaking); sp.hidden = !s.canSpeak;
    const detail = $('.dway-detail');
    detail.hidden = !s.steps.length;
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
