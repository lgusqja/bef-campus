import tls from 'node:tls';

/* 인증 코드 메일 보내기. 의존성 없이 두 가지 방법을 지원한다.
   1) Gmail SMTP: GMAIL_USER(보내는 Gmail 주소), GMAIL_APP_PASSWORD(구글 계정의 앱 비밀번호 16자리). 아무 주소로나 보낼 수 있다(하루 약 500통)
   2) Resend: RESEND_API_KEY, MAIL_FROM. 도메인을 인증하지 않으면 가입한 본인 주소로만 보내진다
   둘 다 없으면 mailReady()가 false이고, 로그인 화면이 코드를 직접 보여 준다(개발 모드) */
export const mailReady = () => !!((process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) || process.env.RESEND_API_KEY);
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const clean = s => String(s).replace(/[\r\n<>]/g, '');

function smtpGmail({ to, subject, text }) {
  const user = process.env.GMAIL_USER, pass = String(process.env.GMAIL_APP_PASSWORD).replace(/\s/g, '');
  const msg = [`From: =?UTF-8?B?${b64('베프캠퍼스')}?= <${user}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(text).replace(/(.{76})/g, '$1\r\n')].join('\r\n');
  const steps = [[null, 220], ['EHLO bef-campus', 250], ['AUTH LOGIN', 334], [b64(user), 334], [b64(pass), 235], [`MAIL FROM:<${user}>`, 250], [`RCPT TO:<${to}>`, 250], ['DATA', 354], [msg + '\r\n.', 250], ['QUIT', 221]];
  return new Promise((resolve, reject) => {
    const s = tls.connect({ host: 'smtp.gmail.com', port: 465, servername: 'smtp.gmail.com' });
    let i = 0, buf = ''; const fail = m => { s.destroy(); reject(new Error(m)) };
    s.setTimeout(10000, () => fail('SMTP 시간 초과')); s.on('error', e => fail('SMTP 연결 실패: ' + e.code));
    s.on('data', d => {
      buf += d; const lines = buf.split('\r\n'); const last = lines[lines.length - 2] || '';
      if (!buf.endsWith('\r\n') || !/^\d{3} /.test(last)) return;      // 여러 줄 응답은 "250 "로 시작하는 마지막 줄까지 기다린다
      const code = +last.slice(0, 3); buf = '';
      if (code !== steps[i][1]) return fail(i === 4 ? 'Gmail 로그인 실패(앱 비밀번호 확인)' : `SMTP ${i}단계 실패 (${code})`);
      if (++i >= steps.length) { s.end(); return resolve() }
      s.write(steps[i][0] + '\r\n');
    });
  });
}
export async function sendMail({ to, subject, text }) {
  to = clean(to);
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return smtpGmail({ to, subject, text });
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM || 'onboarding@resend.dev', to: [to], subject, text }) });
  if (!r.ok) throw new Error('Resend ' + r.status);
}
