import { state, todayKey, monthKey, uid, parseKey, daysBetween } from '../store.js';
import { esc, openModal, closeModal, seg, bar, money, moneyHtml, bars, fmtDate, num, toast, snapshot, datePick, bindDatePick, askNotify } from '../ui.js';
import { icon } from '../icons.js';
import { grant, revoke } from '../game.js';
import * as L from '../logic.js';

let tab = 'overview';
let mk = monthKey();

const monthName = k => parseKey(k + '-01').toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
const shiftMonth = (k, n) => { const d = parseKey(k + '-01'); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

function overview() {
  const list = L.monthTx(mk);
  const { inc, exp, bal } = L.totals(list);
  const cats = L.byCat(list);
  const isCur = mk === monthKey();
  const B = +state.settings.monthlyBudget || 0;
  const dim = L.daysInMonth(mk);
  const today = +todayKey().slice(8);
  let budget = '';
  if (B && isCur) {
    const left = B - exp, daysLeft = dim - today + 1;
    budget = `<div class="card"><div class="card-h"><h2>Бюджет месяца</h2><span class="muted">${money(B)}</span></div>
      ${bar(exp / B, exp > B ? 'var(--bad)' : exp > B * 0.8 ? 'var(--warn)' : 'var(--ok)')}
      <div class="row meta mt-s"><span>Осталось: <b class="${left < 0 ? 'bad' : ''}">${money(left)}</b></span><span class="grow"></span><span>≈ ${money(Math.max(0, left) / daysLeft)} в день</span></div></div>`;
  }
  const catRows = Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([id, v]) => {
    const c = L.catById(id), lim = +c.limit || 0;
    return `<div class="item col"><div class="row"><span>${c.emoji} ${esc(c.name)}</span><span class="grow"></span><b>${money(v)}</b>${lim ? `<span class="muted small">&nbsp;/ ${money(lim)}</span>` : ''}</div>
      ${bar(lim ? v / lim : v / exp, lim ? (v > lim ? 'var(--bad)' : v > lim * 0.8 ? 'var(--warn)' : 'var(--ok)') : 'var(--acc)')}</div>`;
  }).join('');
  const daily = [];
  for (let i = 1; i <= dim; i++) {
    const k = `${mk}-${String(i).padStart(2, '0')}`;
    daily.push({ label: k, short: i % 5 === 0 || i === 1 ? String(i) : '', value: L.totals(list.filter(x => x.date === k)).exp });
  }
  const savedAll = L.badList().reduce((s, h) => s + L.savedMoney(h), 0);
  return `
    <div class="grid3">
      <div class="mini card"><span>Доходы</span><b class="ok">${moneyHtml(inc)}</b></div>
      <div class="mini card"><span>Расходы</span><b class="bad">${moneyHtml(exp)}</b></div>
      <div class="mini card"><span>Остаток</span><b class="${bal < 0 ? 'bad' : ''}">${moneyHtml(bal)}</b></div>
    </div>
    ${budget}
    <div class="card"><div class="card-h"><h2>Расходы по категориям</h2></div>${catRows || '<div class="empty">Расходов в этом месяце пока нет</div>'}</div>
    <div class="card"><div class="card-h"><h2>По дням</h2></div>${bars(daily, { fmt: v => Math.round(v), h: 100 })}</div>
    ${savedAll > 0 ? `<div class="card"><div class="card-h"><h2>Сэкономлено на отказе от вредного</h2><b class="ok">${money(savedAll)}</b></div><div class="meta">Считается по стоимости вредной привычки в день × дни без неё.</div></div>` : ''}`;
}

function ops() {
  const list = L.monthTx(mk).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  if (!list.length) return '<div class="card empty">В этом месяце операций нет. Нажми «＋ Операция».</div>';
  const groups = {};
  for (const x of list) (groups[x.date] ||= []).push(x);
  return Object.entries(groups).map(([k, arr]) => {
    const t = L.totals(arr);
    return `<div class="card"><div class="card-h"><h2>${fmtDate(k)}</h2><span class="muted">${t.exp ? '−' + money(t.exp) : ''}${t.inc ? ' +' + money(t.inc) : ''}</span></div>
    ${arr.map(x => { const c = L.catById(x.cat); return `<div class="item clickable" data-act="txEdit" data-id="${x.id}"><span class="emoji">${c.emoji}</span><div class="grow"><div class="ttl">${esc(x.note || c.name)}</div><div class="meta">${esc(c.name)}</div></div><b class="${x.type === 'inc' ? 'ok' : ''}">${x.type === 'inc' ? '+' : '−'}${money(x.amount)}</b></div>`; }).join('')}</div>`;
  }).join('');
}

