// The staff cancellation form: the offer must be answered before anything is logged, and "nothing offered" says why in the staff notes only.
// An invented family; the form is cut out of site/index.html and the API is a stand-in. Run: node tests/back/cancel-form.test.mjs (SHOTS=folder for pictures)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), html = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
const cut = (a, z) => { const i = html.indexOf(a), j = html.indexOf(z, i); assert.ok(i > 0 && j > i, a); return html.slice(i, j); };
const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], app = cut('    function tidyTag(k)', "    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tidy]')") + cut('    function formPrev(', '    function holdForm(') + cut('    var CX_TERMS =', '    window.AMAOS_CXFORM');
const all = /CXOFFER_ALL = true/.test(html), b = await chromium.launch(), errs = [];
async function open(first, w = 420) {
  const p = await (await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.setContent(`<html data-theme="light"><head><style>${css}</style></head><body style="padding:14px"><div id="cxfBox"></div></body></html>`);
  await p.evaluate((first) => { window.$ = (i) => document.getElementById(i); window.ME = { first }; window.esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); window.saved = []; window.osOpen = window.holdForm = window.loadCx = () => {};
    window.hubAct = async (q) => { if (q.kind === 'cancel') { saved.push(q); return { ok: true, id: 'C0001', status: q.saved ? 'saved - stayed' : 'waiting for signature' }; } if (q.kind === 'cxlookup') return { ok: true, found: true, joinedText: '3 Feb 2025', months: 23, under12: false };
      if (q.kind === 'cxpreview') return { ok: true, next: 'x', rows: [], saved: q.saved }; return { ok: true, items: [] }; }; }, first);
  await p.addScriptTag({ content: app }); await p.evaluate(() => cxForm()); await p.waitForFunction(() => document.activeElement === $('cxFind')); // it moves the cursor there a moment after opening
  await p.evaluate(() => { $('cxMan').open = true; }); for (const [k, v] of [['cxFirst', 'Sam'], ['cxLast', 'Ng'], ['cxMobile', '0400000000'], ['cxEmail', 'sam@example.com'], ['cxKids', 'Leo Ng']]) await p.fill('#' + k, v);
  await p.click('[data-for=cxLoc] [data-v=Concord]'); return p;
}
const why = (p, k) => p.click(`[data-for=cxWhy] [data-v=${k}]`), offer = (p, t) => p.click(`[data-for=cxOffer] [data-v^="${t}"]`), msg = (p) => p.textContent('#cxMsg');
const log = async (p) => { await p.click('#cxGo'); await p.click('.fp-go'); await p.waitForSelector('text=Logged as C0001'); return p.evaluate(() => saved[0]); };
try {
  let p = await open('tate'); await why(p, 'time'); await p.fill('#cxWords', 'Soccer on the same night'); await why(p, 'busy'); assert.equal(await p.inputValue('#cxWords'), 'Soccer on the same night', 'changing the reason keeps their words');
  assert.ok(await p.isHidden('#cxOut'), 'the offer comes before what happened'); await p.click('#cxGo'); assert.equal(await msg(p), 'Choose what you offered them.');
  await offer(p, 'Smaller package'); assert.equal(await msg(p), '', 'the message goes once it is answered'); await p.click('[data-out=go]'); await p.click('[data-for=cxEin] [data-v=no]'); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/cancel-form.png', fullPage: true });
  let r = await log(p); assert.deepEqual([r.reasonText, r.offered, r.saved, r.notes], ['Too busy or other activities', 'Smaller package', false, '']);
  p = await open('mark'); await why(p, 'cost'); await offer(p, 'none:They'); await p.click('[data-out=stay]'); await p.click('#cxGo'); assert.equal(await msg(p), 'Choose the offer that kept them.'); await p.click('[data-out=go]'); await p.click('[data-for=cxEin] [data-v=no]'); await p.fill('#cxNotes', 'Ring after 5');
  r = await log(p); assert.deepEqual([r.offered, r.notes], ['', 'Ring after 5 | Nothing offered: they had already decided'], 'why nothing was offered is for staff only');
  p = await open('mark'); await why(p, 'unhappy'); await offer(p, 'none:Haven'); await p.click('[data-out=stay]'); r = await log(p); assert.deepEqual([r.saved, r.complaint, r.offered], [true, true, ''], 'a complaint that stays can be logged');
  if (!all) { p = await open('sarah'); assert.equal(await p.locator('[data-for=cxWhy] button').count(), 8, 'everyone else: the form as it was'); await why(p, 'cost'); assert.equal(await p.locator('select#cxOffer option').count(), 3); await p.click('[data-out=go]'); await p.click('[data-for=cxEin] [data-v=no]'); r = await log(p); assert.deepEqual([r.offered, r.notes], ['', '']); }
  else { p = await open('sarah', 1000); assert.equal(await p.locator('[data-for=cxWhy] button').count(), 9, 'every staff member gets the new form'); await why(p, 'moving'); await offer(p, 'Switch school'); await p.click('[data-out=stay]'); r = await log(p); assert.deepEqual([r.saved, r.offered], [true, 'Switch school']); }
  assert.deepEqual(errs, []); console.log('cancel form: all passed');
} finally { await b.close(); }
