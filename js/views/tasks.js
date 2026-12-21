import { state, todayKey, addDays, uid, commit, parseKey } from '../store.js';
import { esc, openModal, closeModal, seg, fmtDate, snapshot, datePick, bindDatePick, toast } from '../ui.js';
import { grant, revoke, ATTRS, gameOn } from '../game.js';
import { advanceDate, taskSort } from '../logic.js';
import { icon } from '../icons.js';

export const PRIO = { 1: { n: 'Низкий', c: '#8b93a3', xp: 10 }, 2: { n: 'Средний', c: '#f5b041', xp: 15 }, 3: { n: 'Высокий', c: '#ff5d8f', xp: 25 } };
const REPEAT = { none: 'Не повторять', day: 'Каждый день', week: 'Каждую неделю', month: 'Каждый месяц' };
let tab = 'today';

// ---------- Умный ввод: «отчёт завтра в 15 важно» ----------
// Распознаём только однозначные слова: всё, в чём не уверены, остаётся в тексте задачи.
const WDAYS = [
  ['вс', 'воскресенье', 'воскресенья', 'воскресенью'],
  ['пн', 'понедельник', 'понедельника', 'понедельнику'],
  ['вт', 'вторник', 'вторника', 'вторнику'],
  ['ср', 'среду'],
  ['чт', 'четверг', 'четверга', 'четвергу'],
  ['пт', 'пятница', 'пятницу', 'пятницы', 'пятнице'],
  ['сб', 'суббота', 'субботу', 'субботы', 'субботе'],
];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const p2 = n => String(n).padStart(2, '0');
// Дата без года: ближайшая в будущем. Несуществующая (31.02) — null
function makeDate(d, m, y) {
  const t = todayKey();
  const mk = yy => { const k = `${yy}-${p2(m)}-${p2(d)}`, dt = parseKey(k); return dt.getMonth() === m - 1 && dt.getDate() === +d ? k : null; };
  if (m < 1 || m > 12 || d < 1) return null;
  if (y) return mk(+y < 100 ? 2000 + +y : +y);
  const now = +t.slice(0, 4), k = mk(now);
  return k && k >= t ? k : mk(now + 1);
}

