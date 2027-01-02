// 2 Jan 2027: the payment link that doesn't expire (_shared/efcpay.ts), and referral discounts and adjustments in the link's terms
import { assertEquals } from "jsr:@std/assert@1";
import { freshTerms, type Io, type Job, openPay } from "../../functions/_shared/efcpay.ts";
import { extraOf, JF, needsOwn, termsOf } from "../../functions/_shared/efcjoin.ts";

const NOW = new Date("2027-01-10T02:00:00Z"), day = 864e5;
const TERMS = { packageId: "p", signUpFee: 205, firstPaymentDate: "2027-02-01", firstPaymentAmount: 59, followingPaymentAmount: 59 };
function world(o: Partial<Job> = {}, x: Partial<Io> = {}, su = { code: 200, state: "offered" }) {
  const made: Record<string, unknown>[] = []; let held = false;
  const j: Job = { id: 1, at: new Date(NOW.getTime() - 2 * day), status: "waiting", url: "https://efc/old", expires: new Date(NOW.getTime() + 5 * day), terms: TERMS, ...o };
  const io: Io = { job: () => Promise.resolve({ ...j }), changed: () => Promise.resolve(""), manual: () => Promise.resolve(false), signup: () => Promise.resolve(su), live: () => Promise.resolve(false),
    claim: () => { if (held) return Promise.resolve(false); held = true; return Promise.resolve(true); }, release: () => { held = false; return Promise.resolve(); },
    make: async (t) => { await new Promise((r) => setTimeout(r, 5)); made.push(t); return { url: "https://efc/new" + made.length, expires: new Date(NOW.getTime() + 7 * day).toISOString() }; },
    save: (_i, url, expires, terms) => { j.url = url; j.expires = new Date(expires); j.terms = terms; return Promise.resolve(); }, wait: () => new Promise((r) => setTimeout(r, 2)), now: () => NOW, ...x };
  return { io, made };
}
const ended = { at: new Date(NOW.getTime() - 9 * day), expires: new Date(NOW.getTime() - 2 * day) };
Deno.test("pay link: a good link is used as it is; nothing is made", async () => {
  const w = world(); assertEquals(await openPay(w.io), { state: "go", url: "https://efc/old" }); assertEquals(w.made.length, 0);
  const e = world({}, {}, { code: 0, state: "" }); assertEquals((await openPay(e.io)).state, "go"); // EFC not answering doesn't stop a good link
});
Deno.test("pay link: an ended link is made again on the same terms, once, even opened twice at the same time", async () => {
  const w = world(ended), r = await Promise.all([openPay(w.io), openPay(w.io), openPay(w.io)]);
  assertEquals(w.made, [TERMS]); assertEquals(r.map((x) => x.state === "go" && x.url), ["https://efc/new1", "https://efc/new1", "https://efc/new1"]);
  assertEquals(await openPay(w.io), { state: "go", url: "https://efc/new1" }); assertEquals(w.made.length, 1);
});
Deno.test("pay link: never a second sign-up: paid, already billed, set up by the office, or EFC not answering", async () => {
  for (const [w, want] of [[world(ended, {}, { code: 200, state: "complete" }), "done"], [world({ ...ended, status: "done" }), "done"], [world(ended, { live: () => Promise.resolve(true) }), "closed"],
    [world(ended, { manual: () => Promise.resolve(true) }), "closed"], [world(ended, {}, { code: 500, state: "" }), "busy"], [world(ended, { live: () => Promise.resolve(null) }), "busy"]] as const) {
    assertEquals((await openPay(w.io)).state, want); assertEquals(w.made.length, 0); }
});
Deno.test("pay link: 60 days, a newer recommendation, and no link on record", async () => {
  assertEquals((await openPay(world({ ...ended, at: new Date(NOW.getTime() - 61 * day) }).io)).state, "closed");
  assertEquals((await openPay(world({ ...ended, at: new Date(NOW.getTime() - 59 * day) }).io)).state, "go");
  assertEquals((await openPay(world({}, { changed: () => Promise.resolve("form") }).io)).state, "form");
  assertEquals((await openPay(world({}, { changed: () => Promise.resolve("office") }).io)).state, "closed");
  assertEquals((await openPay(world({}, { job: () => Promise.resolve(null) }).io)).state, "none");
});
Deno.test("pay link: a first debit day that has passed becomes today; amounts never change", async () => {
  assertEquals(freshTerms(TERMS, NOW), TERMS);
  const w = world({ terms: { ...TERMS, firstPaymentDate: "2027-01-08" } }); await openPay(w.io);
  assertEquals(w.made, [{ ...TERMS, firstPaymentDate: "2027-01-10" }]);
});
const PK = { K: "11111111-1111-1111-1111-111111111111", U: "33333333-3333-3333-3333-333333333333" }, today = new Date("2027-01-02T02:00:00Z");
const T = (params: string, due: string, o: Record<string, unknown> = {}) => { const t = termsOf({ [JF.combo]: "K", [JF.weekly]: "59", [JF.dueToday]: due, [JF.promotion]: "None", [JF.params]: "w=59.00&u=" + due + params, ...o }, PK, today, "Concord"); return t.ok ? [t.body.signUpFee, t.body.firstPaymentAmount, t.body.followingPaymentAmount] : t.why; };
Deno.test("link terms: referral discounts and management's one-offs are in the amounts", () => {
  assertEquals(T("&f=205.00&x=0.00", "264"), [0, 264, 59]);
  assertEquals(T("&f=205.00&x=-50.00", "214"), [0, 214, 59]);
  assertEquals(T("&f=205.00&x=40.00", "304"), [0, 304, 59]);
  assertEquals(T("&f=205.00&x=-50.00&ls=2027-02-01", "214"), [155, 59, 59]); // later start: off what's paid on the spot
  assertEquals(T("&f=0.00&x=-50.00", "70", { [JF.combo]: "U", [JF.weekly]: "120" }), [0, 70, 120]); // no fees: off the first week
  assertEquals(T("&f=0.00&x=-50.00&ls=2027-02-01", "70", { [JF.combo]: "U", [JF.weekly]: "120" }), [0, 70, 120]);
  assertEquals(T("&f=0.00&x=-59.00", "0"), "the discount covers the whole first payment");
});
Deno.test("link terms: recommendations sent before this carry the discount in the summary only", () => {
  const sum = "Venue: Concord\nFirst payment includes: Referral: Ava (referred by Sam) -$50.00; Gloves +$1,040.00. Referrers get a $50 Visa gift card in class once the family joins.";
  assertEquals([extraOf({ [JF.summary]: sum }), extraOf({ [JF.summary]: "Venue: Concord" }), extraOf({ [JF.params]: "x=0.00", [JF.summary]: sum })], [990, 0, 0]);
  assertEquals(T("&f=205.00", "214", { [JF.summary]: "First payment includes: Referral: Ava (referred by Sam) -$50.00. Referrers get a $50 Visa gift card in class once the family joins." }), [0, 214, 59]);
});

Deno.test("a changed first payment never falls back to the usual EFC link (told $110, asked for $240)", () => {
  const sum = "First payment includes: No uniform needed -$130.00", cf = { [JF.combo]: "W", [JF.weekly]: "35.00", [JF.dueToday]: "110.00", [JF.promotion]: "None", [JF.summary]: sum };
  for (const params of ["w=35&u=110", "w=35&u=110&f=205", "w=35&u=110&f=205&x=-130"]) { const c = { ...cf, [JF.params]: params }, t = termsOf(c, { W: "pkg" }, new Date("2027-01-03T01:00:00Z"), "Marrickville");
    assertEquals(t.ok && [t.body.signUpFee, t.body.firstPaymentAmount, t.body.followingPaymentAmount], [0, 110, 35], params); assertEquals(needsOwn(c), true, params); }
  assertEquals(needsOwn({ ...cf, [JF.summary]: "Venue: Marrickville", [JF.params]: "w=35&u=240" }), false, "the standard price may use the usual link");
  assertEquals([needsOwn({ [JF.params]: "fq=2" }), needsOwn({ [JF.params]: "pm=c" }), needsOwn({ [JF.params]: "xr=1" })], [true, true, true]);
});
