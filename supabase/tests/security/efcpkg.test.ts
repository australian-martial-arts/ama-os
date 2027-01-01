// 29 Dec 2026: the package check reads the recommendation page's package links and tidies EFC's packages
import { assertEquals } from "jsr:@std/assert@1";
import { pageIds, tidyPkg } from "../../functions/_shared/efcpkg.ts";

Deno.test("reads every package link on the real recommendation page", () => {
  const ids = pageIds(Deno.readTextFileSync(new URL("../../../site/recommend/index.html", import.meta.url)));
  assertEquals(Object.keys(ids).length, 69);
  assertEquals(ids["W,W,W,W"], "8df56343-1218-4425-9045-4b816da3178d");
});
Deno.test("a package is tidied whatever extra fields EFC sends", () => {
  const p = tidyPkg({ id: "ABC", name: "Kickstarter", type: "enrolment", signUpFee: 75, programmes: [{ name: "Kids" }], subscription: { frequency: "weekly", followingAmount: 59, extra: { x: 1 } } });
  assertEquals(p, { id: "abc", name: "Kickstarter", type: "enrolment", fee: 75, trialWeeks: null, programmes: ["Kids"], sub: { frequency: "weekly", followingAmount: 59 } });
});

import { signupBody } from "../../functions/_shared/efcpkg.ts";
Deno.test("a test sign-up never asks EFC to send, and keeps only the terms given", () => {
  const b = signupBody({ packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", fee: "0", firstDate: "2027-01-05", first: "", following: "35", send: { channel: "sms" } });
  assertEquals(b, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", signUpFee: 0, firstPaymentDate: "2027-01-05", followingPaymentAmount: 35 });
  assertEquals("send" in b, false);
});
Deno.test("bad terms are refused before EFC is asked", () => {
  for (const x of [{ packageId: "nope" }, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", fee: "-1" }, { packageId: "143918e4-d1dd-4713-ba5d-8906a78f4b15", firstDate: "5/1/27" }]) {
    let threw = false; try { signupBody(x); } catch { threw = true; } assertEquals(threw, true);
  }
});

import { listOf } from "../../functions/_shared/efcpkg.ts";
Deno.test("EFC's paged lists (records) are read", () => {
  assertEquals(listOf({ records: [{ id: "a" }], nextCursor: "" }).length, 1);
  assertEquals(listOf([{ id: "a" }, { id: "b" }]).length, 2);
});

import { termsOf, noteOf, JF } from "../../functions/_shared/efcjoin.ts";
const PK = { "K,W": "11111111-1111-1111-1111-111111111111", "W": "22222222-2222-2222-2222-222222222222", "U": "33333333-3333-3333-3333-333333333333", "G,K,W": "44444444-4444-4444-4444-444444444444" };
const today = new Date("2026-12-29T02:00:00Z");
Deno.test("joining form link: no promotion ('None'): nothing at sign-up: the fees and the first week are the first debit; a manager's edit wins", () => {
  const t = termsOf({ [JF.combo]: "W,K", [JF.weekly]: "$61.25", [JF.dueToday]: "$471.25", [JF.promotion]: "None", [JF.params]: "loc=Concord&w=70.00&u=480.00&m=" }, PK, today, "Concord");
  assertEquals(t.ok && t.body, { packageId: PK["K,W"], signUpFee: 0, firstPaymentDate: "2026-12-29", firstPaymentAmount: 471.25, followingPaymentAmount: 61.25 });
});
Deno.test("joining form link: a promotion makes the first week free, so debits start a week out and the fees go in that first debit", () => {
  const t = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "75", [JF.promotion]: "Registration Week" }, PK, today, "Sydenham");
  assertEquals(t.ok && t.body, { packageId: PK.W, signUpFee: 0, firstPaymentDate: "2027-01-05", firstPaymentAmount: 110, followingPaymentAmount: 35 });
  const u = termsOf({ [JF.combo]: "U", [JF.weekly]: "120", [JF.dueToday]: "120", [JF.promotion]: "Registration Week" }, PK, today, "Sydenham");
  assertEquals(u.ok && [u.body.signUpFee, u.body.firstPaymentAmount], [0, 120]); assertEquals(u.ok && u.body.firstPaymentDate, "2026-12-29"); // single Unlimited still takes the week
});
Deno.test("joining form link: a later start moves the first debit to that day (a week after it on a promotion)", () => {
  const a = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "240", [JF.promotion]: "None" }, PK, today, "Sydenham", "2027-02-02");
  assertEquals(a.ok && [a.body.signUpFee, a.body.firstPaymentAmount, a.body.firstPaymentDate, a.later], [205, 35, "2027-02-02", "2027-02-02"]);
  const b = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "75", [JF.promotion]: "Registration Week" }, PK, today, "Sydenham", "2027-02-02");
  assertEquals(b.ok && b.body.firstPaymentDate, "2027-02-09");
  const past = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "240" }, PK, today, "Sydenham", "2026-12-01");
  assertEquals(past.ok && past.body.firstPaymentDate, "2026-12-29");
});
Deno.test("joining form link: existing families, unknown mixes and missing amounts keep the old way", () => {
  assertEquals(termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "40", [JF.summary]: "Existing family member: Yes (Smith)" }, PK, today, "Sydenham").ok, false);
  assertEquals(termsOf({ [JF.combo]: "U,U,U,U,U", [JF.weekly]: "35", [JF.dueToday]: "40" }, PK, today, "Sydenham").ok, false);
  assertEquals(termsOf({ [JF.combo]: "W", [JF.dueToday]: "0" }, PK, today, "Sydenham").ok, false);
  assertEquals(termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "10", [JF.promotion]: "None" }, PK, today, "Sydenham").ok, false); // less than the first week
});
Deno.test("the EFC note lists each student, the family discount, the special rate, the promotion and the link's terms", () => {
  const cf = { [JF.combo]: "G,K,W", [JF.weekly]: "125.25", [JF.dueToday]: "335.25", [JF.promotion]: "None",
    [JF.pkg[0]]: "Gold", [JF.rate[0]]: "65.00", [JF.pkg[1]]: "Kickstarter Special Rate", [JF.rate[1]]: "34.00", [JF.pkg[2]]: "1 Per Week", [JF.rate[2]]: "26.25",
    [JF.summary]: "Venue: Concord\nMembers: x\nNotes: SPECIAL RATE approved by Mark: Kickstarter Special Rate $34.00/week (normal Kickstarter $59/week), joining $75, uniform $130. Reason: hardship. MANUAL BILLING - do not use the standard EFC package.\nRecommended by: Sarah Smith" };
  const t = termsOf(cf, PK, today, "Concord"); if (!t.ok) throw new Error(t.why);
  const n = noteOf(cf, t, ["Ava Lee", "Leo Lee", "Mia Lee"], "Concord", today);
  for (const want of ["- Ava Lee: Gold, $65.00/week", "- Leo Lee: Kickstarter Special Rate, $34.00/week (special rate)", "- Mia Lee: 1 Per Week, $26.25/week (25% family discount, normally $35.00)",
    "Family weekly: $125.25 (family discount applied)", "First debit: $335.25 on 2026-12-29 = uniform and joining $210.00 + first week $125.25", "Special rate: approved by Mark: Kickstarter Special Rate $34.00/week (normal Kickstarter $59/week), joining $75, uniform $130. Reason: hardship.",
    "Recommended by: Sarah Smith", "sign-up $0.00, first debit $335.25 on 2026-12-29, then $125.25 a week"]) if (!n.includes(want)) throw new Error("missing: " + want + "\n" + n);
  if (/MANUAL BILLING/.test(n)) throw new Error("manual billing text left in");
});

