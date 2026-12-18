/* 시연용 시드 데이터. 실제 학생 정보가 아니며, 이름은 모두 가상이다. */
const H = 3600e3, D = 24 * H, now = Date.now();
const at = (dayOff, hm) => { const d = new Date(now + dayOff * D); const [h, m] = hm.split(':'); d.setHours(+h, +m, 0, 0); return d.getTime() };

/* 기본은 빈 상태로 시작한다. 아래 SAMPLE은 로그인 화면의 "둘러보기"를 눌렀을 때만 들어가고 화면에 '예시'로 표시된다 */
export const SEED_VERSION = 6;
export const SEED = { helpers: [], matches: [], supports: [], reports: [], sos: [], closures: [], posts: [], timetable: [], meetups: [] };
export const SAMPLE = {
  helpers: [
    { id: 'h1', name: '김하늘', dept: '사회복지학과 3학년', skills: ['휠체어 이동 보조', '필기 도우미'], manner: 4.9, hours: 42, done: 18, rate: .95, verified: true, near: 'newEng' },
    { id: 'h2', name: '이도윤', dept: '컴퓨터공학과 2학년', skills: ['시각 안내', '대독·대필'], manner: 4.7, hours: 21, done: 9, rate: .9, verified: true, near: 'wonheung' },
    { id: 'h3', name: '박서연', dept: '특수교육 복수전공 4학년', skills: ['수어 가능', '필기 도우미', '시각 안내'], manner: 5.0, hours: 66, done: 27, rate: 1, verified: true, near: 'lib' },
    { id: 'h4', name: '최민준', dept: '체육교육과 2학년', skills: ['휠체어 이동 보조', '응급처치 교육 이수'], manner: 4.6, hours: 12, done: 5, rate: .83, verified: true, near: 'field' },
    { id: 'h5', name: '정유나', dept: '경영학과 1학년', skills: ['필기 도우미'], manner: 4.4, hours: 3, done: 1, rate: 1, verified: false, near: 'biz' },
  ],
  matches: [
    { id: 'm1', by: '한지우', byType: 'wheel', cat: '수업 이동', title: '자료구조 수업 이동 (신공학관 → 정보문화관Q)', place: 'newEng', to: 'jungboQ', when: at(0, '13:00'), dur: 30, needs: ['휠체어 이동 보조'], note: '정보문화관 Q 엘리베이터까지만 함께 가 주시면 돼요.', status: 'open', created: now - 2 * H, log: [] },
    { id: 'm2', by: '한지우', byType: 'wheel', cat: '공모전', title: '교내 창업 공모전 팀원 구해요', place: 'wonheung', when: at(3, '18:00'), dur: 120, needs: ['필기 도우미'], note: '아이디어 회의 때 같이 정리해 줄 팀원을 찾아요.', status: 'open', created: now - 5 * H, log: [] },
    { id: 'm3', by: '오세린', byType: 'blind', cat: '도서관 이용', title: '중앙도서관 자료 찾기 동행', place: 'lib', when: at(1, '10:00'), dur: 60, needs: ['시각 안내', '대독·대필'], note: '서가에서 책 위치를 찾고 목차를 읽어 주실 분.', status: 'schedule', helper: 'h2', created: now - 26 * H, log: [{ t: now - 25 * H, s: 'matched' }, { t: now - 20 * H, s: 'schedule' }] },
    { id: 'm4', by: '윤태호', byType: 'deaf', cat: '축제', title: '가을 축제 공연 같이 봐요', place: 'field', when: at(-2, '19:00'), dur: 120, needs: ['청각·수어'], note: '공연 멘트를 수어나 글로 전해 주실 분.', status: 'done', helper: 'h3', created: now - 5 * D, hours: 2, log: [{ t: now - 5 * D, s: 'matched' }, { t: now - 3 * D, s: 'progress' }, { t: now - 2 * D, s: 'done' }] },
    { id: 'm5', by: '한지우', byType: 'wheel', cat: '식사', title: '상록원 점심 같이 먹어요', place: 'sangrok', when: at(-6, '12:00'), dur: 60, needs: ['휠체어 이동 보조'], note: '배식대 트레이 옮기는 것만 도와주세요.', status: 'done', helper: 'h1', created: now - 8 * D, hours: 1, cert: { no: 'BF-2026-0007', t: now - 5 * D }, log: [{ t: now - 7 * D, s: 'matched' }, { t: now - 6 * D, s: 'done' }] },
    { id: 'm6', by: '오세린', byType: 'blind', cat: '봉사활동', title: '점자 동화책 만들기 봉사 같이 가요', place: 'student', when: at(5, '14:00'), dur: 180, needs: ['시각 안내'], note: '학생회관 3층 동아리방에서 열리는 봉사예요.', status: 'open', created: now - 30 * 6e4, log: [] },
  ],
  supports: [
    { id: 's1', student: '한지우', type: '시험시간 연장', course: '데이터베이스 (정보문화관 Q407)', prof: '김교수', detail: '중간고사 답안 작성 시간 1.5배 연장 요청', status: '승인', t: now - 4 * D, draft: null },
    { id: 's2', student: '오세린', type: '강의자료 사전 제공', course: '사회복지개론', prof: '이교수', detail: '화면낭독기로 읽을 수 있는 PDF를 수업 3일 전 제공 요청', status: '검토 중', t: now - 20 * H, draft: null },
  ],
  /* 제보는 비워 둔다: 지어낸 고장·공사를 넣지 않는다. 확인된 상시 장벽은 access.js(보도 출처)에 있다 */
  reports: [],
  sos: [],
  closures: [],
  posts: [
    { id: 'p1', kind: '지원 프로그램', title: '2학기 기말고사 시험 편의 신청 안내', body: '시험시간 연장, 별도 고사실, 대독·대필, 확대 시험지가 필요한 학생은 시험 2주 전까지 지원페이지에서 신청하세요. AI 챗봇이 신청서 초안을 만들어 드려요.', t: now - 3 * H, tags: ['장애학생', '시험'] },
    { id: 'p2', kind: '동행 모집', title: '점자 동화책 만들기 봉사 같이 가요', body: '학생회관 3층, 봉사시간 3시간 인정. 매칭 탭에서 신청할 수 있어요.', t: now - 30 * 6e4, tags: ['봉사시간', '비교과'] },
    { id: 'p3', kind: '대외활동', title: '배리어프리 해커톤 참가자 모집', body: '장애·비장애 학생 혼성 팀을 환영해요. 접근성 정보는 주최 측 확인 후 표시돼요.', t: now - D, tags: ['공모전', '시연용 예시'] },
    { id: 'p4', kind: '인식 개선', title: '장애 인식 개선 교육: 함께 걷는 캠퍼스', body: '동행 도우미로 활동하려면 1시간 온라인 교육을 먼저 들어요. 수료 시 매칭 신뢰 배지가 붙어요.', t: now - 2 * D, tags: ['도우미 교육'] },
  ],
  /* 함께하기 예시 모임 (가상). 동아리·학생회 실명은 쓰지 않는다 */
  /* 학교 행사 예시 (가상). 실제 축제·공연 일정은 주최자나 센터가 직접 등록한다 */
  meetups: [
    { id: 'u1', kind: '공연', title: '학생회관 소극장 정기 공연 (예시)', place: 'student', floor: '2층', host: '예시 공연 동아리', when: at(3, '18:30'), prep: ['앞자리 배정', '자막 화면'], note: '연극 정기 공연이에요.', members: [], t: now - 3 * H },
    { id: 'u2', kind: '축제', title: '대운동장 가을 축제 무대 (예시)', place: 'field', floor: '야외', host: '예시 축제 기획단', when: at(5, '17:00'), prep: ['휠체어석', '수어통역', '앞자리 배정'], note: '무대 앞에 휠체어석을 따로 마련해요.', members: [], t: now - 6 * H },
    { id: 'u3', kind: '특강', title: '혜화관 진로 특강 (예시)', place: 'hyehwa', floor: '1층', host: '예시 학과 학생회', when: at(2, '15:00'), prep: ['자료 미리 제공', '문자통역(속기)'], note: '특강 슬라이드를 하루 전에 보내 드려요.', members: [], t: now - D },
  ],
  timetable: [
    { d: '', t: '09:00', e: '10:15', c: '사회복지개론', p: 'manhae', room: '만해관 304호' },
    { d: '', t: '10:30', e: '11:45', c: '자료구조', p: 'newEng', room: '신공학관 3173호' },
    { d: '', t: '13:30', e: '14:45', c: '데이터베이스', p: 'jungboQ', room: '정보문화관 Q407호' },
    { d: '', t: '15:00', e: '16:15', c: '창업과 혁신', p: 'wonheung', room: '원흥관 E201호' },
  ],
};
