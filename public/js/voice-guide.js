import { parseTrip } from './indoor.js';
import { classCommand } from './timetable.js';

export const compact = q => q.replace(/[\s,.!?]/g, '').replace(/^베프야/, '');
export function routeRequest(q, places) {
  const s = compact(q);
  if (/동행|제보|신고|도우미|같이|신청|사람|공고|도움요청|데려다줄/.test(s)) return null;
  const trip = parseTrip(s, places);
  if (classCommand(q) === 'route') return { classroom:true, from:trip?.from?.id || (trip?.to.from ? trip.to.id : null) };
  if (/시간표|수업추가|수업등록|강의추가|수업입력|학사일정|채용|봉사|편의지원|카메라|프로필|내활동/.test(s)) return null;
  if (/^(여기|지금|내위치|현재위치|출발지)/.test(s) && !trip) return null;
  const nav = /길안내|길찾|가는길|길좀|경로|데려|인도해|어떻게가|가고싶|갈래|가려|찾아가|가자|까지|안내해|내비|네비|로가|로이동|에가|로갈/.test(s);
  if (!nav && (!trip || /행사|상태|수업|공사|엘리베이터|화장실|고장|시설|공지/.test(s) || !/^(?:.{1,12})(?:이야|갈래|가줘|가요)?$/.test(s))) return null;
  if (!trip || (trip.to.from && !trip.from)) return nav ? {missing:true,from:trip?.to.id} : null;
  return { to:trip.to.id, from:trip.from?.id, floor:trip.to.floor, trip };
}

export function usableFix(ll, accuracy, at, now = Date.now()) {
  return !!ll && accuracy > 0 && accuracy <= 30 && at > 0 && at <= now && now - at < 20000;
}

export function routeWarning(r) {
  if (!r || r.fail) return '연결된 보행로를 찾지 못했어요. 다른 출발지나 동행을 요청해 주세요.';
  if (r.through) return '통제 구간을 피할 경로가 없어 길 안내를 보류했어요. 동행을 요청할 수 있어요.';
  if (r.partial) return '건물 입구까지 연결된 길이 확인되지 않아 안내를 시작하지 않았어요. 동행을 요청할 수 있어요.';
  return '';
}

export function readStep(route, i, describe) {
  const step = route.steps[i];
  if (!step || step.k === 'end') return `마지막 구간은 ${route.dest.name} 근처예요. 실제 도착 여부와 입구를 확인해 주세요.`;
  return describe(step, route, i);
}

export function classText(c) {
  const time = t => t.replace(/(\d+):(\d+)/, (_, h, m) => +h + '시' + (+m ? ' ' + +m + '분' : ''));
  return `${time(c.when || c.d + '요일 ' + c.t)}부터 ${time(c.e)}까지 ${c.c}, ${c.room || '강의실 미정'}.`;
}

export const voiceHelp = '목적지를 말하면 길을 안내해요. 정문에서 중앙도서관까지, 다음 강의실 안내, 내 위치, 남은 거리, 다시, 그만을 말해 보세요. 시간표, 학사일정, 행사, 도움 요청, 편의지원, 제보, 채용, 봉사, 내 활동도 읽어 드려요.';
