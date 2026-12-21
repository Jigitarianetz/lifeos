// Слияние данных: точечная отмена и обмен между вкладками.
const isObj = v => v !== null && typeof v === 'object';
const eq = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const clone = v => (isObj(v) ? JSON.parse(JSON.stringify(v)) : v);
const allIds = a => a.every(x => isObj(x) && x.id != null);
// Счётчики возвращаем на разницу, а не к старому значению: после действия они могли вырасти
const COUNTERS = new Set(['xp', 'coins', 'freezes', 'questsDone', 'body', 'mind', 'disc', 'money', 'soul']);

// Отменяет только то, что изменило действие (before → after), и сохраняет всё, что сделано позже (cur)
export function revert(before, after, cur, key = '') {
  if (eq(before, after)) return cur;
  if (Array.isArray(before) && Array.isArray(after) && Array.isArray(cur)) return revertArray(before, after, cur);
  if (isObj(before) && isObj(after) && isObj(cur)) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const b = k in before, a = k in after, c = k in cur;
      if (b && a) { if (c) cur[k] = revert(before[k], after[k], cur[k], k); }
      else if (b) { if (!c) cur[k] = clone(before[k]); }
      else if (c && eq(cur[k], after[k])) delete cur[k];
    }
    return cur;
  }
  if (eq(cur, after)) return clone(before);
  if (COUNTERS.has(key) && [before, after, cur].every(v => typeof v === 'number')) return Math.max(0, cur + before - after);
  return cur; // значение успели изменить ещё раз — оставляем новое
}

function revertArray(before, after, cur) {
  if (allIds(before) && allIds(after) && allIds(cur)) {
    const B = new Map(before.map(x => [x.id, x])), A = new Map(after.map(x => [x.id, x]));
    const out = cur.filter(x => B.has(x.id) || !A.has(x.id));
    for (const x of out) if (B.has(x.id) && A.has(x.id)) revert(B.get(x.id), A.get(x.id), x);
    before.forEach((x, i) => { if (!A.has(x.id) && !out.some(o => o.id === x.id)) out.splice(Math.min(i, out.length), 0, clone(x)); });
    return out;
  }
  const minus = (x, y) => { const rest = y.map(v => JSON.stringify(v)); return x.map((v, i) => ({ v, i })).filter(({ v }) => { const p = rest.indexOf(JSON.stringify(v)); if (p < 0) return true; rest.splice(p, 1); return false; }); };
  const out = [...cur];
  for (const { v } of minus(after, before)) { const s = JSON.stringify(v), p = out.map(o => JSON.stringify(o)).lastIndexOf(s); if (p >= 0) out.splice(p, 1); }
  for (const { v, i } of minus(before, after)) out.splice(Math.min(i, out.length), 0, clone(v));
  return out;
}

// Переносит данные из другой вкладки в текущие объекты. Сами объекты остаются прежними,
// поэтому открытое окно редактирования не «отрывается» от своей записи.
export function syncInto(cur, next) {
  if (Array.isArray(next)) {
    const old = new Map(cur.filter(x => isObj(x) && x.id != null).map(x => [x.id, x]));
    const out = next.map(n => (isObj(n) && old.has(n.id) ? syncInto(old.get(n.id), n) : n));
    cur.length = 0;
    for (const x of out) cur.push(x);
    return cur;
  }
  const old = { ...cur };
  for (const k of Object.keys(cur)) delete cur[k]; // порядок ключей — как в источнике
  for (const [k, n] of Object.entries(next)) {
    const o = old[k];
    cur[k] = isObj(n) && isObj(o) && Array.isArray(n) === Array.isArray(o) ? syncInto(o, n) : n;
  }
  return cur;
}
