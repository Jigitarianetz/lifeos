// Напоминания: единый список для сайта и Android. Задачи со временем, привычки и платежи.
import { state, todayKey, addDays, dateKey, timeHM, save } from './store.js';
import { notify, toast, money } from './ui.js';
import { chime } from './audio.js';
import * as L from './logic.js';

const HABIT_DAYS = 14, FAR_DAYS = 60, MAX = 120;
export const SUB_TIME = '10:00';
export const subTime = () => (state.settings.subRemind === false ? null : state.settings.subTime || SUB_TIME);

// Ближайшие напоминания по порядку. id уникален для каждого срабатывания.
export function upcoming(habitDays = HABIT_DAYS) {
  const t = todayKey(), lim = addDays(t, FAR_DAYS), out = [];
  for (const x of state.tasks) {
    if (!x.done && x.time && x.date && x.date >= t && x.date <= lim) out.push({ id: 't:' + x.id, date: x.date, time: x.time, title: 'Пора: ' + x.title, text: x.time });
  }
  for (const h of state.habits) {
    if (!h.remind) continue;
    for (let i = 0; i < habitDays; i++) {
      const k = addDays(t, i);
      if (h.log[k] || h.slips?.includes(k) || (h.type === 'good' && !L.isScheduled(h, k))) continue;
      out.push(h.type === 'good'
        ? { id: `h:${h.id}:${k}`, date: k, time: h.remind, title: `${h.emoji || '✨'} ${h.name}`, text: 'Время привычки' }
        : { id: `h:${h.id}:${k}`, date: k, time: h.remind, title: `Держишься без «${h.name}»?`, text: 'Отметь день, чтобы серия продолжилась' });
    }
  }
  const st = subTime();
  if (st) for (const s of state.subs) {
    const lead = s.period === 'week' ? 1 : 3;
    for (const n of [lead, 0]) {
      const k = addDays(s.next, -n);
      if (k < t || k > lim) continue;
      out.push({ id: `s:${s.id}:${k}`, date: k, time: st, title: n === 0 ? `Сегодня оплата: ${s.name}` : n === 1 ? `Завтра оплата: ${s.name}` : `Через ${n} дня оплата: ${s.name}`, text: money(s.amount) });
    }
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, MAX);
}

// Сайт: раз в секунду проверяем, не наступило ли время. Смотрим весь промежуток с прошлой проверки:
// у фоновой вкладки браузер придерживает таймеры, и нужную минуту можно проскочить.
const minute = d => `${dateKey(d)} ${timeHM(d)}`;
let last = minute(new Date());
export function remindTick() {
  if (window.LifeOSNative) return; // в Android-приложении напоминает система
  const now = new Date(), cur = minute(now);
  const from = [last, minute(new Date(now - 36e5))].sort().at(-1); // не старше часа
  last = cur;
  const t = todayKey();
  if (state.reminded.date !== t) state.reminded = { date: t, keys: [] };
  const due = upcoming(1).filter(r => { const at = `${r.date} ${r.time}`; return at >= from && at <= cur && !state.reminded.keys.includes(r.id + r.time); });
  if (!due.length) return;
  for (const r of due) {
    state.reminded.keys.push(r.id + r.time);
    notify(`${r.title} — ${r.text}`);
    toast(r.title, 'warn');
  }
  chime();
  save();
}

