// Мост к Android-приложению. В браузере window.LifeOSNative нет — тогда всё работает как раньше.
import { state, todayKey, addDays, commit } from './store.js';

export const N = window.LifeOSNative || null;
export const isNative = !!N;

let last = '';
// Отдаём системе расписание: будильники и задачи со временем. Она разбудит даже при закрытом приложении.
export function syncNative() {
  if (!N) return;
  const t = todayKey(), lim = addDays(t, 30);
  const data = JSON.stringify({
    alarms: state.alarms.map(a => ({ id: a.id, time: a.time, days: a.days || [], label: a.label || '', on: !!a.on })),
    tasks: state.tasks.filter(x => !x.done && x.time && x.date && x.date >= t && x.date <= lim).slice(0, 60)
      .map(x => ({ id: x.id, title: x.title, date: x.date, time: x.time })),
  });
  if (data === last) return;
  last = data;
  try { N.sync(data); } catch (e) { console.error(e); }
}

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
