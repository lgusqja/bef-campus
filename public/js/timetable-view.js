import { $, AI, esc, PLACE_NAME, placeOptions, toImg, parseJSON, toast } from './core.js';
import {
  accountClasses,
  campusClock,
  compare,
  issue,
  measureGrid,
  minutes,
  ocrPrompt,
  textPrompt,
  readClasses,
  upcoming,
  week,
} from './timetable.js';

function describe(c) {
  return `${c.d} ${c.t}–${c.e} · ${c.c} · ${c.room || '강의실 미정'}`;
}

function grid(rows) {
  const days = week.slice(0, Math.max(5, ...rows.map((c) => week.indexOf(c.d) + 1)));
  const start = Math.min(9, ...rows.map((c) => Math.floor(minutes(c.t) / 60)));
  const end = Math.max(12, ...rows.map((c) => Math.ceil(minutes(c.e) / 60)));
  const courses = [...new Set(rows.map((c) => c.c))];
  const today = campusClock().day;
  let markup =
    '<div class="ttScroll"><div class="ttGrid" style="--days:' +
    days.length +
    ';--hours:' +
    (end - start) +
    '">';
  markup +=
    '<div class="ttHours">' +
    Array.from({ length: end - start }, (_, i) => `<span>${i + start}</span>`).join('') +
    '</div>';
  for (const [i, d] of [...days].entries()) {
    markup += `<div><b class="ttDay${today === i ? ' today' : ''}">${d}</b><div class="ttColumn">`;
    rows.forEach((c, j) => {
      if (c.d !== d) return;
      const top = minutes(c.t) - start * 60,
        duration = minutes(c.e) - minutes(c.t);
      const room = c.p ? c.room.slice(PLACE_NAME[c.p].length).trim() : c.room?.match(/\bK\d+$/)?.[0] || '건물 확인';
      markup += `<button data-edit="${j}" class="ttBlock tone${courses.indexOf(c.c) % 5}" style="--from:${top};--length:${duration}" aria-label="${esc(describe(c))} 수정" title="${esc(describe(c))}">
        <b>${esc(c.c)}</b><span>${esc(room || PLACE_NAME[c.p])}</span><small>${esc(c.t)}</small></button>`;
    });
    markup += '</div></div>';
  }
  return markup + '</div></div>';
}

export async function detectText(text) {
  let result;
  try {
    result = parseJSON(await AI.ask(textPrompt, text));
  } catch {
    throw Error('수업을 읽지 못했어요. AI 연결을 확인하고 다시 시도해 주세요.');
  }
  const rows = readClasses(result, PLACE_NAME);
  if (!rows.length) throw Error('과목명과 요일, 시작·종료 시간을 입력해 주세요.');
  return rows;
}

async function detect(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('20MB 이하의 이미지를 선택해 주세요.');
  const image = new Image();
  const url = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  } catch {
    throw Error('사진을 열 수 없어요. PNG 또는 JPG로 다시 시도해 주세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
  const blob =
    file.size < 2800000 && /^image\/(png|jpeg|webp)$/.test(file.type)
      ? file
      : await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob || blob.size > 3000000) throw Error('시간표 부분만 잘라서 다시 선택해 주세요.');
  let result;
  try {
    const input = await toImg(blob);
    result = parseJSON(await AI.ask(ocrPrompt, '이 사진의 주간 수업을 추출해 주세요.', input));
  } catch {
    throw Error('시간표를 읽지 못했어요. AI 연결을 확인하고 잠시 후 다시 시도해 주세요.');
  }
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const rows = readClasses(result, PLACE_NAME, measureGrid(pixels, result.firstHour));
  if (!rows.length) throw Error('수업을 찾지 못했어요. 요일과 시간이 모두 보이는 사진을 선택해 주세요.');
  return rows;
}

