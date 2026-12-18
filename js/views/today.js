import { state, todayKey, addDays, monthKey, daysBetween } from '../store.js';
import { esc, money, bar, MOODS, fmtDate } from '../ui.js';
import * as L from '../logic.js';
import { todayQuests } from '../game.js';
import { taskRow } from './tasks.js';
import { goodRow, badRow } from './habits.js';
import { nextAlarm, untilText } from '../alarms.js';

export function render() {
  const t = todayKey(), s = state.settings;
  const hr = new Date().getHours();
  const greet = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
  const dateStr = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const quests = todayQuests();
  const tasks = state.tasks.filter(x => (!x.done && x.date && x.date <= t) || (x.done && x.doneAt === t)).sort(L.taskSort);
  const good = L.goodToday(), bad = L.badList();
  const { exp } = L.totals(L.monthTx(monthKey()));
  const d = L.dayGet(t);
  const soon = state.subs.filter(x => x.next <= addDays(t, 3)).sort((a, b) => a.next.localeCompare(b.next));
  const focusMin = L.focusOn(t);
  const lastSleep = L.sleepOn(t);
  const na = nextAlarm();
  const hasData = state.tasks.length + state.habits.length + state.tx.length > 5;
  const backupOld = hasData && (!s.lastBackup || daysBetween(s.lastBackup, t) > 7);
  const B = +s.monthlyBudget || 0;
  const doneHabits = good.filter(h => h.log[t]).length;

  return `
  <section class="hero"><div class="muted cap">${dateStr}</div><h1>${greet}${s.name ? ', ' + esc(s.name) : ''}!</h1></section>

  ${backupOld ? `<a class="card note-card" href="#settings">💾 ${s.lastBackup ? 'Последняя резервная копия была ' + fmtDate(s.lastBackup) : 'Ты ещё не делал резервную копию'}. Сохрани данные →</a>` : ''}

  ${state.sleepSession ? `<div class="card note-card row"><span class="grow">😴 Идёт запись сна</span><button class="btn small primary" data-act="wakeUp">☀️ Я проснулся</button></div>` : ''}

  <div class="card"><div class="card-h"><h2>🗺️ Квесты дня</h2><span class="muted small">${quests.filter(q => q.done).length}/${quests.length}</span></div>
    ${quests.map(q => `<div class="quest ${q.done ? 'done' : ''}"><span>${q.done ? '✅' : '⬜'}</span><span class="grow">${q.text}</span><span class="xp">+${q.xp}</span></div>`).join('')}
  </div>

  <div class="card"><div class="card-h"><h2>Как ты сейчас?</h2><a href="#journal" class="link">Дневник →</a></div>
    <div class="mood-row">${MOODS.map((m, i) => `<button class="mood ${d.mood === i + 1 ? 'on' : ''}" data-act="setMood" data-v="${i + 1}" data-k="${t}">${m}</button>`).join('')}</div>
  </div>

  <div class="card"><div class="card-h"><h2>✅ Задачи на сегодня</h2><a href="#tasks" class="link">Все →</a></div>
    <form class="quick" data-form="quickTask"><input name="title" placeholder="Добавить задачу…" autocomplete="off"><button class="btn primary">+</button></form>
    ${tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">Свободный день — или добавь задачу 👆</div>'}
  </div>

  ${good.length || bad.length ? `<div class="card"><div class="card-h"><h2>🌱 Привычки</h2><span class="muted small">${good.length ? `${doneHabits}/${good.length}` : ''}</span></div>
    ${good.map(goodRow).join('')}${bad.map(badRow).join('')}</div>`
    : `<a class="card note-card" href="#habits">🌱 Добавь первую привычку — полезную или ту, от которой хочешь избавиться →</a>`}

  <div class="grid2">
    <a class="card mini" href="#focus"><b>⏱ ${focusMin} мин</b><span>фокуса сегодня · 🍅 ${L.pomosOn(t)}</span></a>
    <a class="card mini" href="#sleep"><b>😴 ${lastSleep ? L.sleepHours(lastSleep).toFixed(1) + ' ч' : '—'}</b><span>${na ? '⏰ ' + na.at.toTimeString().slice(0, 5) + ', ' + untilText(na.at) : 'сон этой ночью'}</span></a>
  </div>

  <div class="card"><div class="card-h"><h2>💰 Деньги в этом месяце</h2><button class="btn small primary" data-act="txNew">＋ Трата</button></div>
    <div class="row"><span>Потрачено</span><span class="grow"></span><b>${money(exp)}</b></div>
    ${B ? `${bar(exp / B, exp > B ? 'var(--bad)' : exp > B * 0.8 ? 'var(--warn)' : 'var(--ok)')}<div class="meta">Осталось ${money(B - exp)} из ${money(B)}</div>` : '<div class="meta"><a href="#finance" class="link">Задай бюджет на месяц →</a></div>'}
    ${soon.map(x => `<div class="item"><span class="emoji">🔁</span><div class="grow"><div class="ttl">${esc(x.name)}</div><div class="meta">${x.next < t ? '<span class="bad">просрочено</span>' : fmtDate(x.next)} · ${money(x.amount)}</div></div><button class="btn small ghost" data-act="subPay" data-id="${x.id}">Оплачено</button></div>`).join('')}
  </div>`;
}
export const actions = {};
