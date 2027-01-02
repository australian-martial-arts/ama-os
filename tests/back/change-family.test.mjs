// The membership change form for a family in EFC (site/mcfam.js, site/oldrates.js): rates that must add up, the price from the list they joined on, and nothing
// can be sent until EFC shows the old payment cancelled. Invented family, stand-in API: nothing is sent. Run: node tests/back/change-family.test.mjs (SHOTS=folder)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), read = (p) => readFile(new URL('../../' + p, import.meta.url), 'utf8'), html = await read('site/index.html');
const i = html.indexOf('    var MC_DDR_FOR ='), j = html.indexOf('    window.AMAOS_MCFORM = mcForm;', i), app = html.slice(i, j), css = /<style>([\s\S]*?)<\/style>/.exec(html)[1], b = await chromium.launch();
const L = (from, to, K, G, U) => [1, .75].map((m) => ({ K: K * m, G: G * m, ...(U ? { U: U * m } : {}), from, to, full: m === 1 })), rungs = [...L('2022-04-01', '2025-06-30', 48, 55, 80), ...L('2026-08-01', '9999-12-31', 59, 65, 120)];
async function open(first, width = 420) {
  const p = await (await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setContent(`<html data-theme="light"><head><style>${css}</style></head><body style="padding:14px"><div id="mcBox"></div></body></html>`);
  await p.evaluate(({ first, rungs }) => { window.$ = (i) => document.getElementById(i); window.ME = { first }; window.MCV = {}; window.esc = (t) => String(t ?? ''); window.loadMc = () => { window.loaded = 1; }; window.sent = []; window.on = true; window.asks = [];
    window.hubAct = async (o) => { if (o.kind === 'holdefc') return { ok: true, items: [{ first: 'Kim', last: 'Lee', mobile: '0400000000', email: 'kim@example.com', school: 'Concord', schools: ['Concord'], students: [{ name: 'Sam Lee', picked: true }, { name: 'Ava Lee' }] }] }; window.asks.push(o); if (o.send) { window.sent.push(o); return { ok: true, id: 'M1234567', sent: true }; } return { ok: true, id: 'M1234567', live: true, preview: 'Hi Kim, the text', price: 'Sam Lee $55.00 + Ava Lee $48.00 = $103.00 a week' }; };
    window.api = async () => ({ ok: true, school: 'Concord', week: 96, clear: !window.on, next: '2027-06-10', until: '', rungs, pays: [{ url: 'https://app.efcaquila.net/location/L/members/a', mid: 'a', who: 'Sam Lee', label: '2x kickstarter', amount: 192, freq: 'twoWeeks', week: 96, next: '2027-06-10', end: '', on: window.on }], kids: [{ id: 'a', name: 'Sam Lee', since: '2023-02-03', dob: '', tier: 'K', week: 48, what: '', guess: true }, { id: 'b', name: 'Ava Lee', dob: '', tier: 'K', week: 48, what: '', guess: true }] }); }, { first, rungs });
  for (const f of ['site/oldrates.js', 'site/mcfam.js']) await p.addScriptTag({ content: await read(f) }); await p.addScriptTag({ content: app }); await p.evaluate(() => mcForm()); return { p, errs };
}
try {
  const { p, errs } = await open('tate'), shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };
  assert.equal(await p.getByText('MUST COMPLETE DDR IN PERSON!').count(), 1);
  await p.fill('#mfFind', 'Sam Lee'); await p.click('[data-r="0"]'); await p.locator('#mfW0').waitFor();
  assert.match(await p.textContent('#mfSum'), /Adds up to \$96\.00 a week, the same as EFC/); assert.equal(await p.inputValue('#mfS'), '2027-06-10', 'starts when the old one was next due');
  assert.equal(await p.locator('#mfN0 option[value=P]').count(), 0, 'Gold + is Auburn only');
  await p.selectOption('#mfN0', 'G'); assert.equal(await p.inputValue('#mfT0'), '55.00', 'their old Gold price, not $65'); assert.match(await p.textContent('#mfH0'), /price list they’re on now/); assert.match(await p.textContent('#mfNew'), /\$103\.00 a week/);
  await p.selectOption('#mfN0', 'W'); assert.equal(await p.inputValue('#mfT0'), ''); assert.match(await p.textContent('#mfH0'), /don’t know this price/); await p.selectOption('#mfN0', 'G'); await shot('mf1');
  await p.fill('#mfW0', '40'); await p.click('#mfGo'); assert.match(await p.textContent('#mfErr'), /must add up to \$96\.00/); await p.fill('#mfW0', '48'); assert.equal(await p.inputValue('#mfT0'), '55.00');
  await p.click('#mfGo'); await p.getByText('can’t be sent until EFC shows').waitFor(); assert.equal(await p.locator('#mfSend').count(), 0, 'no Send while the old payment is on'); assert.equal(await p.locator('#mfPrev .exDdr').count(), 0);
  await p.evaluate(() => { window.open = (u) => { window.__open = u; }; }); await p.click('.mfOpen'); assert.equal(await p.evaluate(() => window.__open), 'https://app.efcaquila.net/location/L/members/a');
  await p.click('#mfChk'); await p.getByText('EFC still shows it as on').waitFor(); await p.evaluate(() => { window.on = false; }); await p.click('#mfChk'); await p.getByText('EFC says the old payment is cancelled.').waitFor(); assert.equal(await p.inputValue('#mfT0'), '55.00', 'what was picked stays');
  await p.click('#mfGo'); await p.locator('#mfSend').waitFor(); await p.fill('#mfT0', '54'); assert.equal(await p.locator('#mfSend').count(), 0, 'a change means showing the text again'); await p.fill('#mfT0', '55'); await p.click('#mfGo'); await p.locator('#mfSend').waitFor(); await shot('mf2'); await p.click('#mfSend'); await p.waitForFunction(() => window.loaded);
  const s = await p.evaluate(() => window.sent); assert.equal(s.length, 1); assert.deepEqual(s[0].who.map((w) => [w.id, w.cur, Number(w.now), w.next, Number(w.to)]), [['a', 'Kickstarter', 48, 'Gold', 55], ['b', 'Kickstarter', 48, '', 0]]); assert.equal(s[0].id, 'M1234567'); assert.doesNotMatch(JSON.stringify(s), /DDR/); assert.deepEqual(errs, []);
  const o = await open('sarah'); assert.equal(await o.p.locator('#mfFind').count(), 0, 'other staff keep the old form'); assert.equal(await o.p.locator('#mcFind').count(), 1);
  // 2 Jan 2027: the family page opens the same form, already looked up; other staff keep the one that was there
  const fam = html.slice(html.indexOf('    function famChange(f, b) {'), html.indexOf('    function famMemberOnly(')); assert.ok(fam.length > 500);
  for (const who of ['tate', 'sarah']) { const { p: q, errs: e } = await open(who, 1360);
    await q.addScriptTag({ content: fam }); await q.evaluate(() => { const h = window.hubAct; window.hubAct = async (o) => o.kind === 'mclist' ? { ok: true, items: [] } : h(o); document.body.innerHTML = '<div id="fam"><div class="fw-grid"></div></div>'; famChange({ names: ['Kim Lee'], mobile: '0400000000', email: 'kim@example.com', school: 'Concord', students: [{ name: 'Sam Lee', belt: 'White' }] }, document.getElementById('fam')); });
    await q.getByText('None yet.').waitFor(); await q.click('[data-mcnew]');
    if (who === 'sarah') { assert.equal(await q.locator('#mfFind').count(), 0); assert.equal(await q.locator('[data-k=next]').count(), 1); continue; }
    await q.locator('#mfW0').waitFor(); assert.equal(await q.locator('[data-k=next]').count(), 0); await q.evaluate(() => { window.on = false; }); await q.click('#mfChk'); await q.getByText('EFC says the old payment is cancelled.').waitFor(); await q.selectOption('#mfN0', 'G');
    if (process.env.SHOTS) await q.screenshot({ path: process.env.SHOTS + '/mf-family.png', fullPage: true });
    await q.click('#mfGo'); await q.click('#mfSend'); await q.getByText('Sent as M1234567').waitFor(); assert.equal(await q.locator('#mfFind').count(), 0); await q.getByText('None yet.').waitFor(); assert.deepEqual(e, []); }
  console.log('membership change, family: all passed');
} finally { await b.close(); }
