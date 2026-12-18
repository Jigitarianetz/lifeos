// Общие помощники интерфейса: экранирование, модальные окна, тосты, графики.
import { state, commit, todayKey, addDays, parseKey } from './store.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MOODS = ['😣', '😕', '😐', '🙂', '😄'];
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
export function money(n) { return Math.round(+n || 0).toLocaleString('ru-RU') + ' ' + (state.settings.currency || ''); }

export function fmtDate(k) {
  const t = todayKey();
  if (k === t) return 'Сегодня';
  if (k === addDays(t, 1)) return 'Завтра';
  if (k === addDays(t, -1)) return 'Вчера';
  return parseKey(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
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

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

export function notify(text) {
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* нет вибрации */ }
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
  (navigator.serviceWorker?.getRegistration() || Promise.resolve(null))
    .then(r => r ? r.showNotification('LifeOS', opts) : new Notification('LifeOS', opts))
    .catch(() => {});
}

export function closeModal() { document.getElementById('modal')?.remove(); }

export function openModal({ title, body, submitText = 'Сохранить', onSubmit, onOpen, hideSubmit = false }) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.id = 'modal';
  wrap.innerHTML = `<form class="modal" novalidate>
    <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close>✕</button></div>
    <div class="modal-body">${body}</div>
    ${hideSubmit ? '' : `<div class="modal-foot"><button type="button" class="btn ghost" data-close>Отмена</button><button class="btn primary" type="submit">${esc(submitText)}</button></div>`}
  </form>`;
  document.getElementById('overlay-root').append(wrap);
  const form = wrap.querySelector('form');
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) closeModal(); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const res = onSubmit?.(data, form);
    if (res !== false) { closeModal(); commit(); }
  });
  onOpen?.(form);
  setTimeout(() => form.querySelector('[autofocus]')?.focus(), 60);
  return form;
}

export function confirmBox(text, okText = 'Да') {
  return new Promise(resolve => {
    let answered = false;
    openModal({
      title: 'Подтверди', body: `<p>${esc(text)}</p>`, submitText: okText,
      onSubmit: () => { answered = true; resolve(true); },
    });
    const obs = new MutationObserver(() => {
      if (!document.getElementById('modal')) { obs.disconnect(); if (!answered) resolve(false); }
    });
    obs.observe(document.getElementById('overlay-root'), { childList: true });
  });
}

// Не даём экрану гаснуть (ночной режим, фокус)
let wakeLock = null;
export async function requestWake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { wakeLock = null; }
}
export function releaseWake() { try { wakeLock?.release(); } catch { /* */ } wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && document.querySelector('.fs[data-wake]')) requestWake();
});

export function daysPicker(name, selected = []) {
  return `<div class="days-pick">${WD_ORDER.map(d => `<label><input type="checkbox" name="${name}" value="${d}" ${selected.includes(d) ? 'checked' : ''}><span>${WD[d]}</span></label>`).join('')}</div>`;
}
