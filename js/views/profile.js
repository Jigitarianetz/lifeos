import { state, todayKey, uid } from '../store.js';
import { esc, bar, openModal, closeModal, toast, num, fmtDate , snapshot } from '../ui.js';
import { levelInfo, ATTRS, ACH, todayQuests } from '../game.js';
import { icon } from '../icons.js';

const FREEZE_COST = 50;

const achTile = a => `<div class="ach ${state.game.ach[a.id] ? 'on' : ''}"><div class="ach-e">${a.e}</div><div class="ach-n">${esc(a.n)}</div><div class="ach-d">${esc(a.d)}</div></div>`;

export function render() {
  const lv = levelInfo(), g = state.game;
  const maxAttr = Math.max(50, ...Object.values(g.attrs));
  const quests = todayQuests();
  const unlocked = ACH.filter(a => g.ach[a.id]).length;
  return `
  <div class="card level-card">
    <div class="lvl-big">${lv.level}</div>
    <div class="grow"><div class="muted small">Уровень ${lv.level}</div><h2>${lv.title}</h2>${bar(lv.pct, 'linear-gradient(90deg,var(--acc),var(--acc2))')}<div class="meta">${lv.into} / ${lv.span} XP до следующего уровня · всего ${g.xp} XP</div></div>
  </div>
  <div class="grid3">
    <div class="mini card"><b>🪙 ${g.coins}</b><span>монеты</span></div>
    <div class="mini card"><b>❄️ ${g.freezes}</b><span>заморозки</span></div>
    <div class="mini card"><b>🏆 ${unlocked}/${ACH.length}</b><span>достижения</span></div>
  </div>

  <div class="card"><div class="card-h"><h2>Характеристики</h2></div>
    ${Object.entries(ATTRS).map(([k, a]) => `<div class="item col"><div class="row"><span>${a.e} <b>${a.n}</b></span><span class="muted small">&nbsp;${a.d}</span><span class="grow"></span><b>${g.attrs[k]}</b></div>${bar(g.attrs[k] / maxAttr)}</div>`).join('')}
  </div>

  <div class="card"><div class="card-h"><h2>Квесты дня</h2><span class="muted small">все 3 = +50 XP</span></div>
    ${quests.map(q => `<div class="quest ${q.done ? 'done' : ''}"><span>${q.done ? '✅' : '⬜'}</span><span class="grow">${q.text}</span><span class="xp">+${q.xp}</span></div>`).join('')}
  </div>

  <div class="card"><div class="card-h"><h2>Магазин наград</h2><button class="btn small ghost" data-act="rewardNew">＋ Своя</button></div>
    <div class="item"><span class="emoji">❄️</span><div class="grow"><div class="ttl">Заморозка серии</div><div class="meta">Автоматически спасёт серию привычки, если пропустишь день</div></div><button class="btn small ${g.coins >= FREEZE_COST && g.freezes < 3 ? 'primary' : 'ghost'}" data-act="buyFreeze">${FREEZE_COST} 🪙</button></div>
    ${g.rewards.map(r => `<div class="item"><span class="emoji">${esc(r.emoji)}</span><div class="grow clickable" data-act="rewardEdit" data-id="${r.id}"><div class="ttl">${esc(r.name)}</div></div><button class="btn small ${g.coins >= r.cost ? 'primary' : 'ghost'}" data-act="buyReward" data-id="${r.id}">${r.cost} 🪙</button></div>`).join('')}
    ${g.purchases.length ? `<div class="meta mt">Последние покупки: ${g.purchases.slice(-5).reverse().map(p => `${esc(p.name)} (${fmtDate(p.d)})`).join(', ')}</div>` : ''}
  </div>

  <div class="card"><div class="card-h"><h2>Достижения</h2><span class="meta">${unlocked} из ${ACH.length}</span></div>
    ${unlocked ? `<div class="ach-grid">${ACH.filter(a => g.ach[a.id]).map(achTile).join('')}</div>` : '<div class="empty">Первое достижение — за первую выполненную задачу</div>'}
    <details class="more-f mt-s"><summary>Ещё не получены: ${ACH.length - unlocked}</summary><div class="ach-grid">${ACH.filter(a => !g.ach[a.id]).map(achTile).join('')}</div></details>
  </div>

  <details class="card more-f"><summary><b>Как зарабатывать опыт</b></summary>
    <div class="rules">
      <div>✅ Задача: <b>+10 / 15 / 25</b> (по приоритету)</div>
      <div>🌱 Привычка: <b>+5…15</b> — чем длиннее серия, тем больше</div>
      <div>🛡️ «Держусь» по вредной: <b>+10</b>, рубежи 1/3/7/30/90… дней — большой бонус</div>
      <div>🍅 Помодоро: <b>+15</b></div>
      <div>📖 Дневник, настроение, события: <b>+5…10</b></div>
      <div>😴 Сон записан: <b>+10</b>, выспался — ещё <b>+10</b>, встал без «отложить» — <b>+15</b></div>
      <div>💰 Записанная операция: <b>+3</b></div>
      <div>🗺️ Квест: <b>+15…40</b>, все три — ещё <b>+50</b></div>
      <div>🪞 Обзор недели: <b>+30</b> · 🏆 Достижение: <b>+50</b></div>
      <div>⬆️ Новый уровень: <b>+10 🪙 × уровень</b></div>
    </div>
  </details>

  <div class="card" id="history"><div class="card-h"><h2>За что начислено</h2></div>
    <div class="meta mb">Снял отметку или удалил запись — награда списывается.</div>
    ${g.log.slice(-8).reverse().map(l => `<div class="item"><span class="muted small">${fmtDate(l.d)}</span><div class="grow ellipsis">${esc(l.r)}</div><b class="${l.xp > 0 ? 'ok' : 'bad'}">${l.xp > 0 ? '+' : ''}${l.xp} XP</b>${l.xp > 0 ? `<span class="muted small">🪙${Math.ceil(l.xp / 5)}</span>` : ''}</div>`).join('') || '<div class="empty">Пока пусто</div>'}
  </div>`;
}

