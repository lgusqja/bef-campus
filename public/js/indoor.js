/* 실내 동선: 지도(OSM)에 없는 엘리베이터 운행 층과 건물 사이 연결.
   재학생(팀)이 직접 알려 준 정보만 넣는다. 위치·거리처럼 확인하지 못한 값은 넣지 않거나 "추정"으로 표시한다. */
export const SRC_INDOOR = '재학생 제보(팀 확인, 2026.12)';
/* floors: 서는 층. 'all'은 전층 운행 */
export const ELEVATORS = {
  newEng: [
    { id: 'A', name: '1·9층 전용 엘리베이터', floors: [1, 9], where: '원흥관·중앙도서관 쪽(가까운 쪽)' },
    { id: 'B', name: '1·4·9층 엘리베이터', floors: [1, 4, 9], where: '원흥관·중앙도서관 쪽(가까운 쪽)' },
    { id: 'C', name: '전층 운행 엘리베이터', floors: 'all', where: '원흥관·중앙도서관 쪽에서 약 1분 돌아가는 곳' },
  ],
};
/* via: 'stairs'면 휠체어 경로에서 제외된다 */
export const LINKS = [
  { id: 'newEng7-wonheung', a: 'newEng', af: [7], b: 'wonheung', bf: [3, 4], via: 'stairs', note: '신공학관 7층의 1·9층 전용, 1·4·9층 엘리베이터 앞 계단에서 위로 올라가면 원흥관 4층, 아래로 내려가면 원흥관 3층이다(신공학관 7층이 원흥관 3.5층 높이). 그 두 엘리베이터는 7층에 서지 않으니 전층 운행 엘리베이터로 7층에 가거나 9층에서 계단으로 두 층 내려온다' },
];
const stops = (e, f) => e.floors === 'all' || e.floors.includes(f);
/* 그 건물 그 층에 가려면 어느 엘리베이터를 타야 하는지 */
export function elevatorAdvice(place, floor, name) {
  const els = ELEVATORS[place]; if (!els || !floor) return '';
  if (floor === 1) return `${name} 1층은 출입구 층이라 엘리베이터가 필요 없어요.`;
  const ok = els.filter(e => stops(e, floor)), no = els.filter(e => !stops(e, floor));
  if (!ok.length) return `${name} ${floor}층에 서는 엘리베이터 정보가 없어요.`;
  const loc = ok.length === 1 && ok[0].where ? ` 이 엘리베이터는 ${ok[0].where}에 있어요.` : ok.some(e => e.where) ? ` ${[...new Set(ok.map(e => e.where))].length === 1 ? '모두 ' + ok[0].where + '에 있어요.' : ok.map(e => `${e.name}는 ${e.where}`).join(', ') + '에 있어요.'}` : '';
  return `${name} ${floor}층은 ${ok.map(e => e.name).join(', ')}${ok.length === 1 ? '만' : '가'} 서요.${loc}${no.length ? ` ${no.map(e => e.name).join(', ')}는 ${floor}층에 서지 않으니 타지 마세요.` : ''}`;
}
export function indoorInfo(place) {
  const out = [];
  if (ELEVATORS[place]) out.push('엘리베이터 ' + ELEVATORS[place].map(e => e.name + `(${e.floors === 'all' ? '모든 층' : e.floors.join('·') + '층만 섬'}, 위치: ${e.where})`).join(', '));
  for (const l of LINKS) if (l.a === place || l.b === place) out.push(`실내 연결: ${l.note} (${l.via === 'stairs' ? '계단이라 휠체어 불가' : '계단 없음'})`);
  return out.join('. ');
}

