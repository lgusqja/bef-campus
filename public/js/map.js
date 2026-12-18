/* 무장애 캠퍼스 지도: 오픈스트리트맵 보행망 위에서 장애 유형별 비용으로 경로를 계산한다.
   데이터 순서: /api/campus(실시간 OSM) → 저장본 → 팀 디오라마 OSM 추출본(public/data/campus-fallback.json) */
import { esc, store, OFFICIAL } from './core.js';
import { LINKS } from './indoor.js';

export const PLACES = OFFICIAL.map(([no, id, name, amen]) => ({ no, id, name, amen }));
export const PL = Object.fromEntries(PLACES.map(p => [p.id, p]));
export let OSM = null, G = null;

const norm = s => String(s || '').replace(/동국대학교|동국대|\s|\(.*?\)|[.·]/g, '');
function matchOfficial(p, b) {
  const raw = String(b.name || '').replace(/동국대학교|동국대|\s/g, ''), n = norm(b.name); if (!n) return false;
  const core = p.name.replace(/[A-Z0-9]+$/, ''), suf = p.name.slice(core.length);
  if (!n.includes(core) && !(core.includes(n) && n.length >= 2)) return false;
  if (suf) { const m = raw.match(/\(([A-Z])\)|([A-Z])$/); if (m) return (m[1] || m[2]) === suf; return suf === 'P' || suf === 'A' }
  return true;
}
const M = { kx: 111320 * Math.cos(37.558 * Math.PI / 180), ky: 110540 };
export const xy = (lat, lon) => [(lon - 126.99) * M.kx, (37.565 - lat) * M.ky];
export const dist = (a, b) => Math.hypot((a[0] - b[0]) * M.ky, (a[1] - b[1]) * M.kx);
const centroid = c => { let a = 0, b = 0; c.forEach(p => { a += p[0]; b += p[1] }); return [a / c.length, b / c.length] };

