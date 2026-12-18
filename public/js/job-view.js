import { $, esc } from './core.js';
import { filterJobs } from './jobs.js';

const pay = (j) =>
  j.salary ? [j.unit, j.salary + (/^[\d,]+$/.test(j.salary) ? '원' : '')].join(' ') : '급여 미기재';
const place = (j) => j.address.split(/\s+/).slice(0, 2).join(' ') || '주소 미기재';

function card(j) {
  const fields = [
    ['사업장 주소', j.address],
    ['모집 기간', j.from + ' ~ ' + j.to],
    ['경력', j.career],
    ['학력', j.education],
    ...j.env,
    ['담당 기관', j.agency],
  ];
  return `<article class="mc jobCard">
    <div class="top"><span class="cat">${esc(j.type || '고용형태 미기재')}</span>
      ${j.env.length ? '<span class="jobEnv">작업환경 제공</span>' : ''}
      <span class="note">${esc(j.to.slice(5).replace('-', '.'))} 마감</span></div>
    <h3>${esc(j.title)}</h3>
    <p>${esc(j.company)} · ${esc(place(j))}</p>
    <p><b>${esc(pay(j))}</b> · ${esc(j.entry === '무관' ? '입사 구분 무관' : j.entry || '입사 구분 미기재')}</p>
    <details><summary>상세 조건 및 문의처<span class="sr"> · ${esc(j.company)} ${esc(j.title)}</span></summary>
      <dl>${fields.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value || '미기재')}</dd>`).join('')}</dl>
      ${!j.env.length ? '<p class="note">작업환경 정보가 없어요. 담당 기관에 확인해 주세요.</p>' : ''}
      ${j.phone ? `<a class="btn sm" href="tel:${esc(j.phone)}">공단 문의 ${esc(j.phone)}</a>` : ''}
    </details></article>`;
}

export function jobView() {
  const search = $('jobQuery'),
    region = $('jobRegion'),
    type = $('jobType'),
    beginner = $('jobBeginner'),
    env = $('jobEnv');
  const list = $('jobList'),
    status = $('jobStatus'),
    more = $('jobMore'),
    retry = $('jobRetry');
  let data,
    pending,
    rows = [],
    shown = 0;
  function page() {
    list.insertAdjacentHTML(
      'beforeend',
      rows
        .slice(shown, shown + 10)
        .map(card)
        .join(''),
    );
    if (shown) list.children[shown]?.querySelector('summary').focus({ preventScroll: true });
    shown += 10;
    more.hidden = shown >= rows.length;
  }
  function render() {
    if (!data) return;
    rows = filterJobs(data.items, {
      region: region.value,
      type: type.value,
      beginner: beginner.checked,
      env: env.checked,
      query: search.value,
    });
    const checked = new Date(data.updated).toLocaleTimeString('ko-KR', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
    });
    status.textContent = rows.length
      ? `${rows.length}건 · 마감일순 · ${checked} 조회${data.partial ? ' (일부 공고)' : ''}`
      : '조건에 맞는 공고가 없어요. 검색어나 조건을 바꿔 보세요.';
    list.replaceChildren();
    shown = 0;
    page();
  }
  function reset(f = {}) {
    search.value = '';
    region.value = f.region || '';
    type.value = f.type || '';
    beginner.checked = !!f.beginner;
    env.checked = !!f.env;
  }
  async function show(criteria) {
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10).replaceAll('-', '');
    if (!data || data.today !== today || Date.now() - data.updated >= 900000) {
      data = null;
      retry.hidden = more.hidden = true;
      list.replaceChildren();
      status.textContent = '공단 채용정보를 불러오고 있어요…';
      try {
        pending ||= fetch('/api/jobs')
          .then(async (r) => {
            if (!r.ok) throw Error('jobs');
            return r.json();
          })
          .finally(() => {
            pending = null;
          });
        data = await pending;
      } catch {
        status.textContent = '채용정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
        retry.hidden = false;
        return status.textContent;
      }
      const selected = region.value;
      const regions = [...new Set(data.items.map((x) => x.region).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, 'ko'),
      );
      if (!regions.includes('서울특별시')) regions.push('서울특별시');
      region.replaceChildren(new Option('전국', ''), ...regions.map((r) => new Option(r, r)));
      region.value = regions.includes(selected) ? selected : '';
    }
    if (criteria) reset(criteria);
    render();
    if (!rows.length) return status.textContent;
    const j = rows[0];
    return `채용 공고 ${rows.length}건을 찾았어요. 첫 번째는 ${place(j)}, ${j.company}의 ${j.title}. ${pay(j)}. ${Number(j.to.slice(5, 7))}월 ${Number(j.to.slice(8))}일 마감이에요.`;
  }
  search.oninput = render;
  for (const input of [region, type, beginner, env]) input.onchange = render;
  $('jobReset').onclick = () => {
    reset();
    render();
  };
  more.onclick = page;
  retry.onclick = () => show();
  const spoken = () => data ? rows.map(j => `${place(j)}, ${j.company}. ${j.title}. ${pay(j)}. ${Number(j.to.slice(5,7))}월 ${Number(j.to.slice(8))}일 마감. ${j.agency || ''}`) : [];
  return { show, spoken };
}
