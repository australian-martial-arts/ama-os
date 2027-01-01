// "Forms in, but no payment link" (site/index.html joinRemake): the amounts are seen before a link is made. Invented family, stand-in API.
// Run: node tests/back/join-remake.test.mjs (SHOTS=folder for a picture)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), html = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
const i = html.indexOf('    function joinRemake('), app = html.slice(i, html.indexOf('    var CX_TERMS =', i)), css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], b = await chromium.launch();
try { const p = await (await b.newContext({ viewport: { width: 700, height: 500 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setContent(`<html data-theme="light"><head><style>${css}</style></head><body style="padding:14px"><div><div id="jlOut"></div></div></body></html>`);
  await p.evaluate(() => { window.esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); window.calls = [];
    window.api = async (f, q) => { calls.push(q); const sum = { today: 0, first: 256, date: q.start, then: 256, every: 'fortnight' }; return q.list ? { ok: true, items: [{ cid: 'abc', at: '2027-01-02T00:00:00Z', name: 'Sam <b>Ng', school: 'Concord', why: 'paid fortnightly, no link made' }] } : q.go ? { ok: true, link: 'https://ama-os.train-ama.com/pay/?c=abc', sum } : { ok: true, preview: true, sum }; }; });
  await p.addScriptTag({ content: app }); await p.evaluate(() => joinRemake(document.getElementById('jlOut'))); await p.waitForSelector('.jrS'); assert.ok(await p.getByText('Sam <b>Ng').isVisible());
  await p.click('.jrS'); assert.match(await p.textContent('.jrO'), /Pick the first payment day/); await p.fill('.jrD', '2027-01-14'); await p.click('.jrS'); await p.waitForSelector('.jrG'); assert.match(await p.textContent('.jrO'), /\$256\.00 on Thu,? 14 Jan,? 2027, then \$256\.00 every fortnight/);
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/remake.png' });
  await p.fill('.jrD', '2027-01-15'); assert.equal(await p.locator('.jrG').count(), 0, 'a new day needs a new look'); await p.fill('.jrD', '2027-01-14'); await p.click('.jrS'); await p.click('.jrG'); await p.waitForSelector('.jrL');
  const go = await p.evaluate(() => calls.filter((c) => c.go)); assert.equal(go.length, 1); assert.deepEqual([go[0].start, go[0].sum.first], ['2027-01-14', 256]); assert.ok(await p.isDisabled('.jrS')); assert.deepEqual(errs, []); console.log('remake a link: all passed');
} finally { await b.close(); }
