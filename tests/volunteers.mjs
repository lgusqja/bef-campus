import assert from 'node:assert/strict';
import { listing } from '../api/volunteers.js';
import { kst, opportunities, volunteerCommand } from '../public/js/volunteers.js';

const clock = kst(Date.parse('2026-12-20T15:00:00Z'));
assert.deepEqual(clock, { today: '20261221', hour: 0 });
const sample = {
  progrmRegistNo: '1',
  adultPosblAt: 'Y',
  progrmSttusSe: '2',
  noticeBgnde: '20261201',
  noticeEndde: '20261221',
  progrmBgnde: '20261221',
  progrmEndde: '20261221',
  progrmSj: '점자 &amp; 녹음',
  gugunCd: '3010000',
  actBeginTm: '11',
  actEndTm: '13',
  url: 'https://1365.go.kr/vols/P9210/partcptn/timeCptn.do?type=show&amp;progrmRegistNo=1',
};
const row = listing(sample, clock.today);
assert.equal(row.title, '점자 & 녹음');
assert(row.url.endsWith('&progrmRegistNo=1'));
for (const bad of [
  { adultPosblAt: 'N' },
  { progrmSttusSe: '3' },
  { noticeBgnde: '20261222' },
  { noticeEndde: '20261220' },
  { url: 'https://1365.go.kr.other.test/' },
  { progrmRegistNo: '2' },
])
  assert(!listing({ ...sample, ...bad }, clock.today));
const classes = [
  { d: '월', t: '09:00', e: '10:30' },
  { d: '월', t: '13:30', e: '14:00' },
];
const results = (extra = {}, f = { free: true }, c = classes) =>
  opportunities([{ ...row, ...extra }], c, f, clock).length;
assert.equal(results(), 1);
assert.equal(results({ start: 10 }), 0);
assert.equal(results({ end: 14 }), 0);
assert.equal(results({ end: null }), 0);
assert.equal(results({ to: '20261222' }), 0);
assert.equal(results({}, { free: true }, []), 0);
assert.equal(results({}, { query: '녹음', access: true, jung: true }), 1);
assert.equal(results({}, { weekend: true }), 0);
assert.equal(results({ from: '20261227', to: '20261227' }, { weekend: true, thisWeek: true }), 1);
assert.equal(results({ from: '20261228', to: '20261228' }, { thisWeek: true }), 0);
assert.equal(opportunities([row], classes, {}, { ...clock, hour: 11 }).length, 0);
assert(volunteerCommand('이번 주 공강에 할 봉사활동 찾아줘').thisWeek);
assert(volunteerCommand('공강에 할 봉사활동 찾아줘').free);
assert(volunteerCommand('주말에 장애인 봉사활동 있어?').access);
assert(!volunteerCommand('봉사시간 인정 방법 알려줘'));
console.log('✓ 1365 모집 상태, 원문 링크, 한국 시간, 공강과 이동 여유, 음성 검색');
