/* 동행 매칭 추천 점수: 필요한 도움 충족 40 + 매너 25 + 완료율 20 + 거리 10 + 학교 인증 5 */
import { PL, dist } from './map.js';
export const NEED2SKILL = { '휠체어 이동 보조': '휠체어 이동 보조', '시각 안내': '시각 안내', '청각·수어': '수어 가능', '필기 도우미': '필기 도우미', '의료적 지원': '응급처치 교육 이수', '대독·대필': '대독·대필' };
export const FLOW = [['open', '요청'], ['matched', '수락'], ['schedule', '일정'], ['progress', '활동 중'], ['ended', '확인'], ['done', '센터 승인']];
export function score(h, m) {
  const need = m.needs.length ? m.needs.filter(n => h.skills.includes(NEED2SKILL[n] || n)).length / m.needs.length : .5;
  const a = PL[h.near]?.ll, b = PL[m.place]?.ll, d = a && b ? dist(a, b) : 300;
  const parts = { need: Math.round(need * 40), manner: Math.round(h.manner / 5 * 25), rate: Math.round(h.rate * 20), near: Math.round(Math.max(0, 1 - d / 600) * 10), ver: h.verified ? 5 : 0 };
  return { score: Object.values(parts).reduce((x, y) => x + y, 0), parts, d: Math.round(d) };
}
export const recommend = (helpers, m) => helpers.filter(h => !!h.sample === !!m.sample).map(h => ({ h, ...score(h, m) })).sort((a, b) => b.score - a.score);
