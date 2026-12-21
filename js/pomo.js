// Движок помодоро. Время считается от отметки окончания, поэтому таймер не сбивается в фоне и после перезагрузки.
import { state, todayKey, save, commit, pull, pad } from './store.js';
import { nativePomoDone, pomoText } from './native.js';
import { award } from './game.js';
import { chime } from './audio.js';
import { notify } from './ui.js';

const R = () => state.pomoRun;
export const PH = { work: '🎯 Фокус', short: '☕ Короткий перерыв', long: '🌴 Длинный перерыв' };
export const fmt = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

export function phaseLen(p = R().phase) {
  const s = state.settings.pomo;
  return Math.max(1, +(p === 'work' ? s.work : p === 'short' ? s.short : s.long) || 1) * 60;
}
export function remaining() {
  const r = R();
  if (r.running) return Math.max(0, Math.round((r.endAt - Date.now()) / 1000));
  return r.remaining ?? phaseLen(r.phase);
}
export function start() {
  const r = R();
  const rem = remaining();
  r.endAt = Date.now() + rem * 1000;
  r.running = true; r.remaining = null;
  save();
}
export function pause() { const r = R(); r.remaining = remaining(); r.running = false; save(); }
export function reset() { const r = R(); r.running = false; r.remaining = null; save(); }
export function setPhase(p) { const r = R(); r.phase = p; r.running = false; r.remaining = null; save(); }

function logFocus(min, full) {
  const r = R();
  if (min <= 0) return;
  state.focusLog.push({ d: todayKey(), min, taskId: r.taskId || null, full, t: Date.now() });
  const task = state.tasks.find(x => x.id === r.taskId);
  if (task) task.focusMin = (task.focusMin || 0) + min;
}

export function finish(skipped = false) {
  const r = R();
  const was = r.phase, endAt = r.endAt;
  if (was === 'work') {
    if (skipped) {
      const elapsed = phaseLen('work') - remaining();
      logFocus(Math.floor(elapsed / 60), false);
    } else {
      logFocus(+state.settings.pomo.work, true);
      award(15, 'Помодоро завершён', 'mind');
      r.cycle++;
    }
    r.phase = r.cycle > 0 && r.cycle % (+state.settings.pomo.every || 4) === 0 && !skipped ? 'long' : 'short';
  } else r.phase = 'work';
  r.remaining = null; r.running = false;
  if (!skipped) {
    // в Android-приложении сигнал подаёт система; уведомление с тем же номером не звучит дважды
    if (!nativePomoDone(endAt, pomoText(was))) { chime(); notify(pomoText(was)); }
    if (state.settings.pomo.autoNext) start();
  }
  commit();
}

export function tick() {
  const r = R();
  if (!r.running || Date.now() < r.endAt) return;
  // в другой вкладке таймер могли уже завершить — не засчитываем дважды
  if (pull() && (!state.pomoRun.running || Date.now() < state.pomoRun.endAt)) { commit(); return; }
  finish(false);
}
