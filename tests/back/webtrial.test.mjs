// The public Book a free trial page: what it accepts. Run: node --test tests/back/webtrial.test.mjs (Node 22.18 or later)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ageOn, agesFor, dobOk, knowLine, mobile, nameOk, readAsk } from '../../supabase/functions/_shared/webtrialck.ts';
const kid = (o) => ({ first: 'Leo', last: 'Ng', dob: '2019-06-01', calendarId: 'abc', slot: '2027-01-12T16:00:00+11:00', ...o });
const ask = (o) => readAsk({ first: 'Sam', last: 'Ng', mobile: '0400 000 001', email: 'Sam@Example.com', consent: true, students: [kid()], ...o });

test('ages come from the class name', () => {
  assert.deepEqual(agesFor('Dragons (6-8 years)'), { ages: ['6', '7', '8'], adult: false });
  assert.deepEqual(agesFor('Mini Dragons (18-36 months)').ages, ['18 to 23 months', '2', '3']);
  for (const c of ['Adults (18+)', 'Adults (18+ years)', 'Kung Fu Adults', "Women's Only Class", 'BJJ Adults']) assert.deepEqual(agesFor(c), { ages: [], adult: true }, c);
  assert.equal(agesFor('Family Class (6+ years)').ages.at(-1), '18 or over'); assert.equal(agesFor('Kickboxing (Sparring) (13+ years)').ages[0], '13');
  assert.equal(agesFor('BJJ Family').ages[0], '6'); assert.equal(agesFor('Kung Fu Family').ages[0], '5');
  assert.deepEqual(agesFor('BJJ Teens').ages, ['13', '14', '15', '16', '17']); assert.equal(agesFor('Kick Boxing for Kids (Light Contact)').ages[0], '6');
});
test('names that could carry a link or a message into a text are refused', () => {
  for (const n of ['Mary-Jane', "O'Brien", 'José', '李', 'Anne Marie']) assert.ok(nameOk(n), n);
  for (const n of ['', 'www.bad.com', 'Win $500', 'Call 0400', 'http://x', 'a/b', 'Hi\nthere!', 'x'.repeat(41), 'please go to this site now ok']) assert.ok(!nameOk(n), n);
});
test('mobiles', () => { for (const m of ['0400 000 001', '+61 400 000 001', '61400000001', '400000001', '+61 0400 000 001']) assert.equal(mobile(m), '0400000001', m); for (const m of ['', '02 9569 1943', '040000000', '04000000011', '+64211234567']) assert.equal(mobile(m), '', m); });
test('a good booking is tidied', () => { const r = ask(); assert.equal(r.ask.email, 'sam@example.com'); assert.equal(r.ask.students.length, 1); });
test('a bad booking is refused', () => {
  for (const o of [{ first: '' }, { last: '' }, { mobile: '1' }, { email: 'x' }, { consent: 'true' }, { consent: undefined }, { students: [] }, { students: 'x' }, { students: [null] }, { students: Array.from('abcde', (c) => kid({ first: c })) },
    { students: [kid(), kid()] }, { students: [kid({ slot: 'x' })] }, { students: [kid({ dob: '2019-02-30' })] }, { students: [kid({ calendarId: '' })] }, { students: [kid({ first: 'bit.ly/x' })] }]) assert.ok('error' in ask(o), JSON.stringify(o));
});
test('the staff note has ages and anything to know', () => { const r = ask({ students: [kid({ medical: 'Asthma.' })], utm: 'facebook / paid' }); assert.match(knowLine(r.ask), /Leo: age 7\. Asthma\. .*Came from: facebook \/ paid/); });
test('date of birth: real dates only, and the age is on the day of the class, Sydney time', () => {
  assert.equal(dobOk('2019-06-01'), '2019-06-01'); for (const d of ['', '2019-02-30', '2019-13-01', '01/06/2019', '1890-01-01', '2999-01-01', '2019-6-1', "x' or 1"]) assert.equal(dobOk(d), '', d);
  const on = (dob, day, t = '16:00:00') => ageOn(dob, day + 'T' + t + '+11:00'); assert.equal(on('2020-01-12', '2027-01-11'), '6'); assert.equal(on('2020-01-12', '2027-01-12', '08:00:00'), '7'); assert.equal(on('2020-02-29', '2027-02-28'), '6'); assert.equal(on('2020-02-29', '2027-03-01'), '7');
  assert.equal(on('2009-01-12', '2027-01-12'), '18 or over'); assert.equal(on('2025-08-01', '2027-01-12'), 'under 18 months'); assert.equal(on('2025-07-12', '2027-01-12'), '18 to 23 months'); assert.equal(on('2025-01-12', '2027-01-12'), '2');
});
