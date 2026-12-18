// Будильники и запись сна.
import { state, todayKey, timeHM, addDays, save, commit, uid } from './store.js';
import { startAlarm, stopAlarm, chime } from './audio.js';
import { notify, openModal, MOODS, toast } from './ui.js';
import { award, grant } from './game.js';
import * as L from './logic.js';

export const alarmHooks = { onRing() {}, onStop() {} };
export let ringing = null;

// Задача со временем: в нужную минуту — уведомление, сигнал и строка на экране
export function remindTasks() {
  if (window.LifeOSNative) return; // в Android-приложении напоминает система
  const hm = timeHM(new Date()), tk = todayKey();
  let hit = false;
  for (const x of state.tasks) {
    if (x.done || x.date !== tk || x.time !== hm || x.reminded === tk + hm) continue;
    x.reminded = tk + hm; hit = true;
    notify(`🔔 ${x.title} — ${x.time}`);
    toast(`Пора: ${x.title}`, 'warn');
  }
  if (hit) { try { chime(); } catch { /* звук недоступен */ } save(); }
}

// Android: будильник выключили на системном экране — начисляем опыт и закрываем запись сна
export function nativeStopped(e) {
  if (e.byUser && !e.snoozes) award(15, 'Подъём без «ещё 5 минут»', 'body');
  if (state.sleepSession) endSleep();
}

export function tick() {
  if (window.LifeOSNative) return; // в Android-приложении звонит система
  if (ringing) return;
  const now = new Date();
  const hm = timeHM(now), wd = now.getDay(), tk = todayKey();
  for (const a of state.alarms) {
    if (a.snoozeUntil) {
      if (Date.now() >= a.snoozeUntil) { a.snoozeUntil = null; ring(a); return; }
      continue;
    }
    if (!a.on || a.time !== hm) continue;
    if (a.days?.length && !a.days.includes(wd)) continue;
    const key = tk + ' ' + hm;
    if (a.lastFired === key) continue;
    a.lastFired = key; a.snoozes = 0;
    if (!a.days?.length) a.on = false; // одноразовый
    ring(a);
    return;
  }
}

function ring(a) {
  ringing = a;
  save();
  startAlarm(a.sound);
  notify(`⏰ ${a.label || 'Будильник'} — ${a.time}`);
  alarmHooks.onRing(a);
}

export function snooze(min = 5) {
  if (!ringing) return;
  ringing.snoozeUntil = Date.now() + min * 60e3;
  ringing.snoozes = (ringing.snoozes || 0) + 1;
  stopAlarm(); ringing = null;
  alarmHooks.onStop();
  commit();
}

export function stopRing() {
  if (!ringing) return;
  const a = ringing;
  stopAlarm(); ringing = null;
  alarmHooks.onStop();
  if (!a.snoozes) award(15, 'Подъём без «ещё 5 минут»', 'body');
  if (state.sleepSession) endSleep();
  else commit();
}

export function nextAlarm() {
  const now = new Date();
  let best = null;
  for (const a of state.alarms) {
    if (!a.on && !a.snoozeUntil) continue;
    if (a.snoozeUntil) { const d = new Date(a.snoozeUntil); if (!best || d < best.at) best = { a, at: d }; continue; }
    const [h, m] = a.time.split(':').map(Number);
    for (let i = 0; i < 8; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
      if (d <= now) continue;
      if (a.days?.length && !a.days.includes(d.getDay())) continue;
      if (!best || d < best.at) best = { a, at: d };
      break;
    }
  }
  return best;
}
export function untilText(d) {
  const min = Math.round((d - new Date()) / 60000);
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `через ${h} ч ${m} мин` : `через ${m} мин`;
}

// ---------- Сон ----------
export function startSleep() {
  if (!state.sleepSession) state.sleepSession = { start: Date.now() };
  save();
}
export function endSleep() {
  const s = state.sleepSession;
  state.sleepSession = null;
  if (!s) return commit();
  const entry = { id: uid(), bed: s.start, wake: Date.now(), q: 0 };
  const hours = L.sleepHours(entry);
  if (hours < 0.5) { commit(); return; } // случайное нажатие
  state.sleep.push(entry);
  grant('sleep:' + entry.id, 10, 'Сон записан', 'body');
  if (hours >= 7 && hours <= 10) grant('slept:' + entry.id, 10, 'Выспался (7+ часов)', 'body');
  commit();
  askSleepQuality(entry);
}
export function askSleepQuality(entry) {
  openModal({
    title: `Доброе утро! Сон: ${L.sleepHours(entry).toFixed(1)} ч`,
    body: `<p class="muted">Как ты поспал?</p><div class="mood-row">${MOODS.map((m, i) => `<label class="mood"><input type="radio" name="q" value="${i + 1}" hidden>${m}</label>`).join('')}</div>`,
    submitText: 'Готово',
    onOpen: f => f.querySelectorAll('label.mood').forEach(l => l.addEventListener('click', () => {
      f.querySelectorAll('label.mood').forEach(x => x.classList.remove('on')); l.classList.add('on');
    })),
    onSubmit: d => { entry.q = +d.q || 0; },
  });
}
export const sleepYesterdayKey = () => addDays(todayKey(), -1);
