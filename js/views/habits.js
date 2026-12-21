import { state, todayKey, addDays, uid, parseKey } from '../store.js';
import { esc, openModal, closeModal, seg, bar, money, plural, daysPicker, WD, WD_ORDER, toast, num, snapshot, ring, timePick, bindDatePick, askNotify } from '../ui.js';
import { icon } from '../icons.js';
import { grant, revoke, hasGrant, ATTRS, habitXp, gameOn } from '../game.js';
import * as L from '../logic.js';

let tab = 'good';
const dayWord = n => plural(n, ['день', 'дня', 'дней']);
const daysText = h => (!h.days?.length || h.days.length === 7 ? 'каждый день' : WD_ORDER.filter(d => h.days.includes(d)).map(d => WD[d]).join(', '));

const bell = h => (h.remind ? ` · ${icon('bell')} ${h.remind}` : '');

// Плитка привычки для экрана «Сегодня»
export function habitTile(h) {
  const t = todayKey(), done = !!h.log[t], { cur } = L.goodStreak(h);
  return `<button class="habit-tile ${done ? 'on' : ''}" data-act="habitToggle" data-id="${h.id}" data-k="${t}" aria-pressed="${done}">
    ${ring(done ? 1 : 0, { size: 58, w: 4, color: 'var(--acc2)', inner: `<span class="hi">${esc(h.emoji || '✨')}</span>` })}
    <span class="hn">${esc(h.name)}</span><span class="hs">${icon('flame')}${cur}</span></button>`;
}
export function badTile(h) {
  const ok = !!h.log[todayKey()], d = L.cleanDays(h);
  return `<div class="bad-row card"><div class="clean-num sm">${d}</div><div class="grow"><div class="ttl">${dayWord(d)} без «${esc(h.name)}»</div><div class="meta">${h.cost ? 'Сэкономлено ' + money(L.savedMoney(h)) : '🛡️ так держать'}</div></div>
    <button class="btn small ${ok ? 'ok' : 'soft'}" data-act="habitHold" data-id="${h.id}">${ok ? icon('check') + ' Держусь' : icon('shield') + ' Держусь'}</button></div>`;
}

export function goodRow(h) {
  const t = todayKey(), done = !!h.log[t], { cur } = L.goodStreak(h);
  return `<div class="item"><button class="check ${done ? 'on' : ''}" data-act="habitToggle" data-id="${h.id}" data-k="${t}">${icon('check')}</button>
    <div class="grow"><div class="ttl">${esc(h.emoji || '✨')} ${esc(h.name)}</div><div class="meta">🔥 ${cur} ${dayWord(cur)} подряд</div></div></div>`;
}
export function badRow(h) {
  const t = todayKey(), ok = !!h.log[t], d = L.cleanDays(h);
  return `<div class="item"><button class="check ${ok ? 'on' : ''}" data-act="habitHold" data-id="${h.id}">${icon('check')}</button>
    <div class="grow"><div class="ttl">${esc(h.emoji || '🚫')} Без «${esc(h.name)}»</div><div class="meta">🛡️ ${d} ${dayWord(d)} · ${ok ? 'сегодня держусь 💪' : 'отметь, что держишься'}</div></div></div>`;
}

function heat(h) {
  const t = todayKey();
  let cells = '';
  for (let i = 13; i >= 0; i--) {
    const k = addDays(t, -i);
    const sched = L.isScheduled(h, k) && k >= h.created;
    const cls = h.log[k] ? 'on' : h.frozen?.[k] ? 'fz' : sched ? '' : 'off';
    cells += `<i class="${cls}" ${sched || h.log[k] ? `data-act="habitToggle" data-id="${h.id}" data-k="${k}"` : ''} title="${k}"><b>${parseKey(k).getDate()}</b></i>`;
  }
  return `<div class="heat">${cells}</div>`;
}

function goodCard(h) {
  const { cur, best } = L.goodStreak(h);
  const t = todayKey(), done = !!h.log[t];
  return `<div class="card">
    <div class="row"><button class="check big ${done ? 'on' : ''}" data-act="habitToggle" data-id="${h.id}" data-k="${t}">${icon('check')}</button>
      <div class="grow clickable" data-act="habitEdit" data-id="${h.id}"><div class="ttl">${esc(h.emoji || '✨')} ${esc(h.name)}</div><div class="meta">${daysText(h)}${bell(h)} · ${ATTRS[h.attr]?.e || ''} ${ATTRS[h.attr]?.n || ''}</div></div>
      <div class="streak">🔥<b>${cur}</b></div></div>
    ${heat(h)}
    <div class="row meta mt-s"><span>Рекорд: ${best} ${dayWord(best)}</span><span class="grow"></span><span>30 дней: ${Math.round(L.completion(h) * 100)}%</span></div>
  </div>`;
}

