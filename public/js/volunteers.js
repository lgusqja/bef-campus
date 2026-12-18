import { minutes, week } from './timetable.js';

export function kst(now = Date.now()) {
  const time = new Date(now + 9 * 3600000).toISOString();
  return { today: time.slice(0, 10).replaceAll('-', ''), hour: Number(time.slice(11, 13)) };
}

function dayStamp(day) {
  return Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6));
}
function weekday(day) {
  return week[(new Date(dayStamp(day)).getUTCDay() + 6) % 7];
}

export function dayText(day) {
  return `${+day.slice(4, 6)}월 ${+day.slice(6)}일(${weekday(day)})`;
}

// 목록 응답에는 반복 활동의 실제 참여 요일과 회차별 잔여 인원이 없다.
export function opportunities(items, classes, filters, { today, hour } = kst()) {
  const keyword = (filters.query || '').replace(/\s/g, '').toLowerCase();
  const matches = [];
  const sunday = dayStamp(today) + (6 - week.indexOf(weekday(today))) * 86400000;
  for (const v of items) {
    const timed = v.start !== null && v.end !== null && v.end > v.start;
    if (v.deadline < today || v.to < today || (v.to === today && timed && v.start <= hour)) continue;
    if (filters.jung && !v.jung) continue;
    const text = (v.title + ' ' + v.org + ' ' + v.place + ' ' + v.category).replace(/\s/g, '').toLowerCase();
    const access = /장애|휠체어|점자|수어통역|배리어프리/.test(text);
    if (!text.includes(keyword) || (filters.access && !access)) continue;
    const single = v.from === v.to,
      day = single && weekday(v.from);
    if (filters.thisWeek && (!single || dayStamp(v.from) > sunday)) continue;
    if (filters.weekend && !['토', '일'].includes(day)) continue;
    const fits =
      single &&
      timed &&
      classes.length > 0 &&
      !classes.some((c) => c.d === day && minutes(c.t) < v.end * 60 + 30 && minutes(c.e) > v.start * 60 - 30);
    if (filters.free && !fits) continue;
    matches.push({ ...v, single, timed, fits, access });
  }
  return matches.sort(
    (a, b) =>
      Number(b.access) - Number(a.access) ||
      Number(a.deadline === today) - Number(b.deadline === today) ||
      Number(b.jung) - Number(a.jung) ||
      a.deadline.localeCompare(b.deadline) ||
      a.from.localeCompare(b.from) ||
      a.start - b.start,
  );
}

export function volunteerCommand(q) {
  const s = q.replace(/\s/g, '');
  if (!/봉사|1365/.test(s) || /인정|발급|봉사시간|마일리지|실적|확인서|신청방법|취소|제보|긴급|신고/.test(s))
    return;
  if (!/찾아|추천|보여|알려|뭐|있어|있을|할래|하고싶|열어/.test(s)) return;
  return {
    thisWeek: /이번주/.test(s),
    free: /공강|시간표|수업없는/.test(s),
    weekend: /주말/.test(s),
    jung: /중구/.test(s),
    access: /장애|휠체어|점자|수어/.test(s),
  };
}