Deno.test("joining form link: the fees saved on their own win when 'due today' is out of step (two special rates)", () => {
  const t = termsOf({ [JF.combo]: "U,K,U", [JF.weekly]: "4310.25", [JF.dueToday]: "4015.25", [JF.promotion]: "None", [JF.params]: "loc=Sydenham&w=4310.25&u=4015.25&m=&f=205.00" }, PK, today, "Sydenham");
  assertEquals(t.ok, false); // K,U,U isn't in this test's packages
  const PK2 = { ...PK, "K,U,U": "55555555-5555-5555-5555-555555555555" };
  const u = termsOf({ [JF.combo]: "U,K,U", [JF.weekly]: "4310.25", [JF.dueToday]: "4015.25", [JF.promotion]: "None", [JF.params]: "loc=Sydenham&w=4310.25&u=4015.25&m=&f=205.00" }, PK2, today, "Sydenham");
  assertEquals(u.ok && [u.body.signUpFee, u.body.firstPaymentAmount], [0, 4515.25]);
});

Deno.test("joining form link: the later start saved with the recommendation (ls) moves the first debit", () => {
  const a = termsOf({ [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "240", [JF.promotion]: "None", [JF.params]: "loc=Sydenham&w=35.00&u=240.00&m=&f=205.00&ls=2027-02-02" }, PK, today, "Sydenham");
  assertEquals(a.ok && [a.body.signUpFee, a.body.firstPaymentAmount, a.body.firstPaymentDate, a.later], [205, 35, "2027-02-02", "2027-02-02"]);
});

Deno.test("the EFC note: a special-rate child is never the one marked with the family discount", () => {
  const cf = { [JF.combo]: "G,K,K", [JF.weekly]: "126.25", [JF.dueToday]: "420", [JF.promotion]: "None", [JF.params]: "loc=Concord&f=420.00",
    [JF.pkg[0]]: "Kickstarter", [JF.rate[0]]: "44.25", [JF.pkg[1]]: "Kickstarter Special Rate", [JF.rate[1]]: "20.00", [JF.pkg[2]]: "Gold", [JF.rate[2]]: "65.00" };
  const PK3 = { ...PK, "G,K,K": "66666666-6666-6666-6666-666666666666" };
  const t = termsOf(cf, PK3, today, "Concord"); if (!t.ok) throw new Error(t.why);
  const n = noteOf(cf, t, ["Ava", "Leo", "Mia"], "Concord", today);
  if (!n.includes("- Ava: Kickstarter, $44.25/week (25% family discount, normally $59.00)") || /Leo[^\n]*family discount/.test(n)) throw new Error(n);
});

Deno.test("joining form link: a start more than 2 weeks away pays the uniform and joining fees at sign-up; within 2 weeks they stay in the first debit", () => {
  const T = (ls: string, x = "", combo = "W", f = "205.00") => { const t = termsOf({ [JF.combo]: combo, [JF.weekly]: "35", [JF.dueToday]: "240", [JF.promotion]: "None", [JF.params]: "f=" + f + x + "&ls=" + ls }, PK, today, "Sydenham"); if (!t.ok) throw new Error(t.why); return t; };
  const p = (t: { body: Record<string, unknown> }) => [t.body.signUpFee, t.body.firstPaymentAmount, t.body.firstPaymentDate];
  assertEquals(p(T("2027-01-12")), [0, 240, "2027-01-12"]); // exactly 14 days
  assertEquals(p(T("2027-01-13")), [205, 35, "2027-01-13"]); // 15 days
  assertEquals(p(T("2027-01-13", "", "W,K", "410.00")), [410, 35, "2027-01-13"]); // two members
  assertEquals(p(T("2027-01-13", "", "U", "0.00")), [0, 35, "2027-01-13"]); // Unlimited has no fees
  const n = noteOf({}, T("2027-01-13"), ["Ava"], "Sydenham", today);
  for (const w of ["First debit: $35.00 on 2027-01-13 = first week $35.00. Uniform and joining $205.00 is paid at sign-up", "sign-up $205.00, first debit $35.00"]) if (!n.includes(w)) throw new Error("missing: " + w + "\n" + n);
});

// 29 Dec 2026: enrolling each child once the family has paid (_shared/efcenrol.ts)
import { ageOn, codeOf, planOf } from "../../functions/_shared/efcenrol.ts";
import { studentsOf } from "../../functions/_shared/efcjoin.ts";
Deno.test("enrol: membership codes, ages, programs and groups", () => {
  assertEquals([codeOf("Kickstarter"), codeOf("Kickstarter Special Rate"), codeOf("Gold"), codeOf("Unlimited"), codeOf("1 Per Week"), codeOf("")], ["K", "K", "G", "U", "W", ""]);
  assertEquals([ageOn("2018-12-30", "2026-12-29"), ageOn("2018-12-29", "2026-12-29"), ageOn("", "2026-12-29")], [7, 8, null]);
  assertEquals(planOf("Taekwondo", 2), { programme: "Taekwondo - Mini Dragon", group: "Mini Dragons" });
  assertEquals(planOf("Taekwondo", 4), { programme: "Taekwondo - Little Dragon", group: "Little Dragons" });
  assertEquals(planOf("Taekwondo", 7), { programme: "Taekwondo", group: "Dragons" });
  assertEquals(planOf("Taekwondo", 10), { programme: "Taekwondo", group: "Ninjas" });
  assertEquals(planOf("Taekwondo", 15), { programme: "Taekwondo", group: "Teens" });
  assertEquals(planOf("Kung Fu", 6), { programme: "Kung Fu", group: "Cubs" });
  assertEquals(planOf("Kung Fu", 11), { programme: "Kung Fu", group: "Tigers" });
  assertEquals(planOf("Kung Fu", 14), { programme: "Kung Fu", group: "Falcons" });
  assertEquals(planOf("Kung Fu", 30), { programme: "Kung Fu", group: "Adults" });
  assertEquals(planOf("BJJ", 9), { programme: "BJJ Kids", group: "Kids BJJ" });
  assertEquals(planOf("Kickboxing", 40), { programme: "Kick Boxing", group: "Adults" });
});
Deno.test("enrol: each child from the recommendation (package, martial art)", () => {
  const cf: Record<string, unknown> = { [JF.pkg[0]]: "Kickstarter", [JF.pkg[1]]: "Gold Special Rate", [JF.pkg[2]]: "", [JF.params]: "k=KG&a=T,F" };
  assertEquals(studentsOf(cf, ["Ava K", "Leo K"], ["2018-01-01", "2015-05-05"]), [
    { name: "Ava K", dob: "2018-01-01", code: "K", art: "Taekwondo" }, { name: "Leo K", dob: "2015-05-05", code: "G", art: "Kung Fu" }]);
});

// 29 Dec 2026: does EFC match a cancellation or a hold (_shared/efcverify.ts)
import { judgeCancel, judgeHold } from "../../functions/_shared/efcverify.ts";
Deno.test("EFC check: cancellations", () => {
  const sub = (o: Record<string, unknown>) => ({ id: "s", cancelled: false, endDate: "", next: "", nextAmount: null, following: 29, ...o });
  assertEquals(judgeCancel([sub({ next: "2027-01-05" })], "2027-01-28").level, "problem");
  assertEquals(judgeCancel([sub({ cancelled: true, endDate: "2027-01-28" })], "2027-01-28").level, "ok");
  assertEquals(judgeCancel([sub({ cancelled: true, endDate: "2027-03-01" })], "2027-01-28").level, "problem");
  assertEquals(judgeCancel([sub({ cancelled: true, endDate: "2027-01-02" })], "2027-01-28").level, "check");
  assertEquals(judgeCancel([], "2027-01-28").level, "ok");
});
Deno.test("EFC check: holds", () => {
  const sub = (o: Record<string, unknown>) => ({ id: "s", cancelled: false, endDate: "", next: "", nextAmount: null, following: 29, ...o });
  assertEquals(judgeHold([sub({ next: "2027-02-02" })], [], "2027-01-05", "2027-02-02").level, "ok");
  assertEquals(judgeHold([sub({ next: "2027-01-12" })], [], "2027-01-05", "2027-02-02").level, "problem");
  assertEquals(judgeHold([sub({ next: "2027-02-09" })], [{ due: "2027-01-19", amount: 29, cancelled: false, paid: 0 }], "2027-01-05", "2027-02-02").level, "problem");
  assertEquals(judgeHold([sub({ next: "2027-02-09" })], [{ due: "2027-01-19", amount: 29, cancelled: true, paid: 0 }], "2027-01-05", "2027-02-02").level, "ok");
  assertEquals(judgeHold([sub({ next: "2026-12-30" })], [], "2027-01-05", "2027-02-02").level, "wait");
});

// 29 Dec 2026: belts from gradings into EFC (_shared/efcbelts.ts)
import { beltKey, judge } from "../../functions/_shared/efcbelts.ts";
Deno.test("belts: names and where a student stands", () => {
  assertEquals([beltKey("Green"), beltKey("Green Belt"), beltKey("Red Two Belt"), beltKey("Grey/White Belt (Stripe 4)")], ["green", "green", "red two", "grey/white stripe 4"]);
  const L = [{ id: "w", name: "White Belt", rank: 1 }, { id: "y", name: "Yellow Belt", rank: 2 }, { id: "g", name: "Green Belt", rank: 3 }];
  assertEquals(judge(L, "Yellow Belt", "Green"), { status: "update", gradeId: "g" });
  assertEquals(judge(L, "Green Belt", "Green"), { status: "same", gradeId: "g" });
  assertEquals(judge(L, "Green Belt", "Yellow Belt").status, "ahead");
  assertEquals(judge(L, "", "Yellow Belt").status, "update");
  assertEquals(judge(L, "White Belt", "Purple Belt").status, "nobelt");
});
Deno.test("belts: black belts written the Toolkit's way match EFC's names", async () => {
  const { beltKey } = await import("../../functions/_shared/efcbelts.ts");
  const eq = (a: string, b: string) => assertEquals(beltKey(a), beltKey(b));
  eq("1st Dan Level 1", "Black Belt: First Dan Level 1"); eq("1st Dan Black Belt", "Black Belt: First Dan"); eq("2nd Dan", "Black Belt: Second Dan"); eq("5th Dan Level 4", "Black Belt: Fifth Dan Level 4");
  assertEquals(beltKey("Black Belt") === beltKey("Probationary Black Belt"), false); assertEquals(beltKey("1st Dan Level 1") === beltKey("Black Belt: First Dan"), false);
});

import { planFrom } from "../../functions/_shared/efcjoin.ts";
Deno.test("joining form: what the family is told is exactly what their EFC link charges, for every kind of start", () => {
  const P = (o: Record<string, unknown>, later = "") => { const cf = { [JF.combo]: "W", [JF.weekly]: "35", [JF.dueToday]: "240", [JF.promotion]: "None", ...o }, p = planFrom(cf, today, "Sydenham", later), t = termsOf(cf, PK, today, "Sydenham", later);
    if (p && t.ok) assertEquals([p.today, p.first, p.date, p.weekly], [t.body.signUpFee, t.body.firstPaymentAmount, t.body.firstPaymentDate, t.body.followingPaymentAmount]);
    return p && [p.today, p.first, p.date, p.fees, p.freeWeek]; }, U = "uniform and joining fees", J = "joining costs";
  assertEquals(P({}), [0, 240, "2026-12-29", U, false]); // starts today
  assertEquals(P({}, "2027-01-12"), [0, 240, "2027-01-12", U, false]); // exactly 2 weeks away
  assertEquals(P({}, "2027-01-13"), [205, 35, "2027-01-13", U, false]); // a day past 2 weeks: fees on the spot
  assertEquals(P({ [JF.params]: "ls=2027-02-02" }), [205, 35, "2027-02-02", U, false]);
  assertEquals(P({ [JF.dueToday]: "75", [JF.promotion]: "Registration Week" }, "2027-02-02"), [75, 35, "2027-02-09", J, true]);
  assertEquals(P({ [JF.params]: "f=205&x=-50" }), [0, 190, "2026-12-29", J, false]);
  assertEquals(P({ [JF.summary]: "Existing family member: Yes" }), null);
});

import { payerFrom, payerLive } from "../../functions/_shared/efcjoin.ts";
Deno.test("a family already paying is found, whichever child the payment is on, and a silent EFC never counts as no", async () => {
  const sub = (x: Record<string, unknown>) => ({ description: "2x kickstarter", frequency: "twoWeeks", followingPaymentAmount: 187, ...x });
  const get = (subs: Record<string, unknown[]>, code = 200) => (p: string) => Promise.resolve(p.startsWith("/members/query") ? { code: 200, body: { records: Object.keys(subs).map((id) => ({ id })) } } : { code, body: { records: subs[p.split("/")[2]] } });
  assertEquals(await payerLive("+61400000000", get({ a: [], b: [sub({})] }), "2027-01-02"), { every: "twoWeeks", label: "2x kickstarter $187 a fortnight" });
  assertEquals(await payerLive("+61400000000", get({ a: [sub({ cancelled: true }), sub({ endDate: "2026-11-05T00:00:00" }), sub({ endDate: "2027-01-14T00:00:00" }), sub({ frequency: "once" })] }), "2027-01-02"), null);
  assertEquals(await payerLive("+61400000000", get({}), "2027-01-02"), null);
  let threw = false; try { await payerLive("+61400000000", get({ a: [] }, 500), "2027-01-02"); } catch { threw = true; } assertEquals(threw, true);
  assertEquals(payerFrom([{ d: "A", f: "week", a: 50 }, { d: "B", f: "twoWeeks", a: 90 }])?.every, "");
});

import { amaPkg, missingKids } from "../../functions/_shared/efcjoin.ts";
Deno.test("a family paying fortnightly: two weeks at a time on the fortnightly package, and no link without one", () => {
  const today = new Date("2027-01-02T02:00:00Z"), cf = { [JF.combo]: "K,K,K", [JF.weekly]: "128.00", [JF.dueToday]: "128.00", [JF.promotion]: "None", [JF.params]: "w=128.00&u=128.00&f=0.00&x=0.00&ls=2027-01-14&fq=2" };
  const t = termsOf(cf, { "K,K,K": "weekly", "2W": "two" }, today, "Marrickville"); assertEquals(t.ok && t.body, { packageId: "two", signUpFee: 0, firstPaymentDate: "2027-01-14", firstPaymentAmount: 256, followingPaymentAmount: 256 });
  assertEquals(planFrom(cf, today, "Marrickville"), { today: 0, first: 256, date: "2027-01-14", weekly: 128, per: 2, fees: "uniform and joining fees", freeWeek: false });
  if (t.ok) { const n = noteOf(cf, t, ["A", "B", "C"], "Marrickville", today); assertEquals(/Family weekly: \$128\.00, taken as \$256\.00 a fortnight/.test(n) && /then \$256\.00 a fortnight\./.test(n), true); }
  assertEquals(termsOf(cf, { "K,K,K": "weekly" }, today, "Marrickville"), { ok: false, why: "no fortnightly package in EFC" }); // never the weekly one
  const fees = termsOf({ ...cf, [JF.params]: "w=128&u=333&f=205&x=0&fq=2" }, { "2W": "two" }, today, "Marrickville"); assertEquals(fees.ok && [fees.body.firstPaymentAmount, fees.body.followingPaymentAmount], [461, 256]);
  const P = (name: string, frequency: string, id: string) => ({ id, name, subscription: { frequency } });
  const four = { records: [P("AMA Fortnightly (CREDIT)", "twoWeeks", "fc"), P("AMA Fortnightly (DDR)", "twoWeeks", "fd"), P("AMA WEEKLY (Credit)", "week", "wc"), P("AMA Weekly (DDR)", "week", "wd")] };
  assertEquals([amaPkg(four, 2, false), amaPkg(four, 2, true), amaPkg(four, 1, false), amaPkg(four, 1, true)], ["fd", "fc", "wd", "wc"]); assertEquals(amaPkg({ records: four.records.slice(0, 1) }, 2, false), "", "never a card package for a bank account");
  assertEquals(amaPkg({ records: [P("AMA Fortnightly (DDR)", "week", "y")] }, 2, false), "");
});

import { askSignUp } from "../../functions/_shared/efcjoin.ts";
Deno.test("EFC refuses a $0 sign-up fee on a package without one: asked again without it, but a real fee is never dropped", async () => {
  const no = { code: 409, text: '{"code":"conflict","message":"signUpFee was sent, but this package charges no sign-up fee."}', body: null }, seen: Record<string, unknown>[] = [];
  const efc = (b: Record<string, unknown>) => { seen.push(b); return Promise.resolve("signUpFee" in b ? no : { code: 201, text: "", body: { url: "https://x" } }); };
  const a = await askSignUp(efc, { packageId: "p", signUpFee: 0, firstPaymentAmount: 256 }); assertEquals([a.r.code, a.sent], [201, { packageId: "p", firstPaymentAmount: 256 }]);
  const b = await askSignUp(efc, { packageId: "p", signUpFee: 205 }); assertEquals([b.r.code, seen.length], [409, 3]);
  let n = 0; const c = await askSignUp(() => { n++; return Promise.resolve({ code: 409, text: "The Member already holds a live subscription" }); }, { signUpFee: 0 }); assertEquals([c.r.code, n], [409, 1]);
});

import { planLabel, spot } from "../../functions/_shared/efcuse.ts";
import { perWeek } from "../../functions/_shared/feeds.ts";
Deno.test("AMA Weekly and Fortnightly packages: which one is used, what the family is on, and children missing from EFC", () => {
  const today = new Date("2027-01-02T02:00:00Z"), cf = { [JF.combo]: "K", [JF.weekly]: "59", [JF.dueToday]: "264", [JF.params]: "w=59&u=264&f=205&x=0" }, id = (c: Record<string, string>, pk: Record<string, string>) => { const t = termsOf(c, pk, today, "Marrickville"); return t.ok ? t.body.packageId : t.why; };
  assertEquals([id(cf, { K: "mix", "1W": "wd" }), id(cf, { K: "mix" }), id(cf, { K: "mix", "1W": "" })], ["wd", "mix", "mix"]);
  const card = { ...cf, [JF.params]: cf[JF.params] + "&pm=c" }; assertEquals([id(card, { K: "mix", "1W": "wc" }), id(card, { K: "mix" })], ["wc", "no weekly card package in EFC"]);
  const l = planLabel("Sam Lee \u2014 Kickstarter, Ava Lee \u2014 Kickstarter Special Rate, Jo Lee \u2014 1 Per Week"); assertEquals(l, "2 x Kickstarter + 1 x Once a week"); assertEquals(perWeek("AMA Fortnightly (DDR): " + l, 256).base, 5);
  assertEquals(perWeek("AMA Weekly (DDR): 1 x Gold", 69).base, 3); assertEquals(perWeek("AMA WEEKLY (Credit): 1 x Unlimited", 79).unl, true); assertEquals(planLabel("nonsense"), "");
  const S = (d: string) => [{ i: "1", d, f: "week", a: 59 }]; assertEquals(spot(S("AMA Weekly (DDR)"), S("AMA Weekly (DDR): 1 x Kickstarter")), null, "learning the name isn't an upgrade"); assertEquals(spot(S("AMA Weekly (DDR): 1 x Kickstarter"), [{ ...S("AMA Weekly (DDR): 1 x Gold")[0], a: 69 }])?.type, "Upgrade");
  const k = missingKids(["Sam Lee", "Ava lee", "Jo"], ["2014-01-01", "2012-01-01", "2016-01-01"], [{ firstName: "sam", lastName: "Lee" }, { firstName: "Ava", lastName: "Lee" }], "Lee"); assertEquals(k, [{ first: "Jo", last: "Lee", dob: "2016-01-01" }]);
});
