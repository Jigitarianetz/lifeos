import { state, todayKey, addDays, uid, commit } from '../store.js';
import { esc, openModal, closeModal, confirmBox, seg, fmtDate } from '../ui.js';
import { award, ATTRS } from '../game.js';
import { advanceDate, taskSort } from '../logic.js';

export const PRIO = { 1: { n: 'Низкий', c: '#8b93a3', xp: 10 }, 2: { n: 'Средний', c: '#f5b041', xp: 15 }, 3: { n: 'Высокий', c: '#ff5d6c', xp: 25 } };
const REPEAT = { none: 'Не повторять', day: 'Каждый день', week: 'Каждую неделю', month: 'Каждый месяц' };
let tab = 'today';

export function taskRow(x) {
  const t = todayKey();
  const overdue = !x.done && x.date && x.date < t;
  const p = PRIO[x.priority] || PRIO[2];
  return `<div class="item task ${x.done ? 'done' : ''}">
    <button class="check ${x.done ? 'on' : ''}" data-act="taskToggle" data-id="${x.id}" aria-label="Готово">${x.done ? '✓' : ''}</button>
    <div class="grow clickable" data-act="taskEdit" data-id="${x.id}">
      <div class="ttl">${esc(x.title)}</div>
      <div class="meta"><span class="dot" style="background:${p.c}"></span>${x.date ? `<span class="${overdue ? 'bad' : ''}">${fmtDate(x.date)}</span>` : 'без даты'}${x.repeat && x.repeat !== 'none' ? ' · 🔁' : ''}${x.attr ? ' · ' + ATTRS[x.attr].e : ''}${x.focusMin ? ` · ⏱ ${x.focusMin} мин` : ''}</div>
    </div>
    ${x.done ? '' : `<button class="icon-btn" title="Фокус на задаче" data-act="taskFocus" data-id="${x.id}">▶</button>`}
  </div>`;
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
  const empty = { today: 'На сегодня задач нет. Добавь первую 👇', soon: 'Нет запланированных задач', nodate: 'Здесь задачи без срока — идеи и «когда-нибудь»', done: 'Пока ничего не выполнено' };
  return `
  ${seg([['today', `Сегодня ${lists.today.length || ''}`], ['soon', 'Скоро'], ['nodate', 'Без даты'], ['done', 'Готово']], tab, 'taskTab')}
  <form class="quick" data-form="quickTask"><input name="title" placeholder="Новая задача${tab === 'nodate' ? ' (без даты)' : tab === 'soon' ? ' (на завтра)' : ' на сегодня'}…" autocomplete="off"><button class="btn primary">+</button></form>
  <div class="card">${list.length ? list.map(taskRow).join('') : `<div class="empty">${empty[tab]}</div>`}</div>
  <button class="btn block ghost" data-act="taskNew">＋ Подробная задача</button>`;
}

function taskModal(x) {
  const isNew = !x;
  x ||= { title: '', date: tab === 'nodate' ? '' : todayKey(), priority: 2, attr: 'disc', note: '', repeat: 'none' };
  openModal({
    title: isNew ? 'Новая задача' : 'Задача',
    body: `
      <div class="field"><label class="lbl">Что сделать</label><input name="title" value="${esc(x.title)}" required autofocus></div>
      <div class="grid2">
        <div class="field"><label class="lbl">Дата</label><input type="date" name="date" value="${x.date || ''}"></div>
        <div class="field"><label class="lbl">Приоритет</label><select name="priority">${Object.entries(PRIO).map(([k, p]) => `<option value="${k}" ${+k === +x.priority ? 'selected' : ''}>${p.n} (+${p.xp} XP)</option>`).join('')}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label class="lbl">Сфера (куда пойдёт опыт)</label><select name="attr">${Object.entries(ATTRS).map(([k, a]) => `<option value="${k}" ${k === x.attr ? 'selected' : ''}>${a.e} ${a.n}</option>`).join('')}</select></div>
        <div class="field"><label class="lbl">Повтор</label><select name="repeat">${Object.entries(REPEAT).map(([k, n]) => `<option value="${k}" ${k === (x.repeat || 'none') ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label class="lbl">Заметка</label><textarea name="note" rows="3">${esc(x.note || '')}</textarea></div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="taskDelete" data-id="${x.id}">Удалить задачу</button>`}`,
    onSubmit: d => {
      if (!d.title.trim()) return false;
      const data = { title: d.title.trim(), date: d.date || null, priority: +d.priority, attr: d.attr, note: d.note, repeat: d.repeat };
      if (isNew) state.tasks.push({ id: uid(), done: false, created: todayKey(), focusMin: 0, ...data });
      else Object.assign(x, data);
    },
  });
}

export const actions = {
  taskTab: ({ v }) => { tab = v; },
  quickTask: (d, f) => {
    const title = (d.title || '').trim();
    if (!title) return false;
    const date = tab === 'nodate' ? null : tab === 'soon' ? addDays(todayKey(), 1) : todayKey();
    state.tasks.push({ id: uid(), title, date, priority: 2, attr: 'disc', done: false, created: todayKey(), focusMin: 0, repeat: 'none' });
    f.reset();
  },
  taskNew: () => { taskModal(null); return false; },
  taskEdit: ({ id }) => { taskModal(state.tasks.find(x => x.id === id)); return false; },
  taskToggle: ({ id }) => {
    const x = state.tasks.find(t => t.id === id);
    if (!x) return;
    const xp = (PRIO[x.priority] || PRIO[2]).xp;
    x.done = !x.done;
    if (x.done) {
      x.doneAt = todayKey();
      award(xp, 'Задача: ' + x.title, x.attr || 'disc');
      if (x.repeat && x.repeat !== 'none' && !x.spawned) {
        x.spawned = true;
        const base = x.date && x.date > todayKey() ? x.date : todayKey();
        const next = x.repeat === 'day' ? addDays(base, 1) : x.repeat === 'week' ? addDays(base, 7) : advanceDate(base, 'month');
        state.tasks.push({ ...x, id: uid(), done: false, doneAt: null, spawned: false, date: next, focusMin: 0 });
      }
    } else {
      x.doneAt = null;
      award(-xp, 'Отмена задачи', x.attr || 'disc');
    }
  },
  taskDelete: async ({ id }) => {
    closeModal();
    if (!(await confirmBox('Удалить задачу?', 'Удалить'))) return false;
    state.tasks = state.tasks.filter(x => x.id !== id);
  },
  taskFocus: ({ id }) => {
    state.pomoRun.taskId = id;
    commit();
    location.hash = '#focus';
    return false;
  },
};
