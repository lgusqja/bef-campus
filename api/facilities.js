import { send, xmlItems } from './_util.js';

/* 한국사회보장정보원 장애인편의시설 현황 API (공공데이터포털 15092317)
   DATA_GO_KR_KEY = 공공데이터포털 일반 인증키(Decoding 값)
   목록 오퍼레이션 이름이 다르면 FAC_LIST_OP 로 바꾼다. */
const KEY = process.env.DATA_GO_KR_KEY || '';
const BASE = 'https://apis.data.go.kr/B554287/DisabledPersonConvenientFacility';
const LIST_OP = process.env.FAC_LIST_OP || 'getDisConvFaclList';
const cache = new Map();

export default async function handler(req, res) {
  const q = (new URL(req.url, 'http://x').searchParams.get('q') || '동국대학교').slice(0, 40);
  if (!KEY) return send(res, 200, { items: [], note: 'DATA_GO_KR_KEY 환경변수가 없어 편의시설 공공데이터를 건너뛰었어요' });
  if (cache.has(q) && Date.now() - cache.get(q).t < 24 * 3600e3) return send(res, 200, cache.get(q).body, 86400);
  try {
    const u = `${BASE}/${LIST_OP}?serviceKey=${encodeURIComponent(KEY)}&faclNm=${encodeURIComponent(q)}&pageNo=1&numOfRows=30`;
    const xml = await (await fetch(u)).text();
    const list = xmlItems(xml);
    if (!list.length && /resultCode>(?!0+<)/.test(xml)) throw new Error('API 응답: ' + (xml.match(/<resultMsg>(.*?)<|<resultMessage>(.*?)</)?.slice(1).find(Boolean) || '오류'));
    /* 시설별 편의시설 목록(기구표)을 함께 가져온다 */
    const items = await Promise.all(list.slice(0, 20).map(async it => {
      let evalInfo = '';
      if (it.wfcltId) {
        try {
          const x = await (await fetch(`${BASE}/getFacInfoOpenApiJpEvalInfoList?serviceKey=${encodeURIComponent(KEY)}&wfcltId=${encodeURIComponent(it.wfcltId)}`)).text();
          evalInfo = xmlItems(x).map(i => i.evalInfo).filter(Boolean).join(',');
        } catch (e) {}
      }
      return { id: it.wfcltId, name: it.faclNm, addr: it.lcMnad || it.addr || '', lat: +it.faclLat || null, lon: +it.faclLng || null, facilities: evalInfo.split(',').map(s => s.trim()).filter(Boolean) };
    }));
    const body = { source: '한국사회보장정보원 장애인편의시설 현황', query: q, items };
    cache.set(q, { t: Date.now(), body });
    send(res, 200, body, 86400);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