export let source = '';
export async function loadCampus() {
  let j = null;
  try { const r = await fetch('/api/campus', { signal: AbortSignal.timeout(7000) }); if (r.ok) j = await r.json(); if (j?.buildings?.length) { store.set('osm', j); source = '오픈스트리트맵 실시간' } else j = null } catch (e) { }
  if (!j) { j = store.get('osm', null); if (j) source = '저장된 오픈스트리트맵' }
  if (!j) { try { j = await (await fetch('/data/campus-fallback.json', { signal: AbortSignal.timeout(10000) })).json(); source = '팀 디오라마 OSM 추출본(오프라인)' } catch (e) { } }
  if (!j?.buildings?.length) return false;
  OSM = j;
  for (const p of PLACES) {
    const bs = OSM.buildings.filter(b => matchOfficial(p, b));
    if (bs.length) { p.bid = bs.map(b => b.id); p.ll = centroid(bs.flatMap(b => b.c)) }
    else { const g = OSM.points.find(x => x.name && norm(x.name).includes(norm(p.name))); if (g) p.ll = [g.lat, g.lon] }
    if (p.ll) {
      const near = OSM.points.filter(x => dist([x.lat, x.lon], p.ll) < 60), ent = OSM.points.filter(x => x.k === 'entrance' && p.bid?.includes(x.b));
      p.osm = [ent.length && `지도상 출입구 ${ent.length}곳${ent.some(e => e.wc === 'yes') ? `(휠체어 가능 ${ent.filter(e => e.wc === 'yes').length})` : ''}`, near.filter(x => x.k === 'elevator').length && `근처 엘리베이터 ${near.filter(x => x.k === 'elevator').length}곳`].filter(Boolean).join(', ');
    }
  }
  /* 정문, 후문 같은 지점은 이름이 다르게 들어온다 */
  const alias = { gate: /정문|중문/, back: /후문/ };
  for (const [id, re] of Object.entries(alias)) if (!PL[id].ll) { const g = OSM.points.find(x => re.test(x.name || '')); if (g) PL[id].ll = [g.lat, g.lon] }
  buildGraph();
  return true;
}
function buildGraph() {
  const adj = new Map(), add = (a, b, e) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push({ to: b, ...e }) };
  for (const w of OSM.ways) { if (w.k === 'campus') continue; for (let i = 1; i < w.n.length; i++) { const a = w.n[i - 1], b = w.n[i], pa = OSM.pts[a], pb = OSM.pts[b]; if (!pa || !pb) continue; const d = dist(pa, pb); add(a, b, { d, k: w.k, w }); add(b, a, { d, k: w.k, w }) } }
  G = { adj, ids: [...adj.keys()] };
  /* 실내 연결(건물 사이 지름길)을 그래프에 잇는다. 위치는 두 건물에 가장 가까운 길 지점, 거리는 직선거리 + 층 이동 여유 40m로 추정 */
  LINK_EDGES = [];
  for (const l of LINKS) {
    const A = PL[l.a], B = PL[l.b]; if (!A?.ll || !B?.ll) continue;
    const na = nearestNode(A.ll).id, nb = nearestNode(B.ll).id, d = dist(OSM.pts[na], OSM.pts[nb]) + 40, k = l.via === 'stairs' ? 'steps' : 'indoor';
    add(na, nb, { d, k, w: { id: l.id, wc: '', link: l, dir: 1 } }); add(nb, na, { d, k, w: { id: l.id, wc: '', link: l, dir: -1 } });
    LINK_EDGES.push({ l, na, nb });
  }
  G.ids = [...adj.keys()];
}
export let LINK_EDGES = [];
function nearestNode(ll, avoidRoad) { let best = null, bd = 1e9; for (const id of G.ids) { const p = OSM.pts[id]; const d = dist(p, ll) * (avoidRoad && G.adj.get(id).every(e => e.k === 'road') ? 1.6 : 1); if (d < bd) { bd = d; best = id } } return { id: best, d: bd } }
const COST = { short: { foot: 1, indoor: 1, road: 1, steps: 1 }, safe: { foot: 1, indoor: 1, road: 2.5, steps: 3 }, wheel: { foot: 1, indoor: 1, road: 1.4, steps: Infinity } };
export const MODE_LABEL = { short: '최단 거리', safe: '차도·계단 피하기', wheel: '계단 없는 길' };
function dijkstra(src, targets, mode, blocked) {
  const C = COST[mode], bm = new Map(), dd = new Map([[src, 0]]), prev = new Map(), H = [[0, src]], tset = new Set(targets);
  const push = x => { H.push(x); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break;[H[p], H[i]] = [H[i], H[p]]; i = p } };
  const pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (; ;) { let a = 2 * i + 1, b = a + 1, m = i; if (a < H.length && H[a][0] < H[m][0]) m = a; if (b < H.length && H[b][0] < H[m][0]) m = b; if (m === i) break;[H[m], H[i]] = [H[i], H[m]]; i = m } } return t };
  while (H.length) {
    const [c, u] = pop(); if (c > (dd.get(u) ?? 1e18)) continue;
    if (tset.has(u)) { const path = [u]; let x = u; while (prev.has(x)) { const e = prev.get(x); path.push(e.from); x = e.from } path.reverse(); return { path, edges: path.slice(1).map(id => prev.get(id)) } }
    for (const e of G.adj.get(u) || []) {
      const k = e.k === 'steps' && e.w.wc !== 'yes' ? 'steps' : e.k; let w = C[k]; if (!isFinite(w)) continue;
      /* 고장·공사 지점 반경 안의 길은 끊거나(Infinity) 비용을 올린다 */
      if (blocked.length) { let m = bm.get(e.to); if (m === undefined) { m = 1; const p = OSM.pts[e.to]; for (const b of blocked) if (dist(p, b.ll) < b.r) m *= b.mult; bm.set(e.to, m) } if (!isFinite(m)) continue; w *= m }
      const nc = c + e.d * w; if (nc < (dd.get(e.to) ?? 1e18)) { dd.set(e.to, nc); prev.set(e.to, { from: u, ...e }); push([nc, e.to]) }
    }
  }
  return null;
}
const bearing = (a, b) => Math.atan2((b[1] - a[1]) * M.kx, (b[0] - a[0]) * M.ky) * 180 / Math.PI;
function clockDir(delta) { delta = ((delta % 360) + 540) % 360 - 180; if (Math.abs(delta) < 25) return '직진'; const h = Math.round(((delta + 360) % 360) / 30) || 12; return delta > 0 ? `오른쪽 ${h}시 방향으로` : `왼쪽 ${h}시 방향으로` }
function plainDir(delta) { delta = ((delta % 360) + 540) % 360 - 180; if (Math.abs(delta) < 25) return '직진'; if (Math.abs(delta) > 150) return '뒤로 돌아'; return (Math.abs(delta) < 60 ? '살짝 ' : '') + (delta > 0 ? '오른쪽으로' : '왼쪽으로') }
function makeSteps(r, endLL, dest, clock) {
  const segs = [];
  for (const e of r.edges) { const a = OSM.pts[e.from], b = OSM.pts[e.to]; const br = bearing(a, b), k = e.k === 'indoor' ? 'foot' : e.k; if (e.w.link) { segs.push({ k, d: e.d, br, br0: br, from: a, to: b, link: e.w.link, dir: e.w.dir }); continue } const L = segs[segs.length - 1]; if (L && !L.link && L.k === k && Math.abs(((br - L.br) % 360 + 540) % 360 - 180) < 30) { L.d += e.d; L.br = br; L.to = b } else segs.push({ k, d: e.d, br, br0: br, from: a, to: b }) }
  const merged = []; for (const s of segs) { const L = merged[merged.length - 1]; if (L && !L.link && !s.link && s.d < 6 && s.k === L.k) { L.d += s.d; L.br = s.br; continue } merged.push(s) }
  const dirf = clock ? clockDir : plainDir, out = [];
  merged.forEach((s, i) => {
    const m = Math.max(1, Math.round(s.d / 5) * 5); const turn = i === 0 ? '출발해서' : dirf(s.br0 - merged[i - 1].br);
    let t = `${turn} ${m}m 이동`; if (s.k === 'steps') t = `${turn} 계단 구간 ${m}m. 난간을 잡고 천천히 가세요`; else if (s.k === 'road') t = `${turn} 차도 구간 ${m}m. 차량에 주의하세요`;
    if (s.link) { const l = s.link, [fa, ff, ta, tf] = s.dir > 0 ? [l.a, l.af, l.b, l.bf] : [l.b, l.bf, l.a, l.af]; t = `실내 지름길: ${PL[fa].name} ${ff.join('·')}층으로 올라가 ${l.via === 'stairs' ? '계단 연결 통로' : '연결 통로'}로 ${PL[ta].name} ${tf.join('·')}층으로 건너가요. ${l.note}. 실내 거리는 추정이에요` }
    out.push({ t, k: s.link ? 'link' : s.k, d: s.d, at: s.from })
  });
  const last = Math.round(dist(OSM.pts[r.path[r.path.length - 1]], endLL));
  out.push({ t: `${dest.name}${last > 8 ? ` 출입구까지 약 ${last}m 남았어요` : ' 출입구에 도착했어요'}`, k: 'end', d: last, at: endLL });
  return out;
}
/* 고장·공사 통제 지점 목록: 학교가 등록한 통제 + 학생 제보.
   엘리베이터 고장은 지도에 있는 가장 가까운 엘리베이터 위치로 붙이고, 공사·막힘은 제보 위치(없으면 건물 중심) 기준 */