export function parseTask(text, defDate = todayKey()) {
  const raw = text.trim().replace(/\s+/g, ' ');
  let s = ' ' + raw + ' ';
  const t = todayKey();
  let date, time = null, priority = 2;
  // вырезаем кусок, только если get вернул значение
  const take = (re, get) => {
    const m = s.match(re);
    if (!m) return undefined;
    const pre = s.slice(0, m.index).trim(), post = s.slice(m.index + m[0].length).trim();
    const v = get(m, pre, post);
    if (v === undefined || v === null) return undefined;
    s = (pre + ' ' + post).trim();
    s = ' ' + s + ' ';
    return v;
  };
  const hm = (h, m = 0) => (+h < 24 && +m < 60 ? `${p2(h)}:${p2(m)}` : null);

  if (take(/\s(важно|срочно|!+)(?=\s)/i, () => true)) priority = 3;

  time = take(/\s(?:(?:в|к|до|на)\s)?(\d{1,2}):(\d{2})(?=\s)/i, m => hm(m[1], m[2]))
    ?? take(/\sв\s(\d{1,2})\.(\d{2})(?=\s)/i, m => hm(m[1], m[2])) ?? null;

  const P = '(?:(?:на|к|ко|до)\\s)?';
  const units = /^(кг|г|гр|л|мл|м|км|см|мм|сом|руб|р|тыс|млн|%|₽|\$)(\s|$)/i;
  const tries = [
    () => take(new RegExp(`\\s${P}послезавтра(?=\\s)`, 'i'), () => addDays(t, 2)),
    () => take(new RegExp(`\\s${P}завтра(?=\\s)`, 'i'), () => addDays(t, 1)),
    () => take(new RegExp(`\\s${P}сегодня(?=\\s)`, 'i'), () => t),
    () => take(/\s(без даты|когда-нибудь)(?=\s)/i, () => 'none'),
    () => take(/\sчерез\s(\d{1,3})\s(день|дня|дней)(?=\s)/i, m => addDays(t, +m[1])),
    () => take(/\sчерез\s(?:(\d{1,2})\s)?(неделю|недели|недель)(?=\s)/i, m => addDays(t, 7 * +(m[1] || 1))),
    () => take(new RegExp(`\\s${P}(\\d{1,2})\\s(${MONTHS.join('|')})(?:\\s(20\\d\\d)(?:\\s?г(?:ода|\\.)?)?)?(?=\\s)`, 'i'), m => makeDate(+m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[3])),
    () => take(new RegExp(`\\s${P}(\\d{1,2})\\.(\\d{2})(?:\\.(20\\d\\d|\\d{2}))?(?=\\s)`, 'i'), (m, pre, post) => (units.test(post) ? null : makeDate(+m[1], +m[2], m[3]))),
    ...WDAYS.map((w, i) => () => take(new RegExp(`\\s((?:в|во|на|к|ко|до)\\s)?(${w.join('|')}${i === 3 ? '|среды|среде|среда' : ''})(?=\\s)`, 'i'), (m, pre, post) => {
      if (/(^|\s)кажд[а-яё]+$/i.test(pre)) return null; // «каждую пятницу» — это повтор, а не дата
      if (/^сред[ыеа]$/i.test(m[2]) && !m[1] && post) return null; // «среда разработки»
      return addDays(t, ((i - parseKey(t).getDay() + 7) % 7) || 7);
    })),
  ];
  for (const f of tries) { date = f(); if (date) break; }
  if (date === 'none') date = null;

  // «в 15», «в 7 утра», «в 5 вечера». Просто «в 2 магазинах» временем не считаем
  if (!time) time = take(/\sв\s(\d{1,2})(?:\s?(ч|час|часа|часов))?(?:\s(утра|дня|вечера|ночи))?(?=\s)/i, (m, pre, post) => {
    let h = +m[1];
    const part = (m[3] || '').toLowerCase();
    if (!m[2] && !part && post) {
      const next = post.split(' ')[0];
      const link = /^(с|со|по|у|на|и|к|ко|для|о|об|про|в|во|за|из|от|до|без|под|через)$/i.test(next);
      if (!link && (pre || /(ах|ях|е|ом|раз|раза)$/i.test(next))) return null;
    }
    if (part && h > 12) return hm(h);
    if (part === 'вечера' && h < 12) h += 12;
    if (part === 'дня' && h < 7) h += 12;
    if (part === 'ночи' && h === 12) h = 0;
    return hm(h);
  }) ?? null;
  // «врач 10.30» — время с точкой только в начале или в конце
  if (!time) time = take(/\s(\d{1,2})\.(\d{2})(?=\s)/, (m, pre, post) => ((pre && post) || units.test(post) || /(^|\s)(за|по|версия|v)$/i.test(pre) ? null : hm(m[1], m[2]))) ?? null;

  const title = s.trim();
  // распознали всё как дату и названия не осталось — оставляем текст как есть
  if (!title) return { title: raw ? raw[0].toUpperCase() + raw.slice(1) : '', date: defDate, time: null, priority: 2 };
  return { title: title[0].toUpperCase() + title.slice(1), date: date === undefined ? defDate : date, time, priority };
}

export function addTask(text, defDate) {
  const p = parseTask(text, defDate);
  if (!p.title) return null;
  const x = { id: uid(), title: p.title, date: p.date, time: p.time, priority: p.priority, attr: 'disc', done: false, created: todayKey(), focusMin: 0, repeat: 'none' };
  askNotif(p.time);
  state.tasks.push(x);
  return x;
}

export function taskRow(x) {
  const t = todayKey();
  const overdue = !x.done && x.date && x.date < t;
  const p = PRIO[x.priority] || PRIO[2];
  const when = x.date ? `<span class="${overdue ? 'bad' : ''}">${overdue ? 'просрочено · ' : ''}${fmtDate(x.date)}</span>` : 'без даты';
  return `<div class="swipe" data-swipe-r="taskToggle" data-swipe-l="${x.done ? 'taskDelete' : 'taskTomorrow'}" data-id="${x.id}" data-r-label="${x.done ? 'Вернуть' : 'Готово'}" data-l-label="${x.done ? 'Удалить' : 'На завтра'}">
  <div class="item task ${x.done ? 'done' : ''}">
    <button class="check p${x.priority || 2} ${x.done ? 'on' : ''}" data-act="taskToggle" data-id="${x.id}" aria-label="${x.done ? 'Вернуть в работу' : 'Готово'}">${icon('check')}</button>
    <div class="grow clickable" data-act="taskEdit" data-id="${x.id}">
      <div class="ttl">${esc(x.title)}</div>
      <div class="meta">${when}${x.time ? ' · ' + x.time : ''}${x.repeat && x.repeat !== 'none' ? ' · ' + icon('repeat') : ''}${x.focusMin ? ` · ${x.focusMin} мин фокуса` : ''}${x.note ? ' · заметка' : ''}</div>
    </div>
    ${x.done ? '' : `<button class="icon-btn play-mini" title="Фокус на задаче" data-act="taskFocus" data-id="${x.id}" aria-label="Фокус на задаче">${icon('play')}</button>`}
  </div></div>`;
}

