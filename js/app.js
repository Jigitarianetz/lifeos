import { state, save, hooks } from './store.js';
import { levelInfo, checkQuests, checkAchievements, applyFreezes, gameOn } from './game.js';
import { buzz, resetModal } from './ui.js';
import { icon } from './icons.js';
import * as P from './pomo.js';
import * as AL from './alarms.js';
import * as overlays from './overlays.js';
import * as sheet from './sheet.js';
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
const TITLES = { today: 'Сегодня', tasks: 'Задачи', habits: 'Привычки', finance: 'Деньги', focus: 'Фокус', more: 'Разделы', journal: 'Дневник', sleep: 'Сон и будильник', review: 'Обзор недели', profile: 'Профиль', settings: 'Настройки' };
const NAV = [['today', 'home', 'Сегодня'], ['tasks', 'tasks', 'Задачи'], null, ['finance', 'wallet', 'Деньги'], ['focus', 'timer', 'Фокус']];
const IN_MORE = ['habits', 'journal', 'sleep', 'review', 'profile', 'settings'];

const actions = Object.assign({}, ...Object.values(ROUTES).map(v => v.actions || {}), overlays.actions, sheet.actions);
actions.txNew = finance.actions.txNew;
actions.wakeUp = sleep.actions.wakeUp;
actions.toggleGame = () => { state.settings.game = !gameOn(); };
actions.toggleTheme = () => {
  const order = ['auto', 'dark', 'light'];
  state.settings.theme = order[(order.indexOf(state.settings.theme || 'auto') + 1) % 3];
  applyTheme();
};

let route = 'today';
let lastRoute = null;

// ---------- Тема ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = state.settings.theme || 'auto';
  const mode = t === 'auto' ? (darkMq.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.theme = mode;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'dark' ? '#07080c' : '#f3f0ea');
}
darkMq.addEventListener?.('change', applyTheme);

function render() {
  route = location.hash.slice(1) || 'today';
  if (!ROUTES[route]) route = 'today';
  checkQuests();
  checkAchievements();
  save();
  const v = ROUTES[route];
  const view = document.getElementById('view');
  const y = window.scrollY;
  view.innerHTML = v.render();
  v.mount?.(view);
  renderTop();
  renderNav();
  if (route !== lastRoute) {
    window.scrollTo(0, 0);
    view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
    lastRoute = route;
  } else if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
}
hooks.refresh = render;

