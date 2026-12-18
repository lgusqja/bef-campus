/* 발표용 예시 데이터 넣기·지우기. 사람 이름은 모두 지어낸 것이고 이메일·연락처는 넣지 않는다.
   건물 접근성(엘리베이터 유무 등)은 access.js의 확인된 정보와 어긋나지 않게 골랐다.
   지어낸 고장·공사 제보는 넣지 않는다(실제 길 안내 경로를 바꾸기 때문).

   넣기:   node scripts/seed-demo.mjs https://bef-campus.vercel.app
   지우기: node scripts/seed-demo.mjs https://bef-campus.vercel.app --clear
   모든 예시 항목에는 sample: true 가 붙고 화면에 "예시"로 표시된다. 직접 올린 데이터는 건드리지 않는다. */
import { expand } from './campus-examples.mjs';
const args = process.argv.slice(2);
const BASE = (args.find(a=>!a.startsWith('--')) || 'http://localhost:3000').replace(/\/$/, '');
const CLEAR = args.includes('--clear'), MANY = args.includes('--many');
if (MANY && !['localhost','127.0.0.1','[::1]'].includes(new URL(BASE).hostname)) throw Error('확장 예시는 로컬 서버 전용입니다.');
const H = 3600e3, D = 24 * H, now = Date.now();
const at = (day, hm) => { const d = new Date(now + day * D); const [h, m] = hm.split(':'); d.setHours(+h, +m, 0, 0); return d.getTime() };
const S = x => ({ ...x, sample: true });

const helpers = [
  { id: 'ex-h1', name: '김하늘', dept: '사회복지학과 3학년', skills: ['휠체어 이동 보조', '필기 도우미'], manner: 4.9, hours: 6.5, done: 4, rate: .95, verified: true, near: 'newEng' },
  { id: 'ex-h2', name: '이도윤', dept: '컴퓨터공학과 2학년', skills: ['시각 안내', '대독·대필'], manner: 4.7, hours: 3, done: 2, rate: .9, verified: true, near: 'wonheung' },
  { id: 'ex-h3', name: '박서연', dept: '교육학과 4학년', skills: ['수어 가능', '필기 도우미', '시각 안내'], manner: 5.0, hours: 2, done: 1, rate: 1, verified: true, near: 'lib' },
  { id: 'ex-h4', name: '최민준', dept: '체육교육과 2학년', skills: ['휠체어 이동 보조', '응급처치 교육 이수'], manner: 4.6, hours: 0, done: 0, rate: 1, verified: true, near: 'hyehwa' },
].map(S);

/* 실제 학사일정과 별개로 로컬 확장 시연에서만 예시 행사를 만든다. */
const meetups = MANY ? [
  { id: 'ex-e1', kind: '특강', title: '선배와의 진로 이야기', place: 'hyehwa', floor: '1층', host: '학과 학생회', when: at(2, '15:00'), prep: ['자료 미리 제공', '문자통역(속기)', '앞자리 배정'], note: '졸업한 선배 세 명이 와요.', members: ['오세린'], by: '학과 학생회', t: now - D },
  { id: 'ex-e2', kind: '축제', title: '겨울 축제 야외 무대', place: 'field', floor: '야외', host: '축제 기획단', when: at(4, '17:00'), prep: ['휠체어석', '수어통역', '안내 도우미 배치'], note: '무대 앞에 휠체어석을 따로 둬요.', members: ['한지우'], by: '축제 기획단', t: now - 2 * D },
  { id: 'ex-e3', kind: '공연', title: '동아리 연합 버스킹', place: 'student', floor: '2층', host: '공연 동아리 연합', when: at(3, '18:30'), prep: ['앞자리 배정'], note: '', members: [], by: '공연 동아리 연합', t: now - 5 * H },
  { id: 'ex-e4', kind: '전시', title: '졸업 작품 전시', place: 'lib', floor: '1층', host: '축제 기획단', when: at(6, '11:00'), prep: ['점자·큰 글씨 자료', '안내 도우미 배치'], note: '', members: [], by: '축제 기획단', t: now - 3 * H },
  { id: 'ex-e5', kind: '체육대회', title: '단과대 체육대회 응원전', place: 'field', floor: '야외', host: '체육대회 준비위', when: at(9, '13:00'), prep: ['휠체어석'], note: '', members: [], by: '체육대회 준비위', t: now - 8 * H },
].map(S) : [];

