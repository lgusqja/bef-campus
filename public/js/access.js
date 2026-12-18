/* 확인된 실제 접근성 정보. 지어낸 값은 넣지 않는다.
   출처 A: 동대신문 [체험르포] "동악의 문턱은 아직도 높았다" (2025.04.14, 기자가 휠체어로 서울캠퍼스를 돌아본 기록)
           https://www.donggukmedia.com/news/articleView.html?idxno=83730
   출처 B: 동대신문 [보도] "로터스관 신축공사로 정문 폐쇄" (2026.01.31) https://www.donggukmedia.com/news/articleView.html?idxno=84871
   2025년 4월 기준이라 그 뒤 개선됐을 수 있다. 화면에는 항상 출처와 시점을 함께 보여 준다. */
export const SRC_A = { name: '동대신문 휠체어 체험 르포', date: '2025.04', url: 'https://www.donggukmedia.com/news/articleView.html?idxno=83730' };
export const SRC_B = { name: '동대신문 보도', date: '2026.01', url: 'https://www.donggukmedia.com/news/articleView.html?idxno=84871' };
/* sev: 3 휠체어로 층 이동 불가, 2 우회·도움 필요, 1 불편 */
export const ACCESS = [
  { place: 'science', sev: 3, cat: '엘리베이터 없음', text: '과학관에는 엘리베이터가 설치돼 있지 않다.' },
  { place: 'myungjin', sev: 3, cat: '엘리베이터 없음', text: '명진관에는 엘리베이터가 없다. 정문은 계단 네 칸뿐이고 경사로는 후문에 있다.', advice: '휠체어는 후문 경사로로 들어간다' },
  { place: 'student', sev: 3, cat: '엘리베이터 없음', text: '학생회관에는 엘리베이터가 설치돼 있지 않다.' },
  { place: 'jungboQ', sev: 3, cat: '엘리베이터 없음', text: '정보문화관Q에는 엘리베이터가 설치돼 있지 않다.' },
  { place: 'culture', sev: 3, cat: '엘리베이터 없음', text: '학술문화관(기사 표기)에는 엘리베이터가 설치돼 있지 않다.' },
  { place: 'hakseul', sev: 3, cat: '엘리베이터 없음', text: '학술문화관(기사 표기)에는 엘리베이터가 설치돼 있지 않다.' },
  { place: 'lib', sev: 2, cat: '급경사·좁은 엘리베이터', text: '계단을 피해 만해광장을 지나는 길은 경사가 급해 휠체어 혼자 오르기 어렵다. 출입구 바깥 엘리베이터는 내부 폭이 약 120cm라 휠체어를 돌릴 수 없다.', advice: '동행 도우미와 함께 이동하기를 권한다' },
  { place: 'sangrok', sev: 2, cat: '급경사', text: '상록원으로 가는 언덕길과 건물 바깥 경사로가 가팔라 혼자 오르기 어렵다. 식당 안에는 엘리베이터가 없다.', advice: '동행 도우미와 함께 이동하기를 권한다' },
  { place: 'hyehwa', sev: 2, cat: '계단 구간', text: '법학관에서 혜화관으로 가는 길목에 계단이 있어 휠체어는 건물 바깥 오른편의 긴 경사로로 돌아가야 한다.', advice: '건물 오른편 긴 경사로 이용' },
  { place: 'social', sev: 1, cat: '경사로 단차', text: '사회과학관 3층 주 출입구 경사로는 보도와 경사로 시작점 사이에 단차가 있어 바퀴가 걸린다.' },
];
/* 장애학생지원센터 설명(같은 기사): 장애학생이 주로 쓰는, 시설이 비교적 잘 갖춰진 건물 */
export const WELL = ['newEng', 'social', 'biz', 'hyehwa', 'law'];
/* 보도된 통제 사례. 예정된 기간이 끝났고 현재 상태는 확인하지 못해 경로 계산에는 넣지 않는다 */
export const PAST_CLOSURES = [
  { label: '로터스관 신축공사로 정문 폐쇄', period: '2026년 1월~4월(예정)', text: '동대입구역 에스컬레이터, 중문 통행 경사로, 사회과학관 측면 계단, 혜화관 측면 계단(박물관 옆) 출입 불가. 대체 경로는 동대입구역 6번 출구에서 장충단공원을 지나 경영관 계단·엘리베이터 이용.', src: SRC_B },
];
export const accessFor = id => ACCESS.filter(a => a.place === id);
