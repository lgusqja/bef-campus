import { send, readBody } from './_util.js';

/* 환경변수로 모델을 바꾼다. 대회에서 주는 API로 교체할 때 여기만 설정하면 된다.
   AI_PROVIDER = openai | anthropic | gemini   (openai는 OpenAI 호환 API 전부: Solar, Groq, vLLM 등)
   AI_BASE_URL = OpenAI 호환 주소 (기본 https://api.openai.com/v1)
   AI_MODEL    = 모델 이름
   AI_API_KEY  = 키 */
const P = process.env.AI_PROVIDER || 'openai';
const KEY = process.env.AI_API_KEY || '';
const MODEL = process.env.AI_MODEL || { openai: 'gpt-4o-mini', anthropic: 'claude-haiku-5-5', gemini: 'gemini-2.5-flash' }[P];
const BASE = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');

async function call({ system, user, image }) {
  if (P === 'anthropic') {
    const content = image ? [{ type: 'image', source: { type: 'base64', media_type: image.mime, data: image.b64 } }, { type: 'text', text: user }] : user;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, messages: [{ role: 'user', content }] })
    });
    if (!r.ok) throw new Error('anthropic ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const j = await r.json();
    return j.content.map(c => c.text || '').join('');
  }
  if (P === 'gemini') {
    const parts = [{ text: user }];
    if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.b64 } });
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(KEY)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents: [{ parts }], generationConfig: { temperature: 0.3, responseMimeType: 'application/json' } })
    });
    if (!r.ok) throw new Error('gemini ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const j = await r.json();
    return j.candidates[0].content.parts.map(p => p.text).join('');
  }
  const content = image ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.b64}` } }] : user;
  const r = await fetch(BASE + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: MODEL, temperature: 0.3, messages: [{ role: 'system', content: system }, { role: 'user', content }] })
  });
  if (!r.ok) throw new Error('openai ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  return j.choices[0].message.content;
}

export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { ok: !!KEY, provider: P, model: MODEL });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (!KEY) return send(res, 503, { error: 'AI_API_KEY 환경변수가 없어요' });
  try {
    const { system = '', user = '', image = null } = await readBody(req);
    if (system.length + user.length > 20000) return send(res, 413, { error: '입력이 너무 길어요' });
    const t0 = Date.now();
    /* 과부하(429·5xx)는 잠깐 쉬고 한 번 더 시도한다 */
    let text;
    try { text = await call({ system, user, image }) }
    catch (e) { if (!/ (429|5\d\d) /.test(' ' + e.message + ' ')) throw e; await new Promise(r => setTimeout(r, 700)); text = await call({ system, user, image }) }
    send(res, 200, { text, model: MODEL, ms: Date.now() - t0 });
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
