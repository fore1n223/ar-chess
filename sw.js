// Service Worker: кэширует игру, чтобы она открывалась без интернета и ставилась как приложение.
const VERSION = 'archess-v2.0.0';

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'css/base.css',
  'css/hud.css',
  'css/menu.css',
  'js/fallback.js',
  'js/main.js',
  'js/config.js',
  'js/store.js',
  'js/state.js',
  'js/scene.js',
  'js/board.js',
  'js/pieces.js',
  'js/theme.js',
  'js/input.js',
  'js/ar.js',
  'js/clock.js',
  'js/sound.js',
  'js/net.js',
  'js/online.js',
  'js/game.js',
  'js/hud.js',
  'js/menu.js',
  'js/review.js',
  'js/stats.js',
  'js/pgn.js',
  'js/engine/client.js',
  'js/engine/engine.worker.js',
  'js/ui/dom.js',
  'js/ui/toast.js',
  'js/ui/dialogs.js',
];

const CDN = /^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // свои файлы: сначала сеть (чтобы обновления приходили сразу), без сети — из кэша
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })),
    );
    return;
  }

  // библиотеки и шрифты с CDN не меняются (версия в адресе): сначала кэш
  if (CDN.test(url.hostname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      })),
    );
  }
});
