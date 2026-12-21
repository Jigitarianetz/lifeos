import { state, todayKey, addDays, timeHM, uid } from '../store.js';
import { esc, MOODS, ENERGY, fmtLong, bars, toast, openModal, closeModal, snapshot } from '../ui.js';
import { icon } from '../icons.js';
import { grant, revoke } from '../game.js';
import * as L from '../logic.js';

let cur = null;
export const TAGS = ['🏃 Спорт', '🌳 Прогулка', '🧘 Медитация', '📚 Чтение', '👥 Друзья', '👨‍👩‍👧 Семья', '❤️ Свидание', '💼 Много работы', '😤 Конфликт', '📱 Много соцсетей', '☕ Много кофе', '🍷 Алкоголь', '🍔 Фастфуд', '🤒 Болезнь', '🎉 Праздник', '💸 Крупная трата', '🌧️ Плохая погода', '🛌 Поздно лёг'];
const PROMPTS = [
  ['good', '✨ Что сегодня было хорошего?'],
  ['learn', '💡 Что я понял или чему научился?'],
  ['grat', '🙏 За что я благодарен?'],
  ['note', '📝 Свободные мысли'],
];

const mic = target => `<button type="button" class="icon-btn mic" data-act="dictate" data-target="${target}" title="Надиктовать голосом" aria-label="Надиктовать голосом">${icon('mic')}</button>`;

export function render() {
  const t = todayKey();
  const k = cur || t;
  const d = L.dayGet(k);
  const tags = [...new Set([...TAGS, ...state.customTags, ...(d.tags || [])])];
  const ins = L.insights();
  // сначала отмеченные и самые частые теги, остальные — под «Ещё»
  const used = {}; for (const x of Object.values(state.days)) for (const tg of x.tags || []) used[tg] = (used[tg] || 0) + 1;
  const sorted = [...tags].sort((a, b) => (d.tags?.includes(b) ? 1 : 0) - (d.tags?.includes(a) ? 1 : 0) || (used[b] || 0) - (used[a] || 0));
  const nTop = Math.max(8, (d.tags || []).length);
  const tagsTop = sorted.slice(0, nTop), tagsRest = sorted.slice(nTop);
  const chip = tg => `<button class="chip ${d.tags?.includes(tg) ? 'on' : ''}" data-act="tagToggle" data-tag="${esc(tg)}" data-k="${k}">${esc(tg)}</button>`;
  const moodChart = [];
  for (let i = 29; i >= 0; i--) {
    const dk = addDays(t, -i), m = L.dayGet(dk).mood;
    moodChart.push({ label: dk, short: i % 7 === 0 ? dk.slice(8) : '', value: m, color: ['', '#ff5d6c', '#f5b041', '#8b93a3', '#4fd1c5', '#3ecf8e'][m] });
  }
  return `
  <div class="month-nav"><button class="icon-btn" data-act="jDay" data-v="-1">${icon('back')}</button><b class="cap">${k === t ? 'Сегодня, ' : ''}${fmtLong(k)}</b><button class="icon-btn" data-act="jDay" data-v="1" ${k >= t ? 'disabled' : ''}>${icon('next')}</button></div>

  <div class="card"><div class="card-h"><h2>Настроение</h2></div>
    <div class="mood-row">${MOODS.map((m, i) => `<button class="mood ${d.mood === i + 1 ? 'on' : ''}" data-act="setMood" data-v="${i + 1}" data-k="${k}">${m}</button>`).join('')}</div>
    <div class="card-h mt"><h2>Энергия</h2></div>
    <div class="mood-row">${ENERGY.map((m, i) => `<button class="mood ${d.energy === i + 1 ? 'on' : ''}" data-act="setEnergy" data-v="${i + 1}" data-k="${k}">${m}</button>`).join('')}</div>
  </div>

  <div class="card"><div class="card-h"><h2>Что было в этот день</h2><button class="btn small ghost" data-act="tagNew">＋ Свой</button></div>
    <div class="chips">${tagsTop.map(chip).join('')}</div>
    ${tagsRest.length ? `<details class="more-f mt-s"><summary>Ещё ${tagsRest.length}</summary><div class="chips">${tagsRest.map(chip).join('')}</div></details>` : ''}
  </div>

  <div class="card"><div class="card-h"><h2>События дня</h2></div>
    <form class="quick" data-form="eventAdd" data-k="${k}"><input id="ev-text" name="text" placeholder="Что произошло? Можно надиктовать 🎤" autocomplete="off">${mic('#ev-text')}<button class="btn primary">+</button></form>
    ${(d.events || []).length ? d.events.map(e => `<div class="swipe" data-swipe-l="eventDel" data-l-label="Удалить" data-id="${e.id}" data-k="${k}"><div class="item"><span class="ev-t">${esc(e.t)}</span><div class="grow clickable" data-act="eventEdit" data-id="${e.id}" data-k="${k}">${esc(e.text)}</div><button class="icon-btn" data-act="eventDel" data-id="${e.id}" data-k="${k}" aria-label="Удалить событие">${icon('trash')}</button></div></div>`).join('') : '<div class="empty">Записывай важное: встречи, разговоры, что съел, что тебя задело или порадовало.</div>'}
  </div>

  <div class="card"><div class="card-h"><h2>Дневник</h2></div>
    ${PROMPTS.map(([f, q]) => `<div class="field"><div class="row"><label class="lbl grow">${q}</label>${mic('#j-' + f)}</div><textarea id="j-${f}" rows="1" class="grow-ta" data-input="jField" data-f="${f}" data-k="${k}">${esc(d.j?.[f] || '')}</textarea></div>`).join('')}
  </div>

  <div class="card"><div class="card-h"><h2>Что на меня влияет</h2></div>
    ${bars(moodChart, { h: 80, fmt: v => MOODS[v - 1] || '' })}
    ${!ins.enough ? `<div class="empty">Отмечай настроение и теги хотя бы 4–5 дней — здесь появятся выводы. Сейчас дней: ${ins.count}.</div>` :
    `<div class="meta mb">Среднее настроение: <b>${ins.all.toFixed(1)}</b> из 5. Цифра справа — насколько оно выше или ниже в такие дни.</div>
      ${ins.list.length ? ins.list.slice(0, 10).map(x => `<div class="item"><div class="grow">${esc(x.label)} <span class="muted small">(${x.n} дн.)</span></div><b class="${x.diff >= 0 ? 'ok' : 'bad'}">${x.diff >= 0 ? '▲ +' : '▼ '}${x.diff.toFixed(1)}</b></div>`).join('') : '<div class="empty">Пока мало разных дней для сравнения.</div>'}`}
  </div>`;
}

