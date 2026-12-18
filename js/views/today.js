import { state, todayKey, addDays, monthKey, daysBetween } from '../store.js';
import { esc, money, MOODS, fmtDate, plural } from '../ui.js';
import * as L from '../logic.js';
import { todayQuests, gameOn } from '../game.js';
import { taskRow, PRIO } from './tasks.js';
import { habitTile, badTile } from './habits.js';
import { nextAlarm, untilText } from '../alarms.js';
import { icon } from '../icons.js';

const FOCUS_GOAL = 90;
const ringArc = (r, pct) => { const c = 2 * Math.PI * r; return `stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(1, pct)))}"`; };

export function render() {
  const t = todayKey(), s = state.settings;
  const hr = new Date().getHours();
  const greet = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
  const dateStr = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  const quests = todayQuests();
  const open = state.tasks.filter(x => !x.done && x.date && x.date <= t).sort(L.taskSort);
  const doneToday = state.tasks.filter(x => x.done && x.doneAt === t);
  const tasks = [...open, ...doneToday];
  const good = L.goodToday(), bad = L.badList();
  const doneHabits = good.filter(h => h.log[t]).length;
  const { exp } = L.totals(L.monthTx(monthKey()));
  const d = L.dayGet(t);
  const soon = state.subs.filter(x => x.next <= addDays(t, 3)).sort((a, b) => a.next.localeCompare(b.next));
  const focusMin = L.focusOn(t);
  const lastSleep = L.sleepOn(t);
  const na = nextAlarm();
  const hasData = state.tasks.length + state.habits.length + state.tx.length > 5;
  const backupOld = hasData && (!s.lastBackup || daysBetween(s.lastBackup, t) > 7);
  const B = +s.monthlyBudget || 0;
  const tTotal = tasks.length, tDone = doneToday.length;
  // «Сейчас в фокусе»: задача из помодоро или самая важная — когда задач несколько
  const focusTask = open.find(x => x.id === state.pomoRun.taskId);
  const top = focusTask || (open.length > 1 ? open.find(x => x.priority === 3) : null);
  const allDone = tTotal > 0 && !open.length;
  const mood = d.mood;
  const dim = L.daysInMonth(monthKey()), dayN = +t.slice(8);
  const perDay = B ? Math.max(0, B - exp) / (dim - dayN + 1) : 0;
  const qDone = quests.filter(q => q.done).length;
  const habitsLeft = good.length - doneHabits;
  const leftBits = [open.length ? `${open.length} ${plural(open.length, ['задача', 'задачи', 'задач'])}` : '', habitsLeft ? `${habitsLeft} ${plural(habitsLeft, ['привычка', 'привычки', 'привычек'])}` : ''].filter(Boolean);
  const heroSub = leftBits.length ? 'Осталось: ' + leftBits.join(' и ') : (tTotal || good.length ? 'На сегодня всё сделано' : 'День свободен — добавь первое дело');
  // «С чего начать» — для первого знакомства; исчезает, когда всё сделано или скрыто
  const steps = [
    ['obTask', 'Добавь первую задачу', state.tasks.length > 0],
    ['habitNew', 'Заведи привычку', state.habits.length > 0],
    ['txNew', 'Запиши трату', state.tx.length > 0],
    ['obMood', 'Отметь настроение', Object.values(state.days).some(x => x.mood)],
  ];
  const stepsDone = steps.filter(x => x[2]).length;
  const showStart = !s.onboarded && stepsDone < steps.length;

  return `
  <section class="hero rise"><div class="muted cap">${dateStr}</div><h1>${greet}${s.name ? ',<br><em>' + esc(s.name) + '</em>' : ''}</h1><p class="hero-sub">${heroSub}</p></section>

  ${backupOld ? `<a class="card note-card rise" href="#settings">💾 ${s.lastBackup ? 'Последняя копия данных: ' + fmtDate(s.lastBackup) : 'Ты ещё не сохранял копию данных'}. Сохранить →</a>` : ''}
  ${state.sleepSession ? `<div class="card note-card row rise"><span class="grow">😴 Идёт запись сна</span><button class="btn small primary" data-act="wakeUp">Я проснулся</button></div>` : ''}

  ${showStart ? `<div class="card start rise" style="--d:.03s"><div class="card-h"><h2>С чего начать</h2><span class="meta">${stepsDone} из ${steps.length}</span><button class="icon-btn" data-act="obHide" aria-label="Скрыть подсказку">${icon('close')}</button></div>
    ${steps.map(([act, text, ok]) => `<button class="step ${ok ? 'done' : ''}" data-act="${act}" ${ok ? 'disabled' : ''}><span class="check ${ok ? 'on' : ''}">${icon('check')}</span><span class="grow">${text}</span>${ok ? '' : icon('next')}</button>`).join('')}</div>` : ''}

  <div class="today-grid"><div class="tcol">
  <div class="card day rise" style="--d:.05s">
    <div class="rings"><svg viewBox="0 0 132 132">
      <circle class="rbg" cx="66" cy="66" r="58"/><circle class="rfg r1" cx="66" cy="66" r="58" ${ringArc(58, tTotal ? tDone / tTotal : 0)}/>
      <circle class="rbg" cx="66" cy="66" r="43"/><circle class="rfg r2" cx="66" cy="66" r="43" ${ringArc(43, good.length ? doneHabits / good.length : 0)}/>
      <circle class="rbg" cx="66" cy="66" r="28"/><circle class="rfg r3" cx="66" cy="66" r="28" ${ringArc(28, focusMin / FOCUS_GOAL)}/>
    </svg>${allDone ? '<span class="rings-c">🎉</span>' : ''}</div>
    <div class="legend">
      <a href="#tasks" class="lg"><i class="c1"></i><div><strong>${tDone} из ${tTotal}</strong><small>задачи</small></div></a>
      <a href="#habits" class="lg"><i class="c2"></i><div><strong>${good.length ? `${doneHabits} из ${good.length}` : '—'}</strong><small>привычки</small></div></a>
      <a href="#focus" class="lg"><i class="c3"></i><div><strong>${focusMin} мин</strong><small>фокус из ${FOCUS_GOAL}</small></div></a>
    </div>
  </div>

  ${gameOn() ? `<a class="card quest-line rise" style="--d:.1s" href="#profile"><span class="qi g1">${icon('sparkles')}</span><span class="grow"><b>Квесты дня</b> · ${qDone} из ${quests.length}</span><span class="qdots">${quests.map(q => `<i class="${q.done ? 'on' : ''}"></i>`).join('')}</span>${icon('next')}</a>` : ''}

  ${top ? `<div class="sec rise" style="--d:.14s"><h2>Сейчас в фокусе</h2></div>
  <div class="card now rise" style="--d:.16s">
    <div class="grow clickable" data-act="taskEdit" data-id="${top.id}">${top.priority === 3 ? `<span class="tag">${icon('flame')}Важно</span>` : `<span class="tag soft" style="--c:${PRIO[top.priority]?.c}">${top.date < t ? 'Просрочено' : 'Сегодня'}</span>`}<h3>${esc(top.title)}</h3><small>${top.time ? 'в ' + top.time + ' · ' : ''}${top.focusMin ? `⏱ вложено ${top.focusMin} мин` : 'начни с 25 минут'}</small></div>
    <button class="play" data-act="taskFocus" data-id="${top.id}" aria-label="Начать фокус">${icon('play')}</button>
  </div>` : ''}

  <div class="sec rise" style="--d:.18s"><h2>Задачи</h2><a href="#tasks" class="link">Все ${icon('next')}</a></div>
  <form class="quick rise" style="--d:.19s" data-form="quickTask"><input name="title" placeholder="Новая задача: «позвонить маме в 19»" autocomplete="off" enterkeyhint="done"><button class="btn primary" aria-label="Добавить">${icon('plus')}</button></form>
  <div class="card list rise" style="--d:.2s">${tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">Свободный день ✨ Добавь задачу или просто отдохни</div>'}</div>
  ${open.length && !localStorage.getItem('lifeos.swiped') ? '<div class="hint">Свайп вправо — готово · влево — на завтра</div>' : ''}

  </div><div class="tcol">
  <div class="sec rise first" style="--d:.22s"><h2>Привычки</h2><a href="#habits" class="link">${good.length + bad.length ? 'Все' : 'Добавить'} ${icon('next')}</a></div>
  ${good.length ? `<div class="habit-grid rise" style="--d:.24s">${good.map(habitTile).join('')}</div>` : ''}
  ${bad.map(badTile).join('')}
  ${!good.length && !bad.length ? `<a class="card note-card rise" href="#habits">🌱 Добавь привычку — полезную или ту, от которой хочешь избавиться</a>` : ''}

  <div class="duo rise mt" style="--d:.28s">
    <div class="card money-card clickable" data-act="txNew">
      <small>${B ? 'Можно тратить в день' : 'Потрачено за месяц'}</small>
      <b class="num">${B ? money(perDay) : money(exp)}</b>
      <small>${B ? `осталось ${money(Math.max(0, B - exp))}` : 'нажми, чтобы записать'}</small>
      ${B ? `<div class="bar"><i style="width:${Math.min(100, exp / B * 100)}%;background:${exp > B ? 'var(--bad)' : exp > B * 0.8 ? 'var(--warn)' : 'var(--acc2)'}"></i></div>` : ''}
      <span class="add-chip">${icon('plus')} Трата</span>
    </div>
    <div class="card mood-card" id="mood-card"><small>Как ты?</small>
      <div class="face">${mood ? MOODS[mood - 1] : '🫥'}</div>
      <div class="mood-mini">${MOODS.map((m, i) => `<button class="${mood === i + 1 ? 'on' : ''}" data-act="setMood" data-v="${i + 1}" data-k="${t}" aria-label="Настроение ${i + 1} из 5">${m}</button>`).join('')}</div>
    </div>
  </div>

  ${soon.length ? `<div class="card rise">${soon.map(x => `<div class="item"><span class="emoji">🔁</span><div class="grow"><div class="ttl">${esc(x.name)}</div><div class="meta">${x.next < t ? '<span class="bad">просрочено</span>' : fmtDate(x.next)} · ${money(x.amount)}</div></div><button class="btn small soft" data-act="subPay" data-id="${x.id}">Оплачено</button></div>`).join('')}</div>` : ''}

  ${na ? `<a class="card row rise alarm-line" href="#sleep">${icon('alarm')}<span class="grow">Будильник <b>${na.at.toTimeString().slice(0, 5)}</b></span><span class="muted small">${untilText(na.at)}</span></a>` : ''}
  </div></div>`;
}
export const actions = {
  obHide: () => { state.settings.onboarded = true; },
  obTask: () => { const i = document.querySelector('form.quick input'); i?.scrollIntoView({ block: 'center', behavior: 'smooth' }); i?.focus({ preventScroll: true }); return false; },
  obMood: () => { const c = document.getElementById('mood-card'); c?.scrollIntoView({ block: 'center', behavior: 'smooth' }); c?.classList.add('flash'); setTimeout(() => c?.classList.remove('flash'), 1600); return false; },
};
