// 3 Jan 2027: the Documents tab on a family's page (site/famdocs.js). Run: node tests/back/family-docs.test.mjs (SHOTS=folder for a picture)
import { createRequire } from 'node:module'; import { readFile } from 'node:fs/promises'; import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), js = await readFile(new URL('../../site/famdocs.js', import.meta.url), 'utf8');
const D = [{ kind: 'join', id: '', when: 'Sat 2 Jan, 11:55am', signedBy: 'Morgan Sampleton', detail: 'Ruby, Theo', os: 'join:12' }, { kind: 'hold', id: 'H1234', when: 'Mon 7 Dec, 4:10pm', signedBy: 'Morgan Sampleton', detail: '4 Jan to 15 Feb 2027', os: 'amaos:hold/H1234-1.pdf' },
  { kind: 'change', id: 'M22', when: 'Tue 3 Nov, 9:00am', detail: 'Kickstarter to Gold', fileId: 'abcdefghijklmnopqrstuvwx' }, { kind: 'cancel', id: 'C9', when: 'x', signedBy: '<img src=x onerror=alert(1)>' }];
const b = await chromium.launch(); try { const p = await b.newPage({ viewport: { width: 560, height: 420 }, deviceScaleFactor: 2 });
  await p.setContent('<style>body{font:14px Arial;padding:16px}.dx-row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px 0;border-top:1px solid #ddd}.dx-row small{display:block;color:#666;margin-top:3px}.mw-more{min-height:40px;padding:0 14px;border:1px solid #bbb;border-radius:10px;background:#fff}.fw-lab{font-weight:700}</style><div id="d"></div>'); await p.addScriptTag({ content: js });
  await p.evaluate((d) => { document.getElementById('d').innerHTML = window.AMAOS_FAMDOCS(d); }, D);
  assert.deepEqual(await p.$$eval('.dx-row b', (x) => x.map((y) => y.textContent)), ['Joining form', 'Hold form H1234', 'Membership change form M22', 'Cancellation form C9']);
  assert.deepEqual(await p.$$eval('.dx-row', (x) => x.map((y) => y.querySelector('button') ? y.querySelector('button').dataset.agr || y.querySelector('button').dataset.dxopen : 'none')), ['join:12', 'amaos:hold/H1234-1.pdf', 'abcdefghijklmnopqrstuvwx', 'none']);
  assert.equal(await p.$$eval('#d img', (x) => x.length), 0); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/family-docs.png' });
  await p.evaluate(() => { document.getElementById('d').innerHTML = window.AMAOS_FAMDOCS(undefined); }); assert.match(await p.textContent('#d'), /No signed forms yet/);
  console.log('family documents: all passed'); } finally { await b.close(); }