const log = (...xs) => xs.map(([s, ago]) => ({ t: now - ago, s }));
const matches = [
  /* 열린 요청 */
  { id: 'ex-m1', by: '한지우', byType: 'wheel', cat: '행사 동행', eventId: 'ex-e2', title: '겨울 축제 야외 무대 같이 가기', place: 'field', when: at(4, '17:00'), dur: 120, needs: ['휠체어 이동 보조'], note: '정문에서 만나요.', status: 'open', created: now - 2 * H, log: [] },
  { id: 'ex-m2', by: '오세린', byType: 'blind', cat: '자료 읽기', title: '전공 서적 한 장 읽어 주실 분', place: 'lib', when: at(1, '14:00'), dur: 60, needs: ['시각 안내', '대독·대필'], note: '도서관 1층 열람실', status: 'open', created: now - 5 * H, log: [] },
  { id: 'ex-m3', by: '윤태호', byType: 'deaf', cat: '대필·필기', title: '전공 수업 필기', place: 'hyehwa', when: at(2, '10:30'), dur: 90, needs: ['필기 도우미'], note: '', status: 'open', created: now - 30 * 6e4, log: [] },
  /* 진행 단계별 */
  { id: 'ex-m4', by: '한지우', byType: 'wheel', cat: '수업 이동', title: '신공학관에서 혜화관까지', place: 'hyehwa', when: at(1, '13:00'), dur: 30, needs: ['휠체어 이동 보조'], note: '', status: 'matched', helper: 'ex-h4', created: now - 8 * H, log: log(['matched', 6 * H]) },
  { id: 'ex-m5', by: '오세린', byType: 'blind', cat: '행사 동행', eventId: 'ex-e1', title: '선배와의 진로 이야기 같이 가기', place: 'hyehwa', when: at(2, '15:00'), dur: 120, needs: ['시각 안내'], note: '혜화관 입구에서 만나요.', status: 'schedule', helper: 'ex-h2', created: now - D, log: log(['matched', 22 * H], ['schedule', 20 * H]) },
  { id: 'ex-m6', by: '윤태호', byType: 'deaf', cat: '식당 이용', title: '상록원 점심 주문 도와주기', place: 'sangrok', when: now - 20 * 6e4, dur: 60, needs: ['청각·수어'], note: '', status: 'progress', helper: 'ex-h3', created: now - 6 * H, start: { t: now - 20 * 6e4, ll: null, d: 15 }, log: log(['matched', 5 * H], ['schedule', 4 * H], ['progress', 20 * 6e4]) },
  { id: 'ex-m7', by: '한지우', byType: 'wheel', cat: '도서관 이용', title: '서가에서 책 꺼내기', place: 'lib', when: now - 3 * H, dur: 60, needs: ['휠체어 이동 보조'], note: '', status: 'ended', helper: 'ex-h1', created: now - D, start: { t: now - 3 * H, ll: null, d: 22 }, end: { t: now - 2 * H, ll: null }, hours: 1, log: log(['matched', 20 * H], ['schedule', 18 * H], ['progress', 3 * H], ['ended', 2 * H]) },
  /* 센터 승인 대기 (한 건은 시작 위치가 멀어 확인 필요로 뜬다) */
  { id: 'ex-m8', by: '오세린', byType: 'blind', cat: '시험 응시 동행', title: '기말시험 고사실 이동', place: 'law', when: now - D, dur: 60, needs: ['시각 안내'], note: '', status: 'done', helper: 'ex-h2', confirmedBy: '오세린', created: now - 3 * D, start: { t: now - D, ll: null, d: 18 }, end: { t: now - D + 50 * 6e4, ll: null }, hours: 1, log: log(['matched', 2.5 * D], ['progress', D], ['ended', D - H], ['done', D - 2 * H]) },
  { id: 'ex-m9', by: '윤태호', byType: 'deaf', cat: '대필·필기', title: '세미나 필기', place: 'social', when: now - 2 * D, dur: 120, needs: ['필기 도우미'], note: '', status: 'done', helper: 'ex-h1', confirmedBy: '윤태호', created: now - 4 * D, start: { t: now - 2 * D, ll: null, d: 420 }, end: { t: now - 2 * D + 110 * 6e4, ll: null }, hours: 2, log: log(['matched', 3.5 * D], ['progress', 2 * D], ['ended', 2 * D - 2 * H], ['done', 2 * D - 3 * H]) },
  /* 승인 완료 (확인서 발급) */
  { id: 'ex-m10', by: '한지우', byType: 'wheel', cat: '수업 이동', title: '신공학관에서 경영관까지', place: 'biz', when: now - 5 * D, dur: 30, needs: ['휠체어 이동 보조'], note: '', status: 'done', helper: 'ex-h1', confirmedBy: '한지우', approved: now - 4 * D, cert: { no: 'BF-2026-0001', t: now - 4 * D }, created: now - 6 * D, start: { t: now - 5 * D, ll: null, d: 12 }, end: { t: now - 5 * D + 25 * 6e4, ll: null }, hours: .5, log: [] },
  { id: 'ex-m11', by: '오세린', byType: 'blind', cat: '자료 읽기', title: '과제 자료 읽기', place: 'lib', when: now - 7 * D, dur: 120, needs: ['대독·대필'], note: '', status: 'done', helper: 'ex-h2', confirmedBy: '오세린', approved: now - 6 * D, cert: { no: 'BF-2026-0002', t: now - 6 * D }, created: now - 8 * D, start: { t: now - 7 * D, ll: null, d: 9 }, end: { t: now - 7 * D + 115 * 6e4, ll: null }, hours: 2, log: [] },
  { id: 'ex-m12', by: '윤태호', byType: 'deaf', cat: '행사 동행', title: '학과 설명회 같이 가기', place: 'hyehwa', when: now - 9 * D, dur: 120, needs: ['청각·수어'], note: '', status: 'done', helper: 'ex-h3', confirmedBy: '윤태호', approved: now - 8 * D, cert: { no: 'BF-2026-0003', t: now - 8 * D }, created: now - 10 * D, start: { t: now - 9 * D, ll: null, d: 30 }, end: { t: now - 9 * D + 2 * H, ll: null }, hours: 2, log: [] },
  { id: 'ex-m13', by: '한지우', byType: 'wheel', cat: '식당 이용', title: '상록원 배식 도와주기', place: 'sangrok', when: now - 11 * D, dur: 60, needs: ['휠체어 이동 보조'], note: '', status: 'done', helper: 'ex-h1', confirmedBy: '한지우', approved: now - 10 * D, cert: { no: 'BF-2026-0004', t: now - 10 * D }, created: now - 12 * D, start: { t: now - 11 * D, ll: null, d: 25 }, end: { t: now - 11 * D + 55 * 6e4, ll: null }, hours: 1, log: [] },
].map(S);

