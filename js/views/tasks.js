import { state, todayKey, addDays, uid, commit, parseKey } from '../store.js';
import { esc, openModal, closeModal, seg, fmtDate, snapshot, datePick, bindDatePick, toast } from '../ui.js';
import { grant, revoke, ATTRS, gameOn } from '../game.js';
import { advanceDate, taskSort } from '../logic.js';
import { icon } from '../icons.js';

export const PRIO = { 1: { n: 'Низкий', c: '#8b93a3', xp: 10 }, 2: { n: 'Средний', c: '#f5b041', xp: 15 }, 3: { n: 'Высокий', c: '#ff5d8f', xp: 25 } };
const REPEAT = { none: 'Не повторять', day: 'Каждый день', week: 'Каждую неделю', month: 'Каждый месяц' };
let tab = 'today';

// ---------- Умный ввод: «отчёт завтра в 15 важно» ----------
const WDAYS = [['вс', 'воскрес'], ['пн', 'понедельн'], ['вт', 'вторн'], ['ср', 'сред'], ['чт', 'четверг'], ['пт', 'пятниц'], ['сб', 'суббот']];
export function parseTask(text, defDate = todayKey()) {
  let s = ' ' + text.trim() + ' ';
  const t = todayKey();
  let date, time = null, priority = 2;
  const cut = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  if (cut(/\s(важно|срочно|!+)(?=\s)/i)) priority = 3;
  if (cut(/\s(послезавтра)(?=\s)/i)) date = addDays(t, 2);
  else if (cut(/\s(завтра)(?=\s)/i)) date = addDays(t, 1);
  else if (cut(/\s(сегодня)(?=\s)/i)) date = t;
  else if (cut(/\s(без даты|когда-нибудь)(?=\s)/i)) date = null;
  else {
    let m = cut(/\sчерез\s(\d{1,3})\s(дн[а-я]*|день)(?=\s)/i);
    if (m) date = addDays(t, +m[1]);
    else if ((m = cut(/\sчерез неделю(?=\s)/i))) date = addDays(t, 7);
    else {
      for (let i = 0; i < 7 && date === undefined; i++) {
        const re = new RegExp(`\\s(во?\\s)?(${WDAYS[i][0]}|${WDAYS[i][1]}[а-я]*)(?=\\s)`, 'i');
        if (cut(re)) { let d = (i - parseKey(t).getDay() + 7) % 7; if (d === 0) d = 7; date = addDays(t, d); }
      }
    }
  }
  const tm = cut(/\s(?:в\s)?(\d{1,2})[:.](\d{2})(?=\s)/i) || cut(/\sв\s(\d{1,2})(?:\s?ч(?:ас[а-я]*)?)?(?=\s)/i);
  if (tm && +tm[1] < 24) time = `${String(tm[1]).padStart(2, '0')}:${tm[2] || '00'}`;
  const title = s.replace(/\s+/g, ' ').trim();
  return { title: title ? title[0].toUpperCase() + title.slice(1) : '', date: date === undefined ? defDate : date, time, priority };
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
      else Object.assign(x, data);
    },
  });
}

function setDone(x, done) {
  const xp = (PRIO[x.priority] || PRIO[2]).xp;
  if (done === x.done) return;
  x.done = done;
  if (done) {
    x.doneAt = todayKey();
    grant('task:' + x.id, xp, 'Задача: ' + x.title, x.attr || 'disc');
    if (x.repeat && x.repeat !== 'none' && !x.childId) {
      const base = x.date && x.date > todayKey() ? x.date : todayKey();
      const next = x.repeat === 'day' ? addDays(base, 1) : x.repeat === 'week' ? addDays(base, 7) : advanceDate(base, 'month');
      const child = { ...x, id: uid(), done: false, doneAt: null, childId: null, date: next, focusMin: 0 };
      delete child.spawned;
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
    f.reset();
    if (x.date !== def) toast(`Добавлено: ${x.date ? fmtDate(x.date) : 'без даты'}${x.time ? ' в ' + x.time : ''}`);
    setTimeout(() => document.querySelector('form[data-form=quickTask] input')?.focus(), 30);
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
    x.date = addDays(todayKey(), 1);
    u(`«${x.title}» — на завтра`);
  },
  taskOverdueToday: () => {
    const t = todayKey();
    const u = snapshot();
    let n = 0;
    for (const x of state.tasks) if (!x.done && x.date && x.date < t) { x.date = t; n++; }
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
