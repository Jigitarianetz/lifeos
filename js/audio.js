// Звук: фоновые шумы (генерируются в браузере), сигналы, мелодия будильника, своя музыка в IndexedDB.
import { state, uid } from './store.js';

let ctx = null;
export function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// ---------- Фоновые шумы ----------
export const NOISES = { white: '⚪ Белый шум', pink: '🌸 Розовый шум', brown: '🟤 Коричневый шум', rain: '🌧️ Дождь', ocean: '🌊 Океан', wind: '🍃 Ветер' };
const buffers = {};
function noiseBuffer(kind) {
  if (buffers[kind]) return buffers[kind];
  const c = ac(), len = c.sampleRate * 6;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w * 0.35;
      else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    }
  }
  return (buffers[kind] = buf);
}

let cur = null;
export const currentNoise = () => cur?.kind || null;
export function playNoise(kind) {
  stopNoise();
  const c = ac();
  const base = kind === 'rain' || kind === 'wind' ? 'pink' : kind === 'ocean' ? 'brown' : kind;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(base); src.loop = true;
  const out = c.createGain(); out.gain.value = state.settings.noiseVol;
  const nodes = [src];
  let node = src;
  if (kind === 'rain') {
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    node.connect(hp); hp.connect(lp); node = lp;
  }
  if (kind === 'ocean' || kind === 'wind') {
    const lp = c.createBiquadFilter(); lp.type = kind === 'wind' ? 'bandpass' : 'lowpass';
    lp.frequency.value = kind === 'wind' ? 500 : 900; lp.Q.value = kind === 'wind' ? 0.8 : 0.7;
    const swell = c.createGain(); swell.gain.value = 0.6;
    const lfo = c.createOscillator(); lfo.frequency.value = kind === 'wind' ? 0.13 : 0.09;
    const depth = c.createGain(); depth.gain.value = 0.45;
    lfo.connect(depth); depth.connect(swell.gain);
    if (kind === 'wind') { const fd = c.createGain(); fd.gain.value = 250; lfo.connect(fd); fd.connect(lp.frequency); }
    node.connect(lp); lp.connect(swell); node = swell; lfo.start(); nodes.push(lfo);
  }
  node.connect(out); out.connect(c.destination);
  src.start();
  cur = { kind, nodes, out };
}
export function stopNoise() {
  if (!cur) return;
  for (const n of cur.nodes) { try { n.stop(); } catch { /* */ } }
  try { cur.out.disconnect(); } catch { /* */ }
  cur = null;
}
export function setNoiseVol(v) { state.settings.noiseVol = v; if (cur) cur.out.gain.value = v; }

// ---------- Сигналы ----------
function tone(freq, start, dur, vol = 0.25, type = 'sine') {
  const c = ac();
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g); g.connect(c.destination);
  o.start(start); o.stop(start + dur + 0.05);
}
export function chime() {
  try { const t = ac().currentTime; [659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.18, 0.6, 0.3)); } catch { /* */ }
}

// ---------- Будильник ----------
let alarmTimer = null, alarmAudio = null, alarmUrl = null;
export async function startAlarm(sound) {
  stopAlarm();
  if (sound && sound !== 'melody') {
    try {
      const t = await getTrack(sound);
      if (t) {
        alarmUrl = URL.createObjectURL(t.blob);
        alarmAudio = new Audio(alarmUrl); alarmAudio.loop = true; alarmAudio.volume = 0.2;
        await alarmAudio.play();
        let v = 0.2;
        alarmTimer = setInterval(() => { v = Math.min(1, v + 0.05); if (alarmAudio) alarmAudio.volume = v; }, 2000);
        return;
      }
    } catch (e) { console.warn('Не удалось включить трек, играю мелодию', e); }
  }
  const melody = [523, 659, 784, 1047, 784, 659];
  let vol = 0.08, step = 0;
  const play = () => {
    try {
      const t = ac().currentTime;
      melody.forEach((f, i) => tone(f, t + i * 0.22, 0.4, vol, 'triangle'));
      vol = Math.min(0.5, vol + 0.03); step++;
    } catch { /* */ }
    try { navigator.vibrate?.([400, 200, 400]); } catch { /* */ }
  };
  play();
  alarmTimer = setInterval(play, 2000);
}
export function stopAlarm() {
  clearInterval(alarmTimer); alarmTimer = null;
  if (alarmAudio) { alarmAudio.pause(); alarmAudio = null; }
  if (alarmUrl) { URL.revokeObjectURL(alarmUrl); alarmUrl = null; }
  try { navigator.vibrate?.(0); } catch { /* */ }
}

// ---------- Своя музыка (IndexedDB) ----------
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('lifeos-media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function run(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('tracks', mode);
    const req = fn(t.objectStore('tracks'));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
export async function addTrack(file) {
  try { await navigator.storage?.persist?.(); } catch { /* */ }
  return run('readwrite', st => st.put({ id: uid(), name: file.name.replace(/\.[^.]+$/, ''), blob: file, size: file.size, added: Date.now() }));
}
export async function listTracks() {
  const all = (await run('readonly', st => st.getAll())) || [];
  return all.sort((a, b) => a.added - b.added).map(({ id, name, size }) => ({ id, name, size }));
}
export const getTrack = id => run('readonly', st => st.get(id));
export const delTrack = id => run('readwrite', st => st.delete(id));

export const player = { list: [], idx: -1, playing: false, shuffle: false, audio: null, url: null, onchange: () => {} };
export async function loadTracks() { player.list = await listTracks(); return player.list; }
export async function playIdx(i) {
  if (!player.list.length) return;
  player.idx = (i + player.list.length) % player.list.length;
  const t = await getTrack(player.list[player.idx].id);
  if (!t) return;
  if (!player.audio) {
    player.audio = new Audio();
    player.audio.addEventListener('ended', () => next());
    player.audio.addEventListener('play', () => { player.playing = true; player.onchange(); });
    player.audio.addEventListener('pause', () => { player.playing = false; player.onchange(); });
  }
  if (player.url) URL.revokeObjectURL(player.url);
  player.url = URL.createObjectURL(t.blob);
  player.audio.src = player.url;
  player.audio.volume = state.settings.musicVol;
  try { await player.audio.play(); } catch (e) { console.warn(e); }
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.name, artist: 'LifeOS' });
    navigator.mediaSession.setActionHandler('nexttrack', () => next());
    navigator.mediaSession.setActionHandler('previoustrack', () => prev());
  }
  player.onchange();
}
export function toggleMusic() {
  if (!player.audio || player.idx < 0) return playIdx(0);
  player.audio.paused ? player.audio.play() : player.audio.pause();
}
export function next() {
  if (player.shuffle && player.list.length > 1) {
    let n; do { n = Math.floor(Math.random() * player.list.length); } while (n === player.idx);
    return playIdx(n);
  }
  return playIdx(player.idx + 1);
}
export const prev = () => playIdx(player.idx - 1);
export function setMusicVol(v) { state.settings.musicVol = v; if (player.audio) player.audio.volume = v; }
export const currentTrackName = () => (player.idx >= 0 ? player.list[player.idx]?.name : null);
