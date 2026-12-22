// 22 Dec 2026 (Tate: "make class checkin page a pwa"): the check-in tablet as an installed app. The page itself, config.js and qrcode.js are
// kept so the app still opens when the internet is down (check-ins are already saved on the tablet until it's back). Always the
// network first, so a new version shows as soon as it's online. Nothing from amaos-checkin (the server) is ever kept here.
var C = 'amack-v1', SHELL = ['/checkin/', '/checkin/qrcode.js', '/config.js', '/icons/icon-192.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(SHELL); }).catch(function () {})); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('amack-') === 0 && k !== C; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  var key = r.mode === 'navigate' ? '/checkin/' : u.pathname; if (r.mode !== 'navigate' && SHELL.indexOf(key) < 0) return;
  e.respondWith(fetch(r).then(function (res) { if (res && res.ok) { var cp = res.clone(); caches.open(C).then(function (c) { c.put(key, cp); }); } return res; })
    .catch(function () { return caches.match(key).then(function (m) { return m || Response.error(); }); }));
});
