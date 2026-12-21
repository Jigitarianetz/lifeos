// Общие помощники интерфейса: экранирование, модальные окна, тосты, отмена действий, графики.
import { state, commit, todayKey, addDays, parseKey, daysBetween, pull } from './store.js';
import { revert } from './merge.js';
import { icon } from './icons.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MOODS = ['😣', '😕', '😐', '🙂', '😄'];
export const ENERGY = ['🪫', '😪', '🙂', '⚡', '🚀'];
export const WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
export const WD_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
export const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return isFinite(n) ? n : 0; };
// Сумма крупно, валюта мелко — число не переносится на вторую строку
export const moneyHtml = n => `<span class="sum">${Math.round(+n || 0).toLocaleString('ru-RU')}<small>${esc(state.settings.currency || '')}</small></span>`;
export function money(n) { return Math.round(+n || 0).toLocaleString('ru-RU') + ' ' + (state.settings.currency || ''); }

export function fmtDate(k) {
  const t = todayKey();
  if (k === t) return 'Сегодня';
  if (k === addDays(t, 1)) return 'Завтра';
  if (k === addDays(t, -1)) return 'Вчера';
  const far = Math.abs(daysBetween(t, k)) > 300;
  return parseKey(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', ...(far ? { year: 'numeric' } : {}) });
}
export const fmtLong = k => parseKey(k).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

export function bar(pct, color) {
  const p = Math.max(0, Math.min(100, (pct || 0) * 100));
  return `<div class="bar"><i style="width:${p}%;${color ? `background:${color}` : ''}"></i></div>`;
}

// Простой столбчатый график без библиотек
export function bars(items, { h = 110, fmt = v => v, color = 'var(--acc)' } = {}) {
  const max = Math.max(1, ...items.map(i => i.value || 0));
  return `<div class="bars" style="height:${h}px">${items.map(it => {
    const p = Math.round(((it.value || 0) / max) * 100);
    return `<div class="b" title="${esc(it.label)}: ${esc(fmt(it.value || 0))}"><div class="bv">${it.value ? esc(fmt(it.value)) : ''}</div><i style="height:${p}%;background:${it.color || color}"></i><span>${esc(it.short ?? it.label)}</span></div>`;
  }).join('')}</div>`;
}

export function seg(items, cur, act) {
  return `<div class="seg">${items.map(([v, l]) => `<button class="${v === cur ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
}

// Кольцо прогресса (SVG)
export function ring(pct, { size = 54, w = 5, color = 'var(--acc)', inner = '' } = {}) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0));
  return `<span class="ring-mini" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" class="rbg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" stroke="${color}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" class="rfg"/></svg>${inner}</span>`;
}

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  while (box.children.length > 2) box.firstChild.remove();
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  t.setAttribute('role', 'status');
  t.onclick = () => t.remove();
  box.append(t);
  setTimeout(() => t.classList.add('out'), 2400);
  setTimeout(() => t.remove(), 2900);
}

export function notify(text) {
  if (window.LifeOSNative) return; // уведомления показывает Android
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* нет вибрации */ }
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
  (navigator.serviceWorker?.getRegistration() || Promise.resolve(null))
    .then(r => r ? r.showNotification('LifeOS', opts) : new Notification('LifeOS', opts))
    .catch(() => {});
}
export const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* */ } };

// ---------- Модальные окна ----------
// Кнопка «Назад» на Android закрывает окно, а не приложение.
let modalHist = false, ignorePop = false;
function dropModal(instant) {
  const m = document.getElementById('modal');
  if (!m) return;
  m.id = '';
  m._onClose?.();
  if (instant) { m.remove(); return; }
  m.classList.add('closing');
  setTimeout(() => m.remove(), 200);
}
export function resetModal() { dropModal(true); modalHist = false; }
export function closeModal() {
  if (!document.getElementById('modal')) return;
  dropModal();
  if (modalHist && history.state?.lifeosModal) { ignorePop = true; history.back(); }
  modalHist = false;
}
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  if (document.getElementById('modal')) { modalHist = false; dropModal(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('modal')) closeModal(); });