function rewardModal(r) {
  const isNew = !r;
  r ||= { name: '', emoji: '🎁', cost: 100 };
  openModal({
    title: isNew ? 'Своя награда' : 'Награда',
    body: `<div class="grid-emoji"><div class="field"><label class="lbl">Иконка</label><input name="emoji" value="${esc(r.emoji)}" maxlength="4"></div>
      <div class="field"><label class="lbl">Награда</label><input name="name" value="${esc(r.name)}" placeholder="Кино, новая книга, вечер без дел…" autofocus required></div></div>
      <div class="field"><label class="lbl">Цена в монетах</label><input name="cost" inputmode="numeric" value="${r.cost}"></div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="rewardDelete" data-id="${r.id}">Удалить</button>`}`,
    onSubmit: d => {
      if (!d.name.trim()) return false;
      const data = { name: d.name.trim(), emoji: d.emoji || '🎁', cost: Math.max(1, Math.round(num(d.cost))) };
      if (isNew) state.game.rewards.push({ id: uid(), ...data }); else Object.assign(r, data);
    },
  });
}

export const actions = {
  rewardNew: () => { rewardModal(null); return false; },
  rewardEdit: ({ id }) => { rewardModal(state.game.rewards.find(r => r.id === id)); return false; },
  rewardDelete: ({ id }) => { closeModal(); const u = snapshot(); state.game.rewards = state.game.rewards.filter(r => r.id !== id); u('Награда удалена'); },
  buyReward: ({ id }) => {
    const r = state.game.rewards.find(x => x.id === id);
    if (!r) return false;
    if (state.game.coins < r.cost) { toast(`Не хватает ${r.cost - state.game.coins} 🪙 — продолжай в том же духе!`); return false; }
    const u = snapshot();
    state.game.coins -= r.cost;
    state.game.purchases.push({ name: r.name, cost: r.cost, d: todayKey() });
    u(`🎉 Наслаждайся: ${r.name}! −${r.cost} 🪙`);
  },
  buyFreeze: () => {
    const g = state.game;
    if (g.freezes >= 3) { toast('Можно держать не больше 3 заморозок'); return false; }
    if (g.coins < FREEZE_COST) { toast(`Нужно ${FREEZE_COST} 🪙`); return false; }
    const u = snapshot();
    g.coins -= FREEZE_COST; g.freezes++;
    u(`❄️ Заморозка куплена, −${FREEZE_COST} 🪙`);
  },
};
