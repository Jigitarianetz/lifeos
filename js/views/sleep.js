import { state, todayKey, addDays, uid, pad } from '../store.js';
import { esc, openModal, closeModal, confirmBox, bars, MOODS, daysPicker, WD, WD_ORDER, fmtDate, toast } from '../ui.js';
import { award } from '../game.js';
import * as L from '../logic.js';
import * as AL from '../alarms.js';
import { listTracks } from '../audio.js';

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
  return `
  <div class="card center">
    ${sess ? `<div class="big-emoji">😴</div><h2>Ты спишь с ${hm(sess.start)}</h2>
      <div class="row center gap mt"><button class="btn primary" data-act="nightOn">🌙 Ночной экран</button><button class="btn" data-act="wakeUp">☀️ Я проснулся</button></div>`
    : `<div class="big-emoji">🌙</div><h2>Ложишься спать?</h2>
      <p class="muted small">Ночной режим покажет часы, не даст экрану погаснуть, запишет сон и надёжно разбудит. Поставь телефон на зарядку.</p>
      <button class="btn primary big" data-act="nightOn">🌙 Лечь спать</button>`}
    ${next ? `<div class="meta mt">Ближайший будильник: <b>${next.at.toTimeString().slice(0, 5)}</b> (${AL.untilText(next.at)})</div>` : ''}
  </div>

  <div class="card"><div class="card-h"><h2>⏰ Будильники</h2><button class="btn small primary" data-act="alarmNew">＋</button></div>
    ${state.alarms.length ? state.alarms.slice().sort((a, b) => a.time.localeCompare(b.time)).map(a => `
      <div class="item"><div class="grow clickable" data-act="alarmEdit" data-id="${a.id}"><div class="alarm-time ${a.on ? '' : 'muted'}">${a.time}</div><div class="meta">${esc(a.label || 'Будильник')} · ${daysText(a)}${a.sound && a.sound !== 'melody' ? ' · 🎵' : ''}</div></div>
      <button class="switch ${a.on ? 'on' : ''}" data-act="alarmToggle" data-id="${a.id}" aria-label="Вкл/выкл"><i></i></button></div>`).join('')
    : '<div class="empty">Будильников пока нет</div>'}
    <div class="note">⚠️ Будильник звонит, пока приложение открыто. Надёжнее всего — включить «Лечь спать»: экран не погаснет, и звонок точно сработает.</div>
  </div>

  <div class="card"><div class="card-h"><h2>😴 Сон</h2><button class="btn small ghost" data-act="sleepAdd">＋ Вручную</button></div>
    <div class="grid3">
      <div class="mini"><b>${avgH ? avgH.toFixed(1) + ' ч' : '—'}</b><span>в среднем за 7 дней</span></div>
      <div class="mini"><b>${avgQ ? MOODS[Math.round(avgQ) - 1] : '—'}</b><span>качество</span></div>
      <div class="mini"><b>${state.sleep.length}</b><span>записей</span></div>
    </div>
    ${avgH && avgH < 7 ? '<div class="note">Взрослым обычно нужно 7–9 часов. Попробуй лечь на 30 минут раньше.</div>' : ''}
    ${bars(chart, { h: 100, fmt: v => v + 'ч' })}
    ${state.sleep.slice().sort((a, b) => b.wake - a.wake).slice(0, 10).map(s => `<div class="item"><div class="grow"><div class="ttl">${fmtDate(L.dateOf(s.wake))}: ${hm(s.bed)} → ${hm(s.wake)}</div><div class="meta">${L.sleepHours(s).toFixed(1)} ч ${s.q ? '· ' + MOODS[s.q - 1] : ''}</div></div><button class="icon-btn" data-act="sleepDel" data-id="${s.id}">✕</button></div>`).join('')}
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
      <div class="field"><label class="lbl">Звук</label><select name="sound"><option value="melody">🎶 Мягкая мелодия (нарастает)</option>${tracks.map(t => `<option value="${t.id}" ${a.sound === t.id ? 'selected' : ''}>🎵 ${esc(t.name)}</option>`).join('')}</select>
      ${tracks.length ? '' : '<div class="meta">Свою песню можно добавить во вкладке «Фокус» → «Моя музыка».</div>'}</div>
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
  alarmDelete: async ({ id }) => {
    closeModal();
    if (!(await confirmBox('Удалить будильник?', 'Удалить'))) return false;
    state.alarms = state.alarms.filter(a => a.id !== id);
  },
  alarmTest: ({ id }) => {
    const a = state.alarms.find(x => x.id === id);
    closeModal();
    if (a) AL.alarmHooks.onRing(a, true);
    return false;
  },
  wakeUp: () => { AL.endSleep(); return false; },
  sleepDel: async ({ id }) => {
    if (!(await confirmBox('Удалить запись сна?', 'Удалить'))) return false;
    state.sleep = state.sleep.filter(s => s.id !== id);
  },
  sleepAdd: () => {
    const y = addDays(todayKey(), -1);
    openModal({
      title: 'Записать сон',
      body: `<div class="grid2"><div class="field"><label class="lbl">Лёг</label><input type="datetime-local" name="bed" value="${y}T23:30"></div>
        <div class="field"><label class="lbl">Встал</label><input type="datetime-local" name="wake" value="${todayKey()}T07:30"></div></div>
        <div class="field"><label class="lbl">Качество</label><select name="q"><option value="0">—</option>${MOODS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></div>`,
      onSubmit: d => {
        const bed = new Date(d.bed).getTime(), wake = new Date(d.wake).getTime();
        if (!(wake > bed) || wake - bed > 20 * 36e5) { toast('Проверь время сна', 'warn'); return false; }
        state.sleep.push({ id: uid(), bed, wake, q: +d.q });
        award(10, 'Сон записан', 'body');
      },
    });
    return false;
  },
};
