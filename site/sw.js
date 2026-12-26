// 8 Dec 2026 (Mark): AMA OS staff alerts. Shows a push notification and opens AMA OS when it's tapped. Nothing is cached here.
// 13 Dec 2026 (Mark): hold and early-stop alerts carry Approve / Decline buttons (Android and computers; iPhones open that one request).
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
var ICON = 'https://assets.cdn.filesafe.space/mJHWOMMUzCTf7U6UVESA/media/6abcae596c64b8e488a7587f.png';
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  var o = { body: d.body || '', tag: d.tag || undefined, data: { url: d.url || '/', act: d.act || null }, icon: ICON };
  if (d.act && d.act.t) { o.actions = [{ action: 'yes', title: d.act.yes || 'Approve' }, { action: 'no', title: d.act.no || 'Decline' }]; o.requireInteraction = true; }
  e.waitUntil(self.registration.showNotification(d.title || 'AMA OS', o));
});
function openUrl(url) {
  if (url.indexOf(self.location.origin) !== 0) return self.clients.openWindow(url); // 27 Dec 2026: a hub link opens beside AMA OS, not over it
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    // 27 Dec 2026: tell the open AMA OS where to go (iPhones don't move an open app with navigate); a different page (e.g. /double/) still navigates
    for (var i = 0; i < cs.length; i++) { var c = cs[i]; if (c.url.indexOf(self.location.origin) === 0 && 'focus' in c) {
      var samePage = new URL(c.url).pathname === new URL(url).pathname;
      if (samePage) c.postMessage({ type: 'amaos-open', url: url }); else if (c.navigate) { try { c.navigate(url); } catch (x) {} }
      return c.focus().catch(function () {}).then(function () { if (samePage) c.postMessage({ type: 'amaos-open', url: url }); }); } }
    return self.clients.openWindow(url);
  });
}
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var data = e.notification.data || {}, url = new URL(data.url || '/', self.location.origin).href, a = data.act;
  if (a && a.t && (e.action === 'yes' || e.action === 'no')) {
    e.waitUntil(fetch(a.u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: a.t, yes: e.action === 'yes' }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { return self.registration.showNotification(j && j.ok ? 'Done' : 'Not saved', { body: j && j.ok ? j.msg : ((j && j.error) || 'Open AMA OS to decide.'), data: { url: url }, icon: ICON }); })
      .catch(function () { return self.registration.showNotification('Not saved', { body: 'No connection. Open AMA OS to decide.', data: { url: url }, icon: ICON }); }));
    return;
  }
  e.waitUntil(openUrl(url));
});
