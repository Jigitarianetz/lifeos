// Поиск по всем записям: задачи, траты, дневник, привычки, подписки, обзоры недели.
import { state } from '../store.js';
import { esc, fmtDate, money, plural } from '../ui.js';
import { icon } from '../icons.js';
import { morph } from '../morph.js';
import * as L from '../logic.js';

let q = '', kind = 'all', more = {}, fresh = true;
window.addEventListener('hashchange', () => { if (location.hash === '#search') fresh = true; });

const KINDS = [['tasks', 'Задачи'], ['money', 'Деньги'], ['journal', 'Дневник'], ['habits', 'Привычки']];
const FIELDS = { good: 'Хорошее за день', learn: 'Чему научился', grat: 'Благодарность', note: 'Мысли' };
const PAGE = 8;

const norm = s => String(s ?? '').toLowerCase().replace(/ё/g, 'е');
// Отбрасываем окончание, чтобы «подписку» находило «подписка»
const stem = w => { const s = w.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ов|ев|ей|ой|ий|ый|ая|яя|ое|ее|ую|юю|ам|ям|ах|ях|ом|ем|у|ю|а|я|ы|и|е|о|ь)$/, ''); return s.length >= 4 ? s : w; };
const words = () => norm(q).split(/\s+/).filter(Boolean).map(stem);

function find() {
  const ws = words(), out = { tasks: [], money: [], journal: [], habits: [] };
  if (!ws.length) return out;
  const hit = (...parts) => { const s = norm(parts.join(' ')); return ws.every(w => s.includes(w)); };
  for (const x of state.tasks) if (hit(x.title, x.note)) out.tasks.push(x);
  out.tasks.sort((a, b) => (a.done !== b.done ? (a.done ? 1 : -1) : a.done ? (b.doneAt || '').localeCompare(a.doneAt || '') : (a.date || '9').localeCompare(b.date || '9')));
  for (const x of state.tx) { const c = L.catById(x.cat); if (hit(x.note, c.name, x.amount)) out.money.push({ d: x.date, ts: x.ts || 0, x, c }); }
  out.money.sort((a, b) => b.d.localeCompare(a.d) || b.ts - a.ts);
  for (const s of state.subs) if (hit(s.name, s.amount, 'подписка')) out.money.unshift({ d: s.next, s });
  for (const [k, d] of Object.entries(state.days)) {
    for (const e of d.events || []) if (hit(e.text)) out.journal.push({ k, e, label: 'Событие' + (e.t ? ' · ' + e.t : ''), text: e.text });
    for (const [f, label] of Object.entries(FIELDS)) if (d.j?.[f] && hit(d.j[f])) out.journal.push({ k, label, text: d.j[f] });
    const tags = (d.tags || []).filter(t => hit(t));
    if (tags.length) out.journal.push({ k, label: 'Теги', text: tags.join(', ') });
  }
  for (const [a, w] of Object.entries(state.weekly)) { const text = [w.good, w.improve, w.focus].filter(Boolean).join(' · '); if (text && hit(text)) out.journal.push({ k: a, week: true, label: 'Обзор недели', text }); }
  out.journal.sort((a, b) => b.k.localeCompare(a.k));
  for (const h of state.habits) if (hit(h.name)) out.habits.push(h);
  return out;
}

// Подсветка: длинный текст обрезаем вокруг найденного
function mark(text, max = 0) {
  let s = String(text ?? '');
  const ws = words(), low = () => norm(s);
  if (max && s.length > max) {
    const p = Math.max(0, Math.min(...ws.map(w => low().indexOf(w)).filter(i => i >= 0), s.length) - 40);
    s = (p ? '…' : '') + s.slice(p, p + max) + (p + max < s.length ? '…' : '');
  }
  const n = low(), on = new Uint8Array(s.length);
  for (const w of ws) for (let i = n.indexOf(w); i >= 0; i = n.indexOf(w, i + w.length)) {
    let e = i + w.length;
    while (e < n.length && /[а-яa-z]/.test(n[e])) e++; // окончание тоже подсвечиваем
    on.fill(1, i, e);
  }
  let html = '', i = 0;
  while (i < s.length) { let j = i; while (j < s.length && on[j] === on[i]) j++; const part = esc(s.slice(i, j)); html += on[i] ? `<mark>${part}</mark>` : part; i = j; }
  return html;
}

