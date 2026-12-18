import { state, todayKey } from '../store.js';
import { levelInfo } from '../game.js';
import { icon } from '../icons.js';
import * as L from '../logic.js';

const TILES = [
  ['habits', 'habits', 'Привычки', 'g5', () => { const g = L.goodToday(); return g.length ? `${g.filter(h => h.log[todayKey()]).length}/${g.length} сегодня` : 'полезные и вредные'; }],
  ['journal', 'book', 'Дневник', 'g4', () => 'настроение, события'],
  ['sleep', 'moon', 'Сон', 'g6', () => 'будильник, ночной режим'],
  ['review', 'mirror', 'Обзор недели', 'g3', () => 'итоги и рефлексия'],
  ['profile', 'trophy', 'Профиль', 'g1', () => `уровень ${levelInfo().level} · 🪙 ${state.game.coins}`],
  ['settings', 'settings', 'Настройки', 'g2', () => 'копия данных, тема'],
];
const THEME = { auto: 'Как в системе', dark: 'Тёмная', light: 'Светлая' };

export function render() {
  const on = state.settings.game !== false;
  return `<div class="tile-grid">${TILES.filter(t => on || t[0] !== 'profile').map(([r, ic, n, g, sub], i) => `<a class="tile card" href="#${r}" style="animation-delay:${i * 0.035}s"><span class="qi ${g}">${icon(ic)}</span><div class="ttl">${n}</div><div class="meta">${sub()}</div></a>`).join('')}</div>
  <button class="card row theme-row" data-act="toggleTheme"><span class="qi g7">${icon('sunMoon')}</span><span class="grow left"><span class="ttl">Тема</span><span class="meta block">${THEME[state.settings.theme || 'auto']}</span></span>${icon('next')}</button>
  <button class="card row theme-row" data-act="toggleGame" aria-pressed="${on}"><span class="qi g1">${icon('trophy')}</span><span class="grow left"><span class="ttl">Игра</span><span class="meta block">${on ? 'опыт, монеты, квесты' : 'выключена — только дела'}</span></span><span class="switch ${on ? 'on' : ''}"><i></i></span></button>`;
}
export const actions = {};
