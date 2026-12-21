// Мост к Android-приложению. В браузере window.LifeOSNative нет — тогда всё работает как раньше.
import { state, todayKey, addDays, commit } from './store.js';
import { getTrack } from './audio.js';

export const N = window.LifeOSNative || null;
export const isNative = !!N;

let last = '';
// Отдаём системе расписание: будильники и задачи со временем. Она разбудит даже при закрытом приложении.
export function syncNative() {
  if (!N) return;
  const t = todayKey(), lim = addDays(t, 30);
  const data = JSON.stringify({
    alarms: state.alarms.map(a => ({ id: a.id, time: a.time, days: a.days || [], label: a.label || '', on: !!a.on, sound: a.sound || 'melody' })),
    tasks: state.tasks.filter(x => !x.done && x.time && x.date && x.date >= t && x.date <= lim).slice(0, 60)
      .map(x => ({ id: x.id, title: x.title, date: x.date, time: x.time })),
    // конец фокуса или перерыва: система подаст сигнал, даже если экран выключен
    pomo: state.pomoRun.running ? { endAt: state.pomoRun.endAt, text: pomoText(state.pomoRun.phase) } : null,
  });
  if (data === last) return;
  last = data;
  try { N.sync(data); } catch (e) { console.error(e); }
  exportTracks();
}

// Своя песня для будильника: система не видит файлы внутри веб-части, поэтому копируем трек ей
let exporting = false, again = false;
async function exportTracks() {
  if (typeof N.hasTrack !== 'function') return;
  if (exporting) { again = true; return; }
  exporting = true; again = false;
  try {
    const ids = [...new Set(state.alarms.map(a => a.sound).filter(s => s && s !== 'melody'))];
    N.keepTracks(JSON.stringify(ids));
    for (const id of ids) {
      if (N.hasTrack(id)) continue;
      const t = await getTrack(id);
      if (!t) continue;
      N.trackBegin(id);
      const STEP = 384 * 1024; // кратно 3 — куски base64 можно склеивать
      for (let p = 0; p < t.blob.size; p += STEP) {
        const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(t.blob.slice(p, p + STEP)); });
        if (!N.trackChunk(id, url.slice(url.indexOf(',') + 1))) throw new Error('нет места');
      }
      N.trackEnd(id, String(t.blob.size));
    }
  } catch (e) { console.error('Не удалось передать песню для будильника', e); }
  exporting = false;
  if (again) exportTracks();
}

export const pomoText = phase => (phase === 'work' ? 'Помодоро завершён! Время отдохнуть ☕' : 'Перерыв окончен — возвращаемся к делу 🎯');
export const nativePomoDone = (endAt, text) => { try { if (typeof N?.pomoDone !== 'function' || !N.canNotify()) return false; N.pomoDone(String(endAt), text); return true; } catch { return false; } };
export const nativeTestAlarm = a => { try { if (typeof N?.testAlarm !== 'function') return false; N.testAlarm(a.label || '', a.sound || 'melody'); return true; } catch { return false; } };

// Забираем то, что произошло, пока приложение было закрыто: будильник прозвенел, его выключили
export function pullNative(onStopped) {
  if (!N) return;
  let evs = [];
  try { evs = JSON.parse(N.takeEvents() || '[]'); } catch { /* нет событий */ }
  if (!evs.length) return;
  for (const e of evs) {
    const a = state.alarms.find(x => x.id === e.id);
    if (e.type === 'alarmFired') { if (a && e.oneShot) a.on = false; }
    else if (e.type === 'alarmStopped') { try { onStopped?.(e); } catch (err) { console.error(err); } }
  }
  commit();
}

export const nativeBars = dark => { try { N?.setBars(dark ? '#07080c' : '#f3f0ea', dark); } catch { /* */ } };
export const nativeAwake = on => { try { N?.keepAwake(!!on); } catch { /* */ } };
