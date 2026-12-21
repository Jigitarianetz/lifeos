import { state, save, hooks, pull, KEY } from './store.js';
import { levelInfo, checkQuests, checkAchievements, applyFreezes, gameOn } from './game.js';
import { buzz, resetModal, toast, esc } from './ui.js';
import { morph } from './morph.js';
import { isNative, syncNative, pullNative, nativeBars } from './native.js';
import { icon } from './icons.js';
import * as P from './pomo.js';
import * as AL from './alarms.js';
import * as overlays from './overlays.js';
import * as sheet from './sheet.js';
import { remindTick } from './reminders.js';
import * as search from './views/search.js';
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

const ROUTES = { today, tasks, habits, finance, focus, more, journal, sleep, review, profile, settings, search };
const TITLES = { search: 'Поиск', today: 'Сегодня', tasks: 'Задачи', habits: 'Привычки', finance: 'Деньги', focus: 'Фокус', more: 'Разделы', journal: 'Дневник', sleep: 'Сон и будильник', review: 'Обзор недели', profile: 'Профиль', settings: 'Настройки' };
const NAV = [['today', 'home', 'Сегодня'], ['tasks', 'tasks', 'Задачи'], null, ['finance', 'wallet', 'Деньги'], ['focus', 'timer', 'Фокус']];
const IN_MORE = ['habits', 'journal', 'sleep', 'review', 'profile', 'settings'];
// На компьютере все разделы видны сразу в боковом меню
const DESK = [['search', 'search', 'Поиск'], ['habits', 'habits', 'Привычки'], ['journal', 'book', 'Дневник'], ['sleep', 'moon', 'Сон'], ['review', 'mirror', 'Обзор недели'], ['profile', 'trophy', 'Профиль'], ['settings', 'settings', 'Настройки']];

const actions = Object.assign({}, ...Object.values(ROUTES).map(v => v.actions || {}), overlays.actions, sheet.actions);
actions.txNew = finance.actions.txNew;
actions.wakeUp = sleep.actions.wakeUp;
actions.goBack = () => { if (lastHash) history.back(); else location.hash = '#today'; return false; };
actions.toggleGame = () => { state.settings.game = !gameOn(); };
actions.toggleTheme = () => {
  const order = ['auto', 'dark', 'light'];
  state.settings.theme = order[(order.indexOf(state.settings.theme || 'auto') + 1) % 3];
  applyTheme();
};

let route = 'today';
let lastRoute = null;
let lastHash = false; // был ли переход внутри приложения: иначе «Назад» увёл бы с сайта

// ---------- Тема ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = state.settings.theme || 'auto';
  const mode = t === 'auto' ? (darkMq.matches ? 'dark' : 'light') : t;
  document.documentElement.dataset.theme = mode;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'dark' ? '#07080c' : '#f3f0ea');
  nativeBars(mode === 'dark');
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
  let html;
  try { html = v.render(); }
  catch (e) { console.error(e); html = crashCard(e); }
  document.body.dataset.route = route;
  if (route !== lastRoute) {
    // новый экран — рисуем целиком и проигрываем появление
    view.innerHTML = html;
    window.scrollTo(0, 0);
    view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
    lastRoute = route;
  } else {
    // тот же экран — меняем только изменившееся, без мигания
    try { morph(view, html); } catch (e) { console.error(e); view.innerHTML = html; }
  }
  try { v.mount?.(view); } catch (e) { console.error(e); }
  renderTop();
  renderNav();
}
// Если экран сломался — не оставляем пустую страницу и даём сохранить данные
function crashCard(e) {
  return `<div class="card center"><div class="big-emoji">🛠️</div><h2>Этот экран не открылся</h2>
    <p class="muted small">Данные целы. Сохрани копию и открой главный экран.</p>
    <p class="meta">${esc(e?.message || '')}</p>
    <div class="row center gap wrap mt"><a class="btn primary" href="#today">На главную</a><button class="btn" data-act="backupDownload">Скачать копию данных</button></div></div>`;
}
hooks.refresh = render;