function badCard(h) {
  const d = L.cleanDays(h), best = L.bestClean(h), nm = L.nextMilestone(d);
  const prevM = [...L.MILESTONES].reverse().find(m => m <= d) || 0;
  const t = todayKey(), ok = !!h.log[t];
  const saved = L.savedMoney(h);
  return `<div class="card bad-card">
    <div class="row"><div class="grow clickable" data-act="habitEdit" data-id="${h.id}"><div class="ttl">${esc(h.emoji || '🚫')} Без «${esc(h.name)}»</div><div class="meta">с ${parseKey(L.lastSlip(h) || h.created).toLocaleDateString('ru-RU')}${bell(h)}</div></div></div>
    <div class="clean-num">${d}<small> ${dayWord(d)}</small></div>
    <div class="meta">До цели «${nm} ${dayWord(nm)}» осталось ${nm - d}</div>
    ${bar((d - prevM) / (nm - prevM), 'var(--acc2)')}
    <div class="grid3 mt-s">
      <div class="mini"><b>${best}</b><span>рекорд</span></div>
      <div class="mini"><b>${h.slips.length}</b><span>${plural(h.slips.length, ['срыв', 'срыва', 'срывов'])}</span></div>
      <div class="mini"><b>${h.cost ? money(saved) : '—'}</b><span>сэкономлено</span></div>
    </div>
    <div class="row mt">
      <button class="btn grow ${ok ? 'ok' : 'primary'}" data-act="habitHold" data-id="${h.id}">${ok ? '✓ Сегодня держусь' : '💪 Сегодня держусь'}</button>
      <button class="btn ghost" data-act="habitSlip" data-id="${h.id}">Сорвался</button>
    </div>
  </div>`;
}

export function render() {
  const good = L.goodList(), bad = L.badList();
  const list = tab === 'good' ? good : bad;
  const intro = tab === 'good'
    ? 'Нажми на день в ряду, чтобы отметить или снять отметку задним числом.'
    : 'Счётчик дней без привычки. Сорвался — отметь честно и начни заново.';
  return `${seg([['good', `🌱 Полезные ${good.length || ''}`], ['bad', `🚫 Вредные ${bad.length || ''}`]], tab, 'habitTab')}
    <p class="muted small">${intro}</p>
    ${list.length ? list.map(tab === 'good' ? goodCard : badCard).join('') : `<div class="card empty">Пока пусто. ${tab === 'good' ? 'Например: «Зарядка», «Читать 20 минут», «Пить воду».' : 'Например: «Курение», «Сладкое», «Соцсети после 23:00».'}</div>`}
    <button class="btn block primary" data-act="habitNew">＋ ${tab === 'good' ? 'Полезная' : 'Вредная'} привычка</button>`;
}