function renderTop() {
  const lv = levelInfo();
  const sub = IN_MORE.includes(route);
  const C = 2 * Math.PI * 16;
  document.getElementById('topbar').innerHTML = `<div class="top-in">
    ${sub ? `<a href="#more" class="icon-btn" aria-label="Назад">${icon('back')}</a>`
      : !gameOn() ? '<span class="lvl-gap"></span>' : `<a href="#profile" class="lvl" aria-label="Уровень ${lv.level}"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="rbg"/><circle cx="18" cy="18" r="16" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - lv.pct)}"/></svg><b>${lv.level}</b></a>`}
    <div class="grow top-title">${route === 'today' ? '' : TITLES[route]}</div>
    <a href="#focus" id="top-pomo" class="pill pomo-pill" hidden></a>
    ${gameOn() ? `<a href="#profile" class="pill coin-pill">🪙 ${state.game.coins}</a>` : ''}
    <a href="#more" class="icon-btn ${route === 'more' ? 'on' : ''}" aria-label="Все разделы">${icon('grid')}</a></div>`;
  updateTopPomo();
}
function renderNav() {
  const active = route;
  document.getElementById('nav').innerHTML = NAV.map(n => n
    ? `<a href="#${n[0]}" class="tab ${n[0] === active ? 'on' : ''}" aria-label="${n[2]}">${icon(n[1])}<small>${n[2]}</small></a>`
    : `<button class="fab" data-act="quickOpen" aria-label="Добавить">${icon('plus')}</button>`).join('');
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

// ---------- Конфетти ----------
const cv = document.createElement('canvas');
cv.className = 'confetti';
document.body.append(cv);
const cx = cv.getContext('2d');
let parts = [], raf = null;
function fit() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
fit(); addEventListener('resize', fit);
export function confetti(x, y, n = 26) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#8b7bff', '#3ee6c8', '#ff7aa8', '#ffc56b', '#ffffff'];
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, r: 2 + Math.random() * 3, c: cols[i % cols.length], life: 1, rot: Math.random() * 6 }); }
  if (!raf) loop();
}
function loop() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => p.life > 0);
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.22; p.vx *= 0.98; p.life -= 0.02; p.rot += 0.2;
    cx.globalAlpha = Math.max(0, p.life); cx.fillStyle = p.c;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); cx.restore();
  }
  raf = parts.length ? requestAnimationFrame(loop) : (cx.clearRect(0, 0, innerWidth, innerHeight), null);
}
// «Приятные» нажатия: отметка задачи или привычки
function celebrate(el, e) {
  if (!el.matches('.check:not(.on), .habit-tile:not(.on), .bad-row .btn.soft, .bad-card .btn.primary')) return;
  buzz(12);
  const r = el.getBoundingClientRect();
  confetti(e?.clientX || r.left + r.width / 2, e?.clientY || r.top + r.height / 2);
}

// ---------- События ----------
let swipedAt = 0;
document.addEventListener('click', e => {
  if (Date.now() - swipedAt < 350) { e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (!fn) return console.warn('Нет действия', el.dataset.act);
  e.preventDefault();
  celebrate(el, e);
  handle(fn(el.dataset, el, e));
}, true);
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

// Свайпы по строкам: вправо — data-swipe-r, влево — data-swipe-l
let sw = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.swipe');
  if (!el || e.button > 0 || e.target.closest('input, textarea, select')) return;
  sw = { el, inner: el.firstElementChild, x: e.clientX, y: e.clientY, dx: 0, active: false, id: e.pointerId };
});
document.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.active) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }
    if (Math.abs(dx) < 12) return;
    sw.active = true;
    sw.el.classList.add('dragging');
    try { sw.el.setPointerCapture(e.pointerId); } catch { /* */ }
  }
  let d = dx;
  if ((d > 0 && !sw.el.dataset.swipeR) || (d < 0 && !sw.el.dataset.swipeL)) d = d / 6;
  sw.dx = d;
  sw.inner.style.transform = `translateX(${d}px)`;
  sw.el.dataset.dir = d > 0 ? 'r' : 'l';
  const armed = Math.abs(d) > 80;
  if (armed !== sw.el.classList.contains('armed')) { sw.el.classList.toggle('armed', armed); if (armed) buzz(8); }
});
function endSwipe() {
  if (!sw) return;
  const { el, inner, dx, active } = sw;
  sw = null;
  if (!active) return;
  swipedAt = Date.now();
  el.classList.remove('dragging', 'armed');
  const name = dx > 80 ? el.dataset.swipeR : dx < -80 ? el.dataset.swipeL : null;
  if (!name || !actions[name]) { inner.style.transform = ''; return; }
  localStorage.setItem('lifeos.swiped', '1');
  inner.style.transform = `translateX(${dx > 0 ? 110 : -110}%)`;
  if (dx > 0 && !el.querySelector('.check.on')) { const r = el.getBoundingClientRect(); confetti(r.left + 40, r.top + r.height / 2); buzz(12); }
  setTimeout(() => handle(actions[name](el.dataset, el)), 180);
}
document.addEventListener('pointerup', endSwipe);
document.addEventListener('pointercancel', () => { if (sw) { sw.inner.style.transform = ''; sw.el.classList.remove('dragging', 'armed'); sw = null; } });

window.addEventListener('hashchange', () => { resetModal(); render(); });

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

applyTheme();
applyFreezes();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW не зарегистрирован', e));
}
