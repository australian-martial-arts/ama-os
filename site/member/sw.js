// 9 Dec 2026 (Tate): the Member Hub as an installed app. Keeps the app itself (this page, the game, icons, fonts) on the phone so it
// opens instantly and works with no signal (showing the family's last copy). Nothing from amaos-member is ever cached here:
// those calls go straight to the internet. Change VER to make every phone take the new files.
const VER = 'mh-20261212a', SHELL = ['/member/', '/member/game.js', '/config.js', '/motion.js', '/member/manifest.webmanifest', '/member/icons/icon-192.png', '/member/icons/apple-180.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('mh-') && k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!same && !font && !/assets\.cdn\.filesafe\.space$/.test(u.hostname)) return; // API calls, videos and everything else: the network as usual
  if (same && !(u.pathname.startsWith('/member/') || u.pathname === '/config.js' || u.pathname === '/motion.js')) return;
  if (r.mode === 'navigate') { // the page: the newest when online, the kept copy when not
    e.respondWith(fetch(r).then((res) => { const c = res.clone(); caches.open(VER).then((x) => x.put('/member/', c)); return res; })
      .catch(() => caches.match('/member/', { ignoreSearch: true }))); return; }
  const put = (res) => { if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(VER).then((x) => x.put(same ? u.pathname : r, c)); } return res; };
  if (!same) { e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then(put))); return; } // fonts and the logo: kept once
  // our own files (the game, config): the newest when online (so the page and the game always match), the kept copy if the signal is weak or gone
  e.respondWith(new Promise((ok) => {
    let done = false; const kept = () => caches.match(u.pathname).then((hit) => { if (hit && !done) { done = true; ok(hit); } return hit; });
    const t = setTimeout(kept, 3000);
    fetch(r).then(put).then((res) => { clearTimeout(t); if (!done) { done = true; ok(res); } })
      .catch(() => { clearTimeout(t); kept().then((hit) => { if (!done) { done = true; ok(hit || Response.error()); } }); });
  }));
});
