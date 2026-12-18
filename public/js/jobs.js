export function jobCommand(q) {
  const s = q.replace(/\s/g, '');
  if (
    !/채용|일자리|구인|취업공고/.test(s) ||
    !/찾아|보여|알려|읽어|열어|있어|추천/.test(s) ||
    /취소|제보|신고|긴급|봉사|방법|지원금/.test(s)
  )
    return;
  return {
    region: s.includes('서울') ? '서울특별시' : '',
    type: s.match(/시간제|계약직|상용직/)?.[0] || '',
    beginner: /신입|경력무관/.test(s),
    env: s.includes('작업환경'),
  };
}

export function filterJobs(items, { region, type, beginner, env, query = '' }) {
  const key = query.replace(/\s/g, '').toLowerCase();
  return items.filter((j) => {
    if ((region && j.region !== region) || (type && j.type !== type) || (env && !j.env.length)) return false;
    if (beginner && (!['신입', '무관'].includes(j.entry) || !['무관', '0개월'].includes(j.career))) return false;
    return !key || [j.title, j.company, j.address].some((s) => s.replace(/\s/g, '').toLowerCase().includes(key));
  });
}
