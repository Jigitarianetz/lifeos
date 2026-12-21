import { state, todayKey, addDays, parseKey, daysBetween } from '../store.js';
import { esc, money, bars, MOODS, fmtDate, bar } from '../ui.js';
import { grant } from '../game.js';
import * as L from '../logic.js';
import { icon } from '../icons.js';

let off = 0;

export function weekStart(offset = 0) {
  const t = todayKey();
  const wd = (parseKey(t).getDay() + 6) % 7; // 0 = понедельник
  return addDays(t, -wd - 7 * offset);
}
const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

function weekStats(a) {
  const b = addDays(a, 6), t = todayKey();
  const inR = k => k >= a && k <= b;
  const days = []; for (let i = 0; i < 7; i++) days.push(addDays(a, i));
  const tasks = state.tasks.filter(x => x.done && x.doneAt && inR(x.doneAt)).length;
  const focus = state.focusLog.filter(f => inR(f.d)).reduce((s, f) => s + f.min, 0);
  let sched = 0, done = 0;
  for (const h of L.goodList()) for (const k of days) {
    if (k > t || k < h.created || !L.isScheduled(h, k)) continue;
    if (k === t && !h.log[k]) continue;
    sched++; if (h.log[k]) done++;
  }
  const slips = L.badList().reduce((s, h) => s + h.slips.filter(inR).length, 0);
  const tx = L.rangeTx(a, b);
  const { exp, inc } = L.totals(tx);
  const moods = days.map(k => L.dayGet(k)).filter(d => d.mood);
  const sleeps = state.sleep.filter(s => inR(L.dateOf(s.wake)));
  const xp = state.game.log.filter(x => inR(x.d) && x.xp > 0).reduce((s, x) => s + x.xp, 0);
  return {
    a, b, days, tasks, focus, habitPct: sched ? done / sched : null, slips, exp, inc, cats: L.byCat(tx),
    mood: avg(moods.map(d => d.mood)), energy: avg(moods.map(d => d.energy).filter(Boolean)),
    sleep: avg(sleeps.map(L.sleepHours)), xp,
    journal: days.filter(k => { const j = L.dayGet(k).j || {}; return j.good || j.learn || j.grat; }).length,
  };
}

const delta = (cur, prev, better = 'up', fmt = v => Math.round(v)) => {
  if (!prev && !cur) return '';
  const d = cur - prev;
  if (!d) return '<span class="muted small">= как прошлая</span>';
  const good = better === 'up' ? d > 0 : d < 0;
  return `<span class="small ${good ? 'ok' : 'bad'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))}</span>`;
};

