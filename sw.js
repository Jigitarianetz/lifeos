// Service worker: приложение работает без интернета. При обновлении файлов поменяй VERSION.
const VERSION = 'lifeos-v9';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'css/fonts.css',
  'fonts/manrope-cyrillic.woff2', 'fonts/manrope-cyrillic-ext.woff2', 'fonts/manrope-latin.woff2', 'fonts/unbounded-cyrillic.woff2', 'fonts/unbounded-cyrillic-ext.woff2', 'fonts/unbounded-latin.woff2',
  'js/app.js', 'js/morph.js', 'js/native.js', 'js/store.js', 'js/merge.js', 'js/version.js', 'js/icons.js', 'js/sheet.js', 'js/ui.js', 'js/logic.js', 'js/game.js', 'js/audio.js', 'js/pomo.js', 'js/alarms.js', 'js/overlays.js', 'js/reminders.js',
  'js/views/today.js', 'js/views/tasks.js', 'js/views/habits.js', 'js/views/finance.js', 'js/views/focus.js', 'js/views/more.js',
  'js/views/journal.js', 'js/views/sleep.js', 'js/views/review.js', 'js/views/profile.js', 'js/views/settings.js', 'js/views/search.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Сначала сеть (чтобы сразу видеть обновления), без сети — из кэша
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => list[0] ? list[0].focus() : self.clients.openWindow('./')));
});
