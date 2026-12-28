/* Service worker: utamakan jaringan (agar pembaruan cepat terpakai), jatuh ke cache saat offline. */
var CACHE = 'breakdown-tagihan-v1';
var ASET = ['./', './index.html', './style.css', './responsive.css', './database.js', './auth.js', './charts.js', './app.js', './public.js',
  './cicilan.js', './tabungan.js', './transaksi.js', './admin.js', './laporan.js', './export.js', './mulai.js', './manifest.json', './favicon.ico',
  './assets/logo.png', './assets/icons/icon-192.png', './assets/icons/icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASET); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n.indexOf('breakdown-tagihan-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(function (res) {
    if (res.ok) { var salin = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, salin); }); }
    return res;
  }).catch(function () {
    return caches.match(r).then(function (m) {
      if (m) return m;
      if (r.mode === 'navigate') return caches.match('./index.html');
      return new Response('', { status: 504 });
    });
  }));
});
