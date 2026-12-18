import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { send, readBody } from './_util.js';
import { kvGet, kvSet } from './_store.js';

/* 학교 이메일 인증과 관리자 암호 확인.
   ALLOWED_EMAIL_DOMAIN  가입을 허용할 학교 도메인 (기본 dongguk.edu)
   RESEND_API_KEY, MAIL_FROM  있으면 인증 코드를 실제 메일로 보낸다(Resend). 없으면 개발 모드: 코드를 응답에 담아 화면에 보여 준다
   ADMIN_CODE  관리자 화면 암호. 없으면 누구나 열 수 있고 화면에 경고를 띄운다 */
const DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN || 'dongguk.edu').toLowerCase();
const hash = s => createHash('sha256').update(String(s)).digest('hex');
const same = (a, b) => { const x = Buffer.from(hash(a)), y = Buffer.from(hash(b)); return timingSafeEqual(x, y) };

export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { domain: DOMAIN, mail: !!process.env.RESEND_API_KEY, adminLocked: !!process.env.ADMIN_CODE });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await readBody(req), email = String(b.email || '').trim().toLowerCase();
    if (b.action === 'admin') {
      if (!process.env.ADMIN_CODE) return send(res, 200, { ok: true, open: true });
      return send(res, same(b.code || '', process.env.ADMIN_CODE) ? 200 : 401, { ok: same(b.code || '', process.env.ADMIN_CODE) });
    }
    if (!new RegExp(`^[^@\\s]+@([a-z0-9-]+\\.)*${DOMAIN.replace(/\./g, '\\.')}$`).test(email)) return send(res, 400, { error: `학교 이메일(@${DOMAIN})만 가입할 수 있어요` });
    const codes = await kvGet('authcodes', {}), now = Date.now();
    for (const k of Object.keys(codes)) if (codes[k].exp < now) delete codes[k];
    if (b.action === 'send') {
      if (codes[email] && now - codes[email].t < 30000) return send(res, 429, { error: '잠시 뒤에 다시 요청해 주세요' });
      const code = String(randomInt(100000, 1000000));
      codes[email] = { h: hash(code), t: now, exp: now + 10 * 60000, tries: 0 }; await kvSet('authcodes', codes);
      if (process.env.RESEND_API_KEY) {
        const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM || 'onboarding@resend.dev', to: [email], subject: '[베프캠퍼스] 인증 코드', text: `베프캠퍼스 인증 코드는 ${code} 입니다. 10분 안에 입력해 주세요.` }) });
        if (!r.ok) return send(res, 502, { error: '메일을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요' });
        return send(res, 200, { sent: true });
      }
      return send(res, 200, { sent: false, dev: true, code });
    }
    if (b.action === 'verify') {
      const c = codes[email]; if (!c) return send(res, 400, { error: '인증 코드를 먼저 받아 주세요' });
      if (++c.tries > 5) { delete codes[email]; await kvSet('authcodes', codes); return send(res, 429, { error: '여러 번 틀렸어요. 코드를 다시 받아 주세요' }) }
      if (c.h !== hash(String(b.code || '').trim())) { await kvSet('authcodes', codes); return send(res, 401, { error: '인증 코드가 맞지 않아요' }) }
      delete codes[email]; await kvSet('authcodes', codes);
      return send(res, 200, { ok: true });
    }
    send(res, 400, { error: '알 수 없는 요청' });
  } catch (e) { send(res, 502, { error: String(e.message || e) }) }
}
