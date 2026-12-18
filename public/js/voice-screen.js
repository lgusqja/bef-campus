import { $, say, hush, voice } from './core.js';

// 한 화면에서 말하기, 듣기, 키보드 입력을 같은 명령 처리기로 보낸다.
export function voiceScreen({ command, exit, cancel, onListen }) {
  const screen = $('voiceScreen'), mic = $('vmode'), input = $('vInput');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition, busy = false, finishing = false, turn = 0, timer, active = false;
  const output = $('vText');
  const observer = new MutationObserver(() => {
    if (!active) return;
    output.textContent = voice.last;
    output.parentElement.scrollTop = 0;
    update();
  });
  function update() {
    const listening = !!recognition;
    const state = listening ? '듣고 있어요' : window.speechSynthesis?.speaking ? '말하는 중이에요' : busy ? '확인하고 있어요' : '눌러서 말하기';
    if ($('vState').textContent !== state) $('vState').textContent = state;
    mic.setAttribute('aria-pressed', String(listening));
    mic.setAttribute('aria-label', listening ? '말하기 끝내기' : '말하기 시작');
    mic.classList.toggle('live', listening);
    mic.classList.toggle('busy', busy && !window.speechSynthesis?.speaking);
  }
  function stopMic() {
    const r = recognition;
    recognition = null;
    clearTimeout(timer);
    finishing = false;
    if (r) { r.onend = r.onerror = r.onresult = null; try { r.abort() } catch {} }
    mic.classList.remove('hear');
    onListen(false);
    update();
  }
  function stop() {
    turn++;
    busy = false;
    stopMic();
    hush();
    cancel();
  }
  function keyboard(open) {
    $('vForm').hidden = !open;
    $('vKeyboard').setAttribute('aria-expanded', String(open));
    $('vKeyboard').textContent = open ? '입력 닫기' : '글로 입력';
    (open ? input : mic).focus({ preventScroll: true });
  }
  async function submit(q) {
    q = q.trim();
    if (!q || !active) return;
    stopMic();
    hush();
    const token = ++turn;
    const current = () => token === turn && active;
    $('vWords').textContent = q;
    busy = true;
    update();
    try {
      await command(q, current);
    } catch {
      if (current()) await say('처리하지 못했어요. 다시 말해 주세요.');
    } finally {
      if (current()) { busy = false; update() }
    }
  }
  function toggle() {
    if (recognition) {
      if (finishing) return;
      finishing = true;
      clearTimeout(timer);
      const r = recognition;
      timer = setTimeout(() => r.onend?.(), 900);
      try { r.stop() } catch { r.onend?.() }
      return;
    }
    turn++;
    busy = false;
    hush();
    if (!Recognition) { keyboard(true); return say('이 브라우저에서는 음성 인식을 쓸 수 없어요. 글로 입력하거나 크롬에서 열어 주세요.') }
    $('vWords').textContent = '';
    let text = '';
    const r = recognition = new Recognition();
    r.lang = 'ko-KR';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = e => {
      text = Array.from(e.results, x => x[0].transcript).join(' ').trim();
      $('vWords').textContent = text;
      mic.classList.add('hear');
      if (finishing) return;
      clearTimeout(timer);
      timer = setTimeout(toggle, 1900);
    };
    r.onspeechstart = () => mic.classList.add('hear');
    r.onspeechend = () => mic.classList.remove('hear');
    r.onend = () => {
      if (r !== recognition) return;
      stopMic();
      if (text) submit(text);
      else say('잘 듣지 못했어요. 다시 눌러 주세요.');
    };
    r.onerror = e => {
      if (r !== recognition) return;
      stopMic();
      say(/not-allowed/.test(e.error) ? '마이크 권한을 허용해 주세요. 글로 입력할 수도 있어요.' :
        e.error === 'no-speech' ? '말이 들리지 않았어요. 다시 눌러 주세요.' : '음성을 인식하지 못했어요. 다시 눌러 주세요.');
    };
    try {
      r.start();
      onListen(true);
      update();
      timer = setTimeout(toggle, 12000);
    } catch { r.onerror({error:'start'}) }
  }
  mic.onclick = toggle;
  $('vStop').onclick = stop;
  $('vExit').onclick = exit;
  $('vRepeat').onclick = () => { stopMic(); say(voice.last) };
  $('vKeyboard').onclick = () => { stopMic(); keyboard($('vForm').hidden) };
  $('vForm').onsubmit = e => {
    e.preventDefault();
    const value = input.value;
    input.value = '';
    submit(value);
  };
  let interval;
  function show(on) {
    if (active === on) return;
    active = on;
    screen.hidden = !on;
    document.body.classList.toggle('vmode-on', on);
    for (const node of document.querySelectorAll('body > .rail,body > .shell2,body > footer,body > .fab,body > .skip,body > a.sr')) node.inert = on;
    if (on) {
      voice.set(true);
      keyboard(false);
      observer.observe($('sayLive'), {childList:true});
      interval = setInterval(update, 250);
      say('목적지를 말해 주세요. 예를 들어 중앙도서관까지 안내해 줘. 다른 기능은 도움말이라고 말해 주세요.');
    } else {
      clearInterval(interval);
      observer.disconnect();
      stop();
      input.value = output.textContent = $('vWords').textContent = '';
    }
  }
  return { show, toggle, stop, get active() { return active }, get busy() { return busy } };
}