export function render() {
  const s = weekStats(weekStart(off)), p = weekStats(weekStart(off + 1));
  const w = state.weekly[s.a] || {};
  const range = `${parseKey(s.a).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} — ${parseKey(s.b).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}`;
  const top = Object.entries(s.cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const moodBars = s.days.map(k => { const m = L.dayGet(k).mood; return { label: k, short: parseKey(k).toLocaleDateString('ru-RU', { weekday: 'short' }), value: m, color: ['', '#ff5d6c', '#f5b041', '#8b93a3', '#4fd1c5', '#3ecf8e'][m] }; });
  const events = s.days.flatMap(k => (L.dayGet(k).events || []).map(e => ({ k, ...e })));
  return `
  <div class="month-nav"><button class="icon-btn" data-act="revWeek" data-v="1">${icon('back')}</button><b>${off === 0 ? 'Эта неделя · ' : ''}${range}</b><button class="icon-btn" data-act="revWeek" data-v="-1" ${off === 0 ? 'disabled' : ''}>${icon('next')}</button></div>
  <div class="grid2">
    <div class="mini card"><b>${s.tasks}</b><span>задач выполнено ${delta(s.tasks, p.tasks)}</span></div>
    <div class="mini card"><b>${(s.focus / 60).toFixed(1)} ч</b><span>фокуса ${delta(s.focus, p.focus, 'up', v => (v / 60).toFixed(1) + 'ч')}</span></div>
    <div class="mini card"><b>${s.habitPct === null ? '—' : Math.round(s.habitPct * 100) + '%'}</b><span>привычек выполнено</span></div>
    <div class="mini card"><b>${s.slips}</b><span>срывов ${delta(s.slips, p.slips, 'down')}</span></div>
    <div class="mini card"><b>${money(s.exp)}</b><span>потрачено ${delta(s.exp, p.exp, 'down', v => money(v))}</span></div>
    <div class="mini card"><b>${s.sleep ? s.sleep.toFixed(1) + ' ч' : '—'}</b><span>сон в среднем</span></div>
    <div class="mini card"><b>${s.mood ? MOODS[Math.round(s.mood) - 1] + ' ' + s.mood.toFixed(1) : '—'}</b><span>настроение</span></div>
    <div class="mini card"><b>+${s.xp}</b><span>XP за неделю</span></div>
  </div>
  <div class="card"><div class="card-h"><h2>Настроение по дням</h2></div>${bars(moodBars, { h: 80, fmt: v => MOODS[v - 1] || '' })}</div>
  ${top.length ? `<div class="card"><div class="card-h"><h2>Куда ушли деньги</h2></div>${top.map(([id, v]) => { const c = L.catById(id); return `<div class="item col"><div class="row"><span>${c.emoji} ${esc(c.name)}</span><span class="grow"></span><b>${money(v)}</b></div>${bar(v / s.exp)}</div>`; }).join('')}</div>` : ''}
  ${events.length ? `<div class="card"><div class="card-h"><h2>События недели</h2></div>${events.slice(0, 30).map(e => `<div class="item"><span class="muted small">${fmtDate(e.k)}</span><div class="grow">${esc(e.text)}</div></div>`).join('')}</div>` : ''}
  <form class="card" data-form="weekSave" data-a="${s.a}">
    <div class="card-h"><h2>Рефлексия недели</h2>${w.saved ? '<span class="ok small">сохранено</span>' : w.good || w.improve || w.focus ? '<span class="muted small">черновик сохранён</span>' : '<span class="xp">+30 XP</span>'}</div>
    <div class="field"><label class="lbl">Что получилось лучше всего?</label><textarea name="good" rows="2" data-input="weekField" data-a="${s.a}" data-f="good">${esc(w.good || '')}</textarea></div>
    <div class="field"><label class="lbl">Что мешало и что улучшить?</label><textarea name="improve" rows="2" data-input="weekField" data-a="${s.a}" data-f="improve">${esc(w.improve || '')}</textarea></div>
    <div class="field"><label class="lbl">Главный фокус на следующую неделю</label><textarea name="focus" rows="2" data-input="weekField" data-a="${s.a}" data-f="focus">${esc(w.focus || '')}</textarea></div>
    <button class="btn primary block">Сохранить обзор</button>
  </form>
  ${p.a && state.weekly[p.a]?.focus ? `<div class="card"><div class="card-h"><h2>Фокус, который ты ставил на эту неделю</h2></div><p>${esc(state.weekly[p.a].focus)}</p></div>` : ''}`;
}

export const actions = {
  // текст сохраняется по мере ввода — можно уйти с экрана и вернуться
  weekField: ({ a, f }, el) => { (state.weekly[a] ||= {})[f] = el.value; },
  revOpen: ({ k }) => { off = Math.max(0, Math.round(daysBetween(k, weekStart(0)) / 7)); location.hash = '#review'; return false; },
  revWeek: ({ v }) => { off = Math.max(0, off + +v); },
  weekSave: (d, f) => {
    const a = f.dataset.a;
    const was = state.weekly[a]?.saved;
    state.weekly[a] = { good: d.good, improve: d.improve, focus: d.focus, saved: true };
    if (!was) grant('week:' + a, 30, 'Обзор недели', 'mind');
  },
};
