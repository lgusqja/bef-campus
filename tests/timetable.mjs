import assert from 'node:assert/strict';
import { classCommand, upcoming, measureGrid, readClasses, issue } from '../public/js/timetable.js';

const mon = { d: '월', c: '예제 과목 A', t: '10:00', e: '12:00', p: 'jungbo', room: '정보문화관P P301' };
const tue = { d: '화', c: '예제 과목 B', t: '10:00', e: '12:00', p: 'newEng', room: '신공학관 6101' };
const at = (date) => upcoming([tue, mon], new Date(date + '+09:00'));
assert.equal(at('2026-12-19T00:00').when, '다음 주 월요일 10:00');
assert.equal(at('2026-12-20T23:59').when, '내일 10:00');
assert.equal(at('2026-12-21T09:59').p, 'jungbo');
assert.equal(at('2026-12-21T10:00').when, '오늘 10:00');
assert.equal(at('2026-12-21T10:01').p, 'newEng');
assert.equal(at('2026-12-22T21:30').when, '다음 주 월요일 10:00');
assert.equal(upcoming([]), null);
assert.equal(classCommand('다음 강의실까지 경로 안내해줘'), 'route');
assert.equal(classCommand('베프야 다음 수업 가는 길 알려 줘.'), 'route');
assert.equal(classCommand('다음 강의 어디야?'), 'info');
assert.equal(classCommand('다음 단계'), '');
assert.equal(classCommand('내 시간표 열어 줘'), 'open');
assert.equal(classCommand('다음 수업 동행 요청해 줘'), '');
assert.ok(issue({ ...mon, t: '24:31' }, []));
assert.ok(issue({ ...mon, e: '09:00' }, []));
assert.ok(issue({ ...mon, t: '11:00' }, [mon]));
assert.equal(issue({ ...mon, t: '12:00', e: '13:00' }, [mon]), '');
assert.deepEqual(readClasses({ classes: [] }, {}), []);

const width = 620,
  height = 640,
  data = new Uint8ClampedArray(width * height * 4);
function paint(x, y, w, h, r) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data[(j * width + i) * 4] = r;
}
for (let i = 0; i <= 5; i++) paint(60 + 110 * i, 40, 2, 560, 60);
for (let i = 0; i < 5; i++) paint(20, 100 + 100 * i, 592, 2, 60);
paint(62, 202, 108, 198, 200);
paint(172, 252, 108, 98, 180);
const grid = measureGrid({ data, width, height }, 9);
assert.deepEqual(grid[0], [{ t: '10:00', e: '12:00' }]);
assert.deepEqual(grid[1], [{ t: '10:30', e: '11:30' }]);
const parsed = readClasses(
  {
    classes: [
      { ...mon, building: '정보문화관P', room: 'P301', e: '11:30' },
      { ...tue, building: '신공학관(기숙사)', room: '6101' },
      { ...mon, d: '목', building: '학술/문화관', room: 'K302' },
    ],
  },
  { jungbo: '정보문화관P', newEng: '신공학관', culture: '문화관' },
  grid,
);
assert.deepEqual(parsed[0], mon);
assert.deepEqual(parsed[1], { ...tue, ...grid[1][0] });
assert.equal(parsed[2].p, '');
assert.equal(parsed[2].room, '학술/문화관 K302');
console.log('✓ 시간표 인식, 격자 보정, 건물 구분, 시간 충돌, 다음 수업, 음성 명령');
