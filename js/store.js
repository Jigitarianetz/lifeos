// Хранилище: всё состояние приложения живёт в localStorage одним JSON.
import { syncInto } from './merge.js';

export const KEY = 'lifeos.v1';

export const hooks = { refresh() {} };
let saveFailed = false;

export const pad = n => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => dateKey(new Date());
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dateKey(d); };
export const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
export const monthKey = (k = todayKey()) => k.slice(0, 7);
export const timeHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const DEFAULT_CATS = [
  { id: 'food', name: 'Продукты', emoji: '🛒', limit: 0 },
  { id: 'cafe', name: 'Кафе и еда вне дома', emoji: '☕', limit: 0 },
  { id: 'transport', name: 'Транспорт', emoji: '🚕', limit: 0 },
  { id: 'home', name: 'Жильё и коммуналка', emoji: '🏠', limit: 0 },
  { id: 'shop', name: 'Покупки', emoji: '🛍️', limit: 0 },
  { id: 'health', name: 'Здоровье', emoji: '💊', limit: 0 },
  { id: 'fun', name: 'Развлечения', emoji: '🎮', limit: 0 },
  { id: 'comm', name: 'Связь и подписки', emoji: '📱', limit: 0 },
  { id: 'edu', name: 'Обучение', emoji: '📚', limit: 0 },
  { id: 'gift', name: 'Подарки', emoji: '🎁', limit: 0 },
  { id: 'bad', name: 'Вредные привычки', emoji: '🚬', limit: 0 },
  { id: 'other', name: 'Другое', emoji: '📦', limit: 0 },
];
export const DEFAULT_INC = [
  { id: 'salary', name: 'Зарплата', emoji: '💼' },
  { id: 'side', name: 'Подработка', emoji: '💸' },
  { id: 'giftin', name: 'Подарок', emoji: '🎁' },
  { id: 'incother', name: 'Другое', emoji: '➕' },
];

function defaults() {
  return {
    version: 1,
    created: todayKey(),
    settings: {
      name: '', currency: 'сом', monthlyBudget: 0,
      pomo: { work: 25, short: 5, long: 15, every: 4, autoNext: true },
      lastBackup: null, noiseVol: 0.4, musicVol: 0.7,
    },
    tasks: [], habits: [], tx: [],
    cats: DEFAULT_CATS.map(c => ({ ...c })), incCats: DEFAULT_INC.map(c => ({ ...c })),
    subs: [], days: {}, customTags: [],
    sleep: [], sleepSession: null, alarms: [],
    focusLog: [],
    pomoRun: { phase: 'work', running: false, endAt: 0, remaining: null, cycle: 0, taskId: null },
    game: {
      xp: 0, coins: 0, attrs: { body: 0, mind: 0, disc: 0, money: 0, soul: 0 },
      log: [], ach: {}, freezes: 1, questsDone: 0,
      quests: { date: null, ids: [], done: [], bonus: false },
      rewards: [
        { id: 'r1', name: 'Серия любимого сериала', emoji: '📺', cost: 60 },
        { id: 'r2', name: 'Вкусный десерт', emoji: '🍰', cost: 80 },
        { id: 'r3', name: 'Час игр без чувства вины', emoji: '🎮', cost: 120 },
      ],
      purchases: [],
    },
    weekly: {},
    reminded: { date: null, keys: [] },
  };
}

function migrate(s) {
  const d = defaults();
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  s.settings = { ...d.settings, ...s.settings, pomo: { ...d.settings.pomo, ...(s.settings.pomo || {}) } };
  s.game = { ...d.game, ...s.game, attrs: { ...d.game.attrs, ...(s.game.attrs || {}) } };
  s.pomoRun = { ...d.pomoRun, ...s.pomoRun };
  return s;
}

let lastRaw = null; // то, что последним прочитали или записали
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) { const s = migrate(JSON.parse(raw)); lastRaw = raw; return s; }
  } catch (e) {
    console.error('Не удалось прочитать данные', e);
    try { if (raw) localStorage.setItem(KEY + '.broken', raw); } catch { /* нет места */ }
  }
  return defaults();
}

export const state = load();

export function save() {
  try {
    const s = JSON.stringify(state);
    if (s !== lastRaw) { localStorage.setItem(KEY, s); lastRaw = s; }
    hooks.afterSave?.();
  }
  catch (e) { console.error('Не удалось сохранить', e); if (!saveFailed) { saveFailed = true; hooks.saveError?.(); } }
}
// Другая вкладка изменила данные — забираем их, чтобы не затереть своим сохранением
export function pull() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw || raw === lastRaw) return false;
    syncInto(state, migrate(JSON.parse(raw)));
    lastRaw = raw;
    return true;
  } catch (e) { console.error('Не удалось обновить данные', e); return false; }
}
export function commit() { save(); hooks.refresh(); }

export function replaceState(next) {
  const m = migrate(next);
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, m);
  save();
}
export function resetState() { replaceState(defaults()); }
