import { publicFeed, decode } from './_publicdata.js';

// 한국장애인고용공단 장애인 구인 실시간 현황 (작업환경 포함)
// https://www.data.go.kr/data/15117692/openapi.do
const conditions = {
  envStndWalk: '서기·걷기',
  envLiftPower: '물건 들기',
  envLstnTalk: '듣기·말하기',
  envEyesight: '시력',
  envHandWork: '손 작업',
  envBothHands: '양손 사용',
};

export function jobListing(row, today) {
  const period = /^(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)$/.exec(row.termDate);
  if (!period || !row.jobNm || !row.busplaName) return;
  const [, from, to] = period;
  if (from.replaceAll('-', '') > today || to.replaceAll('-', '') < today) return;
  const env = Object.entries(conditions).flatMap(([key, label]) =>
    row[key]?.trim() ? [[label, decode(row[key])]] : [],
  );
  const career = /^0년0?개월$/.test(row.reqCareer) ? '0개월' : decode(row.reqCareer);
  const address = decode(row.compAddr);
  return {
    title: decode(row.jobNm),
    company: decode(row.busplaName),
    address,
    region: address.split(/\s+/)[0],
    type: decode(row.empType),
    entry: decode(row.enterType),
    career,
    education: decode(row.reqEduc),
    salary: decode(row.salary),
    unit: decode(row.salaryType),
    from,
    to,
    env,
    agency: decode(row.regagnName),
    phone: /^\d{4}-\d{4}$/.test(row.cntctNo) ? row.cntctNo : '',
  };
}
export default publicFeed({
  endpoint: 'https://apis.data.go.kr/B552583/job2/job_list_env2',
  name: '공단 채용',
  override: 'KEAD_API_KEY',
  size: 500,
  listing: jobListing,
  prepare: (items) => items.sort((a, b) => a.to.localeCompare(b.to) || b.from.localeCompare(a.from)),
});
