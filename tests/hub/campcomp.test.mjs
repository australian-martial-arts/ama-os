// 23 Dec 2026 (Tate): the hub's campComp_ (apps-script/Code.gs) against a fake camp sheet. Nothing real is touched.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const src = readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8');
const fn = src.slice(src.indexOf('function campComp_('), src.indexOf('/* 27 Nov 2026 (Laurie/Mark): the family'));
const H = ['Booking ID', 'Status', 'Price per day', 'Total', 'Paid at', 'Payment ref', 'Notes'];
function make(rows) {
  const v = [H, ...rows.map((r) => H.map((h) => r[h] ?? ''))], after = [], acts = [];
  const sheet = { getDataRange: () => ({ getValues: () => v.map((r) => r.slice()) }), getRange: (r, c) => ({ setValue: (x) => { v[r - 1][c - 1] = x; } }) };
  const run = new Function('campSheet_', 'campRosterAdmin_', 'LockService', 'actRow_', 'campAfterPaid_', 'Logger', fn + '; return campComp_;')(
    () => sheet, (w) => ['mark', 'hakan', 'tate'].includes(String(w.name).toLowerCase().split(' ')[0]),
    { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, (...a) => acts.push(a), (id) => after.push(id), { log() {} });
  const row = (id) => Object.fromEntries(H.map((h, i) => [h, v.find((r) => r[0] === id)[i]]));
  return { run, row, after, acts };
}
const T = make([{ 'Booking ID': 'C1', Status: 'held', 'Price per day': 75, Total: 225, Notes: 'nut allergy' }, { 'Booking ID': 'C2', Status: 'paid', Total: 150 }]);
assert.equal(T.run({ name: 'Bianca X' }, { id: 'C1', reason: 'staff child' }).ok, false, 'only Mark, Hakan and Tate');
assert.match(T.run({ name: 'Tate H' }, { id: 'C1', reason: '' }).error, /Say why/, 'a reason is needed');
const r = T.run({ name: 'Tate H' }, { id: 'C1', reason: 'staff child' });
assert.deepEqual([r.ok, r.children], [true, 1]);
const c1 = T.row('C1');
assert.equal(c1.Status, 'paid (comp)'); assert.equal(c1.Total, 0); assert.equal(c1['Price per day'], 0);
assert.match(c1.Notes, /^nut allergy \| Comped by Tate H \(was \$225\): staff child$/);
assert.deepEqual(T.after, ['C1'], 'the family gets the booked confirmation');
assert.ok(/^paid/i.test(c1.Status), 'counts as booked for places and staff (the hub reads /^paid/)');
assert.match(T.run({ name: 'Mark L' }, { id: 'C1', reason: 'again' }).error, /already paid \(comp\)/, 'not twice');
assert.match(T.run({ name: 'Mark L' }, { id: 'C2', reason: 'x y z' }).error, /already paid/, 'a paid booking stays paid');
console.log('ok: camp comp (9 checks)');
