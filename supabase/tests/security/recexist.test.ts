// A family that already trains: the rates they're on, and when a recommendation may be sent (_shared/recexist.ts). Invented families.
import { assertEquals, assertMatch } from "jsr:@std/assert@1";
import { existOn, lookUp, nobodyNow, type Look, paysOf, profileUrl, ratesNow, replacing, stopFor, tierOf, whoLine, withSince } from "../../functions/_shared/recexist.ts";
import { breakdownOf, JF, memberIds, noteOf, termsOf } from "../../functions/_shared/efcjoin.ts";
const T = "2027-01-02", sub = (x: Record<string, unknown>) => ({ description: "2x kickstarter + bbc", frequency: "twoWeeks", followingPaymentAmount: 187, nextInvoiceDate: "2027-01-14", ...x });
const kids = [{ id: "a", name: "Sam Lee", dob: "2012-01-01" }, { id: "b", name: "Ava Lee", dob: "2014-01-01" }], sum = (k: { week: number }[]) => Math.round(k.reduce((a, x) => a + x.week, 0) * 100) / 100;
Deno.test("EFC payments: on, cancelled, ended long ago, one-offs", () => {
  const on = paysOf([sub({})], "a", "Sam", T); assertEquals([on.length, on[0].on, on[0].week, on[0].next], [1, true, 93.5, "2027-01-14"]);
  assertEquals(paysOf([sub({ cancelled: true, cancelledOn: "2027-01-02" })], "a", "Sam", T)[0].on, false); assertEquals(paysOf([sub({ endDate: "2027-01-14" })], "a", "Sam", T)[0].on, false);
  assertEquals(paysOf([sub({ endDate: "2027-12-01" })], "a", "Sam", T)[0].on, true, "an end date far off is still on");
  assertEquals(paysOf([sub({ cancelled: true, cancelledOn: "2026-06-01" }), sub({ frequency: "once" }), sub({ followingPaymentAmount: 0 })], "a", "Sam", T), []);
  const two = paysOf([sub({ cancelled: true, cancelledOn: "2026-12-20", description: "older" }), sub({})], "a", "Sam", T); assertEquals(replacing(two).map((p) => p.week), [93.5]); assertEquals(replacing(two)[0].on, true);
});
Deno.test("what each member pays now always adds up to EFC's total", () => {
  const pays = paysOf([sub({})], "a", "Sam Lee", T), g = ratesNow(kids, pays, []); assertEquals([sum(g), g[0].guess, g[0].tier, g[0].week], [93.5, true, "K", 46.75]);
  const odd = ratesNow([...kids, { id: "c", name: "Jo Lee", dob: "" }], paysOf([sub({ followingPaymentAmount: 100, frequency: "week" })], "a", "S", T), []); assertEquals([sum(odd), odd[0].week], [100, 33.34]);
  const split = (w: number, changed = false) => [{ asOf: "", week: w, paid: "", how: "", changed, kids: [{ name: "Sam Lee", week: w - 36.5, items: [{ name: "Kickstarter", amt: 37 }, { name: "BBC", amt: 20 }] }, { name: "Ava Lee", week: 36.5, items: [{ name: "Gold", amt: 36.5 }] }] }];
  const s = ratesNow(kids, pays, split(93.5)); assertEquals([s[0].week, s[0].what, s[0].tier, s[1].tier, s[0].guess], [57, "Kickstarter $37 + BBC $20", "K", "G", false]);
  assertEquals(ratesNow(kids, pays, split(90))[0].guess, true, "a breakdown that doesn't add up isn't used"); assertEquals(ratesNow(kids, pays, split(93.5, true))[0].guess, true, "nor an old one");
  const own = ratesNow(kids, [...paysOf([sub({ description: "Gold", frequency: "week", followingPaymentAmount: 65 })], "a", "", T), ...paysOf([sub({ description: "Once per week", frequency: "week", followingPaymentAmount: 35 })], "b", "", T)], []); assertEquals(own.map((k) => [k.tier, k.week, k.guess]), [["G", 65, false], ["W", 35, false]]);
  assertEquals([ratesNow(kids, [], [])[0].week, ratesNow([], pays, []), tierOf("bjj")], [0, [], ""]);
});
Deno.test("who trains now and since when, and who is new", () => {
  const k = ratesNow([{ ...kids[0], since: "2024-02-03" }, kids[1]], [], []); assertEquals(k[0].since, "2024-02-03");
  assertEquals(whoLine(k, ["Sam Lee", "Ava", "Jo Lee"]), "Current members: Sam Lee (since 03/02/2024), Ava Lee (no start date in EFC)\nNew members joining: Jo Lee"); assertMatch(whoLine(k, ["Sam"]), /joining: none$/);
  assertEquals(withSince([{ name: "Sam" }, { name: "Jo Lee" }], k), [{ name: "Sam", now: true, since: "2024-02-03" }, { name: "Jo Lee", now: false }]); assertEquals(withSince([{ name: "Sam" }], []), [{ name: "Sam" }], "a new family has no labels");
});
Deno.test("nothing is sent until EFC says the old payment is cancelled", () => {
  const L = (x: Record<string, unknown>): Look => ({ ok: true, school: "Concord", kids: ratesNow(kids, [], []), pays: paysOf([sub(x)], "a", "Sam Lee", T), week: 93.5, clear: x.cancelled === true, next: "", until: "" }), all = ["Sam Lee", "Ava", "Jo"];
  assertMatch(stopFor(true, L({}), "", all), /still on. Cancel it in EFC first/); assertEquals(stopFor(true, L({ cancelled: true, cancelledOn: T }), "", all), "");
  assertMatch(stopFor(true, L({ cancelled: true, cancelledOn: T }), "", ["Sam", "Jo"]), /Ava Lee trains now/); assertMatch(stopFor(true, { ok: false, error: "Nobody in EFC has this mobile." }, "", all), /Nobody/);
  const run = { ...L({ cancelled: true, cancelledOn: T }), until: "2099-01-14" } as Look; assertMatch(stopFor(true, run, "2099-01-13", all), /runs to 14\/01\/2099/); assertEquals(stopFor(true, run, "2099-01-14", all), ""); assertMatch(stopFor(true, run, "", all), /runs to/);
  assertMatch(stopFor(false, L({}), "", all), /already pay in EFC .*Choose Yes/); assertEquals(stopFor(false, { ok: false, error: "x" }, "", all), ""); assertEquals([existOn("Tate H"), existOn("Mark L"), existOn("Laurie")], [true, true, false]);
  assertEquals(profileUrl("L", "M"), "https://app.efcaquila.net/location/L/members/M");
});
Deno.test("the new link: only when the old payment was replaced (xr=1); members already in EFC are left as they are", () => {
  const cf = { [JF.combo]: "K,K", [JF.weekly]: "110", [JF.dueToday]: "110", [JF.summary]: "Existing family member: Yes (Sam)", [JF.params]: "w=110&u=110&f=0&x=0", [JF.pkg[0]]: "Kickstarter Current Rate", [JF.pkg[1]]: "Kickstarter", [JF.rate[0]]: "51", [JF.rate[1]]: "59" }, go = (p: string) => termsOf({ ...cf, [JF.params]: cf[JF.params] + p }, { "K,K": "m" }, new Date("2027-01-02T02:00:00Z"), "Concord");
  assertEquals(go("").ok, false); const t = go("&xr=1&ls=2027-01-14"); assertEquals(t.ok && [t.body.signUpFee, t.body.firstPaymentAmount, t.body.firstPaymentDate], [0, 110, "2027-01-14"]);
  if (t.ok) assertMatch(noteOf(cf, t, ["Sam Lee", "Jo Lee"], "Concord", new Date("2027-01-02T02:00:00Z")), /Sam Lee: Kickstarter Current Rate, \$51.00\/week \(the rate they were on\)/);
  const M = [{ name: "Sam Lee", tier: "Kickstarter", now: true }, { name: "Jo Lee", tier: "Kickstarter", now: false }], x = { ...cf, [JF.params]: "w=110&xr=1" };
  assertEquals(breakdownOf(x, M), { rows: [{ name: "Sam Lee", tier: "Kickstarter", week: 51, kept: true, now: true }, { name: "Jo Lee", tier: "Kickstarter", week: 59, kept: false, now: false }], total: 110 });
  assertEquals([breakdownOf(cf, M), breakdownOf({ ...x, [JF.weekly]: "128" }, M), breakdownOf({ ...x, [JF.rate[1]]: "" }, M)], [null, null, null], "only an existing family, and only when it adds up"); assertEquals(breakdownOf({ ...x, [JF.pkg[0]]: "Gold" }, M)?.rows[0].kept, false, "a changed membership isn't the old rate");
  assertEquals(memberIds([{ name: "sam lee" }, { name: "Jo Lee" }], [{ id: "a", name: "Sam Lee" }]), [{ name: "sam lee", member: "a" }, { name: "Jo Lee" }]);
});
Deno.test("someone inactive in EFC is never a current member", () => {
  const off = nobodyNow(["Max Lee"], []), on = nobodyNow(["Max Lee", "Kim Lee"], paysOf([sub({})], "a", "Max Lee", T));
  assertMatch(stopFor(true, off, "", ["Max"]), /Max Lee is in EFC but isn't a current member.*Choose No/); assertEquals(stopFor(false, off, "", ["Max"]), "", "they can come back as a new family");
  assertMatch(stopFor(true, on, "", []), /aren't current members.*still taking 2x kickstarter/); assertMatch(stopFor(false, on, "", []), /still taking/, "never a second payment on top");
});
Deno.test("the family look-up asks EFC whether each person is enrolled", () => { // the daily list and the mobile search both still know people who left
  const src = lookUp.toString(); assertMatch(src, /"\/enrolment"/); assertMatch(src, /=== "enrolled"/); assertMatch(src, /people\.filter\(\(p\)\s*=>\s*p\.now\)/); assertEquals(/train\.has/.test(src), false);
});