function budgets() {
  const cats = L.byCat(L.monthTx(mk));
  return `<div class="card"><div class="card-h"><h2>Общий бюджет на месяц</h2><button class="btn small ghost" data-act="budgetEdit">Изменить</button></div>
      <div class="meta">${state.settings.monthlyBudget ? money(state.settings.monthlyBudget) : 'Не задан — задай, чтобы видеть, сколько можно тратить в день'}</div></div>
    <div class="card"><div class="card-h"><h2>Лимиты по категориям</h2><button class="btn small ghost" data-act="catNew">＋ Категория</button></div>
    ${state.cats.map(c => {
      const v = cats[c.id] || 0, lim = +c.limit || 0;
      return `<div class="item col clickable" data-act="catEdit" data-id="${c.id}"><div class="row"><span>${c.emoji} ${esc(c.name)}</span><span class="grow"></span><span class="${lim && v > lim ? 'bad' : ''}">${money(v)}</span><span class="muted small">&nbsp;/ ${lim ? money(lim) : 'без лимита'}</span></div>
      ${lim ? bar(v / lim, v > lim ? 'var(--bad)' : v > lim * 0.8 ? 'var(--warn)' : 'var(--ok)') : ''}</div>`;
    }).join('')}</div>`;
}

function subs() {
  const t = todayKey();
  const list = [...state.subs].sort((a, b) => a.next.localeCompare(b.next));
  const monthly = list.reduce((s, x) => s + L.subMonthly(x), 0);
  const per = { month: 'в месяц', year: 'в год', week: 'в неделю' };
  return `<div class="card"><div class="card-h"><h2>Подписки и регулярные платежи</h2></div>
    <div class="meta">Всего ≈ <b>${money(monthly)}</b> в месяц · ${money(monthly * 12)} в год</div></div>
    ${list.length ? `<div class="card">${list.map(x => {
      const dd = daysBetween(t, x.next);
      const when = dd < 0 ? `<span class="bad">просрочено ${-dd} дн.</span>` : dd === 0 ? '<span class="warn">сегодня</span>' : dd <= 3 ? `<span class="warn">через ${dd} дн.</span>` : fmtDate(x.next);
      return `<div class="item"><div class="grow clickable" data-act="subEdit" data-id="${x.id}"><div class="ttl">${esc(x.name)}</div><div class="meta">${money(x.amount)} ${per[x.period]} · ${when}</div></div>
        <button class="btn small ${dd <= 0 ? 'primary' : 'ghost'}" data-act="subPay" data-id="${x.id}">Оплачено</button></div>`;
    }).join('')}</div>` : '<div class="card empty">Добавь подписки (музыка, облако, телефон, аренда) — приложение напомнит за 3 дня и в день оплаты.</div>'}
    <button class="btn block ghost" data-act="subNew">＋ Подписка / платёж</button>`;
}

export function render() {
  const body = { overview, ops, budgets, subs }[tab]();
  return `${seg([['overview', 'Обзор'], ['ops', 'Операции'], ['budgets', 'Бюджеты'], ['subs', 'Подписки']], tab, 'finTab')}
    ${tab !== 'subs' ? `<div class="month-nav"><button class="icon-btn" data-act="finMonth" data-v="-1">${icon('back')}</button><b>${monthName(mk)}</b><button class="icon-btn" data-act="finMonth" data-v="1" ${mk >= monthKey() ? 'disabled' : ''}>${icon('next')}</button></div>` : ''}
    ${body}
    <button class="btn block primary" data-act="txNew">${icon('plus')} Операция</button>`;
}

function catTiles(type, sel) {
  const list = type === 'inc' ? state.incCats : state.cats;
  if (!list.some(c => c.id === sel)) sel = list[0]?.id;
  return list.map(c => `<label class="cat-tile"><input type="radio" name="cat" value="${c.id}" ${c.id === sel ? 'checked' : ''}><span><b>${c.emoji}</b>${esc(c.name)}</span></label>`).join('');
}
// Последняя категория расходов — чаще всего нужна снова
const lastCat = type => [...state.tx].reverse().find(x => x.type === type)?.cat;

