// 22 Dec 2026 (back-button review, case 4): the camp and PNO pages keep a half-filled booking in the tab when the family goes Back or reloads.
// Serves site/ locally; every outside request is blocked (no booking reaches the hub or Square). Run: node tests/back/booking-draft.test.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../../site/', import.meta.url);
const srv = http.createServer(async (q, r) => { try { const u = new URL(q.url, 'http://x'); r.setHeader('content-type', u.pathname.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(await readFile(new URL('.' + u.pathname, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const base = `http://localhost:${srv.address().port}`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 375, height: 740 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
try {
  for (const path of ['/camp/summer-2027.html', '/pno/christmas-2026.html']) {
    await p.goto(base + '/about-blank-start'); await p.goto(base + path); await p.waitForTimeout(500);
    await p.fill('#form [name="first"]', 'Testparent'); await p.fill('#form [name="mobile"]', '0400 000 000');
    await p.goto(base + '/other'); await p.goBack(); await p.waitForTimeout(600);
    assert.equal(await p.inputValue('#form [name="first"]'), 'Testparent', path + ': first name kept after Back');
    await p.reload(); await p.waitForTimeout(600);
    assert.equal(await p.inputValue('#form [name="mobile"]'), '0400 000 000', path + ': mobile kept after a reload');
  }
  assert.deepEqual(errs.filter((e) => !/fetch|Failed|network/i.test(e)), []);
  console.log('ok: booking drafts (4 checks)');
} finally { await b.close(); srv.close(); }
