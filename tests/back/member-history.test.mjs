// 22 Dec 2026 (back-button review): Member Hub tabs are Back steps, so Back on a phone doesn't close the app.
// Serves site/ locally, mocks the API (nothing reaches Supabase), checks at phone size. Run: node tests/back/member-history.test.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../../site/', import.meta.url);
const srv = http.createServer(async (q, r) => { try { const u = new URL(q.url, 'http://x'); let f = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
  r.end(await readFile(new URL('.' + f, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const base = `http://localhost:${srv.address().port}`;
const ME = { ok: true, family: 'Test Family', kids: [{ id: 'k1', name: 'Test Kid' }] };
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.route(/supabase\.co\/functions/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify((r.request().postDataJSON() || {}).act === 'me' ? ME : { ok: true }) }));
await p.route(/^https?:\/\/(?!localhost)/, (r) => r.request().url().includes('supabase.co/functions') ? r.fallback() : r.abort());
try {
  await p.goto(base + '/member/'); await p.evaluate((me) => { localStorage.setItem('amaMemberToken', 'fake'); localStorage.setItem('amaMemberMe', JSON.stringify(me)); }, ME);
  await p.goto(base + '/member/'); await p.waitForTimeout(1200);
  const tab = () => p.evaluate(() => (document.querySelector('nav [data-v].on') || {}).dataset?.v || '?');
  assert.equal(await tab(), 'home');
  await p.click('nav [data-v="book"]'); await p.waitForTimeout(300); await p.click('nav [data-v="more"]'); await p.waitForTimeout(300);
  await p.goBack(); await p.waitForTimeout(300); assert.equal(await tab(), 'book', 'Back goes to the last tab');
  await p.goBack(); await p.waitForTimeout(300); assert.equal(await tab(), 'home', 'then Home');
  assert.ok(p.url().includes('/member/'), 'still in the Member Hub');
  assert.deepEqual(errs, []); console.log('ok: member hub history (4 checks)');
} finally { await b.close(); srv.close(); }
