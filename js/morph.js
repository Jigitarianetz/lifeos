// Мягкая перерисовка: вместо замены всего экрана меняем только то, что изменилось.
// Элементы остаются на месте, поэтому работают плавные переходы (галочки, кольца,
// полоски), не сбивается прокрутка и фокус в полях ввода.

const keyOf = n => {
  if (n.nodeType !== 1) return null;
  if (n.id) return '#' + n.id;
  const id = n.getAttribute('data-id');
  return id ? `${n.nodeName}|${id}|${n.getAttribute('data-act') || ''}` : null;
};
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;

function patchNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const tag = a.nodeName;
  // атрибуты
  for (const { name } of [...a.attributes]) {
    if (!b.hasAttribute(name) && !(tag === 'DETAILS' && name === 'open') && name !== 'style-keep') a.removeAttribute(name);
  }
  for (const { name, value } of [...b.attributes]) {
    if (tag === 'DETAILS' && name === 'open') continue;
    if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  }
  // свойства полей формы живут отдельно от атрибутов
  if (tag === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') { if (a.checked !== b.hasAttribute('checked')) a.checked = b.hasAttribute('checked'); }
    else if (a.type !== 'file' && a !== document.activeElement) { const v = b.getAttribute('value') ?? ''; if (a.value !== v) a.value = v; }
    return;
  }
  if (tag === 'TEXTAREA') { if (a !== document.activeElement && a.value !== b.value) a.value = b.value; return; }
  patchChildren(a, b);
  if (tag === 'SELECT' && a !== document.activeElement) {
    const sel = [...b.options].findIndex(o => o.hasAttribute('selected'));
    if (a.selectedIndex !== Math.max(0, sel)) a.selectedIndex = Math.max(0, sel);
  }
}

function patchChildren(parent, next) {
  const fresh = [...next.childNodes];
  const newKeys = new Set(fresh.map(keyOf).filter(Boolean));
  const keyed = new Map();
  for (const c of parent.children) { const k = keyOf(c); if (k && !keyed.has(k)) keyed.set(k, c); }
  let cur = parent.firstChild;
  const dropStale = () => { while (cur && keyOf(cur) && !newKeys.has(keyOf(cur))) { const x = cur; cur = cur.nextSibling; x.remove(); } };
  for (const n of fresh) {
    dropStale();
    const k = keyOf(n);
    let target = null;
    if (k) { const o = keyed.get(k); if (o && same(o, n)) { target = o; keyed.delete(k); } }
    else if (cur && !keyOf(cur) && same(cur, n)) target = cur;
    if (!target) { parent.insertBefore(n, cur); continue; }
    if (target === cur) cur = cur.nextSibling;
    else parent.insertBefore(target, cur);
    patchNode(target, n);
  }
  while (cur) { const x = cur; cur = cur.nextSibling; x.remove(); }
}

export function morph(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchChildren(el, t.content);
}