function habitModal(h) {
  const isNew = !h;
  h ||= { name: '', emoji: tab === 'good' ? '✨' : '🚫', type: tab, attr: tab === 'good' ? 'body' : 'soul', days: [], cost: 0, created: todayKey() };
  openModal({
    title: isNew ? 'Новая привычка' : 'Привычка',
    body: `
      <div class="grid-emoji"><div class="field"><label class="lbl">Иконка</label><input name="emoji" value="${esc(h.emoji)}" maxlength="4"></div>
      <div class="field"><label class="lbl">Название</label><input name="name" value="${esc(h.name)}" required autofocus></div></div>
      <div class="grid2">
        <div class="field"><label class="lbl">Тип</label><select name="type" ${isNew ? '' : 'disabled'}><option value="good" ${h.type === 'good' ? 'selected' : ''}>🌱 Полезная</option><option value="bad" ${h.type === 'bad' ? 'selected' : ''}>🚫 Вредная</option></select></div>
        ${gameOn() ? `<div class="field"><label class="lbl">Сфера</label><select name="attr">${Object.entries(ATTRS).map(([k, a]) => `<option value="${k}" ${k === h.attr ? 'selected' : ''}>${a.e} ${a.n}</option>`).join('')}</select></div>` : `<input type="hidden" name="attr" value="${h.attr}">`}
      </div>
      <div class="only-good field"><label class="lbl">Дни (ничего не выбрано = каждый день)</label>${daysPicker('days', h.days || [])}</div>
      <div class="only-bad">
        <div class="grid2">
          <div class="field"><label class="lbl">Не делаю с</label><input type="date" name="created" value="${h.created}" max="${todayKey()}"></div>
          <div class="field"><label class="lbl">Сколько тратил в день, ${esc(state.settings.currency)}</label><input name="cost" inputmode="decimal" value="${h.cost || ''}" placeholder="например 150"></div>
        </div>
      </div>
      <div class="field"><label class="lbl">Напомнить, если не отмечено</label>${timePick('remind', h.remind)}</div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="habitDelete" data-id="${h.id}">${icon('trash')} Удалить привычку</button>`}`,
    onOpen: f => {
      bindDatePick(f);
      const sync = () => { const v = f.type.value; f.querySelector('.only-good').hidden = v !== 'good'; f.querySelector('.only-bad').hidden = v !== 'bad'; };
      f.type.addEventListener('change', sync); sync();
    },
    onSubmit: (d, f) => {
      if (!d.name.trim()) return false;
      const type = isNew ? d.type : h.type;
      const data = { name: d.name.trim(), emoji: d.emoji || '✨', attr: d.attr, remind: d.remind || null };
      if (data.remind) askNotify();
      if (type === 'good') data.days = new FormData(f).getAll('days').map(Number);
      else {
        data.cost = num(d.cost); data.created = d.created || todayKey();
        // рубежи, пройденные до начала учёта, не дают бонус задним числом
        const pastDays = L.cleanDays({ created: data.created, slips: h.slips || [] });
        data.ms = { ...(h.ms || {}) };
        for (const m of L.MILESTONES) if (m <= pastDays) data.ms[m] = true;
      }
      if (isNew) state.habits.push({ id: uid(), type, created: todayKey(), log: {}, slips: [], frozen: {}, ms: {}, days: [], ...data });
      else Object.assign(h, data);
    },
  });
}

// Снимаем «Держусь» вместе со всем, что за него начислили сегодня, включая бонус за рубеж
function unhold(h, t) {
  delete h.log[t];
  revoke(`hold:${h.id}:${t}`, true);
  for (const m of L.MILESTONES) {
    const key = `ms:${h.id}:${m}:${t}`;
    if (hasGrant(key)) { revoke(key, true); delete h.ms?.[m]; }
  }
}

export const actions = {
  habitTab: ({ v }) => { tab = v; },
  habitNew: () => { habitModal(null); return false; },
  habitEdit: ({ id }) => { habitModal(state.habits.find(h => h.id === id)); return false; },
  habitToggle: ({ id, k }) => {
    const h = state.habits.find(x => x.id === id);
    if (!h || k > todayKey()) return false;
    if (h.log[k]) {
      delete h.log[k];
      revoke(`habit:${h.id}:${k}`, true);
    } else {
      h.log[k] = true;
      grant(`habit:${h.id}:${k}`, habitXp(L.goodStreak(h).cur), `${h.emoji || ''} ${h.name}`, h.attr);
    }
  },
  habitHold: ({ id }) => {
    const h = state.habits.find(x => x.id === id);
    const t = todayKey();
    if (!h) return;
    if (h.log[t]) { unhold(h, t); return; }
    h.log[t] = true;
    grant(`hold:${h.id}:${t}`, 10, `Держусь без «${h.name}»`, h.attr);
    const d = L.cleanDays(h);
    h.ms ||= {};
    for (const m of L.MILESTONES) {
      if (d >= m && !h.ms[m]) {
        h.ms[m] = true;
        grant(`ms:${h.id}:${m}:${t}`, Math.min(300, 20 + m * 3), `${m} ${dayWord(m)} без «${h.name}»! 🏅`, h.attr);
      }
    }
  },
  habitSlip: ({ id }) => {
    const h = state.habits.find(x => x.id === id);
    if (!h) return false;
    const u = snapshot();
    unhold(h, todayKey());
    h.slips.push(todayKey());
    h.ms = {};
    u('Срыв записан. Ничего страшного — каждый день новая попытка 🌱');
  },
  habitDelete: ({ id }) => {
    const h = state.habits.find(x => x.id === id);
    if (!h) return false;
    closeModal();
    const u = snapshot();
    state.habits = state.habits.filter(x => x.id !== id);
    u(`Привычка «${h.name}» удалена`);
  },
};