export function buildBlocks(reports = [], closures = [], now = Date.now()) {
  if (!OSM) return [];
  const elevNear = ll => { let b = null, bd = 150; for (const p of OSM.points) if (p.k === 'elevator') { const d = dist([p.lat, p.lon], ll); if (d < bd) { bd = d; b = [p.lat, p.lon] } } return b };
  const out = [];
  for (const c of closures) {
    if (c.off || (c.until && c.until < now) || !c.ll) continue;
    out.push({ id: c.id, ll: c.kind === 'elevator' ? (elevNear(c.ll) || c.ll) : c.ll, r: c.r || (c.kind === 'elevator' ? 18 : 25), kind: c.kind, hard: true, label: c.label, src: '학교', until: c.until, place: c.place });
  }
  for (const r of reports) {
    if (!r.open) continue; const base = r.ll || PL[r.place]?.ll; if (!base) continue;
    const isEl = /엘리베이터/.test(r.cat), isWork = /공사|경사로|출입문/.test(r.cat);
    if (!(r.sev >= 3 || (r.sev >= 2 && /공사/.test(r.cat)))) continue;
    out.push({ id: r.id, ll: isEl ? (elevNear(base) || base) : base, r: isEl ? 18 : r.ll ? 22 : 30, kind: isEl ? 'elevator' : isWork ? 'construction' : 'barrier', hard: r.sev >= 3, label: `${PL[r.place]?.name || ''} ${r.cat}`, src: '제보', place: r.place });
  }
  return out;
}
/* 이동 유형별로 통제가 얼마나 막는지: 엘리베이터 고장은 휠체어·보행 보조 경로만 끊는다 */
function blockMult(b, mode, soft) {
  if (b.kind === 'elevator') return mode === 'wheel' ? (soft ? 6 : Infinity) : 1;
  if (mode === 'short') return b.hard ? 3 : 1.5;
  return b.hard && !soft ? Infinity : 4;
}
const pathLen = r => r.edges.reduce((a, e) => a + e.d, 0);
/* opts: {start:[lat,lon], mode, speed, clock, blocks} */
export function routeTo(dest, o) {
  if (!OSM || !G || !dest?.ll || !o.start) return null;
  const mode = o.mode, blocks = o.blocks || [];
  const ents = OSM.points.filter(p => p.k === 'entrance' && dest.bid && dest.bid.includes(p.b));
  const cands = (mode === 'wheel' && ents.some(e => e.wc === 'yes') ? ents.filter(e => e.wc === 'yes') : ents).map(e => [e.lat, e.lon]);
  if (!cands.length) cands.push(dest.ll);
  const tn = cands.map(c => ({ c, n: nearestNode(c, mode === 'safe') }));
  let sn = nearestNode(o.start, mode === 'safe');
  const targets = tn.map(t => t.n.id);
  /* 가장 가까운 길이 계단뿐인 막힌 조각이면(건물 안에서 출발할 때 흔함) 100m 안에서 목적지로 이어지는 다음 가까운 길을 출발점으로 쓴다 */
  let base = dijkstra(sn.id, targets, mode, []);
  if (!base) for (const [id, d] of G.ids.map(id => [id, dist(OSM.pts[id], o.start)]).filter(x => x[1] < 100).sort((a, b) => a[1] - b[1]).slice(0, 40)) { base = dijkstra(id, targets, mode, []); if (base) { sn = { id, d }; break } }
  /* 이미 통제 지점 안에서 출발하는 경우 그 통제는 피할 수 없으니 계산에서 뺀다 */
  const act = blocks.filter(b => dist(OSM.pts[sn.id], b.ll) >= b.r);
  const mk = soft => act.map(b => ({ ll: b.ll, r: b.r, mult: blockMult(b, mode, soft) })).filter(b => b.mult !== 1);
  let r = act.length ? dijkstra(sn.id, targets, mode, mk(false)) : base, partial = false, through = false;
  /* 통제를 완전히 피하는 길이 없으면 통제 구간을 지나는 길이라도 알려 주고 경고한다 */
  if (!r && base) { r = dijkstra(sn.id, targets, mode, mk(true)) || base; through = true }
  /* 출입구까지 이어지는 길이 없으면(지도에 경사로·실내 연결이 빠진 경우) 건물 가까이 갈 수 있는 지점까지 안내한다 */
  if (!r) {
    const goal = id => Math.min(dist(OSM.pts[id], dest.ll), ...cands.map(c => dist(OSM.pts[id], c)));
    const near = G.ids.map(id => [id, goal(id)]).filter(x => x[1] < 120).sort((a, b) => a[1] - b[1]).slice(0, 60);
    for (const [id] of near) { r = dijkstra(sn.id, [id], mode, mk(true)); if (r) break }
    partial = !!r;
  }
  if (!r) return { fail: true, mode, dest };
  const endNode = r.path[r.path.length - 1];
  const end = partial ? cands.slice().sort((a, b) => dist(a, OSM.pts[endNode]) - dist(b, OSM.pts[endNode]))[0] : tn.find(t => t.n.id === endNode).c;
  const steps = makeSteps(r, end, dest, o.clock), total = steps.reduce((a, b) => a + b.d, 0) + sn.d;
  if (partial) steps[steps.length - 1].t = `${dest.name} 앞 약 ${Math.round(steps[steps.length - 1].d)}m 지점까지 계단 없이 왔어요. 지도에 남은 구간의 경사로 정보가 없으니 동행 도우미나 3D 미리보기로 입구를 확인하세요`;
  /* 통제가 없었다면 갔을 길과 비교해 무엇을 피했고 얼마나 돌아가는지 계산 */
  const hits = pr => act.filter(b => blockMult(b, mode, false) !== 1 && pr.path.some(id => dist(OSM.pts[id], b.ll) < b.r));
  const avoided = base && !partial ? hits(base).filter(b => !hits(r).includes(b)) : [];
  const detour = avoided.length && base ? Math.max(0, Math.round(pathLen(r) - pathLen(base))) : 0;
  return { dest, mode, partial, through, passing: through ? hits(r) : [], avoided, detour, path: r.path, start: o.start, end, steps, total, min: Math.max(1, Math.round(total / (o.speed || 1) / 60)), indoor: steps.some(x => x.k === 'link'), nSteps: steps.filter(x => x.k === 'steps').length, nRoad: steps.filter(x => x.k === 'road').length };
}
/* 경로 폴리라인까지의 최단 거리(m)와 가장 가까운 지점: 실시간 위치 추적용 */
export function routePoints(R) { return [R.start, ...R.path.map(id => OSM.pts[id]), R.end] }
export function offRoute(R, ll) {
  const P = routePoints(R).map(p => xy(...p)), q = xy(...ll); let best = 1e9;
  for (let i = 1; i < P.length; i++) { const [ax, ay] = P[i - 1], [bx, by] = P[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / L)) : 0; best = Math.min(best, Math.hypot(q[0] - ax - t * dx, q[1] - ay - t * dy)) }
  return best;
}
/* 그 위치가 어느 건물 안(또는 tol 미터 안)인지. GPS 점을 길에 붙이지 않고 건물로 인식하려고 쓴다 */
export function buildingAt(ll, tol = 0) {
  if (!OSM) return null; const [qx, qy] = xy(...ll); let best = null, bd = 1e9;
  for (const p of PLACES) for (const b of OSM.buildings) {
    if (!p.bid?.includes(b.id)) continue; const P = b.c.map(c => xy(c[0], c[1])); let inside = false, d = 1e9;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[j], [bx, by] = P[i];
      if ((ay > qy) !== (by > qy) && qx < (bx - ax) * (qy - ay) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((qx - ax) * dx + (qy - ay) * dy) / L)) : 0; d = Math.min(d, Math.hypot(qx - ax - t * dx, qy - ay - t * dy));
    }
    if (inside) d = 0; if (d < bd) { bd = d; best = p }
  }
  return bd <= tol ? { place: best, d: Math.round(bd), inside: bd === 0 } : null;
}
export const toLL = (x, y) => [37.565 - y / M.ky, x / M.kx + 126.99];
export function routeSummary(R) { if (!R) return ''; if (R.fail) return `${MODE_LABEL[R.mode]} 조건으로는 이어지는 길을 지도에서 찾지 못했어요`; return `${R.dest.name}${R.partial ? ' 근처' : ''}까지 약 ${Math.round(R.total)}m, ${R.min}분 (${MODE_LABEL[R.mode]}). 계단 ${R.nSteps}곳, 차도 ${R.nRoad}곳${R.indoor ? '. 실내 지름길 포함' : ''}${R.partial ? '. 마지막 구간은 지도에 연결 정보가 없어요' : ''}${R.avoided?.length ? `. ${R.avoided.map(b => b.label).join(', ')} 때문에 ${R.detour > 5 ? R.detour + 'm 돌아가요' : '다른 길로 가요'}` : ''}${R.through ? `. 주의: ${R.passing.map(b => b.label).join(', ') || '통제 구간'}을 피하는 길이 없어 그 앞을 지나요` : ''}` }

