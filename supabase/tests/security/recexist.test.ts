// A family that already trains: the rates they're on, and when a recommendation may be sent (_shared/recexist.ts). Invented families.
import { assertEquals, assertMatch } from "jsr:@std/assert@1";
import { existOn, familyIn, nobodyNow, type Look, paysOf, profileUrl, ratesNow, replacing, stopFor, tierOf, whoLine, withSince } from "../../functions/_shared/recexist.ts";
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
  assertMatch(stopFor(true, off, "", ["Max"]), /Max Lee is in EFC but isn't a current member.*Type a|isn't a current member.*choose No/); assertEquals(stopFor(false, off, "", ["Max"]), "", "they can come back as a new family");
  assertMatch(stopFor(true, on, "", []), /aren't current members.*still taking 2x kickstarter/); assertMatch(stopFor(false, on, "", []), /still taking/, "never a second payment on top");
});
// a stand-in EFC: the parent pays on a profile that isn't training, and the child's profile has another mobile
const efc = (M: Record<string, Record<string, unknown>>) => { const calls: string[] = []; return { calls, get: (p: string) => { calls.push(p); const q = /^\/query\?(telephone|email)=([^&]+)/.exec(p), id = p.split("/")[1], m = M[id];
  if (q) { const v = decodeURIComponent(q[2]); return Promise.resolve({ code: 200, body: { records: Object.entries(M).filter(([, x]) => q[1] === "email" ? x.email === v : x.telephoneMobile === v).map(([id, x]) => ({ id, enrolledOn: x.enrolledOn })) } }); }
  if (!m) return Promise.resolve({ code: 404, body: null }); return Promise.resolve({ code: 200, body: p.endsWith("/enrolment") ? { status: m.status } : p.endsWith("/subscriptions") ? m.subs ?? [] : m }); } }; };
const dad = { firstName: "Max", lastName: "Lee", telephoneMobile: "0400000711", status: "inactive", subs: [sub({})] }, kid = { firstName: "Ari", lastName: "Lee ", telephoneMobile: "0400000366", status: "enrolled", enrolledOn: "2024-06-17T00:00:00", dob: "2017-05-01" };
const listed = (parent: string) => [{ id: "k", student: "Ari Lee", parent, last: "Lee " }, { id: "z", student: "Zed Lee", parent: "Someone Else", last: "Lee" }], other = { firstName: "Zed", lastName: "Lee", telephoneMobile: "0400000999", status: "enrolled" };
const seen = async (M: Record<string, Record<string, unknown>>, parent: string, name = "") => (await familyIn(efc(M).get, "400000711", name, listed(parent), T)).map((p) => [p.name, p.now, p.since, p.pays.length]).sort();
Deno.test("the whole family is found when the parent who pays and the child have different mobiles", async () => {
  const want = [["Ari Lee", true, "2024-06-17", 0], ["Max Lee", false, "", 1]];
  assertEquals(await seen({ d: dad, k: kid, z: other }, "Max Lee"), want, "the child's profile names the parent"); assertEquals(await seen({ d: dad, k: { ...kid, familyHeadId: "d" }, z: other }, "Kim Lee"), want, "EFC's family link");
  assertEquals(await seen({ d: { ...dad, email: "a@example.com" }, k: { ...kid, email: "a@example.com" }, z: other }, "Kim Lee"), want, "the same email"); assertEquals(await seen({ d: dad, k: kid, z: other }, "Kim Lee", "ari  lee"), want, "the member staff named");
  assertEquals(await seen({ d: dad, k: kid, z: other }, "Kim Lee"), [["Max Lee", false, "", 1]], "never a stranger with the same surname");
});
Deno.test("a number or email on many profiles isn't a family, and EFC failing is never read as nobody", async () => {
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ["x" + i, { firstName: "X" + i, lastName: "Y", telephoneMobile: "0411111111", status: "enrolled", email: "none@example.com" }]));
  assertEquals((await familyIn(efc({ ...many, d: { ...dad, email: "none@example.com" } }).get, "400000711", "", [], T)).map((p) => p.name), ["Max Lee"]);
  let threw = false; try { await familyIn((p) => Promise.resolve({ code: p.startsWith("/query") ? 200 : 500, body: [{ id: "d" }] }), "400000711", "", [], T); } catch { threw = true; } assertEquals(threw, true);
});
Deno.test("it can't be sent unless EFC shows the old payment and that it's cancelled", () => {
  const L = (pays: ReturnType<typeof paysOf>): Look => ({ ok: true, school: "Concord", kids: ratesNow(kids, pays, []), pays, week: 0, clear: !pays.some((p) => p.on), next: "", until: "" }), N = ["Sam", "Ava", "Jo"];
  assertMatch(stopFor(true, L(paysOf([sub({})], "a", "Sam", T)), "", N), /still on/); assertMatch(stopFor(true, L([]), "", N), /shows no payment/); assertEquals(stopFor(true, L(paysOf([sub({ cancelled: true, cancelledOn: T })], "a", "Sam", T)), "", N), "");
  const odd = paysOf([sub({ frequency: "everyTenDays" })], "a", "Sam", T); assertEquals([odd.length, odd[0].on], [1, true], "a repeat we don't know is still a payment"); assertMatch(stopFor(true, L(odd), "", N), /still on/); assertEquals(paysOf([sub({ frequency: "once" })], "a", "S", T), []);
});
import { fillStudents, namesWrong } from "../../functions/_shared/joinnames.ts";
Deno.test("the form starts with the recommendation's students, not an older record's", () => {
  const old = [{ name: "Jo", dob: "2023-12-01" }, { name: "", dob: "" }, { name: "", dob: "" }, { name: "", dob: "" }];
  assertEquals(fillStudents(["Sam Lee", "Jo Lee"], old).slice(0, 3), [{ name: "Sam Lee", dob: "" }, { name: "Jo Lee", dob: "2023-12-01" }, { name: "", dob: "" }], "the older name never lands on the current member");
  assertEquals(fillStudents(["Sam"], [{ name: "Sam Lee", dob: "2012-01-01" }])[0], { name: "Sam Lee", dob: "2012-01-01" }); assertEquals(fillStudents(["Member 1"], [{ name: "Jo", dob: "" }])[0].name, "Jo"); assertEquals(fillStudents([], old)[0].name, "Jo");
  assertMatch(namesWrong(["Jo Lee", "Jo Lee"], ["Sam Lee"]), /Sam Lee already trains/); assertMatch(namesWrong(["Sam Lee", "Jo Lee", "jo  lee"], ["Sam Lee"]), /same name/); assertEquals(namesWrong(["Samuel Lee", "Jo Lee"], ["Samuel Lee"]), "");
});
