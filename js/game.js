// Геймификация: опыт, уровни, монеты, характеристики, квесты, достижения, заморозки.
import { state, todayKey, addDays } from './store.js';
import { toast } from './ui.js';
import * as L from './logic.js';

export const ATTRS = {
  body: { n: 'Тело', e: '💪', d: 'Сон, спорт, здоровые привычки' },
  mind: { n: 'Разум', e: '🧠', d: 'Фокус, учёба, чтение' },
  disc: { n: 'Дисциплина', e: '🎯', d: 'Задачи и квесты' },
  money: { n: 'Финансы', e: '💰', d: 'Учёт денег и бюджеты' },
  soul: { n: 'Душа', e: '🌿', d: 'Дневник, настроение, отказ от вредного' },
};

const TITLES = ['Новичок', 'Искатель', 'Ученик', 'Практик', 'Целеустремлённый', 'Мастер привычек', 'Стратег', 'Наставник', 'Легенда', 'Архитектор жизни'];
const need = lv => 50 * (lv - 1) * lv; // 2 ур = 100 XP, 3 = 300, 4 = 600, 5 = 1000…

export function levelInfo(xp = state.game.xp) {
  let lv = 1;
  while (xp >= need(lv + 1)) lv++;
  const a = need(lv), b = need(lv + 1);
  return { level: lv, title: TITLES[Math.min(lv - 1, TITLES.length - 1)], into: xp - a, span: b - a, pct: (xp - a) / (b - a) };
}

export const gameOn = () => state.settings.game !== false;

const short = s => (s.length > 42 ? s.slice(0, 40) + '…' : s);

// Каждая награда привязана к ключу действия (например «mood:2026-12-18»).
// Одно действие = одна награда. Отменил действие — награда списывается обратно.
export function grant(key, xp, reason, attr) {
  const g = state.game;
  g.once ||= {};
  if (!xp || g.once[key]) return;
  g.once[key] = { xp, attr, coins: Math.ceil(xp / 5) };
  award(xp, reason, attr, key);
}
export function revoke(key, quiet = false, label = 'Отметка снята') {
  const g = state.game, o = g.once?.[key];
  if (!o) return;
  delete g.once[key];
  const was = levelInfo().level;
  g.xp = Math.max(0, g.xp - o.xp);
  // уровень упал — снимаем и монеты за него, иначе их можно получать снова и снова
  for (let lv = was; lv > levelInfo().level; lv--) {
    const b = g.once['lvl:' + lv];
    if (b) { g.coins = Math.max(0, g.coins - b.coins); delete g.once['lvl:' + lv]; }
  }
  if (o.attr && o.attr in g.attrs) g.attrs[o.attr] = Math.max(0, g.attrs[o.attr] - o.xp);
  g.coins = Math.max(0, g.coins - o.coins);
  g.log = g.log.filter(l => l.k !== key);
  if (!quiet && gameOn()) toast(`${label} · −${o.xp} XP`);
}
export const hasGrant = key => !!state.game.once?.[key];

// Несколько наград подряд показываем одной строкой, чтобы не закрывать экран
let xpQ = [], xpT = null;
function xpToast(xp, reason) {
  xpQ.push({ xp, reason });
  clearTimeout(xpT);
  xpT = setTimeout(() => {
    const q = xpQ; xpQ = [];
    const sum = q.reduce((s, x) => s + x.xp, 0);
    toast(q.length === 1 ? `+${sum} XP · ${short(q[0].reason)}` : `+${sum} XP · ${short(q[0].reason)} и ещё ${q.length - 1}`, 'xp');
  }, 220);
}

export function award(xp, reason, attr, key) {
  if (!xp) return;
  const g = state.game;
  const before = levelInfo().level;
  g.xp = Math.max(0, g.xp + xp);
  if (attr && attr in g.attrs) g.attrs[attr] = Math.max(0, g.attrs[attr] + xp);
  g.coins = Math.max(0, g.coins + Math.sign(xp) * Math.ceil(Math.abs(xp) / 5));
  g.log.push({ d: todayKey(), xp, r: reason, ...(key ? { k: key } : {}) });
  if (g.log.length > 1000) g.log.splice(0, g.log.length - 1000);
  if (xp > 0 && gameOn()) xpToast(xp, reason);
  const after = levelInfo().level;
  if (after > before) {
    g.once ||= {};
    if (!g.once['lvl:' + after]) { g.once['lvl:' + after] = { xp: 0, coins: after * 10 }; g.coins += after * 10; }
    if (gameOn()) toast(`🎉 Уровень ${after}: «${levelInfo().title}»! +${after * 10} 🪙`, 'level');
  }
}

