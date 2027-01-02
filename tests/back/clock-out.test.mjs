// 2 Jan 2027: Clock out on the shift card: asks once, clocks out on Deputy without opening it, asks the finish time when late. Runs the page's own code.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8'), cut = (a, z) => { const i = src.indexOf(a), j = src.indexOf(z, i); assert(i > 0 && j > i, a); return src.slice(i, j); };
const css = src.match(/<style>[\s\S]*?<\/style>/g).join('');
const code = cut('function shDep(k)', 'function shClockBtn') + cut('function shMine()', 'var SH_INFO') + cut('function shPanel(html)', '\n    function ');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 });
const load = async (answers, brk = null) => { await p.setContent(`<!DOCTYPE html>${css}<body style="background:#fff"><div id="btn" class="sh-pills"></div>`);
  await p.evaluate(([c, answers, brk]) => { Object.assign(window, { calls: [], opened: 0, esc: (x) => String(x).replace(/</g, '&lt;'), shHm: () => '4pm', I: { clock: { x: 'https://deputy.test' } }, ihShiftRedraw() {}, osModalOpen() {}, osModalDone() {},
      SH: { j: { shifts: [{ clock_in: '2027-01-02T05:00:00Z', brk }] } }, api: (f, x) => { window.calls.push([f, x]); const a = answers.shift(); return a ? Promise.resolve(a) : Promise.reject(new Error('offline')); } });
    window.open = () => { window.opened++; }; const s = document.createElement('script'); s.textContent = c + ';window.shPaint=function(){var x=SH.j.shifts[0],q=document.getElementById("btn");q.innerHTML=shBrk(x);q.querySelectorAll("button").forEach(function(b){b.onclick=function(){var k=b.dataset.shclk;k==="depout"?shDepOut():shBreak(k==="brkon",b)}})};shPaint();'; document.body.appendChild(s); }, [code, answers, brk]);
  if (!brk) await p.click('#btn button'); };
const title = () => p.textContent('#shPanel h3'), tap = async (t) => { await p.click(`#shPanel .acts button:has-text("${t}")`); await p.waitForTimeout(60); }, st = () => p.evaluate(() => [window.calls.map((c) => c[1].why), window.opened, window.SH.j.shifts[0].clock_out || '']);
try {
  await load([{ ok: true, msg: 'Clocked out at 7:02pm.', at: 'T' }]); assert.equal(await title(), 'Clock out now?'); assert.deepEqual(await st(), [[], 0, '']); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '1.png' });
  await tap('Clock out'); assert.equal(await title(), "You're clocked out"); assert.deepEqual(await st(), [[''], 0, 'T'], 'Deputy is never opened');
  await load([{ ok: false, ask: true, rEnd: '7pm', now: '8:04pm' }, { ok: true, msg: 'x', at: 'T' }]); await tap('Clock out'); assert.equal(await title(), 'You were due to finish at 7pm'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '2.png' });
  await tap('I forgot'); assert.deepEqual(await st(), [['', 'forgot'], 0, 'T']);
  await load([{ ok: false, deputy: true, error: 'You recorded a break' }]); await tap('Clock out'); assert.equal(await title(), "You're still clocked in"); await tap('Open Deputy'); assert.deepEqual(await st(), [[''], 1, '']);
  await load([]); await tap('Clock out'); assert.equal(await title(), 'No answer'); assert.deepEqual(await st(), [[''], 0, '']);
  await load([]); await tap('Not yet'); assert.deepEqual(await st(), [[], 0, '']);
  // a shift with a break: go on break, finish it, and clock out comes back
  const btns = () => p.$$eval('#btn button', (L) => L.map((x) => x.textContent)), txt = () => p.textContent('#btn'), plan = { on: false, mins: 30, taken: 0 };
  const shot = async (n) => { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + n + '.png' }); }, first = async () => { await p.click('#btn button'); await p.waitForTimeout(60); };
  await load([{ ok: true, on: true, since: 'S', taken: 0, msg: "Your break started at 1pm. It's 30 minutes, so be back by 1:30pm." }, { ok: true, on: false, since: null, taken: 31, msg: 'done' }], plan);
  assert.deepEqual(await btns(), ['Go on break now', 'Clock out on Deputy']); await shot(3);
  await first(); assert.equal(await title(), "You're on a break"); await shot(4);
  await tap('OK'); assert.deepEqual(await btns(), ['Finish break'], 'no clock out while on a break'); await first(); await tap('OK');
  assert.deepEqual(await btns(), ['Clock out on Deputy']); assert.match(await txt(), /31 min break taken/); assert.deepEqual(await p.evaluate(() => window.calls.map((c) => c[1].on)), [true, false]);
  await load([{ ok: false, askBreak: 30 }, { ok: true, msg: 'x', at: 'T' }], plan); await p.click('#btn button:has-text("Clock out")'); await tap('Clock out'); assert.equal(await title(), 'Did you take your 30 minute break?'); await shot(5);
  await tap('Yes'); assert.deepEqual(await p.evaluate(() => window.calls.map((c) => c[1].took)), ['', 'yes']);
  await load([{ ok: false, error: 'Deputy did not confirm' }], plan); await first(); assert.equal(await title(), 'Check your break'); assert.equal((await p.$$('#shPanel [data-dpo="dep"]')).length, 1);
  console.log('ok: clock out and breaks');
} finally { await b.close(); }