// Настроение и энергия: опыт даётся один раз за день и снимается, если отметку убрать
export function setMoodVal(k, field, next) {
  const d = L.dayEdit(k);
  d[field] = typeof next === 'function' ? next(d) : next;
  const key = `${field}:${k}`;
  if (d[field]) grant(key, 5, field === 'mood' ? 'Настроение отмечено' : 'Энергия отмечена', 'soul');
  else revoke(key);
}

export const actions = {
  jOpen: ({ k }) => { cur = k >= todayKey() ? null : k; location.hash = '#journal'; return false; },
  jDay: ({ v }) => { const t = todayKey(); cur = addDays(cur || t, +v); if (cur >= t) cur = null; },
  // повторное нажатие на тот же смайлик снимает отметку
  setMood: ({ v, k }) => setMoodVal(k, 'mood', d => (d.mood === +v ? 0 : +v)),
  setEnergy: ({ v, k }) => setMoodVal(k, 'energy', d => (d.energy === +v ? 0 : +v)),
  tagToggle: ({ tag, k }) => {
    const d = L.dayEdit(k);
    d.tags = d.tags?.includes(tag) ? d.tags.filter(x => x !== tag) : [...(d.tags || []), tag];
  },
  tagNew: () => {
    openModal({
      title: 'Свой тег',
      body: '<div class="field"><label class="lbl">Например: «🎸 Репетиция» или «🍬 Сладкое»</label><input name="t" autofocus maxlength="30"></div>',
      onSubmit: d => { const t = d.t.trim(); if (!t) return false; if (!state.customTags.includes(t)) state.customTags.push(t); },
    });
    return false;
  },
  eventAdd: (data, f) => {
    const text = (data.text || '').trim();
    if (!text) return false;
    const k = f.dataset.k;
    const d = L.dayEdit(k);
    const first = !d.events.length;
    d.events.push({ id: uid(), t: k === todayKey() ? timeHM() : '—', text });
    if (first) grant('event:' + k, 5, 'Событие записано', 'soul');
  },
  eventDel: ({ id, k }) => {
    const d = L.dayEdit(k), e = d.events.find(x => x.id === id);
    if (!e) return false;
    closeModal();
    const u = snapshot();
    d.events = d.events.filter(x => x.id !== id);
    if (!d.events.length) revoke('event:' + k, true);
    u('Событие удалено');
  },
  eventEdit: ({ id, k }) => {
    const d = L.dayEdit(k), e = d.events.find(x => x.id === id);
    if (!e) return false;
    openModal({
      title: 'Событие',
      body: `<div class="grid-time"><div class="field"><label class="lbl">Время</label><input type="time" name="t" value="${/^\d\d:\d\d$/.test(e.t) ? e.t : ''}"></div>
        <div class="field"><label class="lbl">Что произошло</label><div class="row"><textarea id="ev-edit" name="text" rows="3">${esc(e.text)}</textarea>${mic('#ev-edit')}</div></div></div>
        <button type="button" class="btn danger small" data-act="eventDel" data-id="${e.id}" data-k="${k}">${icon('trash')} Удалить</button>`,
      onSubmit: f => { if (!f.text.trim()) return false; e.text = f.text.trim(); e.t = f.t || e.t; },
    });
    return false;
  },
  jField: ({ f, k }, el) => {
    const d = L.dayEdit(k);
    const was = !!(d.j.good || d.j.learn || d.j.grat);
    d.j[f] = el.value;
    const now = !!(d.j.good || d.j.learn || d.j.grat);
    if (!was && now) grant('journal:' + k, 10, 'Запись в дневнике', 'soul');
    else if (was && !now) revoke('journal:' + k, true);
  },
  dictate: ({ target }, btn) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Голосовой ввод тут не поддерживается. Нажми 🎤 на клавиатуре телефона — это тоже работает.', 'warn'); return false; }
    const el = document.querySelector(target);
    if (!el) return false;
    const rec = new SR();
    rec.lang = 'ru-RU'; rec.interimResults = true; rec.continuous = false;
    const base = el.value ? el.value.trimEnd() + ' ' : '';
    btn.classList.add('rec');
    rec.onresult = e => {
      let s = '';
      for (const r of e.results) s += r[0].transcript;
      el.value = base + s;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    rec.onerror = e => toast('Микрофон: ' + (e.error === 'not-allowed' ? 'нет доступа — разреши в браузере' : e.error), 'warn');
    rec.onend = () => btn.classList.remove('rec');
    try { rec.start(); } catch { btn.classList.remove('rec'); }
    return false;
  },
};
