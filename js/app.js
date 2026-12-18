import { state, save, hooks } from './store.js';
import { levelInfo, checkQuests, checkAchievements, applyFreezes } from './game.js';
import * as P from './pomo.js';
import * as AL from './alarms.js';
import * as overlays from './overlays.js';
import * as today from './views/today.js';
import * as tasks from './views/tasks.js';
import * as habits from './views/habits.js';
import * as finance from './views/finance.js';
import * as focus from './views/focus.js';
import * as more from './views/more.js';
import * as journal from './views/journal.js';
import * as sleep from './views/sleep.js';
import * as review from './views/review.js';
import * as profile from './views/profile.js';
import * as settings from './views/settings.js';

const ROUTES = { today, tasks, habits, finance, focus, more, journal, sleep, review, profile, settings };
const TITLES = { today: 'Сегодня', tasks: 'Задачи', habits: 'Привычки', finance: 'Финансы', focus: 'Фокус', more: 'Ещё', journal: 'Дневник', sleep: 'Сон и будильник', review: 'Обзор недели', profile: 'Профиль', settings: 'Настройки' };
const NAV = [['today', '🏠', 'Сегодня'], ['tasks', '✅', 'Задачи'], ['habits', '🌱', 'Привычки'], ['finance', '💰', 'Деньги'], ['focus', '⏱️', 'Фокус'], ['more', '☰', 'Ещё']];
const IN_MORE = ['journal', 'sleep', 'review', 'profile', 'settings'];

const actions = Object.assign({}, ...Object.values(ROUTES).map(v => v.actions || {}), overlays.actions);
// Общие действия, нужные на разных экранах
actions.txNew = finance.actions.txNew;
actions.wakeUp = sleep.actions.wakeUp;

let route = 'today';
let lastRoute = null;

function render() {
  route = location.hash.slice(1) || 'today';
  if (!ROUTES[route]) route = 'today';
  checkQuests();
  checkAchievements();
  save();
  const v = ROUTES[route];
  const view = document.getElementById('view');
  view.innerHTML = v.render();
  v.mount?.(view);
  renderTop();
  renderNav();
  if (route !== lastRoute) { window.scrollTo(0, 0); lastRoute = route; }
}
hooks.refresh = render;

function renderTop() {
  const lv = levelInfo();
  const back = IN_MORE.includes(route) ? '<a href="#more" class="icon-btn" aria-label="Назад">‹</a>' : '';
  document.getElementById('topbar').innerHTML = `<div class="top-in">
    ${back}<a href="#profile" class="lvl" title="Уровень">${lv.level}</a>
    <div class="grow"><div class="top-title">${TITLES[route]}</div><div class="bar thin"><i style="width:${Math.round(lv.pct * 100)}%"></i></div></div>
    <a href="#focus" id="top-pomo" class="pill" hidden></a>
    <a href="#profile" class="pill">🪙 ${state.game.coins}</a></div>`;
  updateTopPomo();
}
function renderNav() {
  const active = IN_MORE.includes(route) ? 'more' : route;
  document.getElementById('nav').innerHTML = NAV.map(([r, e, n]) => `<a href="#${r}" class="${r === active ? 'on' : ''}"><span>${e}</span><small>${n}</small></a>`).join('');
}
function updateTopPomo() {
  const el = document.getElementById('top-pomo');
  if (!el) return;
  const r = state.pomoRun;
  el.hidden = !r.running || route === 'focus';
  if (r.running) el.textContent = (r.phase === 'work' ? '🎯 ' : '☕ ') + P.fmt(P.remaining());
}

function handle(r) {
  if (r instanceof Promise) r.then(x => { if (x !== false) render(); }).catch(e => console.error(e));
  else if (r !== false) render();
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (!fn) return console.warn('Нет действия', el.dataset.act);
  e.preventDefault();
  handle(fn(el.dataset, el, e));
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const fn = actions[f.dataset.form];
  if (fn) handle(fn(Object.fromEntries(new FormData(f)), f));
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  actions[el.dataset.input]?.(el.dataset, el);
  save();
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = actions[el.dataset.change];
  if (fn) handle(fn(el.dataset, el));
});

window.addEventListener('hashchange', () => { document.getElementById('modal')?.remove(); render(); });

// Тик раз в секунду: помодоро, будильники, часы на экранах
let lastDay = new Date().getDate();
setInterval(() => {
  P.tick();
  AL.tick();
  overlays.tick();
  if (route === 'focus') focus.updateTimer();
  updateTopPomo();
  const d = new Date().getDate();
  if (d !== lastDay) { lastDay = d; applyFreezes(); render(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { P.tick(); AL.tick(); } });

applyFreezes();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW не зарегистрирован', e));
}
