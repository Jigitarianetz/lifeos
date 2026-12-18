// Полноэкранные режимы: «Не беспокоить» (фокус), ночной режим, звонок будильника.
import { state, timeHM, commit } from './store.js';
import { esc, requestWake, releaseWake } from './ui.js';
import * as P from './pomo.js';
import * as AL from './alarms.js';
import { ac, startAlarm, stopAlarm, currentNoise, stopNoise, playNoise } from './audio.js';

const root = () => document.getElementById('overlay-root');
const el = id => document.getElementById(id);

function show(id, html, wake = true) {
  el(id)?.remove();
  const d = document.createElement('div');
  d.id = id; d.className = 'fs ' + id;
  if (wake) d.dataset.wake = '1';
  d.innerHTML = html;
  root().append(d);
  if (wake) requestWake();
  return d;
}
function hide(id) {
  el(id)?.remove();
  if (!document.querySelector('.fs[data-wake]')) releaseWake();
}

// ---------- Не беспокоить ----------
function dndHtml() {
  const r = state.pomoRun;
  const task = state.tasks.find(t => t.id === r.taskId);
  return `<div class="muted">${P.PH[r.phase]}</div>
    <div class="bigtime" id="dnd-time">${P.fmt(P.remaining())}</div>
    ${task ? `<div class="dnd-task">${esc(task.title)}</div>` : ''}
    <div class="row center gap">
      <button class="btn big ${r.running ? '' : 'primary'}" data-act="dndPlay">${r.running ? '⏸ Пауза' : '▶ Продолжить'}</button>
      <button class="btn ghost" data-act="dndNoise">${currentNoise() ? '🔇 Без звука' : '🌧️ Дождь'}</button>
    </div>
    <p class="muted small dnd-hint">Телефон: включи системный режим «Не беспокоить», чтобы не приходили уведомления других приложений.</p>
    <button class="btn ghost small" data-act="dndOff">Выйти из режима</button>`;
}
export function dndOn() {
  show('dnd', dndHtml());
  try { document.documentElement.requestFullscreen?.()?.catch(() => {}); } catch { /* */ }
  if (!state.pomoRun.running && state.pomoRun.phase === 'work') { P.start(); el('dnd').innerHTML = dndHtml(); }
}
export function dndOff() {
  hide('dnd');
  try { if (document.fullscreenElement) document.exitFullscreen()?.catch(() => {}); } catch { /* */ }
}

// ---------- Ночной режим ----------
function nightHtml() {
  const n = AL.nextAlarm();
  return `<div class="bigtime night-time" id="night-time">${timeHM()}</div>
    <div class="muted" id="night-date">${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    <div class="night-alarm">${n ? `⏰ ${n.at.toTimeString().slice(0, 5)} · ${AL.untilText(n.at)}` : 'Будильник не заведён'}</div>
    <div class="row center gap night-btns">
      <button class="btn ghost" data-act="nightNoise">${currentNoise() ? '🔇 Тишина' : '🌊 Звук для сна'}</button>
      <button class="btn ghost" data-act="nightWake">☀️ Я проснулся</button>
      <button class="btn ghost" data-act="nightOff">Закрыть</button>
    </div>
    <p class="muted small">Оставь приложение открытым и поставь телефон на зарядку — так будильник точно сработает.</p>`;
}
export function nightOn() {
  ac(); // «разблокировать» звук жестом пользователя, чтобы будильник мог зазвонить
  AL.startSleep();
  show('night', nightHtml());
}

// ---------- Звонок ----------
let testMode = false;
AL.alarmHooks.onRing = (a, test = false) => {
  testMode = test;
  if (test) startAlarm(a.sound);
  el('night')?.remove();
  show('ringing', `<div class="ring-anim">⏰</div><div class="bigtime">${a.time}</div><h2>${esc(a.label || 'Пора вставать!')}</h2>
    <button class="btn primary huge" data-act="ringStop">${test ? 'Стоп' : '☀️ Я встал'}</button>
    ${test ? '' : '<button class="btn ghost big" data-act="ringSnooze">😴 Ещё 5 минут</button>'}`);
};
AL.alarmHooks.onStop = () => hide('ringing');

export function tick() {
  const t = el('dnd-time');
  if (t) t.textContent = P.fmt(P.remaining());
  const n = el('night-time');
  if (n) n.textContent = timeHM();
}

export const actions = {
  dndOn: () => { dndOn(); return false; },
  dndOff: () => { dndOff(); commit(); return false; },
  dndPlay: () => { state.pomoRun.running ? P.pause() : P.start(); el('dnd').innerHTML = dndHtml(); return false; },
  dndNoise: () => { currentNoise() ? stopNoise() : playNoise('rain'); el('dnd').innerHTML = dndHtml(); return false; },
  nightOn: () => { nightOn(); return false; },
  nightOff: () => { hide('night'); commit(); return false; },
  nightNoise: () => { currentNoise() ? stopNoise() : playNoise('ocean'); el('night').innerHTML = nightHtml(); return false; },
  nightWake: () => { hide('night'); stopNoise(); AL.endSleep(); return false; },
  ringStop: () => {
    if (testMode) { stopAlarm(); hide('ringing'); testMode = false; return false; }
    stopNoise();
    AL.stopRing();
    return false;
  },
  ringSnooze: () => { AL.snooze(5); show('night', nightHtml()); return false; },
};
