// 29 Dec 2026: the new family page's sums (payments, memberships, classes a week)
import { assertEquals } from "jsr:@std/assert@1";
import { allPays, aWeek, beltsOf, covered, dayOf, famMobiles, moneyOf, payState, tidyPays, tidySubs, trainingOf } from "../../functions/_shared/famplus.ts";
const T = "2026-12-29"; // a Tuesday

Deno.test("EFC payment statuses: unpaid is not paid, a cancelled one never counted", () => {
  assertEquals(["success", "charged", "failed", "unpaid", "refunded", "cancelled", "pending", ""].map(payState), ["paid", "paid", "failed", "due", "refunded", null, "due", "due"]);
});
Deno.test("dates are Sydney days", () => {
  assertEquals(dayOf("2026-12-28T14:00:00Z"), "2026-12-29"); assertEquals(dayOf("2026-12-28"), "2026-12-28"); assertEquals(dayOf({ $day: "2026-12-01" }), "2026-12-01"); assertEquals(dayOf("n/a"), "");
});
Deno.test("memberships: live ones first, ended and cancelled are not live", () => {
  const L = tidySubs({ records: [{ id: "a", cancelled: true, cancelledOn: "2026-05-01", startDate: "2025-01-01" }, { id: "b", endDate: "2026-12-28", startDate: "2026-01-01" }, { id: "c", frequency: "week", followingPaymentAmount: "45", startDate: "2026-06-01" }] }, T);
  assertEquals(L.map((x) => [x.id, x.live]), [["c", true], ["b", false], ["a", false]]);
});
Deno.test("a price a week from each EFC frequency; an unknown one is not guessed", () => {
  assertEquals(aWeek({ amt: 90, freq: "twoWeeks" }), 45); assertEquals(aWeek({ amt: 195, freq: "month" }), 45); assertEquals(aWeek({ amt: 10, freq: "quarter" }), null);
});
Deno.test("the family's money: one payment under two children counts once, a failed one is not paid", () => {
  const p = (id: string, d: string, amount: number, status: string) => ({ id, dateProcessed: d, amount, status }), sub = tidySubs([{ id: "s", description: "Dragons", frequency: "week", followingPaymentAmount: 45, nextInvoiceDate: "2027-01-04", startDate: "2026-01-01" }], T);
  const m = moneyOf([{ mid: "1", name: "Ava Test", overdue: 45, subs: sub, pays: tidyPays([p("x", "2026-12-21", 90, "success"), p("y", "2026-12-14", 45, "failed"), p("z", "2025-01-01", 45, "success")]) }, { mid: "2", name: "Leo Test", overdue: 0, subs: [], pays: tidyPays([p("x", "2026-12-21", 90, "success")]) }], T);
  assertEquals([m.weekly, m.overdue, m.paid12, m.failed12, m.next[0].d, m.pays[0].who, m.months.length, m.months[11].paid], [45, 45, 90, 1, "2027-01-04", "Ava, Leo", 12, 90]);
});
Deno.test("training: 12 weeks ending this week; booked ahead is separate", () => {
  const r = trainingOf([{ date: "2026-12-28", attended: true, bookable: { name: "Dragons" } }, { date: "2026-12-22", checkIn: { status: "present" } }, { date: "2026-12-31", startTime: "16:00:00", bookable: { name: "Dragons" } }, { date: "2026-12-30", status: "cancelled" }, { date: "2026-12-21" }], T);
  assertEquals([r.weeks.length, r.weeks[11], r.weeks[10].n, r.next.length, r.next[0].t], [12, { w: "2026-12-28", n: 1 }, 1, 1, "16:00"]);
});
Deno.test("a family's mobiles: two numbers, and never digits out of a GHL contact id", () => {
  assertEquals(famMobiles("0412345678|0498765432", "0412 345 678"), ["412345678", "498765432"]); assertEquals(famMobiles("c:123456789012", ""), []);
});
// EFC gives the oldest payments first, 100 at a time: a long-standing member's last 12 months were on a later page
const N = (a: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: "p" + (a + i) }));
Deno.test("payments: every page is followed to the newest", async () => {
  const seen: string[] = [], r = await allPays((p) => { seen.push(p); const c = Number(/cursor=(\d+)/.exec(p)?.[1] ?? 0); return Promise.resolve({ code: 200, body: { records: N(c, c === 200 ? 7 : 100), nextCursor: c === 200 ? null : String(c + 100) } }); }, "/x");
  assertEquals([r.rows.length, r.cut, seen.length], [207, false, 3]);
});
Deno.test("payments: no cursor means one bigger ask; if EFC still holds back or a page fails, it says so", async () => {
  const big = (n: number) => (p: string) => Promise.resolve({ code: 200, body: N(0, /limit=1000/.test(p) ? n : 100) });
  assertEquals((await allPays(big(230), "/x")).cut, false); assertEquals((await allPays(big(230), "/x")).rows.length, 230);
  assertEquals((await allPays(big(100), "/x")).cut, true);
  const fail = await allPays((p) => Promise.resolve(/cursor/.test(p) ? { code: 500, body: null } : { code: 200, body: { records: N(0, 100), nextCursor: "a" } }), "/x"); assertEquals([fail.rows.length, fail.cut], [100, true]);
  assertEquals((await allPays(() => Promise.resolve({ code: 200, body: N(0, 5) }), "/x")).cut, false); assertEquals((await allPays(() => Promise.resolve({ code: -1, body: null }), "/x")).code, -1);
});
Deno.test("a membership that hasn't started yet isn't in the weekly cost", () => {
  const subs = tidySubs([{ id: "a", frequency: "week", followingPaymentAmount: 45, startDate: "2026-01-01" }, { id: "b", frequency: "week", followingPaymentAmount: 15, startDate: "2027-01-18" }], T);
  assertEquals(moneyOf([{ mid: "1", name: "Ava Test", overdue: 0, subs, pays: [] }], T).weekly, 45);
});
const G = (programme: string, belt: string, promoted_on: string, classes = 0) => ({ programme, belt, promoted_on, classes }), show = (L: { prog: string; name: string }[]) => L.map((b) => b.prog + ": " + b.name);
Deno.test("belts: one a programme, Taekwondo first; a white nobody trained for is left out", () => {
  const row = { "Programme": "Taekwondo", "Belt": "Green Belt", "Next belt": "Blue Belt", "Classes since belt": 20, "Classes needed": 20, "Promoted": "2026-09-12" };
  const L = beltsOf(null, row, [G("BJJ", "White Belt", "2024-01-01"), G("Tricking", "White Band", "2024-01-01", 3), G("Kick Boxing", "Orange Belt", "2026-09-27", 6), G("Taekwondo", "Green Belt", "2026-09-12", 20)], []);
  assertEquals(show(L), ["Taekwondo: Green", "Kick Boxing: Orange", "Tricking: White Band"]); assertEquals([L[0].next, L[0].ready, L[1].need], ["Blue", true, 0]);
});
Deno.test("belts: a grading pass only changes its own programme", () => {
  const L = beltsOf(null, null, [G("Taekwondo", "Red Belt", "2026-03-01", 9), G("BJJ", "White Belt", "2026-01-01")], [{ programme: "BJJ", belt: "White Belt (Stripe 1)", date: "2026-12-09" }]);
  assertEquals(show(L), ["Taekwondo: Red", "BJJ: White Belt (Stripe 1)"]);
});
Deno.test("belts: moved up from Little Dragons shows Taekwondo; still in Little Dragons shows the stripes", () => {
  const ld = { beltName: "Master", next: "", stripes: 3, need: 14, ready: false }, old = G("Taekwondo - Little Dragon", "Master Belt", "2026-05-01");
  assertEquals(show(beltsOf(ld, null, [old, G("Taekwondo", "Orange Belt", "2026-09-01", 4)], [])), ["Taekwondo: Orange"]);
  const L = beltsOf(ld, null, [old, G("Taekwondo", "White Belt", "2026-04-01")], []); assertEquals([show(L), L[0].unit], [["Little Dragons: Master"], "stripes"]);
  assertEquals(show(beltsOf(null, null, [G("Kick Boxing", "White Belt", "2026-01-01")], [])), ["Kick Boxing: White"]); assertEquals(beltsOf(null, null, [], []), []);
});
Deno.test("a membership on a parent's account shows on the students it covers, and is one payment", () => {
  const sub = (id: string, description: string, o = {}) => tidySubs([{ id, description, frequency: "month", followingPaymentAmount: 386, startDate: "2026-09-20", nextInvoiceDate: "2027-01-20", ...o }], T);
  const kids = [{ mid: "1", name: "Ava Test", subs: sub("old", "Old plan", { cancelled: true, endDate: "2026-08-25" }) }, { mid: "2", name: "Leo Test", subs: [] }, { mid: "3", name: "Max Test", subs: sub("own", "Teens") }];
  const deb = (name: string, enrolled = false) => [{ name: "Deb Test", enrolled, from: ["1", "2", "3"], subs: sub("p", name) }], who = (m: Map<string, unknown[]>) => [...m.keys()];
  assertEquals(who(covered(kids, deb("Ava and Leo"))), ["1", "2"]); assertEquals(covered(kids, deb("Ava and Leo")).get("1")![0].by, "Deb Test");
  assertEquals(who(covered(kids, deb("Family plan"))), ["1", "2"]); // not Max, who has their own
  assertEquals(who(covered(kids, deb("Adults", true))), []); // the payer trains: it's theirs
  assertEquals(who(covered(kids, [{ name: "Deb Test", enrolled: false, from: ["1"], subs: sub("q", "Ava", { cancelled: true, endDate: "2026-01-01" }) }])), []);
  const k = (mid: string, name: string, subs: ReturnType<typeof sub>) => ({ mid, name, overdue: 0, subs, pays: [] }), m = moneyOf([k("1", "Ava Test", []), k("9", "Deb Test", sub("p", "Ava and Leo"))], T);
  assertEquals([m.weekly, m.next.length, m.next[0].amt], [89.08, 1, 386]);
});