const draft = (type, course, detail, name) => ({ form: `[편의지원 신청서]\n신청인: ${name}\n과목: ${course}\n신청 편의: ${type}\n필요 사유: ${detail}\n요청 기간: 이번 학기`, subject: `[장애학생 편의지원 협조 요청] ${course} · ${type}`, body: `교수님께,\n\n${course} 수업을 듣는 ${name}입니다. 장애학생지원센터를 통해 ${type}을(를) 요청드립니다.\n${detail}\n센터 담당자의 확인을 거쳐 발송되는 메일입니다. 감사합니다.\n\n${name} 드림` });
const supports = [
  { id: 'ex-s1', student: '한지우', type: '시험시간 연장', course: '자료구조', prof: '담당 교수', detail: '필기 속도가 느려 답안 작성 시간을 1.5배로 요청해요.', status: '접수', t: now - 2 * H },
  { id: 'ex-s2', student: '오세린', type: '강의자료 사전 제공', course: '사회복지개론', prof: '담당 교수', detail: '화면낭독기로 읽을 수 있는 파일을 수업 3일 전에 받고 싶어요.', status: '검토 중', t: now - 20 * H },
  { id: 'ex-s3', student: '윤태호', type: '속기·수어통역 지원', course: '경영학원론', prof: '담당 교수', detail: '실시간 문자통역이 필요해요.', status: '승인', reply: '승인됐어요. 다음 주 수업부터 속기사가 배정돼요.', t: now - 3 * D },
  { id: 'ex-s4', student: '한지우', type: '이동 지원', course: '창업과 혁신', prof: '담당 교수', detail: '엘리베이터가 없는 강의실이라 접근 가능한 강의실로 변경을 요청해요.', status: '발송 완료', reply: '담당 교수님께 협조 요청을 보냈어요.', sent: now - 4 * D, t: now - 5 * D },
].map(s => S({ ...s, draft: draft(s.type, s.course, s.detail, s.student) }));

