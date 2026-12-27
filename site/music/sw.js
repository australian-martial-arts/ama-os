// 27 Dec 2026 (Tate: "make it work as a pwa so offline works"): the AMA Music app. Only the page itself is kept here, so it opens with no
// internet; the songs are saved by the page in the cache 'ama-music-v1' (shared with the Double class page) and are never touched here.
// Network first, so a new version shows as soon as it's online, but a slow network gets 3 seconds before the saved page is used.
const C = 'amamusicapp-v3', SHELL = ['/music/', '/music/manifest.webmanifest', '/config.js', '/music/archivo.woff2', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-180.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('amamusicapp-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  const key = r.mode === 'navigate' ? '/music/' : u.pathname; if (!SHELL.includes(key)) return;
  const net = fetch(r).then(async (res) => { if (res.ok && !res.redirected) { const cp = res.clone(); await caches.open(C).then((c) => c.put(key, cp)).catch(() => {}); } return res; });
  e.waitUntil(net.catch(() => {}));
  const kept = () => caches.open(C).then((c) => c.match(key));
  e.respondWith(Promise.race([net, new Promise((ok) => setTimeout(ok, 3000))]).catch(() => null).then(async (res) => res && res.status < 500 ? res : (await kept()) || net));
});
