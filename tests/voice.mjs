import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { routeRequest, usableFix, routeWarning, readStep, classText } from '../public/js/voice-guide.js';

// 공유 DB와 센서 대신 로컬 지도와 가상의 음성 인식기를 사용한다.
globalThis.window = {};
globalThis.addEventListener = () => {};
globalThis.localStorage = { removeItem() {} };
globalThis.setInterval = () => 0;
globalThis.fetch = async url => url === '/data/campus-fallback.json'
  ? new Response(await readFile(new URL('../public/data/campus-fallback.json', import.meta.url)))
  : new Response(null, { status: 503 });
const { PLACES, PL, loadCampus, routeTo } = await import('../public/js/map.js');
await loadCampus();
const request = q => routeRequest(q, PLACES);
const trip = request('베프야 정문에서 중앙도서관까지 안내해 줘.');
assert.equal(trip.to, 'lib');
assert.equal(trip.from, 'gate');
assert.equal(request('신공학관 4층 가는 길').floor, 4);
assert.equal(request('길 안내해 줘').missing, true);
assert.deepEqual(request('정문에서 다음 강의실까지 경로 안내해줘'), { classroom:true, from:'gate' });
for (const q of ['도서관에 같이 갈 사람 구해줘', '신공학관 제보', '채용 정보', '시간표에 월요일 신공학관 10시부터 11시까지 추가', '수업 추가 신공학관 열 시부터 열한 시까지', '교외 봉사', '내 위치', '다음 수업 언제야']) {
  assert.equal(request(q), null, q);
}
const route = routeTo(PL[trip.to], { start:PL[trip.from].ll, mode:'safe', speed:0.8, clock:true });
assert.equal(routeWarning(route), '');
assert.ok(route.steps.length > 1 && route.total > 0);
assert.equal(readStep(route, 0, step => step.t), route.steps[0].t);
assert.match(readStep(route, route.steps.length - 1), /실제 도착/);
assert.match(routeWarning(null), /보행로/);
assert.match(routeWarning({through:true}), /통제/);
assert.match(routeWarning({partial:true}), /입구/);
const ll = PL.gate.ll;
assert.equal(usableFix(ll, 15, 10000, 12000), true);
for (const args of [[null,10,10000,12000],[ll,0,10000,12000],[ll,31,10000,12000],[ll,5,10000,30000],[ll,5,0,12000]]) {
  assert.equal(usableFix(...args), false);
}
assert.equal(classText({when:'내일 10:00',e:'11:30',c:'알고리즘',room:'신공학관 401호'}), '내일 10시부터 11시 30분까지 알고리즘, 신공학관 401호.');

const elements = {};
globalThis.document = {
  getElementById: id => elements[id] ??= { classList:{toggle(){},remove(){},add(){}}, setAttribute(){},focus(){} },
  body: {classList:{toggle(){}}}, querySelectorAll: () => []
};
globalThis.MutationObserver = class { observe() {} disconnect() {} };
let rec;
window.SpeechRecognition = class {
  start() { rec = this }
  stop() { this.onend() }
  abort() {}
};
const { voiceScreen } = await import('../public/js/voice-screen.js');
const { voice } = await import('../public/js/core.js');
const sent = [];
let isCurrent;
const screen = voiceScreen({
  command(q, current) { sent.push(q); isCurrent = current },
  onListen(){}, exit(){}, cancel(){}
});
screen.show(true);
assert.match(voice.last, /음성 모드/);
elements.vMenu.open = true;
elements.vmode.onclick();
assert.equal(elements.vMenu.open, false);
assert.equal(rec, undefined);
elements.vMenu.open = true;
elements.vKeyboard.onclick();
assert.equal(elements.vMenu.open, false);
assert.equal(elements.vForm.hidden, false);
elements.vKeyboard.onclick();
assert.equal(elements.vForm.hidden, true);
screen.toggle();
assert.equal(elements.vState.textContent, '듣고 있어요');
assert.equal(rec.lang,'ko-KR');
rec.onresult({ results:[[{transcript:'정문에서'}],[{transcript:'중앙도서관까지'}]] });
screen.toggle();
assert.deepEqual(sent, ['정문에서 중앙도서관까지']);
assert.ok(isCurrent());
screen.toggle();
assert.equal(isCurrent(),false);
rec.onerror({error:'not-allowed'});
assert.match(voice.last,/마이크 권한/);
screen.toggle();
const oldEnd = rec.onend;
screen.show(false);
oldEnd();
assert.equal(screen.active,false);
assert.equal(sent.length,1);
console.log('음성 명령, 캠퍼스 경로, 위치 신뢰도, 마이크 처리 통과');