function renderTop() {
  const lv = levelInfo();
  const sub = IN_MORE.includes(route);
  const C = 2 * Math.PI * 16;
  morph(document.getElementById('topbar'), `<div class="top-in">
    ${route === 'search' ? `<button class="icon-btn" data-act="goBack" aria-label="Назад">${icon('back')}</button>` : sub ? `<a href="#more" class="icon-btn" aria-label="Назад">${icon('back')}</a>`
      : !gameOn() ? '<span class="lvl-gap"></span>' : `<a href="#profile" class="lvl" aria-label="Уровень ${lv.level}"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="rbg"/><circle cx="18" cy="18" r="16" class="rfg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - lv.pct)}"/></svg><b>${lv.level}</b></a>`}
    <div class="grow top-title">${route === 'today' ? '' : TITLES[route]}</div>
    <a href="#focus" id="top-pomo" class="pill pomo-pill" hidden></a>
    ${gameOn() && ['today', 'more', 'profile'].includes(route) ? `<a href="#profile" class="pill coin-pill">🪙 ${state.game.coins}</a>` : ''}
    ${route === 'search' ? '' : `<a href="#search" class="icon-btn" aria-label="Поиск">${icon('search')}</a>`}
    <a href="#more" class="icon-btn ${route === 'more' ? 'on' : ''}" aria-label="Все разделы">${icon('grid')}</a></div>`);
  updateTopPomo();
}
function renderNav() {
  const active = route;
  const tab = (n, cls = '') => `<a href="#${n[0]}" class="tab ${cls} ${n[0] === active ? 'on' : ''}" ${n[0] === active ? 'aria-current="page"' : ''} aria-label="${n[2]}">${icon(n[1])}<small>${n[2]}</small></a>`;
  morph(document.getElementById('nav'), NAV.map(n => n ? tab(n) : `<button class="fab" data-act="quickOpen" aria-label="Добавить">${icon('plus')}</button>`).join('')
    + DESK.filter(n => gameOn() || n[0] !== 'profile').map(n => tab(n, 'desk')).join('')
    + '<div class="kbd-hint desk"><kbd>N</kbd> добавить · <kbd>/</kbd> поиск · <kbd>Ctrl</kbd>+<kbd>Z</kbd> отменить</div>');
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
  pull();
  celebrate(el, e);
  handle(fn(el.dataset, el, e));
}, true);
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const fn = actions[f.dataset.form];
  if (!fn) return;
  pull();
  const res = fn(Object.fromEntries(new FormData(f)), f);
  handle(res);
  if (res === false) return;
  // быстрый ввод: поле очищается и остаётся активным — можно добавлять подряд
  if (f.classList.contains('quick') && f.isConnected) { f.reset(); f.querySelector('input')?.focus(); }
});
// Клавиши на компьютере: N — добавить, Ctrl+Z — отменить, 1–5 — разделы
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]')) { e.preventDefault(); e.target.click(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest('input, textarea')) {
    const b = document.querySelector('#undo button'); if (b) { e.preventDefault(); b.click(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select') || document.getElementById('modal') || document.querySelector('.fs')) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Slash') { e.preventDefault(); location.hash = '#search'; }
  else if (k === 'n' || k === 'т') { e.preventDefault(); handle(actions.quickOpen?.({}, null, e)); }
  else if (k >= '1' && k <= '5') location.hash = '#' + ['today', 'tasks', 'habits', 'finance', 'focus'][+k - 1];
});
document.addEventListener('input', e => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  pull();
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

window.addEventListener('hashchange', () => { lastHash = true; resetModal(); render(); });
// Приложение открыто в двух вкладках: изменения сразу видны в обеих
window.addEventListener('storage', e => { if (e.key === KEY && pull()) render(); });

// Тик раз в секунду: помодоро, будильники, часы на экранах
let lastDay = new Date().getDate();
setInterval(() => {
  P.tick();
  AL.tick();
  remindTick();
  overlays.tick();
  if (route === 'focus') focus.updateTimer();
  updateTopPomo();
  const d = new Date().getDate();
  if (d !== lastDay) { lastDay = d; applyFreezes(); render(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (pull()) render(); P.tick(); AL.tick(); } });

applyTheme();
applyFreezes();
render();

// Android-приложение: системные будильники и события, пришедшие при закрытом приложении
if (isNative) {
  document.documentElement.classList.add('native');
  hooks.afterSave = syncNative;
  window.__lifeosNative = () => pullNative(AL.nativeStopped);
  syncNative();
  window.__lifeosNative();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') window.__lifeosNative(); });
}

hooks.saveError = () => toast('⚠️ Не удалось сохранить: в браузере закончилось место', 'warn');
// Просим браузер не удалять данные приложения при нехватке места
if (state.tasks.length + state.habits.length + state.tx.length > 0) navigator.storage?.persist?.().catch(() => {});

if (!isNative && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    // приложение долго открыто — проверяем обновление при возврате в него
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(e => console.warn('SW не зарегистрирован', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSW || document.getElementById('update-bar')) return;
    const el = document.createElement('div');
    el.id = 'update-bar'; el.className = 'undo';
    el.innerHTML = '<span class="grow">Вышло обновление приложения</span><button type="button">Обновить</button>';
    el.querySelector('button').onclick = () => location.reload();
    document.body.append(el);
  });
}