/* ---------- 그리기 (지도마다 하나씩) ---------- */
const SEVC = ['', '#0047c8', '#e08a00', '#c4161c'];
export function createMap(svg, opts = {}) {
  const m = { VB: null, FULL: null, dest: null, route: null, stepAt: null, me: null, layers: { steps: true, elevator: true, entrance: true, reports: true, sos: true }, reports: [], sos: [], heat: null, onPick: null, onPoint: null, blocks: [], meLabel: '출발', meAcc: 0, pin: null, d3: !!opts.d3 };
  /* 3D 보기: 지면을 돌려 눕히고(K) 높이 z만큼 위로 올리는 비스듬한 투영. 2D에서는 그대로 미터 좌표 */
  const A = -.42, CA = Math.cos(A), SA = Math.sin(A), K = .5, H = 1.7;
  const P = (lat, lon, z = 0) => { const [x, y] = xy(lat, lon); return m.d3 ? [x * CA - y * SA, (x * SA + y * CA) * K - z * H] : [x, y] };
  const unP = (X, Y) => { if (!m.d3) return [X, Y]; const y2 = Y / K; return [X * CA + y2 * SA, -X * SA + y2 * CA] };
  const ry = r => m.d3 ? r * K : r;
  const hgtOf = (b, camp) => camp ? Math.min(+b.levels || 4, 12) * 3.6 : Math.min(+b.levels || 2, 3) * 3;   /* 캠퍼스 밖 건물은 낮게 눌러 시야를 가리지 않게 */
  m.fit = () => {
    if (OSM) {
      const xs = [], ys = []; PLACES.filter(p => p.ll && p.bid && p.no < 38 && !['dorm', 'field', 'gym'].includes(p.id)).forEach(p => { const [x, y] = P(...p.ll); xs.push(x); ys.push(y) });
      let x0 = Math.min(...xs) - 35, x1 = Math.max(...xs) + 35, y0 = Math.min(...ys) - 35, y1 = Math.max(...ys) + 35; const r = (svg.clientHeight / svg.clientWidth) || .7; let w = x1 - x0, h = y1 - y0; if (h / w > r) w = h / r; else h = w * r; m.FULL = [(x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h]
    } else m.FULL = [0, 0, 400, 260];
    m.VB = [...m.FULL]; m.draw();
  };
  m.focus = (ll, scale = .5) => { if (!ll || !m.VB) return; const w = m.FULL[2] * scale, h = w * m.VB[3] / m.VB[2]; const [x, y] = P(...ll); m.VB = [x - w / 2, y - h / 2, w, h]; m.draw() };
  m.fitRoute = R => { const pts = [R.start, R.end, ...R.path.map(id => OSM.pts[id])].map(p => P(...p)); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const x0 = Math.min(...xs) - 55, x1 = Math.max(...xs) + 75, y0 = Math.min(...ys) - (m.d3 ? 70 : 45), y1 = Math.max(...ys) + 45; const r = svg.clientHeight / svg.clientWidth || .7; let w = x1 - x0, h = y1 - y0; if (h / w > r) w = h / r; else h = w * r; m.VB = [(x0 + x1 - w) / 2, (y0 + y1 - h) / 2, w, h]; m.draw() };
  m.draw = () => {
    if (!m.VB) return; svg.setAttribute('viewBox', m.VB.join(' '));
    if (!OSM) { svg.innerHTML = `<text x="200" y="130" text-anchor="middle" font-size="14" fill="currentColor">지도 데이터를 불러오는 중이에요</text>`; return }
    const fs = m.VB[2] / 55, sw = m.VB[2] / 420, pp = c => c.map(p => P(p[0], p[1]).map(v => v.toFixed(1)).join(',')).join(' ');
    let s = '';
    for (const w of OSM.ways.filter(w => w.k === 'campus')) s += `<polygon points="${pp(w.n.map(id => OSM.pts[id]).filter(Boolean))}" class="m-campus"/>`;
    const st = { road: `stroke:var(--m-road);stroke-width:${sw * 7}`, foot: `stroke:var(--m-foot);stroke-width:${sw * 3.5}`, indoor: `stroke:var(--m-foot);stroke-width:${sw * 2.5};stroke-dasharray:${sw * 4} ${sw * 3}`, steps: `stroke:#c4161c;stroke-width:${sw * 4};stroke-dasharray:${sw * 2} ${sw * 1.5}` };
    for (const k of ['road', 'foot', 'indoor', 'steps']) { if (k === 'steps' && !m.layers.steps) continue; for (const w of OSM.ways.filter(w => w.k === k)) s += `<polyline points="${pp(w.n.map(id => OSM.pts[id]).filter(Boolean))}" style="fill:none;${st[k]};stroke-linecap:round;stroke-linejoin:round"/>` }
    const sel = new Set(m.dest?.bid || []), camp = new Set(PLACES.flatMap(p => p.bid || []));
    const heatMax = m.heat ? Math.max(1, ...Object.values(m.heat)) : 0;
    const heatOf = b => { if (!m.heat) return 0; const p = PLACES.find(p => p.bid?.includes(b.id)); return p ? (m.heat[p.id] || 0) / heatMax : 0 };
    const routeSvg = op => { if (!m.route || m.route.fail) return ''; const c = [m.route.start, ...m.route.path.map(id => OSM.pts[id]), m.route.end]; return `<g opacity="${op}"><polyline points="${pp(c)}" style="fill:none;stroke:var(--m-case);stroke-width:${sw * 11};stroke-linecap:round;stroke-linejoin:round"/><polyline points="${pp(c)}" style="fill:none;stroke:var(--m-route);stroke-width:${sw * 7};stroke-linecap:round;stroke-linejoin:round"/></g>` };
    const fillOf = b => { const on = sel.has(b.id), h = heatOf(b); return on ? 'var(--m-sel)' : h ? `rgba(196,22,28,${.18 + h * .62})` : camp.has(b.id) ? 'var(--m-bld)' : 'var(--m-bld2)' };
    const roofZ = {};
    if (!m.d3) for (const b of OSM.buildings) {
      const on = sel.has(b.id);
      s += `<polygon points="${pp(b.c)}" style="fill:${fillOf(b)};stroke:${on ? 'var(--m-route)' : 'var(--m-edge)'};stroke-width:${sw * (on ? 3 : 1)}"><title>${esc(b.name || '건물')}</title></polygon>`;
    } else {
      /* 길 → 경로 → 건물(뒤에서 앞으로, 벽 다음 지붕) → 건물에 가린 경로를 옅게 한 번 더 */
      s += routeSvg(1);
      const list = OSM.buildings.map(b => { const g = b.c.map(c => P(c[0], c[1])), z = hgtOf(b, camp.has(b.id)); roofZ[b.id] = z; return { b, g, z, front: Math.max(...g.map(q => q[1])) } }).sort((a, b) => a.front - b.front);
      const f1 = v => v.toFixed(1);
      for (const { b, g, z } of list) {
        const on = sel.has(b.id), up = z * H, walls = [];
        for (let i = 0; i < g.length - 1; i++) { const [x1, y1] = g[i], [x2, y2] = g[i + 1]; walls.push({ y: Math.max(y1, y2), d: `${f1(x1)},${f1(y1)} ${f1(x2)},${f1(y2)} ${f1(x2)},${f1(y2 - up)} ${f1(x1)},${f1(y1 - up)}`, lit: x2 > x1 }) }
        walls.sort((a, b) => a.y - b.y);
        s += `<g>${walls.map(w => `<polygon points="${w.d}" style="fill:${on ? 'var(--m-selw)' : w.lit ? 'var(--m-wall)' : 'var(--m-wall2)'};stroke:var(--m-edge);stroke-width:${sw * .6}"/>`).join('')}<polygon points="${g.map(([x, y]) => f1(x) + ',' + f1(y - up)).join(' ')}" style="fill:${fillOf(b)};stroke:${on ? 'var(--m-route)' : 'var(--m-edge)'};stroke-width:${sw * (on ? 3 : 1)}"><title>${esc(b.name || '건물')}</title></polygon></g>`;
      }
    }
    if (m.route && !m.route.fail) {
      s += routeSvg(m.d3 ? .4 : 1);
      { const [x, y] = P(...m.route.end), r = sw * 11; s += `<path d="M${x} ${y}c${-r * 1.3} ${-r * 1.6} ${-r * 1.3} ${-r * 3.4} 0 ${-r * 3.4}s${r * 1.3} ${r * 1.8} 0 ${r * 3.4}z" fill="#dc2626" stroke="#fff" stroke-width="${sw * 3}"/><circle cx="${x}" cy="${y - r * 2.1}" r="${r * .45}" fill="#fff"/>` }
      if (m.stepAt) { const [x, y] = P(...m.stepAt); s += `<circle cx="${x}" cy="${y}" r="${sw * 14}" style="fill:#fff;stroke:var(--m-route);stroke-width:${sw * 5}"/>` }
    }
    for (const p of OSM.points) {
      const [x, y] = P(p.lat, p.lon);
      if (p.k === 'elevator' && m.layers.elevator) s += `<rect x="${x - sw * 5}" y="${y - sw * 5}" width="${sw * 10}" height="${sw * 10}" fill="#0047c8"><title>엘리베이터</title></rect>`;
      else if (p.k === 'entrance' && m.layers.entrance) s += `<circle cx="${x}" cy="${y}" r="${sw * (p.wc === 'yes' ? 5 : 3.5)}" fill="${p.wc === 'yes' ? '#0a7a3d' : '#6b6b6b'}"><title>출입구${p.wc === 'yes' ? ' (휠체어 가능)' : ''}</title></circle>`;
      else if (p.k === 'toilet' && m.layers.entrance) s += `<circle cx="${x}" cy="${y}" r="${sw * 4}" fill="#7a3db8"><title>화장실</title></circle>`;
    }
    for (const p of PLACES) { if (!p.ll) continue; const [x, y] = P(p.ll[0], p.ll[1], m.d3 && p.bid ? (roofZ[p.bid[0]] || 0) : 0), on = p === m.dest; s += `<text x="${x}" y="${y}" data-place="${p.id}" text-anchor="middle" dominant-baseline="middle" font-size="${fs * (on ? 1.25 : .95)}" font-weight="${on ? 800 : 700}" class="m-label${on ? ' on' : ''}" style="stroke-width:${fs * .35}">${p.no < 38 ? p.no + ' ' : ''}${esc(p.name)}</text>` }
    if (m.layers.reports) { const seen = {}; for (const r of m.reports.filter(r => r.open)) { const p = PL[r.place]; if (!p?.ll) continue; const k = seen[r.place] = (seen[r.place] || 0) + 1; const [x, y] = P(...p.ll); const cx = x + fs * 2.2 + k * fs * .7, cy = y - fs * 1.3; s += `<g><circle cx="${cx}" cy="${cy}" r="${fs * .75}" fill="${SEVC[r.sev]}" stroke="#fff" stroke-width="${sw * 2}"/><text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="${fs}" font-weight="800" fill="#fff">!</text><title>${esc(r.cat + ': ' + r.summary)}</title></g>` } }
    if (m.layers.sos) for (const a of m.sos.filter(a => a.status === 'active' && a.ll)) { const [x, y] = P(...a.ll); s += `<g><circle cx="${x}" cy="${y}" r="${sw * 22}" fill="#c4161c" opacity=".25"><animate attributeName="r" values="${sw * 10};${sw * 30};${sw * 10}" dur="1.6s" repeatCount="indefinite"/></circle><circle cx="${x}" cy="${y}" r="${sw * 8}" fill="#c4161c" stroke="#fff" stroke-width="${sw * 3}"/><text x="${x}" y="${y + fs * 1.7}" text-anchor="middle" font-size="${fs}" font-weight="800" style="fill:#c4161c;paint-order:stroke;stroke:#fff;stroke-width:${fs * .3}">SOS ${esc(a.who)}</text></g>` }
    for (const { l, na, nb } of LINK_EDGES) { const [x1, y1] = P(...OSM.pts[na]), [x2, y2] = P(...OSM.pts[nb]); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:#7a3db8;stroke-width:${sw * 4};stroke-dasharray:${sw * 3} ${sw * 3}"><title>실내 연결: ${esc(l.note)}</title></line>` }
    for (const b of m.blocks) { const [x, y] = P(...b.ll), rr = b.r; s += `<g><ellipse cx="${x}" cy="${y}" rx="${rr}" ry="${ry(rr)}" style="fill:rgba(196,22,28,.22);stroke:#c4161c;stroke-width:${sw * 3};stroke-dasharray:${sw * 5} ${sw * 3}"/><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${fs * 1.2}" font-weight="900" style="fill:#c4161c;paint-order:stroke;stroke:#fff;stroke-width:${fs * .3}">${b.kind === 'elevator' ? 'EV✕' : '공사'}</text><title>${esc(b.label)} (${b.src})</title></g>` }
    if (m.pin) { const [x, y] = P(...m.pin); s += `<circle cx="${x}" cy="${y}" r="${sw * 8}" fill="#2563eb" stroke="#fff" stroke-width="${sw * 3}"/>` }
    if (m.me) { const [x, y] = P(...m.me); if (m.meAcc > 8) s += `<ellipse cx="${x}" cy="${y}" rx="${m.meAcc}" ry="${ry(m.meAcc)}" style="fill:rgba(37,99,235,.10);stroke:rgba(37,99,235,.45);stroke-width:${sw * 1.5}"><title>위치 오차 범위 약 ${Math.round(m.meAcc)}m</title></ellipse>`; s += `<circle cx="${x}" cy="${y}" r="${sw * 16}" fill="#2563eb" opacity=".18"/><circle cx="${x}" cy="${y}" r="${sw * 8}" fill="#2563eb" stroke="#fff" stroke-width="${sw * 4}"/><text x="${x}" y="${y + fs * 1.7}" text-anchor="middle" font-size="${fs * .9}" font-weight="800" style="fill:#1d4ed8;paint-order:stroke;stroke:#fff;stroke-width:${fs * .3}">${m.meLabel}</text>` }
    svg.innerHTML = s;
  };
  const zoom = (f, cx, cy) => { if (!m.VB) return; cx ??= m.VB[0] + m.VB[2] / 2; cy ??= m.VB[1] + m.VB[3] / 2; const w = Math.min(m.FULL[2] * 1.5, Math.max(60, m.VB[2] * f)), h = w * m.VB[3] / m.VB[2]; m.VB = [cx - (cx - m.VB[0]) * w / m.VB[2], cy - (cy - m.VB[1]) * h / m.VB[3], w, h]; m.draw() };
  m.zoom = zoom;
  m.set3d = v => { m.d3 = v; m.fit(); if (m.route && !m.route.fail) m.fitRoute(m.route) };
  let drag = null, moved = 0;
  svg.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, vb: [...m.VB] }; moved = 0; svg.setPointerCapture(e.pointerId) });
  svg.addEventListener('pointermove', e => { if (!drag) return; moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y); const k = m.VB[2] / svg.clientWidth; m.VB = [drag.vb[0] - (e.clientX - drag.x) * k, drag.vb[1] - (e.clientY - drag.y) * k, m.VB[2], m.VB[3]]; m.draw() });
  svg.addEventListener('pointerup', e => { drag = null; if (moved >= 4) return; const t = document.elementFromPoint(e.clientX, e.clientY), id = t?.dataset?.place; if (id && m.onPick) return m.onPick(PL[id]); if (m.onPoint) { const r = svg.getBoundingClientRect(); m.onPoint(toLL(...unP(m.VB[0] + (e.clientX - r.left) * m.VB[2] / r.width, m.VB[1] + (e.clientY - r.top) * m.VB[3] / r.height))) } });
  svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(), k = m.VB[2] / r.width; zoom(e.deltaY > 0 ? 1.2 : .83, m.VB[0] + (e.clientX - r.left) * k, m.VB[1] + (e.clientY - r.top) * m.VB[3] / r.height) }, { passive: false });
  return m;
}
