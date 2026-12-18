// Service worker: приложение работает без интернета. При обновлении файлов поменяй VERSION.
const VERSION = 'lifeos-v7';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/morph.js', 'js/native.js', 'js/store.js', 'js/icons.js', 'js/sheet.js', 'js/ui.js', 'js/logic.js', 'js/game.js', 'js/audio.js', 'js/pomo.js', 'js/alarms.js', 'js/overlays.js',
  'js/views/today.js', 'js/views/tasks.js', 'js/views/habits.js', 'js/views/finance.js', 'js/views/focus.js', 'js/views/more.js',
  'js/views/journal.js', 'js/views/sleep.js', 'js/views/review.js', 'js/views/profile.js', 'js/views/settings.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

const FONTS = 'lifeos-fonts';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Сначала сеть (чтобы сразу видеть обновления), без сети — из кэша
self.addEventListener('fetch', e => {
  const req = e.request;
  // Шрифты: один раз скачали — дальше работают без интернета
  if (req.method === 'GET' && FONT_HOSTS.includes(new URL(req.url).hostname)) {
    e.respondWith(caches.open(FONTS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { c.put(req, res.clone()); return res; }))));
    return;
  }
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
