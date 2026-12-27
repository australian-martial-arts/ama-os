// 27 Dec 2026 (Tate: "do the 13 hub timers"): the hub timers done by AMA OS (migration 0207), next to the hub's own code. LOCAL test
// database, made-up people, no network: every outside call is caught here.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
Deno.env.set("AMA_OS_DB_URL", url); Deno.env.set("STRIPE_SECRET_KEY", "sk_test_made_up");
const db = testDb(), o = { sanitizeResources: false, sanitizeOps: false };
const A = "../../functions/_shared/", P = await import(A + "promotick.ts") as typeof import("../../functions/_shared/promotick.ts"), ST = await import(A + "stafftimers.ts") as typeof import("../../functions/_shared/stafftimers.ts"),
  M = await import(A + "mailin.ts") as typeof import("../../functions/_shared/mailin.ts"), B = await import(A + "efcbill.ts") as typeof import("../../functions/_shared/efcbill.ts"), G = await import(A + "ldgask.ts") as typeof import("../../functions/_shared/ldgask.ts"),
  U = await import(A + "efcuse.ts") as typeof import("../../functions/_shared/efcuse.ts"), S = await import(A + "shoptick.ts") as typeof import("../../functions/_shared/shoptick.ts"), T = await import(A + "tkphotos.ts") as typeof import("../../functions/_shared/tkphotos.ts"),
  Send = await import(A + "send.ts") as typeof import("../../functions/_shared/send.ts");
// deno-lint-ignore no-explicit-any
type Any = any;
const CODE = Deno.readTextFileSync(new URL("../../../apps-script/Code.gs", import.meta.url));
/** Named functions of the hub, run as they are. */
function hub(names: string[], more = ""): Any {
  const src = names.map((n) => { const a = CODE.indexOf("\nfunction " + n + "("); assert(a > 0, n); const nl = CODE.indexOf("\n", a + 1), line = CODE.slice(a, nl); return /\}\s*(\/\/.*)?$/.test(line) && (line.match(/\{/g) ?? []).length === (line.replace(/\/\/ .*$/, "").match(/\}/g) ?? []).length ? line : CODE.slice(a, CODE.indexOf("\n}", a) + 2); }).join("\n");
  return new Function(more + src + "; return {" + names.join(",") + "};")();
}
const FLOWS = ["promostaff", "payreport", "updsummary", "closedreply", "mailin", "efcbill", "ldgask", "efcuse", "shoptick", "tkphotos"];

