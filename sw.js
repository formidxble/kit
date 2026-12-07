// Guarda las apps en el teléfono para que abran sin internet.
// Muestra la copia guardada al instante y la actualiza en segundo plano.
const CACHE = 'kit-v8';
const FILES = ['./', './index.html', './icon.png', './vidas/', './vidas/index.html', './vidas/icon.png',
  './muebles/', './muebles/index.html', './muebles/app.css', './muebles/icon.png',
  './muebles/js/main.js', './muebles/js/model.js', './muebles/js/build.js', './muebles/js/iso.js',
  './muebles/js/nest.js', './muebles/js/drive.js', './muebles/js/ui.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => {
      if (r.ok && new URL(e.request.url).origin === location.origin) c.put(e.request, r.clone());
      return r;
    }).catch(() => hit);
    return hit || net;
  }));
});