function catOptions(type, sel) {
  const list = type === 'inc' ? state.incCats : state.cats;
  return list.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.emoji} ${esc(c.name)}</option>`).join('');
}

export function txModal(x, preset = {}) {
  const isNew = !x;
  x ||= { type: 'exp', amount: '', cat: null, note: '', date: todayKey(), ...preset };
  const cur = esc(state.settings.currency);
  openModal({
    title: isNew ? 'Новая операция' : 'Операция',
    cls: 'tx-modal',
    body: `
      <div class="seg type-seg"><label><input type="radio" name="type" value="exp" ${x.type === 'exp' ? 'checked' : ''}><span>Расход</span></label><label><input type="radio" name="type" value="inc" ${x.type === 'inc' ? 'checked' : ''}><span>Доход</span></label></div>
      <div class="amount-box"><input name="amount" inputmode="decimal" value="${x.amount}" required autofocus placeholder="0" autocomplete="off" aria-label="Сумма"><span>${cur}</span></div>
      <div class="cat-grid"></div>
      <div class="field"><input name="note" value="${esc(x.note)}" placeholder="Комментарий: обед, такси домой…" autocomplete="off"></div>
      <div class="field">${datePick('date', x.date, { none: false, past: true })}</div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="txDelete" data-id="${x.id}">${icon('trash')} Удалить операцию</button>`}`,
    onOpen: f => {
      bindDatePick(f);
      const grid = f.querySelector('.cat-grid');
      let picked = { exp: x.type === 'exp' ? x.cat : null, inc: x.type === 'inc' ? x.cat : null };
      const sync = () => {
        const type = f.querySelector('[name=type]:checked').value;
        grid.innerHTML = catTiles(type, picked[type] || lastCat(type));
        f.querySelector('.amount-box').classList.toggle('inc', type === 'inc');
      };
      grid.addEventListener('change', e => { picked[f.querySelector('[name=type]:checked').value] = e.target.value; });
      f.querySelectorAll('[name=type]').forEach(r => r.addEventListener('change', sync));
      sync();
    },
    submitText: isNew ? 'Записать' : 'Сохранить',
    onSubmit: d => {
      const amount = num(d.amount);
      if (amount <= 0) { toast('Введи сумму'); return false; }
      const data = { type: d.type, amount, cat: d.cat || (d.type === 'inc' ? 'incother' : 'other'), note: d.note.trim(), date: d.date || todayKey() };
      if (isNew) {
        const id = uid();
        state.tx.push({ id, ts: Date.now(), ...data });
        const todayCount = state.tx.filter(t => t.date === todayKey()).length;
        if (todayCount <= 5) grant('tx:' + id, 3, 'Операция записана', 'money');
        const c = state.cats.find(c => c.id === data.cat);
        if (data.type === 'exp' && c?.limit) {
          const spent = L.byCat(L.monthTx(data.date.slice(0, 7)))[c.id] || 0;
          if (spent > c.limit) setTimeout(() => toast(`⚠️ Лимит «${c.name}» превышен: ${money(spent)} из ${money(c.limit)}`, 'warn'), 400);
          else if (spent > c.limit * 0.8) setTimeout(() => toast(`Осторожно: «${c.name}» — ${Math.round(spent / c.limit * 100)}% лимита`, 'warn'), 400);
        }
      } else Object.assign(x, data);
    },
  });
}

function catModal(c) {
  const isNew = !c;
  c ||= { name: '', emoji: '🏷️', limit: 0 };
  openModal({
    title: isNew ? 'Новая категория' : 'Категория',
    body: `<div class="grid-emoji"><div class="field"><label class="lbl">Иконка</label><input name="emoji" value="${esc(c.emoji)}" maxlength="4"></div>
      <div class="field"><label class="lbl">Название</label><input name="name" value="${esc(c.name)}" required autofocus></div></div>
      <div class="field"><label class="lbl">Лимит в месяц, ${esc(state.settings.currency)} (0 — без лимита)</label><input name="limit" inputmode="decimal" value="${c.limit || ''}"></div>
      ${isNew || c.id === 'other' ? '' : `<button type="button" class="btn danger small" data-act="catDelete" data-id="${c.id}">${icon('trash')} Удалить категорию</button>`}`,
    onSubmit: d => {
      if (!d.name.trim()) return false;
      const data = { name: d.name.trim(), emoji: d.emoji || '🏷️', limit: num(d.limit) };
      if (isNew) state.cats.push({ id: uid(), ...data }); else Object.assign(c, data);
    },
  });
}

