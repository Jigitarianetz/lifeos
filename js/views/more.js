import { state } from '../store.js';
import { levelInfo } from '../game.js';

const TILES = [
  ['journal', '📖', 'Дневник и настроение', 'События, теги, голосовые заметки, что на тебя влияет'],
  ['sleep', '😴', 'Сон и будильник', 'Ночной режим, будильники, статистика сна'],
  ['review', '🪞', 'Обзор недели', 'Итоги, сравнение с прошлой неделей, рефлексия'],
  ['profile', '🏆', 'Профиль и награды', 'Уровень, характеристики, достижения, магазин наград'],
  ['settings', '⚙️', 'Настройки и копия данных', 'Резервная копия, перенос данных, установка'],
];

export function render() {
  const lv = levelInfo();
  return `<div class="tiles">${TILES.map(([r, e, n, d]) => `<a class="tile card" href="#${r}"><span class="tile-e">${e}</span><div><div class="ttl">${n}</div><div class="meta">${d}</div></div></a>`).join('')}</div>
  <p class="muted small center">Уровень ${lv.level} · ${state.game.xp} XP · 🪙 ${state.game.coins}</p>`;
}
export const actions = {};
