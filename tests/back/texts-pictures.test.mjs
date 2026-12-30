// 30 Dec 2026: pictures and files in a text show in the conversation. Made-up messages; nothing reaches GHL or Supabase.
// Run: node tests/back/texts-pictures.test.mjs
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = await readFile(new URL('../../supabase/functions/_shared/texts.ts', import.meta.url), 'utf8'), fn = /export function fileList[\s\S]*?\n}/.exec(src)[0].replace('export ', '').replace('(x: unknown): string[] | null', '(x)').replace('(v): v is string =>', '(v) =>');
const fileList = new Function(fn + '; return fileList;')(), H = 'https://files.example/';
assert.deepEqual(fileList(JSON.stringify([H + 'a.png'])), [H + 'a.png'], 'a list saved as text'); assert.deepEqual(fileList([H + 'a.png']), [H + 'a.png'], 'a real list');
for (const x of [null, '', 'oops', '{}', [], ['javascript:alert(1)'], [5]]) assert.equal(fileList(x), null, JSON.stringify(x));
const at = (n) => new Date(Date.now() - n * 60000).toISOString(), msg = (id, body, files, n) => ({ id, dir: 'in', body, at: at(n), status: '', auto: false, by_name: '', source: '', channel: 'sms', files: fileList(JSON.stringify(files)) });
const T = { id: 't1', name: 'Test Parent', phone: '+61400000001', last_at: at(1), last_body: 'hi', last_in: true, status: 'open', social: '', n: 5 };
const MSGS = [msg('1', 'What is this payment?', [H + 'ok.png'], 9), msg('2', '', [H + 'ok.png?x=1', H + 'gone.heic'], 8), msg('3', 'Clip', [H + 'v.mp4'], 7), msg('4', 'Form', [H + 'f.pdf'], 6), msg('5', 'No picture', null, 5)];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 900 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(8000);
await p.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('http://app.test')) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body><div id="h"></div></body>' }); return u.includes('/ok.png') ? r.fulfill({ contentType: 'image/png', body: png }) : r.abort(); });
try {
  await p.goto('http://app.test/'); await p.evaluate(({ T, MSGS }) => { window.AMAOS_API = async (a, b) => b.op === 'thread' ? { ok: true, thread: T, msgs: MSGS, notes: [], calls: [], canSend: true } : b.op === 'list' || !b.op ? { ok: true, rows: [T], counts: {}, canSend: true, sync: {} } : { ok: true }; window.AMA_PREVIEW = (f) => { window.seen = f; }; }, { T, MSGS });
  await p.addScriptTag({ content: await readFile(new URL('../../site/texts.js', import.meta.url), 'utf8') }); await p.evaluate(() => window.AMA_TEXTS.open(document.getElementById('h')));
  await p.click('.tx-row'); await p.waitForSelector('.tx-b'); const bub = p.locator('.tx-b'); await p.waitForFunction(() => /Open the picture/.test(document.body.textContent));
  assert.equal(await bub.count(), 5); assert.ok(await bub.nth(0).locator('img').evaluate((x) => x.complete && x.naturalWidth > 0), 'the picture loads'); assert.equal(await bub.nth(1).locator('img').count(), 1); assert.match(await bub.nth(1).textContent(), /Open the picture/, "one the browser can't show is still a link");
  assert.match(await bub.nth(2).textContent(), /Play the video/); assert.match(await bub.nth(3).textContent(), /Open the PDF/); assert.equal(await bub.nth(4).locator('a').count(), 0);
  await bub.nth(0).locator('img').click(); assert.equal((await p.evaluate(() => window.seen)).url, H + 'ok.png', 'a tap opens it bigger'); assert.deepEqual(errs, []); console.log('ok: pictures in texts (11 checks)');
} finally { await b.close(); }
