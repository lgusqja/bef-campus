import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { send, readBody } from './_util.js';
import { sendMail, mailReady } from './_mail.js';
import { kvGet, kvSet } from './_store.js';

/* 이메일 인증과 관리자 암호 확인.
   ALLOWED_EMAIL_DOMAIN  가입을 허용할 도메인. 비워 두면 모든 이메일을 받는다 (예: dongguk.edu 로 두면 학교 메일만)
   GMAIL_USER, GMAIL_APP_PASSWORD 또는 RESEND_API_KEY  있으면 인증 코드를 실제 메일로 보낸다(_mail.js). 없으면 개발 모드: 코드를 화면에 보여 준다
   ADMIN_CODE  관리자 화면 암호. 없으면 누구나 열 수 있고 화면에 경고를 띄운다 */
const DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN || '').toLowerCase().replace(/^\*$/, '');
const okEmail = e => /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e) && e.length <= 120 && (!DOMAIN || e.endsWith('@' + DOMAIN) || e.endsWith('.' + DOMAIN));
const hash = s => createHash('sha256').update(String(s)).digest('hex');
/* 인증 코드는 서버에 저장하지 않고, 서명한 토큰을 브라우저에 맡긴다. 서버리스(요청마다 다른 인스턴스)에서도 확인된다 */
const SECRET = process.env.AUTH_SECRET || hash('bef:' + (process.env.AI_API_KEY || 'dev'));
const sign = o => { const p = Buffer.from(JSON.stringify(o)).toString('base64url'); return p + '.' + createHmac('sha256', SECRET).update(p).digest('base64url') };
const unsign = t => { const [p, sg] = String(t || '').split('.'); if (!p || !sg) return null; const good = createHmac('sha256', SECRET).update(p).digest('base64url'); if (sg.length !== good.length || !timingSafeEqual(Buffer.from(sg), Buffer.from(good))) return null; try { return JSON.parse(Buffer.from(p, 'base64url').toString()) } catch (e) { return null } };
const same = (a, b) => { const x = Buffer.from(hash(a)), y = Buffer.from(hash(b)); return timingSafeEqual(x, y) };

export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { domain: DOMAIN, mail: mailReady(), adminLocked: !!process.env.ADMIN_CODE });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  try {
    const b = await readBody(req), email = String(b.email || '').trim().toLowerCase();
    if (b.action === 'admin') {
      if (!process.env.ADMIN_CODE) return send(res, 200, { ok: true, open: true });
      return send(res, same(b.code || '', process.env.ADMIN_CODE) ? 200 : 401, { ok: same(b.code || '', process.env.ADMIN_CODE) });
    }
    if (!okEmail(email)) return send(res, 400, { error: DOMAIN ? `@${DOMAIN} 이메일만 가입할 수 있어요` : '이메일 주소를 확인해 주세요' });
    const now = Date.now();
    if (b.action === 'send') {
      const code = String(randomInt(100000, 1000000));
      const token = sign({ e: email, h: hash(email + ':' + code), exp: now + 10 * 60000 });
      if (mailReady()) {
        /* 남의 주소로 메일을 계속 보내지 못하게: 같은 주소는 1분에 한 번, 하루 전체 300통까지 */
        const day = new Date().toISOString().slice(0, 10), lim = await kvGet('mailLimit', {}), L = lim.day === day ? lim : { day, n: 0, last: {} };
        if (now - (L.last[hash(email)] || 0) < 60000) return send(res, 429, { error: '방금 보냈어요. 1분 뒤에 다시 받을 수 있어요' });
        if (L.n >= 300) return send(res, 429, { error: '오늘 보낼 수 있는 메일을 다 썼어요' });
        L.n++; L.last[hash(email)] = now; for (const k in L.last) if (now - L.last[k] > 60000) delete L.last[k];
        await kvSet('mailLimit', L);
        try { await sendMail({ to: email, subject: `[베프캠퍼스] 인증 코드 ${code}`, text: `베프캠퍼스 인증 코드는 ${code} 입니다.\n10분 안에 입력해 주세요.\n\n본인이 요청하지 않았다면 이 메일을 무시하세요.` }) }
        catch (e) { console.error('mail', e.message); return send(res, 502, { error: '메일을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요' }) }
        return send(res, 200, { sent: true, token });
      }
      return send(res, 200, { sent: false, dev: true, code, token });
    }
    if (b.action === 'verify') {
      const t = unsign(b.token); if (!t || t.e !== email) return send(res, 400, { error: '인증 코드를 먼저 받아 주세요' });
      if (t.exp < now) return send(res, 400, { error: '인증 코드가 만료됐어요. 다시 받아 주세요' });
      if (t.h !== hash(email + ':' + String(b.code || '').trim())) return send(res, 401, { error: '인증 코드가 맞지 않아요' });
      return send(res, 200, { ok: true });
    }
    send(res, 400, { error: '알 수 없는 요청' });
  } catch (e) { send(res, 502, { error: String(e.message || e) }) }
}
