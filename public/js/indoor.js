/* 실내 동선: 지도(OSM)에 없는 엘리베이터 운행 층과 건물 사이 연결.
   재학생(팀)이 직접 알려 준 정보만 넣는다. 위치·거리처럼 확인하지 못한 값은 넣지 않거나 "추정"으로 표시한다. */
export const SRC_INDOOR = '재학생 제보(팀 확인, 2026.12)';
/* floors: 서는 층. 'all'은 전층 운행 */
export const ELEVATORS = {
  newEng: [
    { id: 'A', name: '1·9층 전용 엘리베이터', floors: [1, 9] },
    { id: 'B', name: '1·4·9층 엘리베이터', floors: [1, 4, 9] },
    { id: 'C', name: '전층 운행 엘리베이터', floors: 'all' },
  ],
};
/* via: 'stairs'면 휠체어 경로에서 제외된다 */
export const LINKS = [
  { id: 'newEng7-wonheung', a: 'newEng', af: [7], b: 'wonheung', bf: [3, 4], via: 'stairs', note: '신공학관 7층에서 계단으로 원흥관 3층·4층과 이어진다' },
];
const stops = (e, f) => e.floors === 'all' || e.floors.includes(f);
/* 그 건물 그 층에 가려면 어느 엘리베이터를 타야 하는지 */
export function elevatorAdvice(place, floor, name) {
  const els = ELEVATORS[place]; if (!els || !floor) return '';
  if (floor === 1) return `${name} 1층은 출입구 층이라 엘리베이터가 필요 없어요.`;
  const ok = els.filter(e => stops(e, floor)), no = els.filter(e => !stops(e, floor));
  if (!ok.length) return `${name} ${floor}층에 서는 엘리베이터 정보가 없어요.`;
  return `${name} ${floor}층은 ${ok.map(e => e.name).join(', ')}${ok.length === 1 ? '만' : '가'} 서요.${no.length ? ` ${no.map(e => e.name).join(', ')}는 ${floor}층에 서지 않으니 타지 마세요.` : ''}`;
}
export function indoorInfo(place) {
  const out = [];
  if (ELEVATORS[place]) out.push('엘리베이터 ' + ELEVATORS[place].map(e => e.name + (e.floors === 'all' ? '' : `(${e.floors.join('·')}층만 섬)`)).join(', '));
  for (const l of LINKS) if (l.a === place || l.b === place) out.push(`실내 연결: ${l.note} (${l.via === 'stairs' ? '계단이라 휠체어 불가' : '계단 없음'})`);
  return out.join('. ');
}
