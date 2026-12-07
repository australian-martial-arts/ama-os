// 8 Dec 2026 (Mark): AMA OS staff alerts. Shows a push notification and opens AMA OS when it's tapped. Nothing is cached here.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'AMA OS', { body: d.body || '', tag: d.tag || undefined, data: { url: d.url || '/' },
    icon: 'https://assets.cdn.filesafe.space/mJHWOMMUzCTf7U6UVESA/media/6abcae596c64b8e488a7587f.png' }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close(); var url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(self.location.origin) === 0 && 'focus' in cs[i]) { cs[i].navigate(url); return cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
