// Membership change form: the staff-only "MUST COMPLETE DDR IN PERSON!" note shows in the form and after sending, and is never in what is sent.
// The form is cut out of site/index.html and the API is a stand-in. Run: node tests/back/change-ddr.test.mjs (SHOTS=folder for pictures)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), html = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
const i = html.indexOf('    var MC_DDR_FOR ='), j = html.indexOf('    window.AMAOS_MCFORM = mcForm;', i); assert.ok(i > 0 && j > i);
const app = html.slice(i, j), css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], all = /MC_DDR_FOR = \[[^\]]*'\*'/.test(html), b = await chromium.launch(), NOTE = 'MUST COMPLETE DDR IN PERSON!';
try {
  for (const first of ['tate', 'mark', 'sarah']) {
    const p = await (await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.setContent(`<html data-theme="light"><head><style>${css}</style></head><body style="padding:14px"><div id="mcBox"></div></body></html>`);
    await p.evaluate((first) => { window.$ = (i) => document.getElementById(i); window.ME = { first }; window.MCV = {}; window.esc = (t) => String(t ?? ''); window.hubAct = async () => ({ ok: true }); window.loadMc = () => {}; }, first);
    await p.addScriptTag({ content: app }); await p.evaluate(() => mcForm());
    const want = all || first !== 'sarah' ? 1 : 0; assert.equal(await p.getByText(NOTE).count(), want, first); assert.equal(await p.locator('#mcPrev .exDdr').count(), 0, 'not in the text preview');
    if (process.env.SHOTS && first === 'tate') await p.screenshot({ path: process.env.SHOTS + '/mc.png' }); assert.deepEqual(errs, []);
  }
  assert.ok(html.includes("esc(MCV.flash) + '</p>' + mcDdr()"), 'and again once it is sent'); console.log('membership change note: all passed');
} finally { await b.close(); }