// ---------- Квесты дня ----------
export const QUESTS = [
  { id: 'pomo2', text: 'Проведи 2 помодоро', xp: 30, test: k => L.pomosOn(k) >= 2 },
  { id: 'focus60', text: 'Набери 60 минут фокуса', xp: 35, test: k => L.focusOn(k) >= 60 },
  { id: 'tasks3', text: 'Закрой 3 задачи', xp: 30, test: k => L.tasksDoneOn(k) >= 3 },
  { id: 'mood', text: 'Отметь настроение и энергию', xp: 15, test: k => { const d = L.dayGet(k); return d.mood > 0 && d.energy > 0; } },
  { id: 'journal', text: 'Заполни дневник дня', xp: 25, test: k => { const j = L.dayGet(k).j || {}; return !!(j.good || j.learn || j.grat); } },
  { id: 'event', text: 'Запиши событие дня', xp: 15, test: k => L.dayGet(k).events.length > 0 },
  { id: 'habits', text: 'Выполни все привычки на сегодня', xp: 40, need: () => L.goodToday().length > 0, test: k => { const hs = L.goodToday(); return hs.length > 0 && hs.every(h => h.log[k]); } },
  { id: 'money', text: 'Запиши траты за день', xp: 15, test: k => state.tx.some(x => x.date === k) },
  { id: 'sleep', text: 'Запиши свой сон', xp: 15, test: k => !!L.sleepOn(k) },
  { id: 'hold', text: 'Отметь «держусь» по вредной привычке', xp: 20, need: () => L.badList().length > 0, test: k => L.badList().some(h => h.log[k]) },
];

function hash(str) { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

export function todayQuests() {
  const k = todayKey();
  const q = state.game.quests;
  if (q.date !== k) {
    const pool = QUESTS.filter(x => !x.need || x.need());
    let seed = hash(k);
    const ids = [];
    while (ids.length < 3 && pool.length) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      ids.push(pool.splice(seed % pool.length, 1)[0].id);
    }
    state.game.quests = { date: k, ids, done: [], bonus: false };
  }
  const g = state.game.quests;
  return g.ids.map(id => QUESTS.find(x => x.id === id)).filter(Boolean).map(x => ({ ...x, done: g.done.includes(x.id) }));
}

export function checkQuests() {
  const k = todayKey();
  const qs = todayQuests();
  const q = state.game.quests;
  for (const x of qs) {
    const ok = x.test(k);
    if (!x.done && ok) {
      q.done.push(x.id);
      state.game.questsDone = (state.game.questsDone || 0) + 1;
      grant(`quest:${k}:${x.id}`, x.xp, 'Квест: ' + x.text, 'disc');
    } else if (x.done && !ok && hasGrant(`quest:${k}:${x.id}`)) {
      // условие квеста отменили — квест и его опыт снимаются
      q.done = q.done.filter(id => id !== x.id);
      state.game.questsDone = Math.max(0, (state.game.questsDone || 1) - 1);
      revoke(`quest:${k}:${x.id}`, false, 'Квест снят');
    }
  }
  const all = qs.length && qs.every(x => q.done.includes(x.id));
  if (!q.bonus && all) {
    q.bonus = true;
    grant(`qbonus:${k}`, 50, 'Все квесты дня выполнены!', 'soul');
  } else if (q.bonus && !all && hasGrant(`qbonus:${k}`)) {
    q.bonus = false;
    revoke(`qbonus:${k}`, false, 'Бонус за квесты снят');
  }
}

// ---------- Достижения ----------
const doneCount = () => state.tasks.filter(t => t.done).length;
const maxGood = () => Math.max(0, ...L.goodList().map(h => L.goodStreak(h).best));
const maxClean = () => Math.max(0, ...L.badList().map(h => L.bestClean(h)));
const moodDays = () => Object.values(state.days).filter(d => d.mood > 0).length;
const journalDays = () => Object.values(state.days).filter(d => d.j && (d.j.good || d.j.learn || d.j.grat)).length;
const pomosTotal = () => state.focusLog.filter(f => f.full).length;

