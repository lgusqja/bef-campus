import { send, readBody } from './_util.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

/* 기기 간 공유 저장소. 학생 휴대폰에서 올린 제보·SOS·동행 요청이 관리자 화면에 보이게 한다.
   - 배포(Vercel): Upstash Redis(Vercel Marketplace에서 무료로 연결)의 REST 환경변수
     KV_REST_API_URL / KV_REST_API_TOKEN (또는 UPSTASH_REDIS_REST_URL / _TOKEN)
   - 로컬(npm start): .data/db.json 파일
   - 둘 다 안 되면 persistent:false 로 답하고, 앱은 브라우저 저장소만으로 동작한다
   GET /api/db → {persistent, v:{키:버전}, d:{키:값}}   GET ?since=버전합 으로 바뀐 것만
   POST {k, value} → 그 키를 통째로 바꾼다(마지막 쓰기 우선) */
const KEYS = ['reports', 'matches', 'helpers', 'supports', 'posts', 'sos', 'closures', 'meetups'];
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const FILE = new URL('../.data/db.json', import.meta.url);
let mem = null, fileOk = null;

async function load() {
  if (URL_) {
    const r = await fetch(`${URL_}/get/bef:db`, { headers: { Authorization: 'Bearer ' + TOKEN } });
    const j = await r.json(); return j.result ? JSON.parse(j.result) : { v: {}, d: {} };
  }
  if (mem) return mem;
  try { mem = JSON.parse(await readFile(FILE, 'utf8')); fileOk = true } catch (e) { mem = { v: {}, d: {} } }
  return mem;
}
async function save(db) {
  if (URL_) { const r = await fetch(`${URL_}/set/bef:db`, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(db) }); if (!r.ok) throw new Error('kv ' + r.status); return }
  mem = db;
  try { await mkdir(new URL('.', FILE), { recursive: true }); await writeFile(FILE, JSON.stringify(db)); fileOk = true } catch (e) { fileOk = false }
}
export default async function handler(req, res) {
  try {
    const db = await load();
    if (req.method === 'POST') {
      const { k, value } = await readBody(req);
      if (!KEYS.includes(k) || !Array.isArray(value)) return send(res, 400, { error: '알 수 없는 키' });
      if (JSON.stringify(value).length > 400000) return send(res, 413, { error: '데이터가 너무 커요' });
      db.d[k] = value; db.v[k] = (db.v[k] || 0) + 1; await save(db);
      return send(res, 200, { ok: true, v: db.v[k], persistent: !!URL_ || fileOk !== false });
    }
    if (URL_ ? false : fileOk === null) await save(db);
    send(res, 200, { persistent: !!URL_ || fileOk === true, v: db.v, d: db.d });
  } catch (e) { send(res, 502, { error: String(e.message || e) }) }
}
