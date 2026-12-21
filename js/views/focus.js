import { state, todayKey, addDays, parseKey } from '../store.js';
import { esc, bars, toast, confirmBox } from '../ui.js';
import * as P from '../pomo.js';
import * as A from '../audio.js';
import * as L from '../logic.js';
import { icon } from '../icons.js';

const C = 2 * Math.PI * 110;
let tracksLoaded = false;

function playerHtml() {
  const name = A.currentTrackName();
  return `<div class="player">
    <div class="ttl ellipsis">${name ? '🎵 ' + esc(name) : '<span class="muted">Ничего не играет</span>'}</div>
    <div class="row center gap">
      <button class="icon-btn" data-act="musPrev" aria-label="Предыдущая">${icon('prev')}</button>
      <button class="btn primary round" data-act="musToggle" aria-label="Играть или пауза">${icon(A.player.playing ? 'pause' : 'play')}</button>
      <button class="icon-btn" data-act="musNext" aria-label="Следующая">${icon('skip')}</button>
      <button class="icon-btn ${A.player.shuffle ? 'on' : ''}" data-act="musShuffle" title="Перемешать" aria-label="Перемешать">${icon('shuffle')}</button>
    </div>
    <div class="row gap"><span class="vol">${icon('volume')}</span><input type="range" min="0" max="1" step="0.01" value="${state.settings.musicVol}" data-input="musVol"></div>
  </div>`;
}
function tracksHtml() {
  if (!tracksLoaded) return '<div class="muted">Загрузка…</div>';
  if (!A.player.list.length) return '<div class="empty">Добавь свои mp3 с телефона или компьютера — они сохранятся внутри приложения и будут играть без интернета.</div>';
  return A.player.list.map((t, i) => `<div class="item ${i === A.player.idx ? 'playing' : ''}"><button class="icon-btn" data-act="musPlay" data-i="${i}">${i === A.player.idx && A.player.playing ? '🔊' : '▶'}</button><div class="grow ellipsis clickable" data-act="musPlay" data-i="${i}">${esc(t.name)}</div><span class="muted small">${(t.size / 1048576).toFixed(1)} МБ</span><button class="icon-btn" data-act="musDel" data-id="${t.id}">🗑</button></div>`).join('');
}
function refreshMusic() {
  const p = document.getElementById('player'); if (p) p.innerHTML = playerHtml();
  const t = document.getElementById('tracks'); if (t) t.innerHTML = tracksHtml();
}
A.player.onchange = refreshMusic;

