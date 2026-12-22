// 22 Dec 2026 (site features, preview for Mark): dark mode follows the device until a choice is saved, Show/Hide on the PIN,
// a skip link. Off for everyone else until FEAT_ALL. Serves site/ locally; the sign-in library is stubbed; nothing leaves the machine.
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../../site/', import.meta.url);
const srv = http.createServer(async (q, r) => { try { const u = new URL(q.url, 'http://x'); const f = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
  r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(await readFile(new URL('.' + f, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const base = `http://localhost:${srv.address().port}/`;
const STUB = "var A={getSession:async()=>({data:{session:null}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},signOut:async()=>({}),getUser:async()=>({data:{user:null}})};window.supabase={createClient:()=>({auth:A,functions:{invoke:async()=>({data:null})},from(){return this}})};window.SimpleWebAuthnBrowser={browserSupportsWebAuthn:()=>false,startAuthentication:async()=>({})};";
const b = await chromium.launch();
async function open(scheme, q, saved) {
  const c = await b.newContext({ viewport: { width: 320, height: 640 }, colorScheme: scheme, reducedMotion: 'reduce' }); const p = await c.newPage();
  await p.route(/^https?:\/\/(?!localhost)/, (x) => /jsdelivr/.test(x.request().url()) ? x.fulfill({ contentType: 'text/javascript', body: STUB }) : x.abort());
  if (saved) await p.addInitScript((v) => localStorage.setItem('amaosTheme', v), saved);
  await p.goto(base + q); await p.waitForTimeout(500); return { p, c };
}
try {
  let { p, c } = await open('dark', '');
  assert.equal(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), null, 'no preview: unchanged');
  assert.equal(await p.isVisible('#pinEye'), false); await c.close();
  ({ p, c } = await open('dark', '?preview=1'));
  assert.equal(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'follows a dark device');
  await p.evaluate(() => { document.getElementById('stepEmail').hidden = false; });
  await p.fill('#pin', '1234'); await p.click('#pinEye');
  assert.deepEqual(await p.evaluate(() => [document.getElementById('pin').type, document.getElementById('pinEye').getAttribute('aria-pressed')]), ['text', 'true']);
  await p.keyboard.press('Enter'); // the PIN keeps focus, the eye is a button, not a submit
  await p.goto(base + '?preview=1'); await p.waitForTimeout(400); await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'skipLink', 'Tab reaches the skip link first');
  assert.ok(await p.evaluate(() => { const r = document.getElementById('pinEye').getBoundingClientRect(), i = document.getElementById('pin').getBoundingClientRect(); return r.right <= i.right && r.left >= i.left; }), 'the eye sits inside the PIN box on a small phone');
  await c.close();
  ({ p, c } = await open('dark', '?preview=1', 'light'));
  assert.equal(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), null, 'a saved choice wins over the device');
  await c.close();
  console.log('ok: site features (8 checks)');
} finally { await b.close(); srv.close(); }