Deno.test("every flow: starts with the hub, has a timer, a switch, and the hub stands down", () => {
  const mig = Deno.readTextFileSync(new URL("../../migrations/0207_hub_timers.sql", import.meta.url)), site = Deno.readTextFileSync(new URL("../../../site/index.html", import.meta.url)), dash = Deno.readTextFileSync(new URL("../../functions/amaos-dash/index.ts", import.meta.url));
  for (const f of FLOWS) { const a = Send.HUB_FLOWS[f]; assert(a, f); assertStringIncludes(mig, "('" + a + "',"); assertStringIncludes(mig, "refresh_call('" + f + "')"); assertStringIncludes(site, "['" + f + "', '" + a + "'"); assert(CODE.includes("amaosOwns_('" + f + "')"), f + " hub stands down"); assert(new RegExp('\\["clock",[^\\]]*"' + f + '"').test(dash), f + " is checked with the hub first"); assert(new RegExp("flows: \\['clock',[^\\]]*'" + f + "'").test(CODE), f + " in owns"); }
  assert(!/owner'?\s*[:=]\s*'amaos'/.test(mig));
});
Deno.test("promotions: the hub's line, and who Mark hears about", () => {
  const h = hub(["promoArrLine_"]).promoArrLine_, a = { school: "Concord", t: 0, time: "4:30pm", who: "Ava Test", promo: "School readiness", prog: "Little Dragons", collect: "Paid online", near: true, startText: "Mon 4 Jan", here: false, items: [{ item: "Uniform", due: true, given: "" }, { item: "Report card", due: true, given: "" }, { item: "Bag", due: false, given: "" }, { item: "Belt", due: true, given: "yes" }] };
  assertEquals(P.arrLine(a), h(a)); assertEquals(P.arrLine({ ...a, near: false, prog: "", items: [] }), h({ ...a, near: false, prog: "", items: [] }));
  assert(P.TEXT.dayBefore("Concord", "2027-01-04", [a]).startsWith("Hi [first], tomorrow (")); assertStringIncludes(P.TEXT.notGiven("Concord", [a]), "Ava Test (uniform + report card)");
  const L = [{ cid: "c1", name: "Ava", why: "finished, not joined" }, { cid: "c2", name: "Ben", why: "paid, not booked" }], fl = {};
  assertEquals(P.overdue(L, {}, fl, "2027-01-04"), []); assertEquals(P.overdue(L, {}, fl, "2027-01-05"), []); assertEquals(P.overdue(L, { c2: { d: "2027-01-05" } }, fl, "2027-01-06").map((x) => x.name), ["Ava"]); assertEquals(P.overdue(L, { c2: { d: "2027-01-05" } }, fl, "2027-01-07"), []);
  assert(P.closedCase({ outcome: "Not interested" }) && P.closedCase({ outcome: "Wrong number" }) && !P.closedCase({ outcome: "No answer" }) && !P.closedCase(undefined));
});
Deno.test("pay report: Mondays from 9, hourly while a draft, never a week the hub had", () => {
  const syd = (x: string) => Date.parse(x + "+11:00"), old = syd("2026-12-30T12:00");
  assertEquals(ST.payDue(null, syd("2027-01-04T08:59"), old), null); assertEquals(ST.payDue(null, syd("2027-01-04T09:01"), old), { mon: "2026-12-28", st: "", t: 0 });
  assertEquals(ST.payDue(null, syd("2027-01-04T10:01"), syd("2027-01-04T09:30")), null); assertEquals(ST.payDue(null, syd("2027-01-05T10:00"), old), null);
  const d = { mon: "2026-12-28", st: "draft" as const, t: syd("2027-01-04T09:01") }; assertEquals(ST.payDue(d, syd("2027-01-04T09:40"), old), null); assertEquals(ST.payDue(d, syd("2027-01-04T10:10"), old), d); assertEquals(ST.payDue(d, syd("2027-01-04T20:10"), old), null);
  assertEquals(ST.payDue(d, syd("2027-01-11T10:00"), old)?.mon, "2027-01-04"); assertEquals(ST.payDue({ ...d, st: "final" }, syd("2027-01-06T10:00"), old), null); assertEquals(ST.payDue({ ...d }, syd("2027-01-12T10:00"), old), null);
  assertEquals(ST.paySubject({ mon: "2026-12-28", sun: "2027-01-03", draft: true, fix: 3 }), "Payroll Mon 28 Dec to Sun 3 Jan - DRAFT (3 to fix)"); assertStringIncludes(ST.paySms({ mon: "2026-12-28", sun: "2027-01-03", draft: true, fix: 1 }), "1 item need fixing");
});
Deno.test("Staff updates summary and closed-day replies", () => {
  const h = hub(["updNudgeText_"], "var UPD = { link: 'https://train.australianmartialarts.com.au/admin#updates' };").updNudgeText_, L = [{ school: "Concord", type: "Late", person: "Ava Test" }, { school: "Concord", type: "Late", person: "Ava Test" }, { school: "Concord", type: "Needs cover", person: "Ben T" }, { school: "", type: "Update", person: "" }];
  assertEquals(ST.updText(L), h(L));
  const c = (x: Any) => ({ id: "1", contactId: "c", phone: "+61400000001", lastMessageDirection: "inbound", lastMessageType: "TYPE_SMS", lastMessageDate: Date.parse("2026-12-31T09:00:00+11:00"), ...x });
  assertEquals(ST.waiting([c({}), c({ lastMessageDirection: "outbound" }), c({ lastMessageType: "TYPE_EMAIL" }), c({ phone: "" }), c({ lastMessageDate: Date.parse("2026-12-30T23:59:00+11:00") })], "2026-12-31").length, 1);
  assert(CODE.replace(/\\'/g, "'").includes(ST.CLOSED_REPLY), "the hub's words"); assertEquals(/XMAS_CLOSED = \[([^\]]+)\]/.exec(CODE)![1].replace(/['\s]/g, "").split(","), ST.CLOSED_DAYS);
});
Deno.test("emails into GHL: people go in, robots and bulk mail don't", () => {
  const m = (from: string, more: [string, string][] = []) => ({ payload: { headers: [["From", from], ...more].map(([name, value]) => ({ name, value })) } });
  assertEquals(M.leftOut(m('"Ava Test" <Ava@example.com>')), ""); assertEquals(M.parseFrom('"Ava Test" <Ava@example.com>'), { name: "Ava Test", email: "ava@example.com" });
  assertEquals(M.leftOut(m("no-reply@example.com")), "automatic sender"); assertEquals(M.leftOut(m("busra@australianmartialarts.com.au")), "automatic sender"); assertEquals(M.leftOut(m("a@example.com", [["Precedence", "bulk"]])), "bulk or automatic"); assertEquals(M.leftOut(m("a@example.com", [["List-Unsubscribe", "<https://x.test>"]])), "bulk or automatic"); assertEquals(M.leftOut(m("nobody")), "no address");
});
Deno.test("EFC billing: what each family's records mean", () => {
  const now = Date.parse("2027-01-10T01:00:00Z"), today = "2027-01-10", sub = (x: Any = {}) => ({ id: "s1", description: "Gold", firstPaymentAmount: 50, followingPaymentAmount: 53.5, frequency: "week", createdOn: "2027-01-05", ...x }), mem = (x: Any = {}) => ({ id: "m1", firstName: "Ava", createdOn: "2027-01-05", _subs: [sub()], _inv: [], _enr: { status: "enrolled", programmes: [{}] }, ...x }), inv = (x: Any) => ({ subscriptionId: "s1", dateDue: "2027-01-06", ...x });
  const lv = (m: Any[], want = 1) => B.judge(m, want, today, now);
  assertEquals(lv([]).level, "problem"); assertEquals(lv([mem({ _subs: [] })]).level, "problem"); assertEquals(lv([mem({ _subs: [sub({ createdOn: "2026-09-01" })] })]).level, "problem"); // an old membership isn't the new one
  assertEquals(lv([mem({ _inv: [inv({ amountPaid: 50 })] })]), { level: "ok", text: "EFC billing working: first payment paid (Gold: $50 then $53.50/week)." }); assertEquals(lv([mem({ _inv: [inv({ amountPaid: 50, subscriptionId: "old" })] })]).level, "wait");
  assertEquals(lv([mem({ _inv: [inv({})] })]).level, "problem"); assertEquals(lv([mem({ _inv: [inv({ dateDue: "2027-01-12" })] })]).level, "wait");
  const two = lv([mem({ _inv: [inv({ amountPaid: 50 })] })], 2); assertEquals(two.level, "problem"); assertStringIncludes(two.text, "only 1 of 2 students enrolled in EFC (Ava)"); assertEquals(lv([mem({ _inv: [inv({ amountPaid: 50 })], _enr: { status: "enrolled", programmes: [] } })]).level, "problem");
  assertEquals([B.howMany("Ava, Ben and Cal"), B.howMany("2"), B.howMany(""), B.schoolOf("AMA West"), B.schoolOf("AMA Marrickville")], [3, 2, 0, "Auburn", "Marrickville"]);
  const p = { level: "problem" as const, text: "x" }, a = B.carry(undefined, "Ava", p, 1000), b = B.carry({ ...a, texted: 5 }, "Ava", p, 9000); assertEquals([a.since, b.since, b.texted], [1000, 1000, 5]); assertEquals(B.carry(b, "Ava", { level: "wait", text: "" }, 9999).texted, 0);
});
Deno.test("Little Dragons: the hub's text, and which question an answer is for", () => {
  const day = /LDG\.dayShort = '([^']+)'/.exec(CODE)![1], h = hub(["ldgAskText_"], "var LDG = { dayShort: " + JSON.stringify(day) + " };").ldgAskText_, a = (x: Any = {}) => ({ n: 1001, school: "Concord", mid: "m1", name: "Ava", cur: "Blue", belt: "Yellow", inst: "Georgia T", mob: "", mk: "1", usual: "Mon 4pm", by: "Sarah", at: 1, status: "asked", numbered: false, ...x });
  assertEquals(G.askText(a()), h(a())); assertEquals(G.askText(a({ numbered: true, usual: "" })), h(a({ numbered: true, usual: "" })));
  let L = [a()]; assertEquals(G.read(L, "Yes!", 5)?.status, "yes"); L = [a()]; assertEquals(G.read(L, "Not yet sorry", 5)?.status, "no"); L = [a()]; assertEquals(G.read(L, "who is this", 5)?.status, "reply");
  L = [a(), a({ n: 1002, numbered: true })]; assertEquals(G.read(L, "no 1002", 5)?.n, 1002); assertEquals(G.read(L, "yes", 6)?.n, 1001); L = [a({ n: 1002, numbered: true }), a({ n: 1003, numbered: true })]; assertEquals(G.read(L, "yes", 7), null); assertEquals(L.map((x) => [x.status, x.reply]), [["asked", "yes"], ["asked", "yes"]]);
});
Deno.test("upgrades, downgrades and revenue: the same answers as the hub's code", () => {
  const h = hub(["efcUsePerWeek_", "movesKey_", "movesWk_", "movesLabel_", "movesDesc_", "movesPlans_", "revAddD_", "revSubs_", "revKids_", "revEv_", "revHistory_"]);
  const D = ["Kickstarter", "Gold", "Gold + BBC", "Unlimited", "Once per week", "2 x Kickstarter", "BJJ", "Membership fee", "Online Sign Up"], F = ["week", "twoWeeks", "month", "fourWeeks"]; let n = 7; const rnd = (k: number) => { n = (n * 1103515245 + 12345) % 2147483648; return Math.floor(n / 65536) % k; };
  const day = (k: number) => new Date(Date.parse("2025-11-15T12:00:00Z") + k * 864e5).toISOString().slice(0, 10); let some = 0;
  for (let i = 0; i < 1500; i++) {
    const raw = Array.from({ length: 1 + rnd(5) }, (_, j) => { const a = rnd(380), end = rnd(3) ? day(a + rnd(200)) : ""; return { id: "s" + j, description: D[rnd(D.length)] + (rnd(5) ? "" : "  "), frequency: F[rnd(F.length)], followingPaymentAmount: [35, 53, 59, 70, 106][rnd(5)], startDate: day(a), endDate: end || undefined, cancelled: !end && !rnd(4), cancelledOn: rnd(2) ? day(a + rnd(100)) : undefined }; });
    const mine = [...U.histSubs(raw.slice(0, 2), "m1"), ...U.histSubs(raw.slice(2), "m2")], his = [...h.revSubs_(raw.slice(0, 2), "m1"), ...h.revSubs_(raw.slice(2), "m2")], e = U.history(mine, "2026-01-01", "2026-12-27"); assertEquals(e, JSON.parse(JSON.stringify(h.revHistory_(his, "2026-01-01", "2026-12-27")))); some += e.length;
    const x = U.activeSubs(raw.slice(0, 2), "2026-01-01"), y = U.activeSubs(raw.slice(2), "2026-01-01"); assertEquals([U.subsKey(x) === U.subsKey(y), U.weekly(x), U.label(x)], [h.movesKey_(x) === h.movesKey_(y), h.movesWk_(x), h.movesLabel_(x)]);
    const none = !x.length || !y.length || h.movesKey_(x) === h.movesKey_(y) || h.movesDesc_(x) === h.movesDesc_(y) || h.movesPlans_(x) === h.movesPlans_(y); assertEquals(U.spot(x, y) === null, none);
  }
  assert(some > 1500); const s = (d: string, a: number) => ({ i: "", d, f: "week", a }); assertEquals(U.spot([s("Kickstarter", 53)], [s("Gold", 70)])?.type, "Upgrade"); assertEquals(U.spot([s("Gold", 70)], [s("Gold", 75)]), null);
  const t = Date.parse("2026-12-20"), f = (id: string, signed: boolean, d: number) => ({ id, m9: "400000001", signed, t: t + d * 864e5 }); assertEquals(U.agreement([f("a", false, -2), f("b", true, -40), f("c", true, -50)], "400000001", t), { form: "b", text: "Signed" }); assertEquals(U.agreement([f("c", true, -50)], "400000001", t).text, "No signed agreement");
});
Deno.test("Enrolled vs attending flags", () => {
  const f = (x: Any) => U.useRow({ school: "Concord", fam: "T", mobile: "", kids: ["Ava"], progs: ["Taekwondo"], noProg: [], subs: [{ i: "1", d: "Gold", f: "week", a: 70 }], a4: 12, a12: 36, ...x });
  assertEquals([f({}).flags, f({}).paid, f({}).wk], ["", "3", "70"]); assertEquals(f({ a4: 0 }).flags, "Paying, not training (4 wks)"); assertEquals(f({ a12: 12, a4: 4 }).flags, "Using less than paid"); assertEquals(f({ a4: 16 }).flags, "Using more than paid"); assertEquals(f({ subs: [] }).flags, "Training, no billing");
  assertEquals(f({ subs: [{ i: "1", d: "Gold", f: "week", a: 70 }, { i: "1", d: "Gold", f: "week", a: 70 }] }).paid, "3"); assertStringIncludes(f({ noProg: ["Ava"], progs: [] }).flags, "No programme: Ava"); assertEquals(f({ subs: [{ i: "1", d: "Unlimited", f: "week", a: 90 }], a12: 6, a4: 2 }).flags, "Unlimited, under 1.5 a week");
});
Deno.test("shop: Stripe's form, prices from the stock list, and the website's changes", () => {
  const h = hub(["shopForm_"]).shopForm_, x = { mode: "payment", line_items: { 0: { quantity: 2, price_data: { currency: "aud", product_data: { name: "Bag & belt" } } } }, skip: null }; assertEquals(S.form(x), h(x));
  const st = [{ SKU: "a", Item: "Shirt", Option: "'12", Price: 40, Active: "Yes" }, { SKU: "b", Item: "Old", Price: 5, Active: "No" }]; assertEquals(S.basket(st, [{ sku: "a", n: 2, price: 1 }, { sku: "b", n: 1 }, { sku: "zz", n: 1 }, { sku: "a", n: 99 }]), [{ sku: "a", item: "Shirt", opt: "12", n: 2, price: 40 }]);
  const row = (k: string, m: Any) => ({ SKU: k, Category: "Equipment", Item: k, Option: "", Price: 10, Active: "Yes", "Web ID": "", "Web price": "", ...m }), web = (id: string, item: string, price: number, opt = "") => ({ id, item, opt, price, cat: "Equipment" });
  const d = S.webDiff([row("pad", { "Web ID": "1", "Web price": 45, Price: 50 }), row("mitt", {}), row("gone", { "Web ID": "9" }), row("kept", { Marrickville: 2, "Marrickville counted": "2026-12-01" }), row("belt", { Category: "Belts" })], [web("1", "pad", 45), web("2", "Mitt", 12), web("3", "Uniform", 99, "000")]);
  assertEquals(d.sets, [{ sku: "mitt", f: { "Web ID": "2", "Web price": 12 } }]); assertEquals(d.hide, ["gone"]); assertEquals([d.adds[0].SKU, d.adds[0].Option, d.adds[0].Price], ["uniform-000", "'000", 130]);
  assertEquals(S.webDiff([row("pad", { "Web ID": "1", "Web price": 45, Price: 50 })], [web("1", "pad", 47)]).sets[0].f, { Price: 47, "Web price": 47 }); assertEquals(S.webDiff(["1", "2", "3"].map((i) => row("i" + i, { "Web ID": i })), [web("1", "i1", 10)]).hide, []); // most of the list missing: nothing hidden
});
Deno.test("grading photos: the line on the tab and the file name", () => {
  const p = { photo_id: "7", kind: "group", id: "000123", belt_to: "Yellow", grading_date: "2026-12-10", location: "Concord", photo_path: "x/y.PNG" };
  assertEquals(T.photoRow(p, { mobile: "0400 000 001", student: "=Ava" }, "F1", "now").slice(0, 7), ["tk:7", "'400000001", "'000123", "'=Ava", "Group photo: Yellow · Concord", "2026-12-10", "F1"]); assertEquals(T.fileName(p, "Ava O'Test"), "Ava OTest group Yellow 2026-12-10.png");
});
Deno.test({ name: "a paid sale is finished once, by one owner", ...o, fn: async () => {
  await hubSchema(db); await db.unsafe("create table if not exists ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text not null default 'hub', moved_at timestamptz); create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); create table if not exists ama_os.flow_sends (key text primary key, flow text, record_id text, kind text, channel text, to_who text, subject text, body text, status text, result text, tries int default 1, at timestamptz default now()); create table if not exists ama_os.connections (name text primary key, value text, set_by text, set_at timestamptz)");
  const add = (t: string, k: string, d: Any) => db`insert into ama_os.mirror (source, key, data) values (${t}, ${k}, ${db.json(d)})`; await add("Stock", "a", { SKU: "a", Item: "Shirt", Option: "", Price: 40, Marrickville: 5, Active: "Yes" });
  await add("Shop sales", "S1", { "Sale ID": "S1", Created: new Date().toISOString(), Staff: "Ava", Location: "Marrickville", Family: "Test", Mobile: "", Items: "Shirt x2", Lines: JSON.stringify([{ sku: "a", item: "Shirt", opt: "", n: 2, price: 40 }]), Total: 80, GST: 7.27, Status: "Pending", "Session ID": "cs_1" });
  const real = globalThis.fetch, calls: string[] = []; globalThis.fetch = ((u: string, i?: RequestInit) => { calls.push((i?.method ?? "GET") + " " + u); return Promise.resolve(new Response(JSON.stringify({ payment_status: "paid", payment_intent: "pi_1", status: "complete" }), { status: 200 })); }) as typeof fetch;
  try {
    const who = { name: "Ava T", role: "head" }; assertEquals(await S.shop("shopstatus", who, { id: "S1" }), null); assertEquals(await S.shopTick(), { off: true }); assertEquals(calls, []); // the hub's: AMA OS doesn't even ask Stripe
    await db`insert into ama_os.automations (key, name, what, hub_trigger, owner) values ('shop_checks', 'x', 'x', 'x', 'amaos') on conflict (key) do update set owner = 'amaos'`; await db`insert into ama_os.settings (key, value) values ('sending', 'on') on conflict (key) do update set value = 'on'`;
    const r = await Promise.all([1, 2, 3].map(() => S.shop("shopstatus", who, { id: "S1" }))); assertEquals(r.map((x) => x?.status), ["Paid", "Paid", "Paid"]);
    const q = await db`select tab, op, fields from ama_os.hub_outbox order by id`, st = q.filter((x: Any) => x.tab === "Stock"); assertEquals(st.map((x: Any) => x.fields), [{ Marrickville: 3 }]); assertEquals(q.filter((x: Any) => x.tab === "Stock log").length, 1); assertEquals(q.filter((x: Any) => x.tab === "Shop sales" && x.fields.Status === "Paid").length, 1);
    assertEquals((await S.shop("shopcancel", who, { id: "S1" }))?.status, "Paid"); assertEquals((await S.shop("shopcheckout", { name: "I", role: "Instructor" }, {}))?.ok, false); assert(calls.every((c) => c.startsWith("GET https://api.stripe.com/")));
  } finally { globalThis.fetch = real; }
} });
Deno.test({ name: "EFC memberships: families, moves, revenue and usage from the database", ...o, fn: async () => {
  await hubSchema(db, ["0200_tab_owner", "0202_feeds", "0207_hub_timers"]); await db.unsafe("create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); create table if not exists ama_os.connections (name text primary key, value text, set_by text, set_at timestamptz)");
  assertEquals((await db`select count(*)::int n, count(*) filter (where owner = 'hub')::int hub from ama_os.automations where key in ('promo_staff','pay_report','updates_summary','closed_reply','mail_in','efc_billing','ldg_asks','efc_use','shop_checks','toolkit_photos')`)[0], { n: 10, hub: 10 });
  const schools = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"], put = (k: string, d: Any) => db`insert into ama_os.cache (key, data) values (${k}, ${db.json(d)}) on conflict (key) do update set data = excluded.data, at = now()`;
  for (const [k, sc] of schools.entries()) { await put("efc_school_" + sc, { at: new Date().toISOString(), rows: Array.from({ length: 21 }, (_, i) => ({ "Member ID": sc + i, School: sc, Student: "Kid " + i, Parent: "Parent " + i, Mobile: "0400" + (k + 1) + "000" + String(i < 2 ? 10 : i + 10) })) }); await put("efc_loc_" + sc, { id: "L" }); await put("efc_prog:" + sc, { [sc + "0"]: ["Taekwondo"] }); await db`insert into ama_os.connections (name, value) values (${"EFC_KEY_" + sc.toUpperCase()}, 'made-up')`; }
  await db`insert into ama_os.efc_class_scans (school, ymd, present) select s, (now() at time zone 'Australia/Sydney')::date - g, 0 from unnest(${schools}::text[]) s, generate_series(0, 85) g`;
  await db`insert into ama_os.automations (key, name, what, hub_trigger, owner) values ('efc_use', 'x', 'x', 'x', 'amaos') on conflict (key) do update set owner = 'amaos'`; await db`insert into ama_os.settings (key, value) values ('sending', 'on')`;
  const sub = (d: string, a: number) => ({ id: d, description: d, frequency: "week", followingPaymentAmount: a, startDate: "2026-01-10" }), real = globalThis.fetch; let ans: Any = [sub("Kickstarter", 53)], down = false;
  globalThis.fetch = ((u: string) => Promise.resolve(down && u.includes("Concord1/") ? new Response("", { status: 500 }) : new Response(JSON.stringify(u.includes("/members/query") ? { records: [{ id: "gone1", firstName: "Old", lastName: "Kid", expiredOn: "2026-05-01", telephoneMobile: "0400000099" }, { id: "gone0", expiredOn: "2024-01-01" }] } : u.includes("Concord1/") ? [] : ans), { status: 200 }))) as typeof fetch;
  try {
    for (const p of ["Concord0", "Concord1"]) await U.keepSubs(p, "Concord", p === "Concord1" ? [] : ans); await U.queueFamily("0400 200 010"); let r = await U.useTick();
    assertEquals(r.moves, ["checked"]); assertStringIncludes(String(r.use), "built: 100 families"); assertEquals((r as Any).people, 105); assertEquals((await db`select count(*)::int n from ama_os.efc_people where left_on is not null`)[0].n, 1); assertEquals((await db`select count(*)::int n from ama_os.hub_outbox`)[0].n, 0); // nothing changed: no move
    assertEquals((await U.usage())?.length, 5); assert(((await U.useScreen()) as Any).list.length > 0); assert(Number((r as Any).revenue.pending) > 90);
    ans = [sub("Gold", 70)]; down = true; await U.queueFamily("0400200010"); assertStringIncludes(await U.checkFamily("0400200010").then(() => "", (e) => e.message), "EFC did not answer"); // half an answer is never a downgrade
    assertEquals((await db`select count(*)::int n from ama_os.hub_outbox`)[0].n, 0); down = false; assertEquals(await U.checkFamily("0400200010"), 2); assertEquals(await U.checkFamily("0400200010"), 2);
    const q = await db`select fields from ama_os.hub_outbox where tab = 'Membership moves'`; assertEquals(q.length, 1); assertEquals([q[0].fields.Type, q[0].fields["Member ID"], q[0].fields.Student, q[0].fields.From, q[0].fields.To, q[0].fields.Agreement], ["Upgrade", "Concord0+Concord1", "Kid 0 & Kid 1", "Kickstarter ($53/wk)", "Gold ($70/wk)", "No signed agreement"]);
  } finally { globalThis.fetch = real; }
} });
