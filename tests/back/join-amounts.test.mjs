// The joining form's amounts and dates, on the welcome screen, in "Your membership" and after it is sent, for every kind of start, against
// a stand-in server: nothing real is read or saved. Run: node tests/back/join-amounts.test.mjs   (SHOTS=/some/folder saves pictures)
import { createRequire } from 'node:module'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), root = new URL('../../site/', import.meta.url), SHOTS = process.env.SHOTS, CID = 'abcdefghijklmnop1234';
const srv = http.createServer(async (q, r) => { try { let p = new URL(q.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html'; r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(await readFile(new URL('.' + p, root))); } catch { r.statusCode = 404; r.end(); } }).listen(0);
await new Promise((ok) => srv.once('listening', ok)); const base = `http://localhost:${srv.address().port}/join/?c=${CID}`, b = await chromium.launch();
const ymd = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date(Date.now() + n * 864e5)), nice = (n) => new Date(ymd(n) + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').replace(/ /g, '\u00a0');
const U = 'uniform and joining fees', J = 'joining costs', plan = (today, first, d, weekly, fees = U, freeWeek = false) => ({ today, first, date: ymd(d), weekly, fees, freeWeek });
const cases = [
  ['today', plan(0, 264, 0, 59), [['Today', '$264.00', 'Uniform and joining fees and first week'], ['Then each week from ' + nice(7), '$59.00']]],
  ['soon', plan(0, 264, 9, 59), [['First payment, ' + nice(9), '$264.00', 'Uniform and joining fees and first week'], ['Then each week from ' + nice(16), '$59.00']]],
  ['later', plan(205, 59, 31, 59), [['Today', '$205.00', 'Uniform and joining fees'], ['Each week from ' + nice(31), '$59.00']]],
  ['promo', plan(0, 134, 7, 59, J, true), [['First payment, ' + nice(7), '$134.00', 'Joining costs and a week of classes'], ['Then each week from ' + nice(14), '$59.00']]],
  ['promo-later', plan(75, 59, 38, 59, J, true), [['Today', '$75.00', 'Joining costs'], ['Each week from ' + nice(38), '$59.00']]],
  ['nofees', plan(0, 120, 0, 120), [['Each week, from today', '$120.00']]],
  ['discount-later', plan(0, 70, 31, 120, J), [['First payment, ' + nice(31), '$70.00', 'Your first week, less your discount'], ['Then each week from ' + nice(38), '$120.00']]],
  ['fortnight', { ...plan(0, 256, 13, 128, J), per: 2 }, [['Each fortnight from ' + nice(13), '$256.00', '$128.00 a week, paid in advance']]],
  ['fortnight-fees', { ...plan(0, 461, 0, 128), per: 2 }, [['Today', '$461.00', 'Uniform and joining fees and first fortnight'], ['Then each fortnight from ' + nice(14), '$256.00', '$128.00 a week, paid in advance']]],
  ['office', null, [['To get started', '$264.00'], ['Each week', '$59.00']]],
  ['pays-already', null, [['To get started', '$205.00', 'Joining costs'], ['Each fortnight', '$118.00', '$59.00 a week, on the direct debit you already have']], { every: 'twoWeeks' }],
];
const boxes = (p) => p.$$eval('.mny div', (a) => a.map((x) => [...x.children].map((y) => y.textContent)));
const same = (got, want, w) => { assert.equal(got.length, want.length, w + ' ' + JSON.stringify(got)); want.forEach((x, i) => assert.deepEqual(got[i].slice(0, x.length), x, w)); };
async function one([tag, pl, want, payer = null], wide, back) {
  const cx = await b.newContext({ viewport: wide ? { width: 760, height: 900 } : { width: 375, height: 740 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: wide ? 'America/New_York' : 'Australia/Sydney' }), p = await cx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const fp = pl && { amount: pl.first, date: pl.date, today: pl.today };
  await p.route(/^https?:\/\/(?!localhost)/, async (r) => { if (!/amaos-join/.test(r.request().url())) return r.abort(); const q = r.request().postDataJSON();
    if (q.act === 'load') return r.fulfill({ json: { ok: true, payer, plan: pl, photos: false, firstPay: back ? fp : null, pay: back && !payer ? 'https://efc.example/pay' : '', submittedAt: back ? new Date().toISOString() : null, known: { first_name: 'Sam', last_name: 'Ng', phone: '0400 000 001', email: 'sam@example.com', count: 1, names: ['Leo Ng'], dobs: ['2018-01-01'], location: 'Concord', programs: ['Dragons'], emergency: 'Kim Ng (Grandparent) 0400 000 002' }, draft: null, rec: { location: 'Concord', weekly: pl ? String(pl.weekly) : '59', upfront: '264', members: [{ name: 'Leo', tier: 'Kickstarter' }] }, terms: ['Flexible sessions. Words.'], version: '1', agree: 'I accept.', photoNo: 'No thanks.', locations: ['Concord'], programs: ['Dragons'] } });
    return r.fulfill({ json: q.act === 'draft' ? { ok: true } : { ok: true, first: 'Sam', pay: payer ? '' : 'https://efc.example/pay', firstPay: fp } }); });
  await p.goto(base); const shot = async (n) => { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + ' fits'); if (SHOTS) { await p.waitForTimeout(150); await p.screenshot({ path: `${SHOTS}/amt-${tag}-${n}.png`, fullPage: true }); } };
  if (!back) { await p.waitForSelector('#startF'); same(await boxes(p), want, tag + ' welcome'); await shot('1-welcome'); await p.click('#startF'); const rec = await p.textContent('.rec'); want.forEach((x) => assert.ok(rec.includes(x[0] + ': ' + x[1]), tag + ' membership: ' + rec));
    await p.click('#next'); await p.click('#next'); await p.click('#next'); await p.check('[data-k=agree]'); await p.click('[data-yn=yes]'); await p.locator('#cv').scrollIntoViewIfNeeded(); const q = await p.locator('#cv').boundingBox(); await p.mouse.move(q.x + 20, q.y + 60); await p.mouse.down(); await p.mouse.move(q.x + 200, q.y + 110, { steps: 8 }); await p.mouse.up(); await p.click('#next'); }
  await p.waitForSelector('.done'); same(await boxes(p), want, tag + ' done'); assert.ok(!/Nothing/.test(await p.textContent('#app'))); if (payer) assert.ok(/nothing for you to set up/.test(await p.textContent('#app')) && !(await p.locator('a.btn').count()), 'no payment link for a family already paying'); await shot(back ? '3-back' : '2-done'); assert.deepEqual(errs, []); await cx.close();
}
try { const jobs = cases.flatMap((c) => [() => one(c, true), () => one(c, false, true)]).concat(() => one(cases[2], false)); while (jobs.length) await Promise.all(jobs.splice(0, 6).map((j) => j())); console.log('joining form amounts: all ' + cases.length + ' kinds of start passed'); } finally { await b.close(); srv.close(); }
