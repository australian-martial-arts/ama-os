// 2 Jan 2027: the belt editor and messages on the double class tablet, and the box in AMA OS that sends one. Made-up children; nothing leaves this computer.
// Run: node tests/back/double-tablet.test.mjs   (SHOTS=folder saves pictures)
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = await readFile(new URL('../../site/double/index.html', import.meta.url), 'utf8'), os = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8');
const LAD = [['White', 8, '#fff'], ['Yellow', 12, '#ffd200'], ['Orange', 14, '#f28c28'], ['Green', 16, '#1b9a3d'], ['Blue', 18, '#1e63d0'], ['Purple', 20, '#7a3fc0'], ['Brown', 22, '#7a4a21'], ['Red', 24, '#d62828'], ['Red & Black', 26, '#d62828'], ['Little Dragon Master', 0, '#111']].map(([name, need, col]) => ({ name, need, col }));
const kid = (id, name, belt, stripes) => ({ id, name, belt, stripes, beltName: LAD[belt].name, col: LAD[belt].col, need: LAD[belt].need, next: (LAD[belt + 1] || {}).name || '', ready: LAD[belt].need > 0 && stripes >= LAD[belt].need, here: true });
const KIDS = [kid('1', 'Ava Sample', 1, 3), kid('2', 'Ben Example', 0, 8), kid('3', 'Cal Testing', 8, 20), kid('4', '<b>Dee</b> Made-up', 9, 0), { ...kid('5', 'Eli Pretend', 1, 1), up: true }];
const M = (text) => ({ id: 'm' + text.length, text, by: 'Tester Person', at: new Date().toISOString(), until: new Date(Date.now() + 36e5).toISOString() });
const S = { msg: null, calls: [], fail: false }, b = await chromium.launch(), shot = (p, n) => process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }) : null, errs = []; let n = 0; const ok = (v, w) => { assert.ok(v, w); n++; }, eq = (x, y, w) => { assert.deepEqual(x, y, w); n++; };
async function open(w, h, dark) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, colorScheme: dark ? 'dark' : 'light' }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialog: ' + d.message()); d.dismiss(); });
  await p.addInitScript(() => { localStorage.setItem('amaDoubleDevice', 'tok'); localStorage.setItem('amaDoubleSchool', 'Marrickville'); });
  await p.route('**/*', async (r) => { const u = r.request().url(); if (u.endsWith('/double/')) return r.fulfill({ contentType: 'text/html', body: html }); if (u.endsWith('config.js')) return r.fulfill({ contentType: 'text/javascript', body: 'window.AMAOS_CONFIG={supabaseUrl:"http://api.test",supabaseAnonKey:"x"}' });
    if (!u.startsWith('http://api.test')) return r.abort(); const q = r.request().postDataJSON() || {}; S.calls.push(q); const J = (x) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
    if (q.act === 'lddouble') return J({ ok: true, belts: true, canMove: true, school: 'Marrickville', msg: S.msg, pairs: [], singles: [], now: 600, nowS: 36000 });
    if (q.act === 'dblbeat') return J({ ok: true, cmd: null, msg: S.msg }); if (q.act === 'dblmsgok') { S.msg = null; return J({ ok: true }); }
    if (q.act === 'ldbelts') return J({ ok: true, school: 'Marrickville', canEdit: true, ladder: LAD, classes: [{ id: 'c', name: 'Little Dragons', start: '09:00', end: '09:30', kids: KIDS }], search: [] });
    if (q.act === 'ldbeltset') return S.fail ? J({ ok: false, error: 'Not saved, try again.' }) : J({ ok: true, msg: 'Saved.' }); if (q.act === 'ldbeltlog') return J({ ok: true, log: [] }); return J({ ok: false }); });
  await p.goto('http://app.test/double/'); await p.waitForSelector('.dtabs'); return p;
}
try {
  const p = await open(800, 1280); ok(await p.locator('#dmsg').isHidden(), 'no message, no bar');
  await p.locator('.dtabs button').nth(1).click(); await p.click('[data-kid="1"]'); const sel = () => p.locator('.bts [aria-pressed=true]').textContent(), cnt = () => p.textContent('#bsC'), will = () => p.textContent('#bsW');
  eq(await p.locator('.bts button').count(), 10); eq(await sel(), 'Yellow'); eq(await cnt(), '3'); ok(await p.locator('#bsOk').isDisabled(), 'nothing changed yet'); eq(await p.locator('.sts button').count(), 12);
  ok(await p.evaluate(() => [...document.querySelectorAll('.be .bts button,.be .stp button,.be .sts button,.be .row2 button')].every((x) => { const r = x.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })), 'everything is big enough to tap');
  await p.click('[data-n="12"]'); eq(await will(), 'Ava will be Yellow, 12 of 12 stripes. That’s enough stripes, so they’ll go up to Orange.'); await p.click('[data-n="3"]'); // 2 Jan 2027: up by themselves
  eq(await p.textContent('[data-kid="5"] .rdy'), 'New belt: Yellow'); eq(await p.locator('[data-promo="5"]').count(), 0);
  await p.click('[data-n="7"]'); eq(await cnt(), '7'); await p.click('[data-n="7"]'); eq(await cnt(), '6', 'tapping the last stripe takes it off'); await p.click('[data-d="1"]'); eq(await cnt(), '7'); eq(await will(), 'Ava will be Yellow, 7 of 12 stripes.'); await shot(p, 'editor');
  await p.click('[data-b="2"]'); eq(await cnt(), '0', 'a new belt starts at 0'); eq(await p.locator('.sts button').count(), 14); await p.click('[data-b="1"]'); eq(await cnt(), '3', 'back to what they had');
  await p.click('[data-b="2"]'); await p.click('[data-d="1"]'); await p.mouse.click(5, 5); eq(await p.locator('.bsheet').count(), 1, 'a stray tap keeps the change'); S.fail = true; await p.click('#bsOk'); await p.waitForFunction(() => /Not saved/.test(document.getElementById('bsE').textContent)); eq(await cnt(), '1'); S.fail = false;
  await p.click('#bsOk'); await p.waitForSelector('.bsheet', { state: 'detached' }); const sv = S.calls.filter((x) => x.act === 'ldbeltset').pop(); eq([sv.op, sv.member, sv.belt, sv.stripes], ['set', '1', 2, 1]); ok(/Ava: Orange, 1 of 14 stripes\. Saved/.test(await p.textContent('#dtoast')));
  await p.click('[data-kid="4"]'); ok(await p.locator('#bsSt').isHidden(), 'no stripes on Master'); eq(await p.textContent('#bsN'), '<b>Dee</b> Made-up'); await p.click('#bsX');
  const before = S.calls.filter((x) => x.op === 'promote').length; await p.click('[data-promo="2"]'); await p.click('.be .row2 button >> nth=0'); eq(S.calls.filter((x) => x.op === 'promote').length, before, 'Cancel does not promote'); await p.click('[data-promo="2"]'); await p.click('.be .pri'); await p.waitForFunction(() => !document.querySelector('.bsheet')); await p.waitForTimeout(200); eq(S.calls.filter((x) => x.op === 'promote').length, before + 1);
  S.msg = M('Please finish 5 minutes early today <i>x</i>'); await p.waitForSelector('#dmsg:not([hidden])', { timeout: 20000 }); eq(await p.textContent('#dmT'), S.msg.text, 'shown as plain words, on the Belts tab too'); ok(/^From Tester, /.test(await p.textContent('#dmB')));
  await p.click('#dmOk'); ok(await p.locator('#dmsg').isHidden()); await p.waitForTimeout(200); ok(S.calls.some((x) => x.act === 'dblmsgok' && x.school === 'Marrickville' && x.id));
  S.msg = M('Please finish 5 minutes early today'); const d = await open(800, 1280, true); await d.waitForSelector('#dmsg:not([hidden])'); await d.locator('.dtabs button').nth(1).click(); await d.waitForSelector('.bk'); await shot(d, 'message'); await d.click('[data-kid="3"]'); await shot(d, 'editor-dark');
  const ph = await open(390, 844); await ph.locator('.dtabs button').nth(1).click(); await ph.click('[data-kid="3"]'); ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.be .bx').scrollWidth <= document.querySelector('.be .bx').clientWidth), 'nothing off the side on a phone'); await shot(ph, 'editor-phone');
  // the box in AMA OS
  const q = await b.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 }); q.on('pageerror', (e) => errs.push(e.message)); const css = [...os.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((x) => x[1]).join('\n'), f = /function ckMsgBox\(j\) \{[\s\S]*?\n(?= {4}function ckFkBox)/.exec(os)[0];
  await q.setContent('<style>' + css + '</style><div id="tabCkA" style="padding:16px"><div class="cka-pane on" id="o"></div></div>'); await q.addScriptTag({ content: 'var CKA={};var esc=function(t){return String(t==null?"":t).replace(/[&<>"]/g,function(c){return"&#"+c.charCodeAt(0)+";"})};' + f });
  await q.evaluate((m) => { document.getElementById('o').innerHTML = ckMsgBox({ schools: ['Marrickville', 'Concord', 'Sydenham'], devices: [{ school: 'Concord', last_seen: '2027-01-01', kiosk: { app: 'double' } }], msgs: { Concord: Object.assign({ live: true }, m), Sydenham: Object.assign({ live: false, okAt: m.at }, m, { text: '<img src=x>' }) } }); }, M('Please finish early today'));
  eq(await q.inputValue('#ckDmS'), 'Concord', 'starts on the school with the tablet'); eq(await q.locator('[data-ckdmoff]').count(), 1); eq(await q.locator('#o img').count(), 0); ok(/OK tapped on the tablet/.test(await q.textContent('#o'))); await shot(q, 'amaos');
  eq(errs, []); console.log('ok: double class tablet, belts and messages (' + n + ' checks)');
} finally { await b.close(); }
