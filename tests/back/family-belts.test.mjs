// 2 Jan 2027: changing a Little Dragon's belt from the family page (site/ldbelt.js), on both family pages. Invented children; the app's own
// belt code is cut out of site/index.html and the API is a stand-in. Run: node tests/back/family-belts.test.mjs (SHOTS=folder for pictures)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const rd = (f) => readFile(new URL('../../site/' + f, import.meta.url), 'utf8'), html = await rd('index.html'), LB = await rd('ldbelt.js'), FP = await rd('fampage.js');
const cut = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i > 0 && j > i, a); return html.slice(i, j); };
const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], app = cut('    var LDB = {};', '    function famTasks(');
const LADDER = [['White', 8, '#ffffff'], ['Yellow', 12, '#f6d32d'], ['Orange', 14, '#f5891f'], ['Green', 16, '#2e9b46'], ['Blue', 18, '#2a6fd6'], ['Purple', 20, '#7d3cc8'], ['Brown', 22, '#8a5a2b'], ['Red', 24, '#d62828'], ['Red & Black', 26, '#d62828'], ['Little Dragon Master Belt', 0, '#c9a227']].map(([name, need, col]) => ({ name, need, col }));
const b = await chromium.launch(), errs = []; let n = 0; const ok = (v, m) => { assert.ok(v, m); n++; }, eq = (x, y, m) => { assert.deepEqual(x, y, m); n++; };
async function page(w, h, fam3, edit, dark) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.setContent(`<html data-theme="${dark ? 'dark' : 'light'}"><head><style>${css}</style></head><body style="padding:16px"><div id="famWrap" style="display:block"><div class="fv" id="fv"><div class="fv-hero"><div class="fv-av">S</div><div class="fv-who"><h2>Sampleton family</h2></div></div></div><div id="st"></div><div id="vw"></div><div id="py"></div></div></body></html>`);
  await p.evaluate(({ LADDER, edit }) => { window.LADDER = LADDER; window.EDITOK = edit; window.calls = []; window.fail = ''; window.toasts = []; window.AMAOS_TOAST = (t) => toasts.push(t);
    window.R = { k1: { id: 'k1', name: 'Ruby Sampleton', school: 'Marrickville', belt: 1, stripes: 12 }, k2: { id: 'k2', name: 'Theo Sampleton', school: '', belt: 2, stripes: 5 } };
    window.kid = (r) => { const L = LADDER[r.belt]; return { ...r, beltName: L.name, col: L.col, next: LADDER[r.belt + 1]?.name || '', need: L.need, ready: L.need > 0 && r.stripes >= L.need }; };
    window.esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); window.perm = () => window.EDITOK;
    window.api = async (fn, q) => { calls.push({ fn, ...q }); if (fail && q.act === 'ldbeltset') { if (fail === 'net') throw new Error('x'); return { ok: false, error: fail }; }
      if (q.act === 'ldfam') return { ok: true, kids: Object.values(R).map(kid) }; if (q.act === 'ldbeltlog') return { ok: true, log: [{ at: '2026-12-30T01:00:00Z', by: 'Tester One', action: 'corrected', from: 'White', to: 'Yellow', fs: 3, ts: 11 }], kid: kid(R[q.member]), ladder: LADDER, canEdit: !window.SRVNO };
      const r = R[q.member]; if (q.op === 'promote') { r.belt++; r.stripes = 0; } else { r.belt = q.belt; r.stripes = q.stripes; } return { ok: true, kid: kid(r) }; }; }, { LADDER, edit });
  await p.addScriptTag({ content: LB }); await p.addScriptTag({ content: app });
  if (fam3) { await p.addScriptTag({ content: FP }); await p.evaluate(() => { const bl = (r) => { const k = kid(r); return { prog: 'Little Dragons', name: k.beltName, next: k.next, done: k.stripes, need: k.need, unit: 'stripes', ready: k.ready, since: '' }; }, tk = { prog: 'Taekwondo', name: 'Green', next: 'Blue', done: 3, need: 20, unit: 'classes', ready: false, since: '2026-09-12' };
      const k0 = { history: [], subs: [], training: null, groups: 'Little Dragons', school: 'Marrickville' }, P = JSON.parse(JSON.stringify({ ok: true, today: '2027-01-02', bad: [], extras: [], kids: [{ ...k0, mid: 'k1', name: R.k1.name, belt: bl(R.k1), belts: [bl(R.k1)] }, { ...k0, mid: 'k9', name: 'Isla Sampleton', groups: 'Ninjas', belt: tk, belts: [tk] }] }));
      AMA_FAM3.mount({ students: [], events: [], msgs: [], invites: {}, school: 'Concord' }, { strip: st, view: vw, pay: py, belt: perm('ldbelt') ? ldEdit : null, get: () => { window.gets = (window.gets || 0) + 1; return Promise.resolve(P); } }); }); }
  else await p.evaluate(() => famBelts({ mobile: '0400000000', school: 'Concord' }, fv));
  await p.waitForTimeout(150); return p;
}
const shot = (p, f) => process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/' + f + '.png' }), sets = (p) => p.evaluate(() => calls.filter((c) => c.act === 'ldbeltset').map(({ fn, op, member, belt, stripes, school }) => ({ fn, op, member, belt, stripes, school }))), done = (p) => p.waitForSelector('.lbe', { state: 'detached' });
try {
  let p = await page(900, 900, false, true); eq(await p.locator('[data-ldk]').count(), 2, 'a Change button for each child'); ok(!(await p.locator('a.fv-ld').count()), 'no longer a link away');
  await shot(p, 'fam-old'); await p.click('[data-ldk=k2]'); await p.waitForSelector('.lbe [data-b]'); ok(await p.locator('.rdy').count() === 0, 'not ready: no promote'); ok(await p.isDisabled('[data-ok]'), 'nothing changed: Save is off');
  await p.click('[data-n="9"]'); ok(/will be Orange, 9 of 14/.test(await p.textContent('.will'))); await p.click('[data-d="1"]'); await p.mouse.click(5, 5); ok(await p.locator('.lbe').count() === 1, 'a stray click keeps the change');
  await p.evaluate(() => { fail = 'Not switched on.'; }); await p.click('[data-ok]'); await p.waitForFunction(() => document.querySelector('.lbe .er').textContent === 'Not switched on.'); ok(!(await p.isDisabled('[data-ok]')), 'can try again');
  await p.evaluate(() => { fail = ''; calls.length = 0; }); await p.click('[data-ok]'); await done(p); await p.waitForSelector('text=10 of 14 stripes');
  eq(await sets(p), [{ fn: 'amaos-checkin', op: 'set', member: 'k2', belt: 2, stripes: 10, school: 'Concord' }], 'saved once, with the family\u2019s school when the child has none'); eq(await p.locator('.fv-lds').count(), 1);
  await p.click('[data-ldk=k1]'); await p.waitForSelector('[data-up]'); await p.evaluate(() => { calls.length = 0; }); await shot(p, 'edit-wide'); await p.click('[data-up]'); await done(p); await p.waitForSelector('text=0 of 14 stripes'); eq((await sets(p))[0].op, 'promote'); eq(await p.evaluate(() => toasts.pop()), 'Ruby is now Orange, 0 of 14 stripes.');
  await p.click('[data-ldk=k1]'); await p.waitForSelector('[data-b="9"]'); await p.click('[data-b="9"]'); ok(await p.isHidden('[data-st]'), 'the Master Belt has no stripes'); await p.keyboard.press('Escape'); await done(p); ok(await p.evaluate(() => document.activeElement.dataset.ldk === 'k1'), 'Escape closes, focus goes back');
  await p.evaluate(() => { SRVNO = 1; }); await p.click('[data-ldk=k1]'); await p.waitForSelector('text=switched on for you'); await p.click('.lbe [data-x]'); await done(p);
  p = await page(900, 900, false, false); eq(await p.locator('[data-ldk]').count(), 0, 'without the permission: no Change'); eq(await p.locator('.fv-ld').count(), 2, 'belts still show');
  for (const [w, h, d] of [[1000, 800, 0], [390, 844, 1]]) { p = await page(w, h, true, true, d); eq(await p.locator('[data-f3belt]').count(), 1, 'Little Dragons only, not Taekwondo'); await shot(p, 'fam-new-' + w); await p.click('[data-f3belt]'); await p.waitForSelector('.lbe [data-b]'); await p.click('[data-b="3"]'); await p.click('[data-n="4"]'); await shot(p, 'edit-' + w);
    ok(await p.evaluate(() => { const b = document.querySelector('.lbe .bx'), r = document.querySelector('.lbe [data-ok]').getBoundingClientRect(); return b.scrollWidth <= b.clientWidth && r.bottom <= innerHeight && r.top > 0; }), 'fits, Save in view');
    await p.click('[data-ok]'); await done(p); ok(/Green belt/.test(await p.textContent('#vw')) && /4 of 16 stripes to Blue/.test(await p.textContent('#vw')), 'the card changes'); eq(await p.evaluate(() => gets), 1, 'without asking EFC again');
    for (const v of ['kids', 'list']) { await p.click(`[data-f3v=${v}]`); eq(await p.locator('[data-f3belt]').count(), 1, v); } }
  p = await page(1000, 800, true, false); eq(await p.locator('[data-f3belt]').count(), 0);
  eq(errs, []); console.log('ok: belts from the family page (' + n + ' checks)');
} finally { await b.close(); }
