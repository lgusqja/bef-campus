/* 빠른 점검: RAG 검색이 질문마다 맞는 규정을 1순위로 찾는지, 오프라인 지도 데이터가 온전한지 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { retrieve, KB } from '../public/js/rag.js';

const cases = [['시험시간 연장 어떻게 신청해요?', 'proc-exam'], ['수업 자료를 미리 받고 싶어요', 'proc-material'], ['교수님 말씀이 안 들려요', 'proc-steno'],
  ['도우미 하면 봉사시간 인정돼요?', 'bef-match'], ['휠체어로 강의실 가기 힘들어', 'proc-move'], ['확대 독서기 빌릴 수 있나요', 'proc-device'], ['대학이 입학을 거부해도 되나요', 'law-13']];
for (const [q, id] of cases) { const top = retrieve(q)[0]?.id; assert.equal(top, id, `${q} → ${top} (기대 ${id})`); console.log('✓', q, '→', id) }
assert.equal(new Set(KB.map(d => d.id)).size, KB.length, '문서 id 중복');
const fb = JSON.parse(await readFile(new URL('../public/data/campus-fallback.json', import.meta.url)));
assert.ok(fb.buildings.length > 20 && fb.ways.length > 50, '오프라인 지도 데이터 부족');
for (const w of fb.ways) for (const n of w.n) assert.ok(fb.pts[n], '끊긴 노드 ' + n);
console.log(`✓ 오프라인 지도: 건물 ${fb.buildings.length}, 길 ${fb.ways.length}`);
