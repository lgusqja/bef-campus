import { send } from './_util.js';

/* 오픈스트리트맵 공식 API에서 동국대 서울캠퍼스 범위의 지도 데이터를 가져와 작게 줄여 보낸다.
   건물 윤곽, 보행로·계단·차도(경로 계산용 노드 포함), 출입구, 엘리베이터, 문.
   키가 필요 없다. 범위는 CAMPUS_BBOX(서,남,동,북)로 바꿀 수 있다. 데이터 © OpenStreetMap 기여자 (ODbL) */
const BBOX = process.env.CAMPUS_BBOX || '126.9930,37.5545,127.0045,37.5620';
const UA = 'bef-campus-prototype/1.0 (hackathon demo)';
const ROAD = new Set(['service', 'residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'living_street', 'track']);
const FOOT = new Set(['footway', 'path', 'pedestrian', 'corridor', 'cycleway', 'bridleway']);
const r6 = x => Math.round(x * 1e6) / 1e6;
let cache = null;

async function getOsm() {
  let last = '';
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${BBOX}`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (r.ok) return await r.json();
      last = 'osm ' + r.status;
    } catch (e) { last = e.message; }
  }
  throw new Error(last);
}

export default async function handler(req, res) {
  if (cache && Date.now() - cache.t < 12 * 3600e3) return send(res, 200, cache.body, 86400);
  try {
    const j = await getOsm();
    const N = new Map(), W = new Map();
    for (const e of j.elements) { if (e.type === 'node') N.set(e.id, e); else if (e.type === 'way') W.set(e.id, e); }
    const pts = {}, use = id => { const n = N.get(id); if (n) pts[id] = [r6(n.lat), r6(n.lon)]; return !!n; };
    const buildings = [], ways = [], points = [];
    const bNodes = new Map();
    const addBuilding = (w, t) => {
      const c = w.nodes.map(id => N.get(id)).filter(Boolean).map(n => [r6(n.lat), r6(n.lon)]);
      if (c.length < 3) return;
      buildings.push({ id: w.id, name: t.name || t['name:ko'] || '', ref: t.ref || '', levels: t['building:levels'] || '', wc: t.wheelchair || '', c });
      for (const id of w.nodes) bNodes.set(id, w.id);
    };
    for (const w of W.values()) {
      const t = w.tags || {};
      if (t.building) addBuilding(w, t);
      else if (t.highway && (FOOT.has(t.highway) || ROAD.has(t.highway) || t.highway === 'steps')) {
        if (t.access === 'private' && t.highway !== 'footway') continue;
        const k = t.highway === 'steps' ? 'steps' : FOOT.has(t.highway) ? (t.indoor === 'yes' || t.highway === 'corridor' ? 'indoor' : 'foot') : 'road';
        const ns = w.nodes.filter(use);
        if (ns.length > 1) ways.push({ id: w.id, k, n: ns, name: t.name || '', wc: t.wheelchair || '', inc: t.incline || '', sw: t.sidewalk || '' });
      } else if ((t.amenity === 'university' || t.landuse === 'education') && /동국/.test(t.name || '')) {
        ways.push({ id: w.id, k: 'campus', n: w.nodes.filter(use) });
      }
    }
    for (const rel of j.elements.filter(e => e.type === 'relation' && e.tags?.building)) {
      for (const m of rel.members || []) if (m.type === 'way' && m.role === 'outer' && W.get(m.ref)) addBuilding(W.get(m.ref), rel.tags);
    }
    for (const n of N.values()) {
      const t = n.tags; if (!t) continue;
      const base = { id: n.id, lat: r6(n.lat), lon: r6(n.lon), wc: t.wheelchair || '', name: t.name || '' };
      if (t.entrance || t.door) points.push({ ...base, k: 'entrance', b: bNodes.get(n.id) || null, main: t.entrance === 'main' });
      else if (t.highway === 'elevator') points.push({ ...base, k: 'elevator' });
      else if (t.barrier === 'gate' || t.barrier === 'entrance') points.push({ ...base, k: 'gate' });
      else if (t.amenity === 'toilets') points.push({ ...base, k: 'toilet' });
      else if (t.highway === 'crossing') points.push({ ...base, k: 'crossing' });
      else if (t.highway === 'bus_stop') points.push({ ...base, k: 'bus' });
    }
    const body = { source: 'OpenStreetMap (ODbL)', bbox: BBOX, buildings, ways, points, pts, fetchedAt: new Date().toISOString() };
    cache = { t: Date.now(), body };
    send(res, 200, body, 86400);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