export function timetableView(get, save, route, hasSaved) {
  let draft = null,
    list = false,
    expanded = false,
    editing = -1,
    request = 0;
  const rows = () => draft ?? get();
  const retained = () => draft && $('ttPolicy').value === 'add' ? get() : [];
  const combined = () => [...retained(), ...rows()].sort(compare);
  const form = $('ttForm'),
    fields = form.elements,
    dlg = $('ttDialog');
  fields.d.innerHTML = [...week].map((d) => `<option value="${d}">${d}요일</option>`).join('');
  function renderNext() {
    const c = upcoming(get());
    $('ttNext').hidden = !!draft || !c;
    $('ttNext').innerHTML = !c
      ? ''
      : `<div><small>다음 수업 · ${esc(c.when)}</small><h2>${esc(c.c)}</h2><p>${esc(c.room || '강의실 미정')}</p></div><button class="btn" id="ttGo">${c.p ? '길 안내' : '건물 선택'}</button>`;
    if (c)
      $('ttGo').onclick = () => (c.p ? route(c) : edit(get().findIndex((x) => x.d === c.d && x.t === c.t)));
  }
  function render() {
    renderNext();
    const all = rows(),
      review = !!draft,
      merged = combined(),
      bad = merged.some((c) => issue(c, merged));
    const needsList = bad || all.some((c) => minutes(c.e) - minutes(c.t) < 40);
    const showList = review || list || needsList;
    $('ttReview').hidden = !review;
    $('ttDefault').hidden = review || !hasSaved();
    const showAI = !review && (!all.length || expanded);
    $('ttAI').hidden = !showAI;
    $('ttToggle').hidden = review || !all.length;
    $('ttToggle').setAttribute('aria-expanded', String(showAI));
    $('ttToggle').textContent = showAI ? '입력 닫기' : 'AI로 추가';
    $('ttHint').hidden = review || !all.length;
    $('ttCount').textContent = `수업 ${all.length}개 확인`;
    $('ttPolicyLabel').hidden = !get().length;
    $('ttCommit').textContent = !get().length ? '시간표 저장' : retained().length ? '수업 추가' : '시간표 교체';
    $('ttCommit').disabled = bad || !all.length;
    $('ttMode').hidden = review || !all.length || needsList;
    $('ttMode').textContent = list ? '주간표 보기' : '목록 보기';
    $('ttList').innerHTML = !all.length
      ? (review ? '<p class="ttEmpty">수업을 추가하거나 취소해 주세요.</p>' : '')
      : showList
        ? all
            .map((c, i) => {
              const warning = issue(c, merged) || (!c.p ? '건물 확인' : '');
              return `<button class="ttRow" data-edit="${i}"><span>${esc(c.d || '?')}<small>${esc(c.t || '?')}–${esc(c.e || '?')}</small></span>
          <span>${esc(c.c || '과목명 미정')}<small>${esc(c.room || '장소 미정')}</small></span>
          ${warning ? `<strong>${esc(warning)}</strong>` : ''}<span aria-hidden="true">›</span></button>`;
            })
            .join('')
        : grid(all);
  }
  function edit(i = -1) {
    editing = i;
    const c = rows()[i] || { d: week[campusClock().day], c: '', p: '', room: '', t: '09:00', e: '10:00' };
    $('ttTitle').textContent = i < 0 ? '수업 추가' : '수업 수정';
    $('ttSubmit').textContent = draft ? '반영' : '저장';
    $('ttDelete').hidden = i < 0;
    $('ttRoute').hidden = !!draft || !c.p || i < 0;
    $('ttError').textContent = '';
    fields.p.innerHTML = '<option value="">건물 미지정</option>' + placeOptions(c.p);
    for (const k of ['c', 'd', 't', 'e']) fields[k].value = c[k];
    fields.room.value =
      c.p && c.room.startsWith(PLACE_NAME[c.p]) ? c.room.slice(PLACE_NAME[c.p].length).trim() : c.room;
    dlg.showModal();
  }
  function update(all) {
    all.sort(compare);
    if (draft) draft = all;
    else if (!save(all)) {
      $('ttError').textContent = '저장 공간을 확인해 주세요.';
      return;
    }
    dlg.close();
    render();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const c = Object.fromEntries(new FormData(form));
    c.c = c.c.trim();
    c.room = [PLACE_NAME[c.p], c.room.trim()].filter(Boolean).join(' ');
    const rest = rows().filter((_, i) => i !== editing);
    const err = issue(c, [...retained(), ...rest]);
    if (err) {
      $('ttError').textContent = err + ' 항목을 수정해 주세요.';
      return;
    }
    update([...rest, c]);
  };
  form.oninput = () => {
    $('ttRoute').hidden = true;
  };
  fields.p.onchange = () => {
    if (!fields.p.value) return;
    const value = fields.room.value.trim();
    const code = value.match(/(?:^|\s)([A-Z]?\d{3,}[A-Z]?(?:호실|호)?)$/i);
    if (code && !rows()[editing]?.p) fields.room.value = code[1];
  };
  $('ttDelete').onclick = () => {
    if (confirm('이 수업을 삭제할까요?')) update(rows().filter((_, i) => i !== editing));
  };
  $('ttRoute').onclick = () => {
    dlg.close();
    route(rows()[editing]);
  };
  $('ttAdd').onclick = () => edit();
  $('ttDefault').onclick = () => {
    draft = accountClasses();
    $('ttPolicy').value = 'replace';
    $('ttProgress').textContent = '';
    render();
    $('ttCount').focus();
  };
  $('ttList').onclick = (e) => {
    const b = e.target.closest('[data-edit]');
    if (b) edit(+b.dataset.edit);
  };
  $('ttMode').onclick = () => {
    list = !list;
    render();
  };
  $('ttPolicy').onchange = render;
  $('ttToggle').onclick = () => {
    expanded = !expanded;
    $('ttProgress').textContent = '';
    render();
    if (expanded) $('ttText').focus();
  };
  $('ttPick').onclick = () => $('ttFile').click();
  function busy(on) {
    $('ttDefault').disabled = $('ttPick').disabled = $('ttAdd').disabled = $('ttParse').disabled = $('ttToggle').disabled = on;
    $('ttText').readOnly = on;
    $('ttList').inert = on;
    $('ttNext').inert = on;
    $('ttProgress').textContent = on ? '요일별 수업과 강의실을 읽고 있어요…' : '';
    $('ttProgress').classList.toggle('busy', on);
  }
  $('ttFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    recognize(file);
  };
  $('ttAI').onsubmit = (e) => {
    e.preventDefault();
    const text = $('ttText').value.trim();
    if (text) recognize(null, text);
    else $('ttText').focus();
  };
  async function recognize(file, text) {
    if (AI.mode() === 'demo') {
      $('ttProgress').textContent = 'AI 연결을 확인하거나 수업을 직접 추가해 주세요.';
      return;
    }
    const id = ++request;
    busy(true);
    try {
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('인식이 지연되고 있어요. 잠시 후 다시 시도해 주세요.')), 45000);
      });
      const result = await Promise.race([file ? detect(file) : detectText(text), timeout]).finally(() => clearTimeout(timer));
      if (id !== request) return;
      dlg.close();
      draft = result;
      $('ttPolicy').value = file ? 'replace' : 'add';
      busy(false);
      render();
      if ($('v-timetable').classList.contains('on')) $('ttCount').focus();
    } catch (err) {
      if (id === request) {
        busy(false);
        $('ttProgress').textContent = err.message;
      }
    }
  }
  function reset() {
    request++;
    draft = null;
    expanded = false;
    $('ttText').value = '';
    list = false;
    busy(false);
    dlg.close();
    render();
  }
  $('ttDiscard').onclick = () => {
    draft = null;
    expanded = true;
    render();
    $('ttText').focus();
  };
  $('ttCommit').onclick = () => {
    const merged = combined();
    if (!draft?.length || merged.some((c) => issue(c, merged))) return;
    if (get().length && !retained().length && !confirm('기존 시간표를 새 시간표로 교체할까요?')) return;
    if (!save(merged)) {
      $('ttProgress').textContent = '저장 공간을 확인해 주세요.';
      return;
    }
    reset();
    toast('시간표를 저장했어요');
  };
  return { render, renderNext, reset };
}
