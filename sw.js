// Guarda las apps en el teléfono para que abran sin internet.
// Muestra la copia guardada al instante y la actualiza en segundo plano.
const CACHE = 'kit-v31';
const FILES = ['./', './index.html', './icon.png', './avatar.jpg', './vidas/', './vidas/index.html', './vidas/icon.png',
  './muebles/', './muebles/index.html', './muebles/icon.png',
  './widget/', './widget/index.html', './widget/icon.png', './widget/CalendarioSemanal.js',
  './presupuesto/', './presupuesto/index.html', './presupuesto/icon.png',
  './ropa/', './ropa/index.html', './ropa/icon.png'];

self.addEventListener('install', e => {
  // cache: 'reload' baja los archivos del servidor y no de la caché del navegador (Pages la deja 10 min).
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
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
    const same = new URL(e.request.url).origin === location.origin;
    const net = (same ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
      if (r.ok && same) c.put(e.request, r.clone());
      return r;
    }).catch(() => hit);
    return hit || net;
  }));
});
