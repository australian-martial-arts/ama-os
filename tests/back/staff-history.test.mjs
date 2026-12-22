// 22 Dec 2026 (back-button review): the staff app's Back and history. Builds a page from the real history code in site/index.html
// (from "var CUR = 'home'" to "var HUB_HASH") with stubs for the rest, then checks it at phone size in Chromium.
// Run: node tests/back/staff-history.test.mjs   (needs playwright)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';

const src = readFileSync(new URL('../../site/index.html', import.meta.url), 'utf8');
const code = src.slice(src.indexOf("    var CUR = 'home';"), src.indexOf('    var HUB_HASH'));
const page = `<button id="osBackBtn" hidden>Back</button><script>
var I={find:{os:'find'},texts:{os:'texts'}}, DJ={me:{}}, FAM={key:''}, CPV={},CPH={},CXV={},EFV={},IHV={},PVV={},PY={},SK={},BK={},CK={}, trialMode='', trialLoc='';
function roleSees(){return true} function hubCard(){} function renderTrials(){} function go(v){ CUR=v; osPlaceSave(); }
${code}
OS_TABS.fam=[function(){return CUR==='find'?FAM.key:''},function(v){FAM.key=v}];
</script>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(page); }).listen(0);
const base = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
const W = () => p.waitForTimeout(250);
const st = () => p.evaluate(() => typeof OS_PLACE === 'undefined' ? null : { hash: location.hash, depth: OS_PLACE.depth, back: !document.getElementById('osBackBtn').hidden });
try {
  await p.goto(base + '#/texts'); await p.evaluate(() => osPlaceRestore());
  assert.deepEqual(await st(), { hash: '#/texts', depth: 1, back: true }, 'a link opened cold shows Back');
  await p.goBack(); await W();
  assert.deepEqual(await st(), { hash: '', depth: 0, back: false }, 'Back from a cold link goes Home, not out of the app');
  await p.evaluate(() => go('find')); await W();
  await p.evaluate(() => { FAM.key = 'f1'; osPlaceSave(); }); await W();
  await p.evaluate(() => { FAM.key = 'f2'; osPlaceSave(); }); await W();
  assert.equal((await st()).depth, 3, 'each screen and family card is one step');
  await p.goBack(); await W(); assert.deepEqual(await st(), { hash: '#/find?fam=f1', depth: 2, back: true }, 'Back goes one step');
  await p.goForward(); await W(); assert.equal((await st()).depth, 3, 'Forward keeps the count right');
  await p.evaluate(() => { window.c = 0; osModalOpen(() => c++); }); const h = await p.evaluate(() => location.hash);
  await p.goBack(); await W();
  assert.deepEqual(await p.evaluate(() => [c, location.hash]), [1, h], 'Back closes an open pop-up and stays on the screen');
  await p.evaluate(() => { osModalOpen(() => {}); osModalDone(); go('texts'); }); await p.waitForTimeout(900);
  await p.goBack(); await W(); assert.equal((await st()).hash, '#/find?fam=f2', 'a pop-up closed by Esc leaves no extra Back step');
  await p.click('#osBackBtn'); await W(); assert.equal((await st()).hash, '#/find?fam=f1', 'the in-app Back button works');
  assert.deepEqual(errs, []);
  console.log('ok: staff history (7 checks)');
} finally { await b.close(); srv.close(); }