export function render() {
  const r = state.pomoRun, rem = P.remaining(), tot = P.phaseLen(r.phase);
  const open = state.tasks.filter(t => !t.done);
  const t = todayKey(), s = state.settings.pomo;
  const week = [];
  for (let i = 6; i >= 0; i--) { const k = addDays(t, -i); week.push({ label: k, short: parseKey(k).toLocaleDateString('ru-RU', { weekday: 'short' }), value: L.focusOn(k) }); }
  const curNoise = A.currentNoise();
  return `
  <div class="card center">
    <div class="seg">${[['work', 'Фокус'], ['short', 'Перерыв'], ['long', 'Долгий']].map(([p, n]) => `<button class="${r.phase === p ? 'on' : ''}" data-act="pomoPhase" data-v="${p}">${n}</button>`).join('')}</div>
    <div class="ring-wrap"><svg viewBox="0 0 240 240" class="ring"><circle cx="120" cy="120" r="110" class="ring-bg"/><circle id="pomo-ring" cx="120" cy="120" r="110" class="ring-fg ${r.phase}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - rem / tot)}"/></svg>
      <div class="ring-txt"><div id="pomo-time" class="time">${P.fmt(rem)}</div><div class="muted small">🍅 сегодня: ${L.pomosOn(t)}</div></div></div>
    <div class="row center gap">
      <button class="icon-btn lg" data-act="pomoReset" title="Сбросить" aria-label="Сбросить">${icon('reset')}</button>
      <button class="btn primary big play-big" data-act="${r.running ? 'pomoPause' : 'pomoStart'}">${r.running ? icon('pause') + ' Пауза' : icon('play') + ' Старт'}</button>
      <button class="icon-btn lg" data-act="pomoSkip" title="Пропустить" aria-label="Пропустить">${icon('skip')}</button>
    </div>
    <div class="field mt left"><label class="lbl">Работаю над задачей</label><select data-change="pomoTask"><option value="">— без задачи —</option>${open.map(x => `<option value="${x.id}" ${x.id === r.taskId ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div>
    <button class="btn block" data-act="dndOn">${icon('bellOff')} Режим «Не беспокоить»</button>
  </div>

  <div class="card"><div class="card-h"><h2>Фоновые звуки</h2>${curNoise ? '<button class="btn small ghost" data-act="noiseStop">Стоп</button>' : ''}</div>
    <div class="chips">${Object.entries(A.NOISES).map(([k, n]) => `<button class="chip ${curNoise === k ? 'on' : ''}" data-act="noise" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="row gap mt-s"><span class="vol">${icon('volume')}</span><input type="range" min="0" max="1" step="0.01" value="${state.settings.noiseVol}" data-input="noiseVol"></div>
  </div>

  <div class="card"><div class="card-h"><h2>Моя музыка</h2><label class="btn small primary">＋ Добавить<input type="file" accept="audio/*" multiple hidden data-change="musAdd"></label></div>
    <div id="player">${playerHtml()}</div>
    <div id="tracks" class="mt-s">${tracksHtml()}</div>
  </div>

  <div class="card"><div class="card-h"><h2>Фокус за неделю</h2><span class="muted">${L.focusOn(t)} мин сегодня</span></div>${bars(week, { fmt: v => v + 'м' })}</div>

  <details class="card more-f"><summary><b>Длительность фокуса и перерывов</b></summary>
    <div class="grid4">
      <div class="field"><label class="lbl">Фокус</label><input type="number" min="1" max="180" value="${s.work}" data-change="pomoSet" data-k="work"></div>
      <div class="field"><label class="lbl">Перерыв</label><input type="number" min="1" max="60" value="${s.short}" data-change="pomoSet" data-k="short"></div>
      <div class="field"><label class="lbl">Длинный</label><input type="number" min="1" max="90" value="${s.long}" data-change="pomoSet" data-k="long"></div>
      <div class="field"><label class="lbl">Каждые</label><input type="number" min="1" max="12" value="${s.every}" data-change="pomoSet" data-k="every"></div>
    </div>
    <label class="switch-row"><input type="checkbox" ${s.autoNext ? 'checked' : ''} data-change="pomoAuto"><span>Автоматически запускать следующую фазу</span></label>
  </details>`;
}

export function mount() {
  if (!tracksLoaded) A.loadTracks().then(() => { tracksLoaded = true; refreshMusic(); }).catch(() => { tracksLoaded = true; refreshMusic(); });
}

export function updateTimer() {
  const el = document.getElementById('pomo-time');
  if (!el) return;
  const rem = P.remaining();
  el.textContent = P.fmt(rem);
  document.getElementById('pomo-ring')?.setAttribute('stroke-dashoffset', C * (1 - rem / P.phaseLen()));
}

export const actions = {
  pomoStart: () => { P.start(); },
  pomoPause: () => { P.pause(); },
  pomoReset: () => { P.reset(); },
  pomoSkip: () => { P.finish(true); return false; },
  pomoPhase: ({ v }) => { P.setPhase(v); },
  pomoTask: (ds, el) => { state.pomoRun.taskId = el.value || null; },
  pomoSet: ({ k }, el) => { const v = Math.max(1, Math.round(+el.value || 1)); state.settings.pomo[k] = v; if (!state.pomoRun.running) state.pomoRun.remaining = null; },
  pomoAuto: (ds, el) => { state.settings.pomo.autoNext = el.checked; },
  noise: ({ v }) => { A.currentNoise() === v ? A.stopNoise() : A.playNoise(v); },
  noiseStop: () => { A.stopNoise(); },
  noiseVol: (ds, el) => { A.setNoiseVol(+el.value); },
  musVol: (ds, el) => { A.setMusicVol(+el.value); },
  musToggle: () => { A.toggleMusic(); return false; },
  musNext: () => { A.next(); return false; },
  musPrev: () => { A.prev(); return false; },
  musShuffle: () => { A.player.shuffle = !A.player.shuffle; refreshMusic(); return false; },
  musPlay: ({ i }) => { A.playIdx(+i); return false; },
  musAdd: async (ds, el) => {
    const files = [...(el.files || [])];
    if (!files.length) return false;
    toast(`Сохраняю ${files.length} файл(ов)…`);
    try {
      for (const f of files) await A.addTrack(f);
      await A.loadTracks();
      toast('Музыка добавлена 🎵');
    } catch (e) { toast('Не удалось сохранить: ' + e.message, 'warn'); }
    refreshMusic();
    return false;
  },
  musDel: async ({ id }) => {
    if (!(await confirmBox('Удалить трек из приложения?', 'Удалить'))) return false;
    await A.delTrack(id);
    for (const a of state.alarms) if (a.sound === id) a.sound = 'melody';
    await A.loadTracks();
    if (A.player.idx >= A.player.list.length) A.player.idx = -1;
    refreshMusic();
  },
};