export function openModal({ title, body, submitText = 'Сохранить', onSubmit, onOpen, onClose, hideSubmit = false, cls = '' }) {
  dropModal(true);
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.id = 'modal';
  wrap._onClose = onClose;
  wrap.innerHTML = `<form class="modal ${cls}" novalidate>
    <div class="grab"></div>
    <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Закрыть">${icon('close')}</button></div>
    <div class="modal-body">${body}</div>
    ${hideSubmit ? '' : `<div class="modal-foot"><button class="btn primary block" type="submit">${esc(submitText)}</button></div>`}
  </form>`;
  document.getElementById('overlay-root').append(wrap);
  if (!modalHist) { history.pushState({ ...(history.state || {}), lifeosModal: 1 }, ''); modalHist = true; }
  const form = wrap.querySelector('form');
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeModal(); });
  // Свайп вниз за шапку закрывает окно
  let sy = null;
  form.addEventListener('touchstart', e => { if (e.target.closest('.grab, .modal-head')) sy = e.touches[0].clientY; }, { passive: true });
  form.addEventListener('touchmove', e => { if (sy != null) form.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - sy)}px)`; }, { passive: true });
  form.addEventListener('touchend', e => { if (sy == null) return; const dy = e.changedTouches[0].clientY - sy; sy = null; form.style.transform = ''; if (dy > 90) closeModal(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    pull();
    const data = Object.fromEntries(new FormData(form));
    const res = onSubmit?.(data, form);
    if (res !== false) { closeModal(); commit(); }
  });
  onOpen?.(form);
  // Клавиатура выезжает только для пустого поля: при редактировании она мешает
  const af = form.querySelector('[autofocus]');
  if (af && !af.value) setTimeout(() => af.focus(), 60);
  return form;
}

export function confirmBox(text, okText = 'Да') {
  return new Promise(resolve => {
    let answered = false;
    openModal({
      title: 'Подтверди', body: `<p>${esc(text)}</p>`, submitText: okText,
      onSubmit: () => { answered = true; resolve(true); },
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

// ---------- Отмена действий ----------
// Запоминаем данные до и после действия; «Отменить» возвращает только эту разницу,
// поэтому записи, сделанные после действия, не пропадают.
export function snapshot() {
  const before = JSON.stringify(state);
  return msg => undoBar(msg, before, JSON.stringify(state));
}
let undoTimer = null;
function undoBar(msg, before, after) {
  document.getElementById('undo')?.remove();
  clearTimeout(undoTimer);
  const el = document.createElement('div');
  el.id = 'undo';
  el.className = 'undo';
  el.innerHTML = `<span class="grow">${esc(msg)}</span><button type="button">${icon('undo')}Отменить</button>`;
  el.querySelector('button').onclick = () => {
    pull();
    revert(JSON.parse(before), JSON.parse(after), state);
    el.remove();
    commit();
    toast('Отменено');
  };
  document.body.append(el);
  undoTimer = setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 6000);
}

// Не даём экрану гаснуть (ночной режим, фокус)
let wakeLock = null;
export async function requestWake() {
  if (window.LifeOSNative) { try { window.LifeOSNative.keepAwake(true); } catch { /* */ } return; }
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
}
export function releaseWake() { try { window.LifeOSNative?.keepAwake(false); } catch { /* */ } try { wakeLock?.release(); } catch { /* */ } wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && document.querySelector('.fs[data-wake]')) requestWake();
});

export function daysPicker(name, selected = []) {
  return `<div class="days-pick">${WD_ORDER.map(d => `<label><input type="checkbox" name="${name}" value="${d}" ${selected.includes(d) ? 'checked' : ''}><span>${WD[d]}</span></label>`).join('')}</div>`;
}

// Разрешение на уведомления спрашиваем в тот момент, когда человек поставил напоминание
export function askNotify() {
  const n = window.LifeOSNative;
  if (n) { try { if (!n.canNotify()) n.askNotify(); } catch { /* */ } return; }
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}
// Время напоминания: чипы с частыми вариантами + своё время
export function timePick(name, value) {
  const opts = [['', 'Нет'], ['08:00', '08:00'], ['13:00', '13:00'], ['21:00', '21:00']];
  return `<div class="date-pick time-pick"><div class="chips">${opts.map(([v, l]) => `<button type="button" class="chip ${v === (value || '') ? 'on' : ''}" data-dv="${v}">${l}</button>`).join('')}<input type="time" name="${name}" value="${value || ''}" aria-label="Своё время"></div></div>`;
}

// Быстрый выбор даты: чипы «Сегодня / Завтра / …» + поле даты
export function datePick(name, value, { none = true, past = false } = {}) {
  const t = todayKey();
  const opts = past ? [[addDays(t, -2), 'Позавчера'], [addDays(t, -1), 'Вчера'], [t, 'Сегодня']] : [[t, 'Сегодня'], [addDays(t, 1), 'Завтра'], [addDays(t, 2), 'Послезавтра']];
  if (none) opts.push(['', 'Без даты']);
  return `<div class="date-pick" data-name="${name}">
    <div class="chips">${opts.map(([v, l]) => `<button type="button" class="chip ${v === (value || '') ? 'on' : ''}" data-dv="${v}">${l}</button>`).join('')}</div>
    <input type="date" name="${name}" value="${value || ''}">
  </div>`;
}
export function bindDatePick(form) {
  form.querySelectorAll('.date-pick').forEach(dp => {
    const inp = dp.querySelector('input');
    const sync = () => dp.querySelectorAll('[data-dv]').forEach(b => b.classList.toggle('on', b.dataset.dv === inp.value));
    dp.addEventListener('click', e => { const b = e.target.closest('[data-dv]'); if (!b) return; inp.value = b.dataset.dv; sync(); });
    inp.addEventListener('change', sync);
  });
}
