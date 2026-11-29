// Service worker för Ronnys Hub – gör att sidan kan installeras som app och att ramen startar även utan nät.
// Själva innehållet (Apps Script-sidan) hämtas alltid färskt; bara ramens egna filer sparas här.
var CACHE = 'ronnyhub-ram-v14';
var FILER = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'familj.webmanifest', 'ikon-192.png', 'ikon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILER.map(function (f) { return new Request(f, { cache: 'no-store' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nycklar) {
    return Promise.all(nycklar.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Nätet först (så att ändringar i config.js syns direkt), sparad kopia om nätet saknas.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // cache: 'no-store' = förbi webbläsarens egen cache (GitHub Pages säger annars att filerna får sparas i 10 min)
  e.respondWith(fetch(e.request.url, { cache: 'no-store', credentials: 'same-origin' }).then(function (svar) {
    var kopia = svar.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, kopia); });
    return svar;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (s) { return s || caches.match('index.html'); });
  }));
});
