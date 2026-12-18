import { readFile, writeFile, mkdir } from 'node:fs/promises';
/* 작은 키-값 저장소: Upstash Redis(배포) → .data 파일(로컬) → 메모리 순서로 쓴다 */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const mem = new Map();
const file = n => new URL(`../.data/${n}.json`, import.meta.url);
export async function kvGet(name, dflt) {
  if (URL_) { const j = await (await fetch(`${URL_}/get/bef:${name}`, { headers: { Authorization: 'Bearer ' + TOKEN } })).json(); return j.result ? JSON.parse(j.result) : dflt }
  if (mem.has(name)) return mem.get(name);
  try { const v = JSON.parse(await readFile(file(name), 'utf8')); mem.set(name, v); return v } catch (e) { return dflt }
}
export async function kvSet(name, value) {
  if (URL_) { const r = await fetch(`${URL_}/set/bef:${name}`, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(value) }); if (!r.ok) throw new Error('kv ' + r.status); return }
  mem.set(name, value);
  try { await mkdir(new URL('../.data/', import.meta.url), { recursive: true }); await writeFile(file(name), JSON.stringify(value)) } catch (e) { }
}
