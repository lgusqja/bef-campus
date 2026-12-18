import { publicFeed, decode } from './_publicdata.js';

// 행정안전부 봉사참여정보서비스_GW https://www.data.go.kr/data/15157582/openapi.do
const endpoint = 'https://apis.data.go.kr/1741000/volunteerPartcptnService/getVltrSearchWordList';
const size = 1000;
const date = (s) => (/^\d{8}$/.test(s) ? s : '');
const hour = (s) => (/^\d{1,2}$/.test(s) && +s <= 24 ? Number(s) : null);

export function listing(row, today) {
  const id = row.progrmRegistNo,
    from = date(row.progrmBgnde),
    to = date(row.progrmEndde);
  const deadline = date(row.noticeEndde);
  if (
    !/^\d+$/.test(id) ||
    row.adultPosblAt !== 'Y' ||
    row.progrmSttusSe !== '2' ||
    !from ||
    from > to ||
    to < today ||
    !date(row.noticeBgnde) ||
    row.noticeBgnde > today ||
    deadline < today ||
    !row.progrmSj
  )
    return;
  // 원문 링크가 가리키는 공고 번호와 호스트를 확인한다.
  const url = decode(row.url);
  if (
    !/^https:\/\/(?:www\.)?1365\.go\.kr\/vols\/\w+\/partcptn\/timeCptn\.do\?type=show&progrmRegistNo=\d+$/.test(
      url,
    ) ||
    !url.endsWith('=' + id)
  )
    return;
  return {
    id,
    title: decode(row.progrmSj),
    org: decode(row.nanmmbyNm),
    place: decode(row.actPlace),
    category: decode(row.srvcClCode),
    jung: row.gugunCd === '3010000',
    from,
    to,
    deadline,
    start: hour(row.actBeginTm),
    end: hour(row.actEndTm),
    url,
  };
}

export default publicFeed({
  endpoint,
  name: '1365',
  override: 'VOLUNTEER_1365_API_KEY',
  size,
  listing,
  paramsForFeed: { schSido: '6110000', adultPosblAt: 'Y' },
  prepare: (items) => [...new Map(items.map((entry) => [entry.id, entry])).values()],
});
