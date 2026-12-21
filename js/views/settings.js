import { state, todayKey, replaceState, resetState, daysBetween, hooks } from '../store.js';
const hooksRefresh = () => hooks.refresh();
import { esc, toast, confirmBox, fmtDate, askNotify } from '../ui.js';
import { SUB_TIME } from '../reminders.js';
import { icon } from '../icons.js';
import { APP_VERSION } from '../version.js';

let estimate = '';

function backupBlob() {
  const data = JSON.stringify({ app: 'LifeOS', exported: new Date().toISOString(), state }, null, 1);
  return new Blob([data], { type: 'application/json' });
}
const fileName = () => `lifeos-backup-${todayKey()}.json`;

export function render() {
  const s = state.settings;
  const lb = s.lastBackup;
  const age = lb ? daysBetween(lb, todayKey()) : null;
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.json', { type: 'application/json' })] }));
  const native = window.LifeOSNative;
  const notif = native ? (native.canNotify() ? 'granted' : 'native-off') : 'Notification' in window ? Notification.permission : 'unsupported';
  return `
  <div class="card"><div class="card-h"><h2>Профиль</h2></div>
    <div class="grid2">
      <div class="field"><label class="lbl">Как к тебе обращаться</label><input value="${esc(s.name)}" data-input="setName" placeholder="Имя"></div>
      <div class="field"><label class="lbl">Валюта</label><input value="${esc(s.currency)}" data-input="setCurrency" placeholder="сом, ₽, $"></div>
    </div>
  </div>

  <div class="card"><div class="card-h"><h2>Резервная копия</h2></div>
    <p class="small">Данные хранятся только на этом устройстве. Сохраняй копию раз в неделю.</p>
    <div class="meta mb">Последняя копия: ${lb ? `<b class="${age > 7 ? 'warn' : 'ok'}">${fmtDate(lb)}</b>` : '<b class="bad">ещё не делалась</b>'}</div>
    <div class="row gap wrap">
      <button class="btn primary" data-act="backupDownload">${icon('download')} Скачать копию</button>
      ${canShare ? `<button class="btn" data-act="backupShare">${icon('share')} Отправить себе</button>` : ''}
      <label class="btn ghost">${icon('upload')} Восстановить из файла<input type="file" accept="application/json,.json" hidden data-change="backupImport"></label>
    </div>
    <details class="more-f"><summary>Как перенести на другое устройство</summary><div class="small">Как перенести данные на другое устройство (например, с телефона на компьютер): скачай копию на одном → открой приложение на другом → «Восстановить из файла». Музыка в копию не входит — её нужно добавить заново.</div></details>
  </div>

  <div class="card" id="notif"><div class="card-h"><h2>Напоминания</h2></div>
    <div class="row set-row"><div class="grow"><div class="ttl">Об оплате подписок</div><div class="meta">за 3 дня и в день оплаты</div></div>${s.subRemind === false ? '' : `<input type="time" value="${s.subTime || SUB_TIME}" data-change="setSubTime" aria-label="Время напоминания">`}<button class="switch ${s.subRemind === false ? '' : 'on'}" data-act="toggleSubRemind" aria-label="Напоминать об оплате"><i></i></button></div>
    <div class="meta mb">О привычке — время ставится в самой привычке. О задаче — если у неё есть время.${native ? '' : ' На сайте напоминания приходят, пока он открыт.'}</div>
    ${notif === 'granted' ? '<div class="ok">✓ Уведомления разрешены</div>' : notif === 'denied' ? '<div class="bad">Уведомления запрещены — включи в настройках сайта в браузере</div>' : notif === 'native-off' ? '<button class="btn" data-act="askNotifNative">Разрешить уведомления</button><div class="meta mt-s">Если кнопка не сработала — включи уведомления LifeOS в настройках телефона.</div>' : notif === 'unsupported' ? '<div class="muted">Этот браузер не поддерживает уведомления</div>' : '<button class="btn" data-act="askNotif">Разрешить уведомления</button>'}
  </div>

  <details class="card more-f web-only"><summary><b>Как установить на телефон</b></summary>
    <div class="small rules mt-s">
      <div><b>Android (Chrome):</b> открой сайт приложения → меню ⋮ → «Добавить на главный экран» / «Установить приложение».</div>
      <div><b>iPhone (Safari):</b> кнопка «Поделиться» → «На экран Домой».</div>
      <div><b>Компьютер (Chrome / Edge):</b> значок установки ⊕ в адресной строке.</div>
      <div>После установки приложение открывается как обычное, без адресной строки, и работает без интернета.</div>
    </div>
  </details>

  <div class="card"><div class="card-h"><h2>О приложении</h2></div>
    <div class="meta" id="about-meta">LifeOS · версия ${APP_VERSION} · ${esc(estimate || 'считаю занятое место…')}</div>
    <button class="btn danger small mt" data-act="resetAll">Стереть все данные</button>
  </div>`;
}