export function render() {
  const t = todayKey();
  const all = state.tasks;
  const lists = {
    today: all.filter(x => !x.done && x.date && x.date <= t),
    soon: all.filter(x => !x.done && x.date && x.date > t),
    nodate: all.filter(x => !x.done && !x.date),
    done: all.filter(x => x.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 60),
  };
  const list = tab === 'done' ? lists.done : lists[tab].sort(taskSort);
  const overdue = lists.today.filter(x => x.date < t).length;
  const empty = { today: 'На сегодня всё чисто ✨', soon: 'Нет запланированных задач', nodate: 'Здесь задачи без срока — идеи и «когда-нибудь»', done: 'Пока ничего не выполнено' };
  // в «Скоро» группируем по датам
  let body;
  if (tab === 'soon' && list.length) {
    const g = {};
    for (const x of list) (g[x.date] ||= []).push(x);
    body = Object.entries(g).map(([k, arr]) => `<div class="group-h">${fmtDate(k)} <span class="muted">· ${parseKey(k).toLocaleDateString('ru-RU', { weekday: 'long' })}</span></div><div class="card list">${arr.map(taskRow).join('')}</div>`).join('');
  } else body = `<div class="card list">${list.length ? list.map(taskRow).join('') : `<div class="empty">${empty[tab]}</div>`}</div>`;
  return `
  ${seg([['today', `Сегодня${lists.today.length ? ' ' + lists.today.length : ''}`], ['soon', `Скоро${lists.soon.length ? ' ' + lists.soon.length : ''}`], ['nodate', 'Без даты'], ['done', 'Готово']], tab, 'taskTab')}
  ${tab !== 'done' ? `<form class="quick" data-form="quickTask"><input name="title" placeholder="${tab === 'nodate' ? 'Идея или задача без срока…' : tab === 'soon' ? 'Например: «врач в пятницу в 10»' : 'Например: «отчёт в 15 важно»'}" autocomplete="off" enterkeyhint="done"><button class="btn primary" aria-label="Добавить">${icon('plus')}</button></form>` : ''}
  ${overdue && tab === 'today' ? `<button class="btn block soft" data-act="taskOverdueToday">${icon('calendar')} Просрочено: ${overdue}. Перенести всё на сегодня</button>` : ''}
  ${body}
  ${list.length && tab !== 'done' ? '<div class="hint">Свайп вправо — готово · влево — на завтра</div>' : ''}
  ${tab === 'done' && list.length ? '<div class="hint">Свайп влево — удалить</div>' : ''}
  <button class="btn block ghost" data-act="taskNew">${icon('edit')} Подробная задача</button>`;
}

