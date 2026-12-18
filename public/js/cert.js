/* 봉사·활동 확인서: 매칭 완료 기록으로 만든다. 학교(협약 기관)와 베프 공동 명의 */
import { esc, fmtDate, PLACE_NAME } from './core.js';
export function certHTML(m, h) {
  if(m.sample) return `<div class="printable"><h2>활동확인서 예시 · 증빙 불가</h2>
    <p>${esc(m.title)} · ${fmtDate(m.when)} · ${m.hours}시간</p>
    <p>${esc(h?.name)} · ${esc(h?.dept)}</p><p>시연용 가상 기록입니다.</p></div>`;
  return `<div class="printable" style="border:3px double #111;padding:36px 40px;background:#fff;color:#111;font-family:Pretendard,system-ui">
  <div style="display:flex;justify-content:space-between;font-size:13px"><span>발급번호 ${esc(m.cert?.no || '발급 대기')}</span><span>발급일 ${fmtDate(m.cert?.t || Date.now())}</span></div>
  <h1 style="text-align:center;font-size:34px;letter-spacing:.3em;margin:24px 0 28px">활동확인서</h1>
  <table style="width:100%;border-collapse:collapse;font-size:16px">${[
    ['성명', `${esc(h?.name || '-')} (${esc(h?.dept || '')})`], ['활동 구분', `장애학생 동행 지원 · ${esc(m.cat)}`], ['활동 내용', esc(m.title)],
    ['활동 장소', esc(PLACE_NAME[m.place] || m.place) + (m.to ? ' → ' + esc(PLACE_NAME[m.to] || m.to) : '')], ['활동 일시', `${fmtDate(m.when)} ${new Date(m.when).toTimeString().slice(0, 5)}`],
    ['인정 시간', `${m.hours ?? Math.round(m.dur / 60 * 10) / 10}시간`], ['활동 인증', '양측 완료 확인']
  ].map(([k, v]) => `<tr><th style="border:1px solid #111;background:#f3f3f3;padding:10px;width:120px;text-align:left">${k}</th><td style="border:1px solid #111;padding:10px">${v}</td></tr>`).join('')}</table>
  <p style="margin:28px 0;font-size:16px;line-height:1.8">위 학생은 베프캠퍼스 동행 매칭을 통해 장애학생의 대학생활 참여를 지원하는 활동을 성실히 수행하였기에 이를 확인합니다. 본 확인서는 협약 대학의 봉사시간·비교과 인증·사회봉사 학점 신청 자료로 활용할 수 있습니다.</p>
  <div style="display:flex;justify-content:space-around;margin-top:30px;font-size:18px;font-weight:800"><span>동국대학교 장애학생지원센터</span><span>베프캠퍼스</span></div>
  <p style="text-align:center;font-size:12px;color:#666;margin-top:24px">이 확인서는 협약 대학 장애학생지원센터의 승인 후 효력이 있습니다.</p></div>`;
}
export function nextCertNo(matches) { const n = matches.filter(m => !m.sample && m.cert).length + 1; return `BF-${new Date().getFullYear()}-${String(n).padStart(4, '0')}` }