export const ACH = [
  { id: 'task1', e: '✅', n: 'Первый шаг', d: 'Выполни первую задачу', t: () => doneCount() >= 1 },
  { id: 'task50', e: '🏗️', n: 'Строитель', d: '50 выполненных задач', t: () => doneCount() >= 50 },
  { id: 'task200', e: '🏰', n: 'Архитектор', d: '200 выполненных задач', t: () => doneCount() >= 200 },
  { id: 'pomo1', e: '🍅', n: 'Первый помидор', d: 'Заверши первое помодоро', t: () => pomosTotal() >= 1 },
  { id: 'focus10', e: '🧘', n: 'Глубокий фокус', d: '10 часов фокуса', t: () => L.focusTotal() >= 600 },
  { id: 'focus50', e: '🚀', n: 'Машина фокуса', d: '50 часов фокуса', t: () => L.focusTotal() >= 3000 },
  { id: 'streak7', e: '🔥', n: 'Неделя огня', d: 'Серия привычки 7 дней', t: () => maxGood() >= 7 },
  { id: 'streak30', e: '🌋', n: 'Железная воля', d: 'Серия привычки 30 дней', t: () => maxGood() >= 30 },
  { id: 'streak100', e: '💎', n: 'Алмазная привычка', d: 'Серия привычки 100 дней', t: () => maxGood() >= 100 },
  { id: 'clean7', e: '🛡️', n: 'Неделя свободы', d: '7 дней без вредной привычки', t: () => maxClean() >= 7 },
  { id: 'clean30', e: '🦅', n: 'Месяц свободы', d: '30 дней без вредной привычки', t: () => maxClean() >= 30 },
  { id: 'clean90', e: '👑', n: 'Новая жизнь', d: '90 дней без вредной привычки', t: () => maxClean() >= 90 },
  { id: 'journal7', e: '📖', n: 'Летописец', d: '7 дней в дневнике', t: () => journalDays() >= 7 },
  { id: 'mood30', e: '🌈', n: 'Знаю себя', d: '30 отметок настроения', t: () => moodDays() >= 30 },
  { id: 'sleep7', e: '😴', n: 'Хранитель сна', d: '7 записей сна', t: () => state.sleep.length >= 7 },
  { id: 'money30', e: '🧾', n: 'Учётчик', d: '30 записанных операций', t: () => state.tx.length >= 30 },
  { id: 'quests10', e: '🗺️', n: 'Искатель приключений', d: 'Выполни 10 квестов', t: () => (state.game.questsDone || 0) >= 10 },
  { id: 'quests100', e: '🧭', n: 'Первопроходец', d: 'Выполни 100 квестов', t: () => (state.game.questsDone || 0) >= 100 },
  { id: 'lvl5', e: '⭐', n: 'Пятый уровень', d: 'Достигни 5 уровня', t: () => levelInfo().level >= 5 },
  { id: 'lvl10', e: '🌟', n: 'Десятый уровень', d: 'Достигни 10 уровня', t: () => levelInfo().level >= 10 },
  { id: 'week1', e: '🔍', n: 'Взгляд назад', d: 'Проведи обзор недели', t: () => Object.values(state.weekly).some(w => w.saved) },
  { id: 'backup', e: '💾', n: 'Предусмотрительный', d: 'Сделай резервную копию', t: () => !!state.settings.lastBackup },
  { id: 'reward', e: '🎁', n: 'Заслужил', d: 'Купи первую награду', t: () => state.game.purchases.length > 0 },
];

export function checkAchievements() {
  const a = state.game.ach;
  for (const x of ACH) {
    let ok = false;
    try { ok = x.t(); } catch { ok = false; }
    if (!a[x.id] && ok) {
      a[x.id] = todayKey();
      if (gameOn()) toast(`🏆 Достижение: ${x.e} ${x.n}`, 'level');
      grant('ach:' + x.id, 50, 'Достижение: ' + x.n, 'soul');
    } else if (a[x.id] && !ok && hasGrant('ach:' + x.id)) {
      // достижение получено случайно и действие отменено — снимаем
      delete a[x.id];
      revoke('ach:' + x.id, true);
    }
  }
}

// ---------- Заморозки серий ----------
export function applyFreezes() {
  const y = addDays(todayKey(), -1);
  for (const h of L.goodList()) {
    if (h.created > y || state.game.freezes <= 0) continue;
    if (L.isScheduled(h, y) && !h.log[y] && !h.frozen?.[y] && L.prevScheduledDone(h, y)) {
      h.frozen = { ...(h.frozen || {}), [y]: true };
      state.game.freezes--;
      setTimeout(() => toast(`❄️ Заморозка спасла серию «${h.name}»`, 'level'), 800);
    }
  }
}

export const habitXp = streak => 5 + Math.min(10, Math.floor(streak / 3));