function subModal(s) {
  const isNew = !s;
  s ||= { name: '', amount: '', period: 'month', next: todayKey(), cat: 'comm' };
  openModal({
    title: isNew ? 'Новая подписка' : 'Подписка',
    body: `<div class="field"><label class="lbl">Название</label><input name="name" value="${esc(s.name)}" placeholder="Spotify, интернет, аренда…" required autofocus></div>
      <div class="grid2"><div class="field"><label class="lbl">Сумма</label><input name="amount" inputmode="decimal" value="${s.amount}"></div>
      <div class="field"><label class="lbl">Период</label><select name="period"><option value="month" ${s.period === 'month' ? 'selected' : ''}>Каждый месяц</option><option value="year" ${s.period === 'year' ? 'selected' : ''}>Каждый год</option><option value="week" ${s.period === 'week' ? 'selected' : ''}>Каждую неделю</option></select></div></div>
      <div class="grid2"><div class="field"><label class="lbl">Следующая оплата</label><input type="date" name="next" value="${s.next}"></div>
      <div class="field"><label class="lbl">Категория</label><select name="cat">${catOptions('exp', s.cat)}</select></div></div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="subDelete" data-id="${s.id}">${icon('trash')} Удалить</button>`}`,
    onSubmit: d => {
      if (!d.name.trim() || num(d.amount) <= 0) { toast('Заполни название и сумму'); return false; }
      const data = { name: d.name.trim(), amount: num(d.amount), period: d.period, next: d.next || todayKey(), cat: d.cat, anchor: +(d.next || todayKey()).slice(8) };
      if (isNew) state.subs.push({ id: uid(), ...data }); else Object.assign(s, data);
      if (state.settings.subRemind !== false) askNotify();
    },
  });
}

export const actions = {
  finTab: ({ v }) => { tab = v; },
  finMonth: ({ v }) => { mk = shiftMonth(mk, +v); if (mk > monthKey()) mk = monthKey(); },
  txNew: () => { txModal(null); return false; },
  txEdit: ({ id }) => { txModal(state.tx.find(x => x.id === id)); return false; },
  txDelete: ({ id }) => {
    const x = state.tx.find(t => t.id === id);
    if (!x) return false;
    closeModal();
    const u = snapshot();
    state.tx = state.tx.filter(t => t.id !== id);
    revoke('tx:' + id, true);
    u(`Операция ${x.type === 'inc' ? '+' : '−'}${money(x.amount)} удалена`);
  },
  budgetEdit: () => {
    openModal({
      title: 'Бюджет на месяц',
      body: `<div class="field"><label class="lbl">Сколько готов тратить в месяц, ${esc(state.settings.currency)} (0 — не считать)</label><input name="b" inputmode="decimal" value="${state.settings.monthlyBudget || ''}" autofocus></div>`,
      onSubmit: d => { state.settings.monthlyBudget = num(d.b); },
    });
    return false;
  },
  catNew: () => { catModal(null); return false; },
  catEdit: ({ id }) => { catModal(state.cats.find(c => c.id === id)); return false; },
  catDelete: ({ id }) => {
    const c = state.cats.find(c => c.id === id);
    if (!c || id === 'other') return false;
    closeModal();
    const u = snapshot();
    state.cats = state.cats.filter(c => c.id !== id);
    let n = 0;
    for (const x of state.tx) if (x.cat === id) { x.cat = 'other'; n++; }
    for (const x of state.subs) if (x.cat === id) x.cat = 'other';
    u(`Категория «${c.name}» удалена${n ? `, ${n} операц. перенесено в «Другое»` : ''}`);
  },
  subNew: () => { subModal(null); return false; },
  subEdit: ({ id }) => { subModal(state.subs.find(s => s.id === id)); return false; },
  subDelete: ({ id }) => {
    const x = state.subs.find(s => s.id === id);
    if (!x) return false;
    closeModal();
    const u = snapshot();
    state.subs = state.subs.filter(s => s.id !== id);
    u(`Подписка «${x.name}» удалена`);
  },
  subPay: ({ id }) => {
    const s = state.subs.find(x => x.id === id);
    if (!s) return;
    const u = snapshot();
    const txId = uid();
    state.tx.push({ id: txId, ts: Date.now(), type: 'exp', amount: s.amount, cat: s.cat || 'comm', note: s.name, date: todayKey() });
    s.next = L.advanceDate(s.next, s.period, s.anchor);
    grant('tx:' + txId, 3, 'Платёж учтён', 'money');
    u(`Оплачено: ${s.name} − ${money(s.amount)}. Дальше: ${fmtDate(s.next)}`);
  },
};
