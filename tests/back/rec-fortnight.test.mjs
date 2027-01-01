// "Payments come out" on the recommendation (scripts/rec_art.js): weekly unless staff pick fortnightly, which goes with the joining link as fq=2.
// The real page against a stand-in server: nothing is sent. Run: node tests/back/rec-fortnight.test.mjs (SHOTS=folder for a picture)
import { createRequire } from 'node:module'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../../site/', import.meta.url);
const srv = http.createServer(async (q, r) => { try { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(await readFile(new URL('.' + p, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
await new Promise((ok) => srv.once('listening', ok)); const b = await chromium.launch();
async function one(name, pick) {
  const p = await (await b.newContext({ viewport: { width: 1100, height: 1000 } })).newPage(); let sent = null;
  await p.addInitScript((name) => { window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 'x' } } }), onAuthStateChange: () => ({}) } }) }; localStorage.setItem('amaHubSession', JSON.stringify({ name, token: 'x', exp: Date.now() + 1e7, mgmt: true })); }, name);
  await p.route(/^https?:\/\/(?!localhost)/, async (r) => { if (!/functions\/v1/.test(r.request().url())) return r.abort(); const q = r.request().postDataJSON() || {}; if (q.act === 'recsend') sent = q.fields; return r.fulfill({ json: /amaos-me/.test(r.request().url()) ? { name, recOn: true, role: 'owner', perms: [] } : { ok: true } }); });
  await p.goto(`http://localhost:${srv.address().port}/recommend/`); await p.waitForFunction(() => !document.getElementById('amaOsApp').hidden && document.querySelector('#students .stu'), null, { timeout: 12000 }); await p.waitForTimeout(1500);
  const sel = p.locator('#amaEvery'); if (pick === null) { assert.equal(await sel.count(), 0, 'not shown to ' + name); return; }
  assert.ok(await sel.isVisible(), 'the choice can be seen'); await sel.selectOption(pick); await p.locator('#amaFrom').selectOption(pick ? 'c' : ''); if (process.env.SHOTS) { await sel.scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOTS + '/rec-every.png' }); }
  await p.evaluate(() => { document.querySelector('#amaIntake [data-q="joining_link_params"]').value = 'w=128.00&u=128.00'; document.getElementById('amaIntakeSubmit').click(); });
  for (let i = 0; i < 30 && !sent; i++) await p.waitForTimeout(100); assert.equal(/&fq=2(&|$)/.test(sent.joining_link_params), pick === '2', sent.joining_link_params); assert.equal(/&pm=c(&|$)/.test(sent.joining_link_params), pick === '2', 'paid by card');
}
try { await Promise.all([one('Tate', '2'), one('Mark', ''), one('Laurie', null)]); console.log('recommendation fortnightly choice: all passed'); } finally { await b.close(); srv.close(); }
