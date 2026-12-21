import { state, todayKey, addDays, uid, pad } from '../store.js';
import { esc, openModal, closeModal, bars, MOODS, daysPicker, WD, WD_ORDER, fmtDate, toast, snapshot } from '../ui.js';
import { icon } from '../icons.js';
import { grant, revoke } from '../game.js';
import * as L from '../logic.js';
import * as AL from '../alarms.js';
import { listTracks } from '../audio.js';
import { nativeTestAlarm } from '../native.js';

const daysText = a => (!a.days?.length ? 'один раз' : a.days.length === 7 ? 'каждый день' : WD_ORDER.filter(d => a.days.includes(d)).map(d => WD[d]).join(', '));
const hm = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function render() {
  const t = todayKey();
  const next = AL.nextAlarm();
  const sess = state.sleepSession;
  const last7 = state.sleep.filter(s => L.dateOf(s.wake) > addDays(t, -7));
  const avgH = last7.length ? last7.reduce((s, x) => s + L.sleepHours(x), 0) / last7.length : 0;
  const rated = last7.filter(s => s.q);
  const avgQ = rated.length ? rated.reduce((s, x) => s + x.q, 0) / rated.length : 0;
  const chart = [];
  for (let i = 13; i >= 0; i--) {
    const k = addDays(t, -i), s = L.sleepOn(k), h = s ? L.sleepHours(s) : 0;
    chart.push({ label: k, short: i % 2 === 0 ? k.slice(8) : '', value: Math.round(h * 10) / 10, color: h >= 7 ? 'var(--ok)' : h >= 6 ? 'var(--warn)' : 'var(--bad)' });
  }
  const night = s => `<div class="item"><div class="grow clickable" data-act="sleepEdit" data-id="${s.id}"><div class="ttl">${fmtDate(L.dateOf(s.wake))}: ${hm(s.bed)} → ${hm(s.wake)}</div><div class="meta">${L.sleepHours(s).toFixed(1)} ч ${s.q ? '· ' + MOODS[s.q - 1] : ''}</div></div><button class="icon-btn" data-act="sleepDel" data-id="${s.id}" aria-label="Удалить запись">${icon('trash')}</button></div>`;
  const nights = state.sleep.slice().sort((a, b) => b.wake - a.wake);
  return `
  <div class="card center">
    ${sess ? `<div class="big-emoji">😴</div><h2>Ты спишь с ${hm(sess.start)}</h2>
      <div class="row center gap mt"><button class="btn primary" data-act="nightOn">${icon('moon')} Ночной экран</button><button class="btn" data-act="wakeUp">Я проснулся</button></div>`
    : `<div class="big-emoji">🌙</div><h2>Ложишься спать?</h2>
      <p class="muted small">Запишет сон и разбудит. Телефон — на зарядку.</p>
      <button class="btn primary big" data-act="nightOn">${icon('moon')} Лечь спать</button>`}
    ${next ? `<div class="meta mt">Ближайший будильник: <b>${next.at.toTimeString().slice(0, 5)}</b> (${AL.untilText(next.at)})</div>` : ''}
  </div>

  <div class="card"><div class="card-h"><h2>Будильники</h2><button class="btn small primary" data-act="alarmNew">＋</button></div>
    ${state.alarms.length ? state.alarms.slice().sort((a, b) => a.time.localeCompare(b.time)).map(a => `
      <div class="item"><div class="grow clickable" data-act="alarmEdit" data-id="${a.id}"><div class="alarm-time ${a.on ? '' : 'muted'}">${a.time}</div><div class="meta">${esc(a.label || 'Будильник')} · ${daysText(a)}${a.sound && a.sound !== 'melody' ? ' · 🎵' : ''}</div></div>
      <button class="switch ${a.on ? 'on' : ''}" data-act="alarmToggle" data-id="${a.id}" aria-label="Вкл/выкл"><i></i></button></div>`).join('')
    : '<div class="empty">Будильников пока нет</div>'}
    <div class="meta mt-s">${window.LifeOSNative ? 'Зазвонит, даже если приложение закрыто.' : 'Звонит, только пока приложение открыто — включай «Лечь спать».'}</div>
  </div>

  <div class="card"><div class="card-h"><h2>Сон</h2><button class="btn small ghost" data-act="sleepAdd">＋ Вручную</button></div>
    <div class="grid3">
      <div class="mini"><b>${avgH ? avgH.toFixed(1) + ' ч' : '—'}</b><span>в среднем за 7 дней</span></div>
      <div class="mini"><b>${avgQ ? MOODS[Math.round(avgQ) - 1] : '—'}</b><span>качество</span></div>
      <div class="mini"><b>${state.sleep.length}</b><span>записей</span></div>
    </div>
    ${bars(chart, { h: 100, fmt: v => v + 'ч' })}
    ${nights.slice(0, 5).map(night).join('') || '<div class="empty">Записей пока нет</div>'}
    ${nights.length > 5 ? `<details class="more-f mt-s"><summary>Ещё ${nights.length - 5}</summary>${nights.slice(5, 60).map(night).join('')}</details>` : ''}
  </div>`;
}

