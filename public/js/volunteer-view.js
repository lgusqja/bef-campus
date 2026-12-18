import { $, esc } from './core.js';
import { dayText, kst, opportunities } from './volunteers.js';

const time = (v) => (v.timed ? `${v.start}:00~${v.end}:00` : '시간 확인 필요');
const dates = (v) => dayText(v.from) + (v.single ? '' : ' ~ ' + dayText(v.to));

function card(v) {
  return `<article class="mc volCard">
    <div class="top"><span class="cat">${esc(v.category || '봉사활동')}</span>
      ${v.fits ? '<span class="volFit">시간표 맞춤</span>' : ''}
      <span class="note">${dayText(v.deadline)} 마감</span></div>
    <h3>${esc(v.title)}</h3>
    <p>${dates(v)} · ${time(v)}</p>
    <p class="meta">${esc(v.org)} · ${esc(v.place || '장소는 원문 확인')}</p>
    <a href="${esc(v.url)}" class="btn alt sm" target="_blank" rel="noopener noreferrer"
     aria-label="${esc(v.title)} 1365에서 확인 (새 창)">1365에서 확인 ↗</a>
  </article>`;
}

export function volunteerView(getClasses) {
  const buttons = [...$('volFilters').querySelectorAll('button')];
  const status = $('volStatus'),
    list = $('volList'),
    search = $('volQuery'),
    more = $('volMore');
  let feed,
    pending,
    count = 10,
    rows = [];
  function filters() {
    return Object.fromEntries(buttons.map((b) => [b.dataset.filter, b.getAttribute('aria-pressed') === 'true']));
  }
  function render() {
    const f = filters(),
      classes = getClasses();
    $('volSchedule').hidden = !(f.free && !classes.length);
    $('volReset').hidden = !search.value && !Object.values(f).some(Boolean);
    if (!feed) return;
    rows = opportunities(feed.items, classes, { ...f, query: search.value });
    count = 10;
    const checked = new Date(feed.updated).toLocaleTimeString('ko-KR', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
    });
    status.textContent = rows.length
      ? `${rows.length.toLocaleString('ko-KR')}건 · ${checked} 조회${feed.partial ? ' (일부 공고)' : ''}`
      : f.free && !classes.length
        ? '시간표를 등록하면 맞는 일정을 찾을 수 있어요.'
        : '일치하는 봉사활동이 없어요. 검색어나 조건을 바꿔 보세요.';
    list.innerHTML = rows.slice(0, count).map(card).join('');
    more.hidden = count >= rows.length;
  }
  function reset(criteria = {}) {
    search.value = '';
    for (const b of buttons) b.setAttribute('aria-pressed', !!criteria[b.dataset.filter]);
  }
  async function show(criteria) {
    if (criteria) reset(criteria);
    if (!feed || Date.now() - feed.updated >= 15 * 60000 || feed.today !== kst().today) {
      status.textContent = '서울 지역 1365 공고를 불러오고 있어요…';
      feed = null;
      more.hidden = true;
      $('volRetry').hidden = true;
      list.replaceChildren();
      try {
        pending ||= fetch('/api/volunteers')
          .then(async (r) => {
            const data = await r.json();
            if (!r.ok || !Array.isArray(data.items)) throw Error(data.error || '1365 연결 실패');
            return data;
          })
          .finally(() => {
            pending = null;
          });
        feed = await pending;
      } catch {
        status.textContent = '1365 공고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
        $('volRetry').hidden = false;
        return status.textContent;
      }
    }
    render();
    if (!rows.length) return status.textContent;
    const v = rows[0];
    const spokenDate = dates(v)
      .replace(/\((.)\)/g, ' $1요일')
      .replace(' ~ ', '부터 ');
    const spokenTime = v.timed ? v.start + '시부터 ' + v.end + '시까지' : '시간은 원문에서 확인해 주세요';
    return `서울에서 조건에 맞는 봉사 공고 ${rows.length}건을 찾았어요. 첫 번째는 ${v.title}. ${spokenDate}, ${spokenTime}. 신청 가능 여부는 1365에서 확인해 주세요.`;
  }
  for (const b of buttons)
    b.onclick = () => {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      render();
    };
  more.onclick = () => {
    list.insertAdjacentHTML(
      'beforeend',
      rows
        .slice(count, count + 10)
        .map(card)
        .join(''),
    );
    list.children[count]?.querySelector('a').focus({ preventScroll: true });
    count += 10;
    more.hidden = count >= rows.length;
  };
  search.oninput = render;
  $('volReset').onclick = () => {
    reset();
    render();
    search.focus();
  };
  $('volRetry').onclick = () => show();
  const spoken = () => feed ? rows.map(v => `${v.title}. ${dates(v)}. ${time(v)}. ${v.place || v.org}. 1365에서 신청 가능 여부를 확인해 주세요.`) : [];
  return { show, render, spoken };
}