// Задача со временем — спрашиваем разрешение на напоминания в самый подходящий момент
function askNotif(time) {
  if (time && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

export function taskModal(x, preset = {}) {
  const isNew = !x;
  x ||= { title: '', date: tab === 'nodate' ? '' : tab === 'soon' ? addDays(todayKey(), 1) : todayKey(), priority: 2, attr: 'disc', note: '', repeat: 'none', time: '', ...preset };
  openModal({
    title: isNew ? 'Новая задача' : 'Задача',
    body: `
      <div class="field"><input name="title" value="${esc(x.title)}" required autofocus class="title-input" placeholder="Что сделать?"></div>
      <div class="field"><label class="lbl">Когда</label>${datePick('date', x.date)}</div>
      <div class="field"><label class="lbl">Важность</label><div class="seg type-seg">${Object.entries(PRIO).map(([k, p]) => `<label><input type="radio" name="priority" value="${k}" ${+k === +x.priority ? 'checked' : ''}><span><i class="pdot" style="background:${p.c}"></i>${p.n}</span></label>`).join('')}</div></div>
      <details class="more-f" ${x.time || x.note || (x.repeat && x.repeat !== 'none') ? 'open' : ''}><summary>Время, повтор, заметка</summary>
        <div class="grid2">
          <div class="field"><label class="lbl">Время</label><input type="time" name="time" value="${x.time || ''}"></div>
          <div class="field"><label class="lbl">Повтор</label><select name="repeat">${Object.entries(REPEAT).map(([k, n]) => `<option value="${k}" ${k === (x.repeat || 'none') ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label class="lbl">Заметка</label><textarea name="note" rows="2" placeholder="Детали, ссылки">${esc(x.note || '')}</textarea></div>
        ${gameOn() ? `<div class="field"><label class="lbl">Сфера</label><select name="attr">${Object.entries(ATTRS).map(([k, a]) => `<option value="${k}" ${k === x.attr ? 'selected' : ''}>${a.e} ${a.n}</option>`).join('')}</select></div>` : `<input type="hidden" name="attr" value="${x.attr || 'disc'}">`}
      </details>
      ${isNew ? '' : `<div class="row gap"><button type="button" class="btn soft grow" data-act="taskToggle" data-id="${x.id}" data-close>${icon('check')} ${x.done ? 'Вернуть в работу' : 'Выполнено'}</button><button type="button" class="btn danger" data-act="taskDelete" data-id="${x.id}">${icon('trash')}</button></div>`}`,
    onOpen: bindDatePick,
    onSubmit: d => {
      if (!d.title.trim()) { toast('Напиши, что сделать'); return false; }
      askNotif(d.time);
      const data = { title: d.title.trim(), date: d.date || null, time: d.time || null, priority: +d.priority || 2, attr: d.attr, note: d.note, repeat: d.repeat };
      if (isNew) state.tasks.push({ id: uid(), done: false, created: todayKey(), focusMin: 0, ...data });
      else {
        // дату или повтор поменяли вручную — отсчёт повторов начинается заново
        if (data.date !== x.date || data.repeat !== x.repeat) { delete x.due; delete x.anchor; }
        Object.assign(x, data);
      }
    },
  });
}

// Следующий повтор считаем от запланированного дня, а не от дня выполнения:
// понедельничная задача остаётся понедельничной, даже если сделана во вторник.
function nextRepeat(x) {
  const t = todayKey(), plan = x.due || x.date || t;
  if (x.repeat === 'day') return { date: addDays(plan > t ? plan : t, 1) };
  const anchor = x.repeat === 'month' ? x.anchor || +plan.slice(8) : undefined;
  let date = plan;
  do date = x.repeat === 'week' ? addDays(date, 7) : advanceDate(date, 'month', anchor); while (date <= t);
  return { date, anchor };
}
// Перенос на другой день: у повторяющейся задачи запоминаем исходный день
function moveTo(x, k) {
  if (x.repeat && x.repeat !== 'none' && x.date && !x.due) x.due = x.date;
  x.date = k;
}

function setDone(x, done) {
  const xp = (PRIO[x.priority] || PRIO[2]).xp;
  if (done === x.done) return;
  x.done = done;
  if (done) {
    x.doneAt = todayKey();
    grant('task:' + x.id, xp, 'Задача: ' + x.title, x.attr || 'disc');
    if (x.repeat && x.repeat !== 'none' && !x.childId) {
      const { date, anchor } = nextRepeat(x);
      const child = { ...x, id: uid(), done: false, doneAt: null, childId: null, date, anchor, focusMin: 0 };
      delete child.spawned; delete child.due; delete child.reminded;
      x.childId = child.id;
      state.tasks.push(child);
    }
  } else {
    x.doneAt = null;
    revoke('task:' + x.id, true);
    // убираем следующий повтор, если его ещё не трогали
    const child = x.childId && state.tasks.find(c => c.id === x.childId);
    if (child && !child.done && !child.focusMin) state.tasks = state.tasks.filter(c => c.id !== child.id);
    x.childId = null;
  }
}

export const actions = {
  taskTab: ({ v }) => { tab = v; },
  quickTask: (d, f) => {
    const def = tab === 'nodate' ? null : tab === 'soon' ? addDays(todayKey(), 1) : todayKey();
    const x = addTask(d.title || '', def);
    if (!x) return false;
    if (x.date !== def || x.time) toast(`Добавлено: ${x.date ? fmtDate(x.date) : 'без даты'}${x.time ? ' в ' + x.time : ''}`);
  },
  taskNew: () => { taskModal(null); return false; },
  taskEdit: ({ id }) => { taskModal(state.tasks.find(x => x.id === id)); return false; },
  taskToggle: ({ id }) => {
    const x = state.tasks.find(t => t.id === id);
    if (!x) return;
    setDone(x, !x.done);
  },
  taskTomorrow: ({ id }) => {
    const x = state.tasks.find(t => t.id === id);
    if (!x) return;
    const u = snapshot();
    moveTo(x, addDays(todayKey(), 1));
    u(`«${x.title}» — на завтра`);
  },
  taskOverdueToday: () => {
    const t = todayKey();
    const u = snapshot();
    let n = 0;
    for (const x of state.tasks) if (!x.done && x.date && x.date < t) { moveTo(x, t); n++; }
    u(`Перенесено на сегодня: ${n}`);
  },
  taskDelete: ({ id }) => {
    const x = state.tasks.find(t => t.id === id);
    if (!x) return false;
    closeModal();
    const u = snapshot();
    state.tasks = state.tasks.filter(t => t.id !== id);
    u(`Задача «${x.title}» удалена`);
  },
  taskFocus: ({ id }) => {
    state.pomoRun.taskId = id;
    commit();
    location.hash = '#focus';
    return false;
  },
};