async function alarmModal(a) {
  const isNew = !a;
  a ||= { time: '07:00', label: '', days: [1, 2, 3, 4, 5], on: true, sound: 'melody' };
  let tracks = [];
  try { tracks = await listTracks(); } catch { /* нет музыки */ }
  openModal({
    title: isNew ? 'Новый будильник' : 'Будильник',
    body: `<div class="field"><input type="time" name="time" value="${a.time}" class="big-input center" required></div>
      <div class="field"><label class="lbl">Подпись</label><input name="label" value="${esc(a.label)}" placeholder="Подъём, тренировка…"></div>
      <div class="field"><label class="lbl">Дни (ничего не выбрано — один раз)</label>${daysPicker('days', a.days || [])}</div>
      <div class="field"><label class="lbl">Звук</label><select name="sound"><option value="melody">${window.LifeOSNative ? '🎶 Мелодия телефона' : '🎶 Мягкая мелодия (нарастает)'}</option>${tracks.map(t => `<option value="${t.id}" ${a.sound === t.id ? 'selected' : ''}>🎵 ${esc(t.name)}</option>`).join('')}</select>
      </div>
      ${isNew ? '' : `<div class="row gap"><button type="button" class="btn small ghost" data-act="alarmTest" data-id="${a.id}">▶ Проверить звук</button><button type="button" class="btn danger small" data-act="alarmDelete" data-id="${a.id}">Удалить</button></div>`}`,
    onSubmit: (d, f) => {
      const data = { time: d.time || '07:00', label: d.label.trim(), days: new FormData(f).getAll('days').map(Number), sound: d.sound, on: true, snoozeUntil: null, lastFired: null };
      if (isNew) state.alarms.push({ id: uid(), ...data }); else Object.assign(a, data);
      const n = AL.nextAlarm();
      if (n) setTimeout(() => toast(`⏰ Зазвонит ${AL.untilText(n.at)}`), 300);
    },
  });
}

export const actions = {
  alarmNew: () => { alarmModal(null); return false; },
  alarmEdit: ({ id }) => { alarmModal(state.alarms.find(a => a.id === id)); return false; },
  alarmToggle: ({ id }) => {
    const a = state.alarms.find(x => x.id === id);
    if (!a) return;
    a.on = !a.on; a.snoozeUntil = null; a.lastFired = null;
  },
  alarmDelete: ({ id }) => {
    closeModal();
    const u = snapshot();
    state.alarms = state.alarms.filter(a => a.id !== id);
    u('Будильник удалён');
  },
  alarmTest: ({ id }) => {
    const a = state.alarms.find(x => x.id === id);
    closeModal();
    if (a && !nativeTestAlarm(a)) AL.alarmHooks.onRing(a, true);
    return false;
  },
  wakeUp: () => { AL.endSleep(); return false; },
  sleepDel: ({ id }) => {
    closeModal();
    const u = snapshot();
    state.sleep = state.sleep.filter(s => s.id !== id);
    revoke('sleep:' + id, true); revoke('slept:' + id, true);
    u('Запись сна удалена');
  },
  sleepAdd: () => { sleepModal(null); return false; },
  sleepEdit: ({ id }) => { sleepModal(state.sleep.find(s => s.id === id)); return false; },
};

const dtLocal = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function sleepModal(s) {
  const isNew = !s;
  const y = addDays(todayKey(), -1);
  openModal({
    title: isNew ? 'Записать сон' : 'Сон',
    body: `<div class="grid2"><div class="field"><label class="lbl">Лёг</label><input type="datetime-local" name="bed" value="${isNew ? y + 'T23:30' : dtLocal(s.bed)}"></div>
      <div class="field"><label class="lbl">Встал</label><input type="datetime-local" name="wake" value="${isNew ? todayKey() + 'T07:30' : dtLocal(s.wake)}"></div></div>
      <div class="field"><label class="lbl">Как спалось</label><div class="mood-row">${MOODS.map((m, i) => `<label class="mood"><input type="radio" name="q" value="${i + 1}" ${s?.q === i + 1 ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div></div>
      ${isNew ? '' : `<button type="button" class="btn danger small" data-act="sleepDel" data-id="${s.id}">${icon('trash')} Удалить</button>`}`,
    onSubmit: d => {
      const bed = new Date(d.bed).getTime(), wake = new Date(d.wake).getTime();
      if (!(wake > bed) || wake - bed > 20 * 36e5) { toast('Проверь время сна', 'warn'); return false; }
      if (isNew) { const id = uid(); state.sleep.push({ id, bed, wake, q: +d.q || 0 }); grant('sleep:' + id, 10, 'Сон записан', 'body'); }
      else Object.assign(s, { bed, wake, q: +d.q || 0 });
    },
  });
}