export function mount() {
  if (!estimate && navigator.storage?.estimate) {
    navigator.storage.estimate().then(e => {
      estimate = `занято ${(e.usage / 1048576).toFixed(1)} МБ`;
      const el = document.getElementById('about-meta');
      if (el) el.textContent = `LifeOS · версия ${APP_VERSION} · ` + estimate;
    }).catch(() => {});
  }
}

export const actions = {
  setName: (ds, el) => { state.settings.name = el.value; },
  setCurrency: (ds, el) => { state.settings.currency = el.value; },
  backupDownload: () => {
    if (window.LifeOSNative) {
      const ok = window.LifeOSNative.saveFile(fileName(), JSON.stringify({ app: 'LifeOS', exported: new Date().toISOString(), state }, null, 1));
      if (ok) { state.settings.lastBackup = todayKey(); toast('Копия сохранена в папку «Загрузки»'); } else toast('Не удалось сохранить файл', 'warn');
      return;
    }
    const url = URL.createObjectURL(backupBlob());
    const a = document.createElement('a');
    a.href = url; a.download = fileName();
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    state.settings.lastBackup = todayKey();
    toast('Копия сохранена в «Загрузки» 💾');
  },
  backupShare: async () => {
    const file = new File([backupBlob()], fileName(), { type: 'application/json' });
    try {
      await navigator.share({ files: [file], title: 'Резервная копия LifeOS' });
      state.settings.lastBackup = todayKey();
      toast('Копия отправлена 💾');
    } catch (e) { if (e.name !== 'AbortError') toast('Не получилось: ' + e.message, 'warn'); return false; }
  },
  backupImport: async (ds, el) => {
    const f = el.files?.[0];
    if (!f) return false;
    try {
      const data = JSON.parse(await f.text());
      const next = data.state || data;
      if (!next || typeof next !== 'object' || !('tasks' in next) || !('game' in next)) throw new Error('это не файл копии LifeOS');
      if (!(await confirmBox(`Заменить текущие данные копией от ${data.exported ? new Date(data.exported).toLocaleString('ru-RU') : 'неизвестной даты'}?`, 'Восстановить'))) return false;
      replaceState(next);
      toast('Данные восстановлены ✅');
    } catch (e) { toast('Ошибка: ' + e.message, 'warn'); return false; }
  },
  setSubTime: (ds, el) => { state.settings.subTime = el.value || SUB_TIME; },
  toggleSubRemind: () => { state.settings.subRemind = state.settings.subRemind === false; if (state.settings.subRemind) askNotify(); },
  askNotifNative: () => { try { window.LifeOSNative.askNotify(); } catch { /* */ } setTimeout(() => hooksRefresh(), 1500); return false; },
  askNotif: async () => {
    try { await Notification.requestPermission(); } catch { /* */ }
  },
  resetAll: async () => {
    if (!(await confirmBox('Стереть ВСЕ данные: задачи, привычки, финансы, дневник, опыт? Отменить будет нельзя, если нет резервной копии.', 'Стереть всё'))) return false;
    resetState();
    toast('Все данные стёрты');
  },
};
