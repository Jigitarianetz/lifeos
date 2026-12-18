// Расчёты: серии привычек, финансы, сон, аналитика настроения.
import { state, todayKey, addDays, daysBetween, parseKey, dateKey } from './store.js';

// ---------- Дни (настроение, события, дневник) ----------
const EMPTY_DAY = () => ({ mood: 0, energy: 0, tags: [], events: [], j: {} });
export const dayGet = k => state.days[k] || EMPTY_DAY();
export const dayEdit = k => (state.days[k] ||= EMPTY_DAY());

// ---------- Привычки ----------
export const goodList = () => state.habits.filter(h => h.type === 'good');
export const badList = () => state.habits.filter(h => h.type === 'bad');
export function isScheduled(h, k) {
  if (!h.days || !h.days.length) return true;
  return h.days.includes(parseKey(k).getDay());
}
export const goodToday = () => goodList().filter(h => isScheduled(h, todayKey()) && h.created <= todayKey());

export function goodStreak(h) {
  let cur = 0, best = 0;
  const t = todayKey();
  let k = h.created;
  for (let i = 0; i < 5000 && k <= t; i++, k = addDays(k, 1)) {
    if (!isScheduled(h, k)) continue;
    if (h.log[k]) { cur++; best = Math.max(best, cur); }
    else if (h.frozen?.[k]) { /* заморозка: серия не рвётся */ }
    else if (k !== t) cur = 0;
  }
  return { cur, best };
}
export function completion(h, days = 30) {
  const t = todayKey();
  let sched = 0, done = 0;
  for (let i = 0; i < days; i++) {
    const k = addDays(t, -i);
    if (k < h.created) break;
    if (!isScheduled(h, k)) continue;
    if (k === t && !h.log[k]) continue; // сегодня ещё не вечер
    sched++; if (h.log[k]) done++;
  }
  return sched ? done / sched : 0;
}
export function prevScheduledDone(h, k) {
  let d = addDays(k, -1);
  for (let i = 0; i < 7; i++, d = addDays(d, -1)) {
    if (d < h.created) return false;
    if (isScheduled(h, d)) return !!(h.log[d] || h.frozen?.[d]);
  }
  return false;
}

export const MILESTONES = [1, 3, 7, 14, 21, 30, 60, 90, 180, 365, 730];
export const lastSlip = h => (h.slips.length ? [...h.slips].sort().at(-1) : null);
export const cleanDays = h => Math.max(0, daysBetween(lastSlip(h) || h.created, todayKey()));
export function bestClean(h) {
  const pts = [h.created, ...[...h.slips].sort(), todayKey()];
  let best = 0;
  for (let i = 0; i < pts.length - 1; i++) best = Math.max(best, daysBetween(pts[i], pts[i + 1]));
  return best;
}
export const savedMoney = h => (+h.cost || 0) * Math.max(0, daysBetween(h.created, todayKey()) - h.slips.length);
export const nextMilestone = d => MILESTONES.find(m => m > d) || d + 365;

// ---------- Задачи и фокус ----------
export const tasksDoneOn = k => state.tasks.filter(t => t.done && t.doneAt === k).length;
export const focusOn = k => state.focusLog.filter(f => f.d === k).reduce((s, f) => s + f.min, 0);
export const pomosOn = k => state.focusLog.filter(f => f.d === k && f.full).length;
export const focusTotal = () => state.focusLog.reduce((s, f) => s + f.min, 0);
export function taskSort(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const da = a.date || '9999', db = b.date || '9999';
  if (da !== db) return da < db ? -1 : 1;
  if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
  return (a.time || '99').localeCompare(b.time || '99');
}

// ---------- Финансы ----------
export const monthTx = mk => state.tx.filter(x => x.date.startsWith(mk));
export function totals(list) {
  let inc = 0, exp = 0;
  for (const x of list) x.type === 'inc' ? (inc += +x.amount) : (exp += +x.amount);
  return { inc, exp, bal: inc - exp };
}
export const rangeTx = (a, b) => state.tx.filter(x => x.date >= a && x.date <= b);
export function byCat(list) {
  const m = {};
  for (const x of list) if (x.type === 'exp') m[x.cat] = (m[x.cat] || 0) + +x.amount;
  return m;
}
export const catById = id => state.cats.find(c => c.id === id) || state.incCats.find(c => c.id === id) || { name: 'Без категории', emoji: '📦' };
export const subMonthly = s => (s.period === 'year' ? s.amount / 12 : s.period === 'week' ? (s.amount * 52) / 12 : +s.amount);
export function advanceDate(k, period, anchorDay) {
  const d = parseKey(k);
  if (period === 'week') { d.setDate(d.getDate() + 7); return dateKey(d); }
  const y = d.getFullYear() + (period === 'year' ? 1 : 0);
  const m = d.getMonth() + (period === 'month' ? 1 : 0);
  const day = anchorDay || d.getDate();
  const dim = new Date(y, m + 1, 0).getDate();
  return dateKey(new Date(y, m, Math.min(day, dim)));
}
export const daysInMonth = mk => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// ---------- Сон ----------
export const dateOf = ts => dateKey(new Date(ts));
export const sleepHours = s => (s.wake - s.bed) / 36e5;
export const sleepOn = k => state.sleep.find(s => dateOf(s.wake) === k);

// ---------- Что влияет на настроение ----------
const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export function insights() {
  const days = Object.entries(state.days).filter(([, d]) => d.mood > 0);
  if (days.length < 4) return { enough: false, count: days.length };
  const all = avg(days.map(([, d]) => d.mood));
  const out = [];
  const factor = (label, pred) => {
    const yes = [], no = [];
    for (const [k, d] of days) (pred(k, d) ? yes : no).push(d.mood);
    if (yes.length >= 2 && no.length >= 2) out.push({ label, diff: avg(yes) - avg(no), n: yes.length, avg: avg(yes) });
  };
  const tags = new Set(days.flatMap(([, d]) => d.tags || []));
  for (const t of tags) factor(t, (k, d) => d.tags?.includes(t));
  factor('😴 Сон 7+ часов', k => { const s = sleepOn(k); return s && sleepHours(s) >= 7; });
  factor('🎯 50+ минут фокуса', k => focusOn(k) >= 50);
  factor('✅ Все привычки выполнены', k => { const hs = goodList().filter(h => isScheduled(h, k) && h.created <= k); return hs.length > 0 && hs.every(h => h.log[k]); });
  factor('💸 Траты выше обычного', k => {
    const e = totals(state.tx.filter(x => x.date === k)).exp;
    return e > 0 && e > avgDailyExp() * 1.5;
  });
  out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return { enough: true, all, list: out };
}
function avgDailyExp() {
  const t = todayKey();
  return totals(rangeTx(addDays(t, -29), t)).exp / 30;
}