/* ---------- 층 단위 질문 처리 ("신공 1층에서 원흥 3층 가려면?") ---------- */
export const ALIAS = { 신공: 'newEng', 원흥: 'wonheung', 중도: 'lib', 도서관: 'lib', 상록: 'sangrok', 명진: 'myungjin', 혜화: 'hyehwa', 학생회관: 'student', 정보문화관: 'jungbo', 사과관: 'social', 경영: 'biz', 법학: 'law', 본관: 'main', 학림: 'hakrim', 과학관: 'science' };
/* 문장에서 건물(줄임말 포함)과 바로 뒤의 층을 찾아 출발·도착으로 나눈다 */
export function parseTrip(q, places) {
  const names = [];
  for (const p of places) { names.push([p.name, p.id]); const s = p.name.replace(/관$/, ''); if (s.length >= 2 && s !== p.name) names.push([s, p.id]) }
  for (const [k, v] of Object.entries(ALIAS)) names.push([k, v]);
  names.sort((a, b) => b[0].length - a[0].length);
  const used = [], hits = [];
  for (const [n, id] of names) { let i = -1; while ((i = q.indexOf(n, i + 1)) >= 0) { if (used.some(([a, b]) => i < b && i + n.length > a)) continue; used.push([i, i + n.length]); const rest = q.slice(i + n.length); const m = rest.match(/^관?\s*(\d{1,2})\s*층/); const end = i + n.length + (m ? m[0].length : 0); hits.push({ id, i, floor: m ? +m[1] : 0, from: /^\s*(에서|부터|인데|이야|에 ?있)/.test(q.slice(end)) }) } }
  hits.sort((a, b) => a.i - b.i);
  if (!hits.length) return null;
  const from = hits.find(h => h.from) || null, to = [...hits].reverse().find(h => h !== from) || null;
  return to ? { from, to } : from ? { from: null, to: from } : null;
}
/* 등록된 엘리베이터·연결 정보로 층 이동 방법을 만든다. 모르는 구간은 모른다고 말한다.
   돌려주는 값: {text, outdoor: 바깥 경로 안내가 필요한지, dest} 또는 null(해당 정보 없음) */
export function indoorPlan(trip, wheel, name) {
  if (!trip?.to) return null; const { from, to } = trip;
  for (const l of LINKS) {
    const fwd = to.id === l.b && (!from || from.id === l.a), rev = to.id === l.a && from?.id === l.b;
    if (fwd && l.bf.includes(to.floor)) {
      if (wheel && l.via === 'stairs') return { outdoor: true, dest: to.id, text: `${name(l.a)}에서 ${name(l.b)}으로 넘어가는 실내 통로는 계단이라 휠체어로는 갈 수 없어요. 바깥의 계단 없는 길로 ${name(l.b)} 출입구까지 안내할게요. ${name(l.b)} 안에서 ${to.floor}층으로 올라가는 엘리베이터 정보는 아직 등록되지 않았으니, 도착해서 "여기 어디야"로 확인하거나 동행을 요청하세요.` };
      const el = (ELEVATORS[l.a] || []).filter(e => stops(e, l.af[0]));
      const up = to.floor === Math.max(...l.bf);
      return { outdoor: false, dest: to.id, text: `${from?.floor === l.af[0] ? '' : `${name(l.a)} ${el.map(e => e.name).join(', ')}(${el[0]?.where || '위치 미등록'})로 ${l.af[0]}층에 가세요. 가까운 두 엘리베이터는 ${l.af[0]}층에 서지 않아요. `}${l.af[0]}층의 그 두 엘리베이터 앞 계단에서 ${up ? '위로 올라가면' : '아래로 내려가면'} ${name(l.b)} ${to.floor}층이에요.` };
    }
    if (rev && from.floor && l.bf.includes(from.floor)) {
      if (wheel && l.via === 'stairs') return { outdoor: true, dest: to.id, text: `${name(l.b)}에서 ${name(l.a)}으로 넘어가는 실내 통로는 계단이라 휠체어로는 갈 수 없어요. 바깥의 계단 없는 길로 ${name(l.a)}까지 안내할게요.${to.floor ? ' ' + elevatorAdvice(l.a, to.floor, name(l.a)) : ''}` };
      const up = from.floor !== Math.max(...l.bf);
      return { outdoor: false, dest: to.id, text: `${name(l.b)} ${from.floor}층 연결 계단에서 ${up ? '위로 올라가면' : '아래로 내려가면'} ${name(l.a)} ${l.af[0]}층이에요.${to.floor && to.floor !== l.af[0] ? (() => { const both = (ELEVATORS[l.a] || []).filter(e => stops(e, l.af[0]) && stops(e, to.floor)); return ` ${l.af[0]}층에서 ${to.floor}층으로는 ${both.length ? both.map(e => `${e.name}(${e.where})`).join(', ') + '를 타세요' : '계단을 이용하세요'}. 가까운 두 엘리베이터는 ${l.af[0]}층에 서지 않아요.` })() : ''}` };
    }
  }
  if (to.floor && ELEVATORS[to.id]) return { outdoor: !!from && from.id !== to.id, dest: to.id, text: elevatorAdvice(to.id, to.floor, name(to.id)) };
  if (to.floor) return { outdoor: true, dest: to.id, text: `${name(to.id)} 출입구까지는 안내할 수 있어요. 건물 안에서 ${to.floor}층으로 가는 엘리베이터 정보는 아직 등록되지 않았어요.`, unknown: true };
  return null;
}