const SETS = { helpers, meetups, matches, supports };
if(MANY && !CLEAR) {
  SETS.reports=expand({...SETS,now,at,draft});
  for (const m of matches) if(m.cert) m.cert.no='DEMO-'+m.id;
  /* 관리자 '건물 상태'·지도 배지 시연용 예시 통제. 로컬 전용(--many)이고 모두 sample·'예시'.
     ll(지점)을 넣지 않아 학생 앱 길 안내 경로 계산(buildBlocks)에는 들어가지 않는다 */
  SETS.closures = [
    ['ex-c1', 'elevator', 'main', '본관 엘리베이터 운행 중지 (정기 점검)', 2],
    ['ex-c2', 'construction', 'lib', '중앙도서관 공사·시설 점검 (출입구 경사로 보수)', 5],
    ['ex-c3', 'elevator', 'newEng', '신공학관 엘리베이터 운행 중지 (1호기 고장)', 1],
    ['ex-c4', 'barrier', 'wonheung', '원흥관 통로 폐쇄 (후문 출입구)', 3],
    ['ex-c5', 'construction', 'hyehwa', '혜화관 공사·시설 점검 (화장실 보수)', null],
  ].map(([id, kind, place, label, days]) => S({ id, kind, place, label, until: days ? now + days * D : null, t: now - 3 * H }));
}
for (const k of [...Object.keys(SETS), ...(CLEAR?['reports','closures']:[])]) {
  const cur = await (await fetch(BASE + '/api/db', {redirect:'error'})).json();
  if(!cur.persistent) throw Error('공유 저장소를 확인해 주세요.');
  const old = cur.d[k] || [], keep = old.filter(x => !x.sample);
  const add = CLEAR ? [] : SETS[k], had = old.length - keep.length;
  if (!add.length && !had) continue;
  const value = [...keep,...add];
  if(new Set(value.map(x=>x.id)).size!==value.length) throw Error(k+' 항목 ID 중복');
  const r = await fetch(BASE + '/api/db', { method: 'POST',redirect:'error',headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, value }) });
  if(!r.ok || !(await r.json()).persistent) throw Error(k+' 저장 실패');
  console.log(k, '예시 '+add.length+'건 (직접 올린 '+keep.length+'건 유지, 이전 예시 '+had+'건 교체)');
}
