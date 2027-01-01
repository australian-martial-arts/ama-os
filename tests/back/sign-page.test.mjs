// The page families sign for holds, cancellations and changes: the signature stays when a phone's address bar slides away, against a
// stand-in server: nothing real is read or signed. Run: node tests/back/sign-page.test.mjs
import { createRequire } from 'node:module'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../../site/', import.meta.url);
const srv = http.createServer(async (q, r) => { try { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(await readFile(new URL('.' + p, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
await new Promise((ok) => srv.once('listening', ok)); const b = await chromium.launch();
const ink = (p) => p.evaluate(() => { const c = document.getElementById('cv'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x, i) => i % 4 === 3 && x > 0); });
async function one(kind) {
  const p = await (await b.newContext({ viewport: { width: 375, height: 740 } })).newPage(), errs = []; let sent = null; p.on('pageerror', (e) => errs.push(String(e)));
  const doc = { kind, id: 'X1', holder: 'Sam Ng', first: 'Sam', students: 'Leo Ng', location: 'Concord', reason: 'Going away', terms: 'Words.' };
  await p.route(/^https?:\/\/(?!localhost)/, async (r) => { if (!/amaos-sign/.test(r.request().url())) return r.abort(); const q = r.request().postDataJSON(); if (q.act === 'sign') sent = q; return r.fulfill({ json: { ok: true, doc, emailed: true } }); });
  await p.goto(`http://localhost:${srv.address().port}/sign/?t=abc`); await p.waitForSelector('#cv');
  const sign = async () => { await p.locator('#cv').scrollIntoViewIfNeeded(); const q = await p.locator('#cv').boundingBox(); await p.mouse.move(q.x + 20, q.y + 60); await p.mouse.down(); await p.mouse.move(q.x + 200, q.y + 110, { steps: 8 }); await p.mouse.up(); };
  const to = async (width, height) => { await p.setViewportSize({ width, height }); await p.waitForTimeout(120); };
  await sign(); await to(375, 660); assert.ok(await ink(p), kind + ': kept when only the height changes');
  await to(740, 375); assert.ok(!(await ink(p)), kind + ': cleared when the phone is turned'); await p.check('#agree'); await p.click('#go'); assert.match(await p.textContent('#err'), /sign in the box/); await sign(); await to(740, 330); await p.click('#clr'); assert.ok(!(await ink(p))); await sign();
  await p.click('#go'); await p.waitForSelector('.done'); assert.match(sent.sig, /^data:image\/png;base64,/); assert.deepEqual(errs, []);
}
try { await Promise.all(['hold', 'cancel', 'change'].map(one)); console.log('signing page: all 3 agreements passed'); } finally { await b.close(); srv.close(); }
