// Кнопка ＋: быстрое добавление чего угодно с любого экрана.
import { todayKey, timeHM, uid } from './store.js';
import { esc, openModal, toast, MOODS, ENERGY, fmtDate } from './ui.js';
import { icon } from './icons.js';
import { award } from './game.js';
import * as L from './logic.js';
import { parseTask, addTask, PRIO } from './views/tasks.js';
import { txModal } from './views/finance.js';
import { sleepModal } from './views/sleep.js';
import { actions as habitActions } from './views/habits.js';
import { actions as sleepActions } from './views/sleep.js';
import { actions as journalActions } from './views/journal.js';

const TILES = [
  ['qTx', 'wallet', 'Трата', 'g2'],
  ['qEvent', 'mic', 'Событие', 'g4'],
  ['qMood', 'smile', 'Настроение', 'g3'],
  ['qHabit', 'habits', 'Привычка', 'g5'],
  ['qSleep', 'moon', 'Сон', 'g6'],
  ['qAlarm', 'alarm', 'Будильник', 'g1'],
];

function preview(text) {
  const p = parseTask(text);
  if (!p.title) return '';
  const chip = (ic, t, c) => `<span class="pchip" style="--c:${c}">${icon(ic)}${esc(t)}</span>`;
  return chip('calendar', p.date ? fmtDate(p.date) : 'Без даты', 'var(--acc)')
    + (p.time ? chip('alarm', p.time, 'var(--gold)') : '')
    + (p.priority === 3 ? chip('flame', 'Важно', PRIO[3].c) : '');
}

export function openQuick() {
  const form = openModal({
    title: 'Добавить',
    cls: 'quick-sheet',
    hideSubmit: true,
    body: `
      <div class="smart"><input name="q" placeholder="Задача: «отчёт завтра в 15 важно»" autocomplete="off" enterkeyhint="done" autofocus><button type="submit" aria-label="Добавить задачу">${icon('arrowUp')}</button></div>
      <div class="parsed"></div>
      <div class="qa-grid">${TILES.map(([a, ic, n, g], i) => `<button type="button" class="qa" data-act="${a}" style="animation-delay:${0.04 + i * 0.03}s"><span class="qi ${g}">${icon(ic)}</span>${n}</button>`).join('')}</div>`,
    onOpen: f => {
      const out = f.querySelector('.parsed');
      f.q.addEventListener('input', () => { out.innerHTML = preview(f.q.value); });
    },
    onSubmit: d => {
      const x = addTask(d.q || '');
      if (!x) { toast('Напиши задачу или выбери, что добавить'); return false; }
      toast(`Задача: ${x.date ? fmtDate(x.date) : 'без даты'}${x.time ? ', ' + x.time : ''}`);
    },
  });
  return form;
}

function eventModal() {
  const k = todayKey();
  openModal({
    title: 'Событие дня',
    body: `<div class="field"><div class="row"><textarea id="q-ev" name="text" rows="3" placeholder="Что произошло? Можно надиктовать" autofocus></textarea><button type="button" class="icon-btn mic" data-act="dictate" data-target="#q-ev" aria-label="Надиктовать">${icon('mic')}</button></div></div>
      <div class="meta">Потом в «Дневнике» будет видно, что и как на тебя влияло.</div>`,
    submitText: 'Записать',
    onSubmit: f => {
      const text = (f.text || '').trim();
      if (!text) return false;
      const d = L.dayEdit(k), first = !d.events.length;
      d.events.push({ id: uid(), t: timeHM(), text });
      if (first) award(5, 'Событие записано', 'soul');
    },
  });
}

function moodModal() {
  const k = todayKey(), d = L.dayGet(k);
  const row = (name, arr, cur) => `<div class="mood-row">${arr.map((m, i) => `<label class="mood"><input type="radio" name="${name}" value="${i + 1}" ${cur === i + 1 ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div>`;
  openModal({
    title: 'Как ты сейчас?',
    body: `<div class="field"><label class="lbl">Настроение</label>${row('mood', MOODS, d.mood)}</div>
      <div class="field"><label class="lbl">Энергия</label>${row('energy', ENERGY, d.energy)}</div>`,
    onSubmit: f => {
      const de = L.dayEdit(k);
      if (f.mood) { if (!de.mood && !de.moodAwarded) { de.moodAwarded = true; award(5, 'Настроение отмечено', 'soul'); } de.mood = +f.mood; }
      if (f.energy) { if (!de.energy && !de.energyAwarded) { de.energyAwarded = true; award(5, 'Энергия отмечена', 'soul'); } de.energy = +f.energy; }
    },
  });
}

export const actions = {
  quickOpen: () => { openQuick(); return false; },
  qTx: () => { txModal(null); return false; },
  qEvent: () => { eventModal(); return false; },
  qMood: () => { moodModal(); return false; },
  qHabit: () => { habitActions.habitNew(); return false; },
  qSleep: () => { sleepModal(null); return false; },
  qAlarm: () => { sleepActions.alarmNew(); return false; },
  dictate: journalActions.dictate,
};
