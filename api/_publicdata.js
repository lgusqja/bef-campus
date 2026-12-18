import { send, xmlItems } from './_util.js';

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
export const decode = (s = '') => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name) => entities[name]).trim();

// 서비스별로 조회 범위와 캐시를 분리한다. 검색어와 개인 시간표를 외부로 보내지 않는다.
export function publicFeed({ endpoint, name, override, listing, prepare, size, paramsForFeed = {} }) {
  async function page(key, pageNo) {
    const params = new URLSearchParams({
      serviceKey: key,
      pageNo,
      numOfRows: size,
      ...paramsForFeed,
    });
    const res = await fetch(endpoint + '?' + params, { redirect: 'error', signal: AbortSignal.timeout(8500) });
    const xml = await res.text();
    const total = xml.match(/<totalCount>(\d+)<\/totalCount>/)?.[1];
    if (!res.ok || !/<resultCode>0+<\/resultCode>/.test(xml) || total === undefined) throw Error('upstream');
    const rows = xmlItems(xml);
    if (+total && !rows.length) throw Error('empty page');
    return { total: +total, rows };
  }

  async function refresh(key, today) {
    const first = await page(key, 1);
    const pages = Math.min(5, Math.ceil(first.total / size));
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => page(key, i + 2)));
    const items = [];
    for (const { rows } of [first, ...rest])
      for (const row of rows) {
        const entry = listing(row, today);
        if (entry) items.push(entry);
      }
    return { items: prepare(items), partial: first.total > pages * size, updated: Date.now(), today };
  }

  let cached, loading;
  return async function handler(req, res) {
    if (req.method !== 'GET') return send(res, 405, { error: 'GET 요청만 지원해요.' });
    const key = process.env[override] || process.env.PUBLIC_DATA_API_KEY;
    if (!key) return send(res, 503, { error: name + ' 인증키가 설정되지 않았어요.' });
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replaceAll('-', '');
    try {
      if (cached?.today !== today || Date.now() - cached.updated >= 15 * 60000) {
        loading ||= refresh(key, today).finally(() => {
          loading = null;
        });
        cached = await loading;
      }
      return send(res, 200, cached);
    } catch {
      // 인증키가 포함될 수 있는 외부 응답과 요청 URL은 노출하지 않는다.
      return send(res, 502, { error: name + ' 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.' });
    }
  };
}