const row = (act, ds, lead, ttl, meta, right = '') => `<div class="item clickable" role="button" tabindex="0" data-act="${act}" ${Object.entries(ds).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}><span class="emoji">${lead}</span><div class="grow"><div class="ttl">${ttl}</div><div class="meta">${meta}</div></div>${right}</div>`;
const ROW = {
  tasks: x => row('taskEdit', { id: x.id }, `<span class="s-dot ${x.done ? 'on' : ''}">${icon('check')}</span>`, mark(x.title), `${x.done ? 'выполнено' + (x.doneAt ? ' · ' + fmtDate(x.doneAt) : '') : x.date ? fmtDate(x.date) : 'без даты'}${x.note && words().some(w => norm(x.note).includes(w)) ? ' · ' + mark(x.note, 90) : ''}`),
  money: m => m.s
    ? row('subEdit', { id: m.s.id }, icon('repeat'), mark(m.s.name), `подписка · оплата ${fmtDate(m.d)}`, `<b>${money(m.s.amount)}</b>`)
    : row('txEdit', { id: m.x.id }, m.c.emoji, mark(m.x.note || m.c.name), `${mark(m.c.name)} · ${fmtDate(m.d)}`, `<b class="${m.x.type === 'inc' ? 'ok' : ''}">${m.x.type === 'inc' ? '+' : '−'}${money(m.x.amount)}</b>`),
  journal: j => (j.e ? row('eventEdit', { id: j.e.id, k: j.k }, icon('mic'), mark(j.text, 160), `${j.label} · ${fmtDate(j.k)}`) : row(j.week ? 'revOpen' : 'jOpen', { k: j.k }, icon(j.week ? 'mirror' : 'book'), mark(j.text, 160), `${j.label} · ${j.week ? 'неделя с ' : ''}${fmtDate(j.k)}`)),
  habits: h => row('habitEdit', { id: h.id }, esc(h.emoji || '✨'), mark(h.name), h.type === 'good' ? 'полезная привычка' : 'вредная привычка'),
};

function results() {
  if (!words().length) return `<div class="empty s-empty">${icon('search')}<b>Ищи по словам или сумме</b>Например: «такси», «стоматолог», «450».<br>Найду в задачах, тратах, дневнике, привычках и подписках.</div>`;
  const r = find(), total = KINDS.reduce((s, [k]) => s + r[k].length, 0);
  if (!total) return `<div class="empty s-empty">${icon('search')}<b>Ничего не нашлось</b>Попробуй одно слово или другую форму.</div>`;
  if (kind !== 'all' && !r[kind].length) kind = 'all';
  const spent = r.money.reduce((s, m) => s + (m.x?.type === 'exp' ? +m.x.amount : 0), 0);
  return `<div class="chips s-kinds">${[['all', 'Всё', total], ...KINDS.map(([k, n]) => [k, n, r[k].length])].filter(x => x[2]).map(([k, n, c]) => `<button class="chip ${kind === k ? 'on' : ''}" data-act="searchKind" data-v="${k}">${n} ${c}</button>`).join('')}</div>
    ${KINDS.filter(([k]) => r[k].length && (kind === 'all' || kind === k)).map(([k, n]) => {
      const lim = more[k] ? 200 : PAGE, rest = r[k].length - lim;
      return `<div class="card" id="s-${k}"><div class="card-h"><h2>${n}</h2><span class="muted small">${k === 'money' && spent ? 'потрачено ' + money(spent) : r[k].length + ' ' + plural(r[k].length, ['запись', 'записи', 'записей'])}</span></div>${r[k].slice(0, lim).map(ROW[k]).join('')}${rest > 0 ? (more[k] ? '<div class="hint">Показаны первые 200. Уточни запрос.</div>' : `<button class="btn small ghost" data-act="searchMore" data-v="${k}">Показать ещё ${rest}</button>`) : ''}</div>`;
    }).join('')}`;
}

export function render() {
  return `<div class="smart s-box">${icon('search')}<input id="s-q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Поиск по всем записям" aria-label="Поиск" value="${esc(q)}" data-input="searchInput"><span id="s-clear" ${q ? '' : 'hidden'}><i class="icon-btn" role="button" tabindex="0" data-act="searchClear" aria-label="Очистить">${icon('close')}</i></span></div>
  <div id="s-out" aria-live="polite">${results()}</div>`;
}
export function mount() {
  if (!fresh) return;
  fresh = false;
  const i = document.getElementById('s-q');
  i?.focus(); i?.select();
}

export const actions = {
  searchInput: (d, el) => {
    q = el.value; more = {}; kind = 'all';
    document.getElementById('s-clear').hidden = !q;
    morph(document.getElementById('s-out'), results());
  },
  searchClear: () => { q = ''; more = {}; kind = 'all'; const i = document.getElementById('s-q'); i.value = ''; i.focus(); },
  searchKind: ({ v }) => { kind = v; },
  searchMore: ({ v }) => { more[v] = true; },
};
