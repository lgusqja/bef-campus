/* 한국어 문자 2-gram BM25 검색. 임베딩 API 없이 브라우저와 서버 어디서나 돈다(크레딧 절약).
   벡터 DB로 바꿀 때는 retrieve()만 갈아 끼우면 된다. */
import { KB } from './kb.js';

const clean = s => String(s).toLowerCase().replace(/[^0-9a-z가-힣\s]/g, ' ');
function grams(s) {
  const out = [];
  for (const w of clean(s).split(/\s+/).filter(Boolean)) {
    if (w.length === 1) { out.push(w); continue }
    for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2));
  }
  return out;
}
/* 구어 표현을 규정 용어로 넓혀 검색 */
const SYN = [[/시험|중간|기말|고사/, '시험 편의 시험시간 연장'], [/자료|ppt|pdf|교안/, '강의자료 사전 제공'], [/기기|노트북|확대|점자단말|빌리/, '학습보조기기 대여'],
  [/속기|자막|수어|통역|안 ?들려|청각/, '속기 문자통역 수어통역'], [/이동|휠체어|강의실 ?(바꾸|변경)|엘리베이터/, '이동 지원 강의실'], [/도우미|동행|같이|친구/, '동행 매칭 도우미'],
  [/봉사|확인서|학점|비교과/, '봉사시간 활동확인서'], [/위급|응급|다쳤|쓰러|sos/i, 'SOS 긴급 호출'], [/장학/, '장학금'], [/수강|기숙사|주차/, '수강신청 기숙사'], [/법|권리|거부|차별/, '차별 금지 정당한 편의 법률'], [/엘리베이터 ?(없|있)|경사|접근성|휠체어로 ?(갈|들어)/, '휠체어 접근성 현장 기록 엘리베이터 경사로'], [/정문|로터스|공사/, '로터스관 신축공사 정문 폐쇄']];

const docs = KB.map(d => { const g = grams(d.title + ' ' + d.title + ' ' + d.text); const tf = new Map(); g.forEach(x => tf.set(x, (tf.get(x) || 0) + 1)); return { d, tf, len: g.length } });
const avg = docs.reduce((a, b) => a + b.len, 0) / docs.length;
const df = new Map(); docs.forEach(x => x.tf.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1)));
const idf = k => Math.log(1 + (docs.length - (df.get(k) || 0) + .5) / ((df.get(k) || 0) + .5));

export function retrieve(q, k = 3) {
  const extra = SYN.filter(([re]) => re.test(q)).map(([, w]) => w).join(' ');
  const qg = [...new Set(grams(q + ' ' + extra))];
  const k1 = 1.4, b = .75;
  const scored = docs.map(x => {
    let s = 0;
    for (const g of qg) { const f = x.tf.get(g); if (!f) continue; s += idf(g) * f * (k1 + 1) / (f + k1 * (1 - b + b * x.len / avg)) }
    return { ...x.d, score: +s.toFixed(2) };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}
export { KB };
