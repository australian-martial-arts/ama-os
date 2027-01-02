// 2 Jan 2027: Clock out on the shift card: asks once, clocks out on Deputy without opening it, asks the finish time when late. Runs the page's own code.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = await readFile(new URL('../../site/index.html', import.meta.url), 'utf8'), cut = (a, z) => { const i = src.indexOf(a), j = src.indexOf(z, i); assert(i > 0 && j > i, a); return src.slice(i, j); };
const css = src.match(/<style>[\s\S]*?<\/style>/g).join('');
const code = cut('function shDep(k)', 'function shClockBtn') + cut('function shDepOut()', 'var SH_INFO') + cut('function shPanel(html)', '\n    function ');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 });
const load = async (answers) => { await p.setContent(`<!DOCTYPE html>${css}<body style="background:#fff"><div id="btn"></div>`);
  await p.evaluate(([c, answers]) => { Object.assign(window, { calls: [], opened: 0, esc: (x) => String(x).replace(/</g, '&lt;'), shHm: () => '4pm', I: { clock: { x: 'https://deputy.test' } }, shPaint() {}, ihShiftRedraw() {}, osModalOpen() {}, osModalDone() {},
      SH: { j: { shifts: [{ clock_in: '2027-01-02T05:00:00Z' }] } }, api: (f, x) => { window.calls.push([f, x]); const a = answers.shift(); return a ? Promise.resolve(a) : Promise.reject(new Error('offline')); } });
    window.open = () => { window.opened++; }; const s = document.createElement('script'); s.textContent = c + ';document.getElementById("btn").innerHTML=shDep("out");document.querySelector("#btn button").onclick=shDepOut;'; document.body.appendChild(s); }, [code, answers]);
  await p.click('#btn button'); };
const title = () => p.textContent('#shPanel h3'), tap = async (t) => { await p.click(`#shPanel .acts button:has-text("${t}")`); await p.waitForTimeout(60); }, st = () => p.evaluate(() => [window.calls.map((c) => c[1].why), window.opened, window.SH.j.shifts[0].clock_out || '']);
try {
  await load([{ ok: true, msg: 'Clocked out at 7:02pm.', at: 'T' }]); assert.equal(await title(), 'Clock out now?'); assert.deepEqual(await st(), [[], 0, '']); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '1.png' });
  await tap('Clock out'); assert.equal(await title(), "You're clocked out"); assert.deepEqual(await st(), [[''], 0, 'T'], 'Deputy is never opened');
  await load([{ ok: false, ask: true, rEnd: '7pm', now: '8:04pm' }, { ok: true, msg: 'x', at: 'T' }]); await tap('Clock out'); assert.equal(await title(), 'You were due to finish at 7pm'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '2.png' });
  await tap('I forgot'); assert.deepEqual(await st(), [['', 'forgot'], 0, 'T']);
  await load([{ ok: false, deputy: true, error: 'You recorded a break' }]); await tap('Clock out'); assert.equal(await title(), "You're still clocked in"); await tap('Open Deputy'); assert.deepEqual(await st(), [[''], 1, '']);
  await load([]); await tap('Clock out'); assert.equal(await title(), 'No answer'); assert.deepEqual(await st(), [[''], 0, '']);
  await load([]); await tap('Not yet'); assert.deepEqual(await st(), [[], 0, '']);
  console.log('ok: clock out');
} finally { await b.close(); }
