// 30 Dec 2026: make-up classes: the rule, who each one goes to, and EFC's credits kept in step (EFC is faked; nothing leaves the test)
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
for (const s of ["MARRICKVILLE", "CONCORD", "SYDENHAM", "WEST", "SYLVANIA"]) Deno.env.set("EFC_API_KEY_" + s, "test");
const { perWeek } = await import("../../functions/_shared/feeds.ts");
const M = await import("../../functions/_shared/makeup.ts"), { shift, ymd } = await import("../../functions/_shared/tick.ts");
const db = testDb(), o = { sanitizeOps: false, sanitizeResources: false };
const SUB = (d: string, s = "2026-01-05", e = "", i = d) => ({ i, d, f: "week", a: 53, s, e, m: "x" });
const W = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"], NOW = "2026-11-30";
const wk = (n: number[]) => new Map([...W, NOW].map((w, i) => [w, n[i] ?? 0]));
const run = (went: number[], more: Record<string, unknown> = {}) => M.creditsOf({ subs: [SUB("Kickstarter")], went: wk(went), kids: [{ id: "x", went: wk(went) }], holds: [], closed: new Set<string>(), weeks: W, now: NOW, keep: 12, ...more });

Deno.test("a missed class is a make-up class, an extra one uses it, oldest first", () => {
  const c = run([1, 0, 3, 2]); assertEquals([c.credits, c.next, c.nextN], [2, "2027-11-14", 2]); // 1 + 2 missed, the extra used the first
  assertEquals(c.weeks.map((w) => [w.w, w.add, w.used]), [[NOW, 0, 0], [W[3], 0, 0], [W[2], 0, 1], [W[1], 2, 0], [W[0], 1, 0]]);
  assertEquals(run([1, 2, 2, 2, 3]).credits, 0); // used this week already
  assertEquals(run([5, 2, 2, 1]).credits, 1); // extra classes beforehand aren't saved up
  assertEquals(run([1, 2, 2, 2]).credits, 1);
  const L = [...W, NOW, ...Array.from({ length: 52 }, (_, i) => shift(NOW, 7 * (i + 1)))], all = new Map(L.map((w, i) => [w, i ? 2 : 1])), at = (now: string) => run([], { went: all, kids: [{ id: "x", went: all }], weeks: L.filter((w) => w < now), now });
  assertEquals([M.lastDay("2026-11-02", 12), M.lastDay("2028-02-28", 12), M.lastDay("2026-08-31", 6)], ["2027-11-07", "2029-03-04", "2027-02-28"]);
  assertEquals([at("2027-11-01").credits, at("2027-11-08").credits], [1, 0]); assertEquals(at("2027-11-08").gone, { x: [{ w: "2026-11-02", exp: "2027-11-07", n: 1 }] }); // run out after 12 months
  assertEquals([M.expiredText("2026-11-02", 1), M.expiredText("2026-11-02", 2)], ["Makeup credit from 02/11/2026 expired", "2 makeup credits from 02/11/2026 expired"]);
});
Deno.test("weeks that earn nothing: hold, closed, unlimited, not recognised, membership changed", () => {
  assertEquals(run([0, 2, 2, 2], { holds: [{ s: "2026-11-04", e: "2026-11-05" }] }).credits, 0); assertEquals(run([0, 2, 2, 2], { closed: new Set([W[0]]) }).credits, 0);
  assertEquals(run([0, 0, 0, 0], { holds: [{ s: "2026-11-10", e: "" }] }).credits, 2);
  assertEquals(run([], { subs: [SUB("Unlimited")] }).state, "unlimited"); assertEquals(run([], { subs: [SUB("Zzz")] }).state, "unknown"); assertEquals(run([], { subs: [] }).state, "none");
  const up = [SUB("Kickstarter", "2026-01-05", "2026-11-11"), SUB("Gold", "2026-11-12")], c = run([1, 3, 3, 3], { subs: up }); assertEquals([c.credits, c.weeks[3].why], [1, "Membership changed that week"]); // its 3 classes don't use one up
});
Deno.test("package names: OPW is one class a week, Kickstarter two, however it's spelt", () => {
  const n = (d: string, a = 58) => { const p = M.classes(d, a); return p.unknown ? -1 : p.base + p.up; };
  for (const [d, k] of [["OPW", 1], ["opw", 1], ["1x OPW", 1], ["2x OPW (29)", 2], ["2 X OPW", 2], ["3x OPW", 3], ["OPW X1 (Sophia", 1], ["OPW X2 (Sophia + Leo", 2], ["OPW + Bbc", 2], ["2x Opw 2x BBC Jai+ Kiran Old Rates", 4], ["1x Kickstarter + BBC + Mady OPW", 4], ["BJJ OPW", 1], ["BJJ OPW + Gold Michael", 4], ["Once P/w", 1], ["David 1 per week", 1], ["2x 1 Per Week", 2],
    ["Kicckstarter", 2], ["Kick Startr", 2], ["Kickstart", 2], ["2x Kickstarer", 4], ["Kickstater", 2], ["Kicktarter + Bbc", 3], ["Kicksarter + BBC", 3], ["2XKS + 2XBBC", 6], ["Kickstarter", 2], ["2 x Kickstarters", 4], ["Kick starter (Maeve)", 2], ["KS", 2], ["2XKS + 2XBCC", 6], ["2x OPW + BSC (madeline + Sebatian)", 3], ["KC X2", 4], ["1x Once Pw", 1], ["1x Once Pw Judy", 1], ["2p/w Kungfu", 2], ["4/wk Program", 4], ["Once P + BB CLUBer Week", 2], ["Kickstarter + BBC + 1x Masters Club", 4], ["Mini Dragons", -1], ["Kickboxing", -1], ["Md Package", -1]] as [string, number][]) assertEquals([d, n(d)], [d, k]);
  for (const d of ["Kickstarter + BBC", "Gold + BBC", "Once per week", "3x KS (family)", "8 classes per month", "Prestige", "Online Sign Up"]) assertEquals(perWeek(M.plain(d), 53), perWeek(d, 53)); // names already known read the same
});
Deno.test("classes a week come from EFC's enrolments, each student on their own", () => {
  const go = (d: string, n: number | null, more = {}) => { const c = run([1, 2, 1, 2], { subs: [SUB(d)], kids: [{ id: "x", n, went: wk([1, 2, 1, 2]) }], ...more }); return [c.state, c.credits, c.from]; };
  assertEquals([go("Mini Dragons", null), go("Mini Dragons", 2), go("Kickstarter + BBC", 2), go("Kickstarter", null), go("Kickstarter", 0)], [["unknown", 0, "name"], ["ok", 2, "efc"], ["ok", 2, "efc"], ["ok", 2, "name"], ["ok", 0, "efc"]]);
  assertEquals(go("Unlimited", 2)[0], "unlimited");
  assertEquals(go("Gold", 3, { subs: [SUB("Kickstarter", "2026-01-05", shift(W[2], -1), "a"), SUB("Gold", W[2], "", "b")] }), ["ok", 4, "efc"]); // 2 a week (1 missed) on the old package, then 3 a week (2 and 1)
  const two = M.creditsOf({ subs: [SUB("2x Kickstarter")], went: wk([4, 4, 5, 4]), kids: [{ id: "a", n: 2, went: wk([3, 2, 2, 2]) }, { id: "b", n: 2, went: wk([1, 2, 3, 2]) }], holds: [], closed: new Set<string>(), weeks: W, now: NOW, keep: 12 });
  assertEquals([two.credits, two.usedBy], [0, { b: { [W[2]]: 1 } }]); // a's extra class doesn't cover the one b missed; b's own extra later does
});
Deno.test("a student's own hold leaves out just them, and a cancel stops the count until they're back", () => {
  const kids = (offA: Any[], n: number | null = 2) => ({ subs: [SUB("2x Kickstarter")], went: wk([0, 0, 0, 0]), kids: [{ id: "a", n, went: wk([0, 0, 0, 0]), off: offA }, { id: "b", n, went: wk([0, 0, 0, 0]) }] });
  const hold = [{ s: shift(W[1], 2), e: W[2] }]; assertEquals(run([], kids(hold)).by, { a: 4, b: 8 }); assertEquals(run([], kids(hold, null)).credits, 8); // by name the whole family is left out
  assertEquals(run([], kids([{ s: W[1], e: "" }])).by, { a: 2, b: 8 });
  const far = "2026-12-28"; assertEquals(M.stopGap("2026-03-02", ["2026-02-23"], far), { s: "2026-03-09", e: "" }); // gone
  assertEquals(M.stopGap("2026-03-02", ["2026-03-09", "2026-03-23"], far), { s: "2026-03-30", e: "" }); // came in the notice weeks, then gone
  assertEquals(M.stopGap("2026-03-02", ["2026-06-01", "2026-06-08"], far), { s: "2026-03-09", e: "2026-05-31" }); // back in June
  const g = M.stopGap("2026-03-02", ["2026-03-09", "2026-09-07"], far); assert(g.e < g.s); // never stopped coming: no gap
});
Deno.test("the family page says who is on the skip list, and until when", () => {
  const hold = (st: string, e: string) => ({ kind: "hold", s: st, e, back: [] }), stop = (back: string[]) => ({ kind: "stop", s: "2026-08-10", e: "", back }), of = (L: Any[], hub: Any[] = []) => M.skipOf(L, hub, "2026-12-30", "2027-01-04");
  assertEquals(of([hold("2026-09-25", "2027-01-12")]), { why: "hold", until: "2027-01-12", count: "2027-01-18" }); assertEquals(of([hold("2027-01-04", "2027-02-01"), hold("2026-08-31", "2027-01-04")]), { why: "hold", until: "2027-02-01", count: "2027-02-01" }); // extended; due back on a Monday
  assertEquals(of([hold("2026-06-03", "2026-07-15")]), null); assertEquals(of([], [{ s: "2026-12-01", e: "" }]), { why: "hold", until: "", count: "" }); assertEquals(of([hold("2026-12-01", "2027-01-01")]), { why: "hold", until: "2027-01-01", count: "2027-01-04" });
  assertEquals(of([stop([])])?.why, "stop"); assertEquals(of([stop(["2026-12-07", "2026-12-14"])]), null); assertEquals(of([]), null);
});
Deno.test("one membership on two children counts once; two memberships add up", () => {
  assertEquals(run([1, 2, 2, 2], { subs: [SUB("Kickstarter"), SUB("Kickstarter")] }).credits, 1); assertEquals(run([1, 4, 4, 4], { subs: [SUB("Kickstarter"), SUB("Kickstarter", "2026-01-05", "", "b")] }).credits, 3);
});
Deno.test("each make-up class goes to the child who missed it, and comes off the child who used it", () => {
  const two = (a: number[], b: number[], subs: ReturnType<typeof SUB>[]) => M.creditsOf({ subs, went: wk(a.map((n, i) => n + b[i])), kids: [{ id: "a", went: wk(a) }, { id: "b", went: wk(b) }], holds: [], closed: new Set(), weeks: W, now: NOW, keep: 12 });
  const own = [{ ...SUB("Kickstarter"), m: "a" }, { ...SUB("Gold"), m: "b" }]; // 2 and 3 a week
  assertEquals(two([2, 2, 2, 2, 0], [1, 3, 3, 3, 0], own).by, { b: 2 }); assertEquals(two([1, 2, 2, 2, 0], [1, 3, 3, 4, 0], own).by, { a: 1, b: 1 });
  const one = [{ ...SUB("2 x Kickstarter"), m: "a" }], c = two([2, 2, 3, 2, 0], [0, 2, 2, 3, 0], one); assertEquals([c.credits, c.usedBy], [0, { b: { [W[2]]: 1, [W[3]]: 1 } }]); // one membership for both: shared
});
Deno.test("EFC's balance: added, taken off, and never taken twice", () => {
  const T = "2026-12-02", X = "2026-12-20", open = (n: number) => n ? [{ w: "w", exp: X, n }] : [], go = (k: Any, bal: number, want: number, used: Any = {}) => M.settle(k, bal, open(want), used, T), K = { ours: 0, bal: 5, pend: [], seen: {} };
  const a = go(K, 5, 3); assertEquals([a.delta, a.ours, a.bal], [3, 3, 8]); // 5 bought + 3 make-up
  assertEquals(go(a, 8, 3).delta, 0); const u = go(a, 8, 2, { w: 1 }); assertEquals([u.delta, u.bal], [-1, 7]); // EFC took nothing: AMA OS takes it off
  const b = go(a, 7, 3); assertEquals([b.delta, b.ours, b.pend], [0, 2, [{ exp: X, n: 1 }]]); // EFC took one for a booking: it isn't put back
  const c = go(b, 7, 2, { w: 1 }); assertEquals([c.delta, c.ours, c.pend], [0, 2, []]); // the class was attended: not taken again
  const d = go(b, 8, 3); assertEquals([d.delta, d.ours, d.pend], [0, 3, []]); // the booking was cancelled
  const e = go(a, 10, 3); assertEquals([e.delta, e.ours], [0, 3]); assertEquals(go(e, 10, 0).delta, -3); // 2 more bought stay when ours run out
  const f = go(a, 2, 3); assertEquals([f.delta, f.ours], [0, 0]); assertEquals(M.settle(b, 7, open(2), {}, "2026-12-21").delta, 0); // more taken than ours; and one spent in EFC runs out with the week it came from
});
type Any = any; // deno-lint-ignore-line no-explicit-any
Deno.test({ name: "from the database: each child's number, and EFC's credits added, used, retried and taken out", ...o, fn: async () => {
  await hubSchema(db, ["0200_tab_owner", "0202_feeds", "0207_hub_timers"]);
  await db.unsafe("create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); create table if not exists ama_os.audit (id bigserial, actor text, action text, detail jsonb); create table if not exists ama_os.connections (name text primary key, value text, set_by text, set_at timestamptz)");
  for (const f of ["0219_makeup", "0220_makeup_year", "0221_makeup_enrol", "0225_makeup_sheet"]) await db.unsafe(Deno.readTextFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, "").replace(/do \$\$[\s\S]*?end \$\$;/, ""));
  const schools = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"], now = M.monday(ymd()), back = (n: number) => shift(now, -7 * n);
  await db`insert into ama_os.efc_class_scans (school, ymd, present) select s, ${now}::date - g, 5 from unnest(${schools}::text[]) s, generate_series(1, 28) g`;
  for (const s of schools) { await db`insert into ama_os.cache (key, data) values (${"efc_loc_" + s}, ${db.json({ id: "L" })}) on conflict (key) do update set data = excluded.data, at = now()`; await db`insert into ama_os.connections (name, value) values (${"EFC_KEY_" + s.toUpperCase()}, 'test') on conflict (name) do nothing`; }
  const hist = (d: string) => [{ i: d, d, f: "week", a: 53, s: "2026-01-05", e: "", m: "k1" }];
  for (const [id, m, h] of [["k1", "400000001", hist("2 x Kickstarter")], ["k2", "400000001", []], ["k3", "400000002", hist("Kickstarter")]] as const) { await db`insert into ama_os.efc_people (member_id, school, student, m9) values (${id}, 'Marrickville', ${"Kid " + id}, ${m})`; await db`insert into ama_os.efc_subs (member_id, school, hist) values (${id}, 'Marrickville', ${db.json(h as never)})`; }
  const went = (id: string, w: string, n: number, t = "") => db`insert into ama_os.efc_classes (school, ymd, session_id, member_id) select 'Marrickville', ${w}::date, ${id + w + t} || g, ${id} from generate_series(1, ${n}::int) g`;
  for (const w of [1, 2, 3, 4]) { await went("k3", back(w), w === 3 ? 1 : 2); await went("k1", back(w), 2); await went("k2", back(w), w === 2 ? 0 : 2); }
  await db`update ama_os.settings set value = ${back(4)} where key = 'makeup_from'`;
  await db`insert into ama_os.makeup_sheet (kind, school, name, starts, ends, member_id) values ('hold', 'Marrickville', 'Someone Unmatched', ${back(2)}, null, null)`;
  const F1 = ["400000001"], num = async () => (await M.makeupFor(F1))?.kids.map((k) => [k.id, k.n, k.efc?.n ?? null]);
  assertEquals(await num(), [["k1", 0, null], ["k2", 2, null]]); assertEquals(await M.makeupFor(["400000009"]), null);
  await db`insert into ama_os.mirror (source, key, data) values ('Holds', 'H1', ${db.json({ "Request ID": "H1", Mobile: "0400 000 001", Status: "approved - signed", "Freeze starts": back(2), "Freeze ends": back(2) })})`; assertEquals((await M.makeupFor(F1))?.credits, 0); await db`delete from ama_os.mirror where key = 'H1'`;
  await db`insert into ama_os.makeup_sheet (kind, school, name, starts, ends, member_id) values ('hold', 'Marrickville', 'Kid k2', ${back(2)}, ${back(1)}, 'k2')`; assertEquals((await M.makeupFor(F1))?.credits, 0); await db`update ama_os.makeup_sheet set ends = ${shift(now, 60)} where member_id = 'k2'`; assertEquals((await M.makeupFor(F1))?.kids.map((k) => k.skip?.until ?? null), [null, shift(now, 60)]); await db`delete from ama_os.makeup_sheet where member_id = 'k2'`;
  // a cancel before the count starts: still gone, unless they came back before it
  await db`insert into ama_os.makeup_sheet (kind, school, name, starts, ends, member_id) values ('stop', 'Marrickville', 'Kid k3', ${back(20)}, null, 'k3')`; const k3 = async () => (await M.makeupFor(["400000002"]))?.credits;
  assertEquals(await k3(), 1); await db`update ama_os.settings set value = ${back(2)} where key = 'makeup_from'`; await db`delete from ama_os.efc_classes where member_id = 'k3' and ymd >= ${back(2)}`; await went("k3", back(8), 1, "b"); assertEquals(await k3(), 4);
  await db`delete from ama_os.efc_classes where member_id = 'k3'`; assertEquals(await k3(), 0); await db`delete from ama_os.makeup_sheet where member_id = 'k3'`; for (const w of [1, 2, 3, 4]) await went("k3", back(w), w === 3 ? 1 : 2);
  // starting on a day still to come: everyone at none, nothing can be added, and it isn't "still reading"
  const soon = shift(now, 14); assertEquals((await M.setMakeup({ from: shift(now, 200) }, "Tate")).ok, false); assertEquals((await M.setMakeup({ from: soon }, "Tate")).from, soon);
  const m0 = await M.makeupFor(F1) as Any; assertEquals([m0.credits, m0.kids.map((k: Any) => k.n), m0.weeks.some((w: Any) => w.add || w.used), m0.read, m0.from, m0.state], [0, [0, 0], false, null, soon, "ok"]); assertStringIncludes(String((await M.familyEfc(F1, true, "Tate")).error), "off");
  await M.setMakeup({ efc: "try" }, "Tate"); assertStringIncludes(String((await M.familyEfc(F1, true, "Tate")).error), "started counting"); await M.setMakeup({ efc: "off", from: back(4) }, "Tate");
  // a small EFC: balances, and one key runs once
  const real = globalThis.fetch, bal: Record<string, number> = { k1: 0, k2: 5, k3: 0 }, keys = new Set<string>(), posts: string[] = [], notes: string[] = []; let mode = "";
  globalThis.fetch = ((u: string, i?: RequestInit) => { const id = /members\/(k\d)/.exec(u)?.[1] ?? "", prog = (n: number) => ({ programmeId: "P", name: "Taekwondo", credits: n, sessionsPerWeek: 2 }), J = (x: unknown, c = 200) => Promise.resolve(new Response(JSON.stringify(x), { status: c }));
    if (u.endsWith("/notes")) { notes.push(id + ": " + JSON.parse(String(i!.body)).content); return J({ id: "n" }, 201); } if (i?.method !== "POST") return J({ programmes: [prog(bal[id])] }); const n = JSON.parse(String(i.body)).credits, key = new Headers(i.headers).get("Idempotency-Key")!; posts.push(id + ":" + n);
    if (mode === "refuse") return J({ code: "insufficientRole" }, 403); if (!keys.has(key)) { keys.add(key); bal[id] += n; } if (mode === "lost") return Promise.reject(new Error("timed out")); return J(prog(bal[id])); }) as typeof fetch;
  const tick = async () => { await db`update ama_os.cache set at = now() - interval '1 hour' where key = 'makeup_run'`; await db`update ama_os.makeup_efc set checked_at = checked_at - interval '13 hours'`; return await M.makeupTick(); };
  try {
    const rd = await M.readTick() as Any; assertEquals([rd.days, rd.left, rd.enrol, posts.length], [0, 0, 3, 0]); assertEquals(await M.readTick(), { ok: true, busy: true });
    const t0 = await M.makeupTick(); assertEquals([t0.tally, t0.off, posts.length], [true, true, 0]); assertEquals(await M.makeupTick(), { ok: true, off: true }); assertEquals((await M.setMakeup({ months: 99 }, "Tate")).ok, false);
    const list = (await db`select data from ama_os.cache where key = 'makeup_list'`)[0].data; assertEquals(list.rows.map((r: Any) => [r.id, r.n, r.state]), [["k1", 0, "ok"], ["k2", 2, "ok"], ["k3", 1, "ok"]]); assertEquals(list.ready, true); assertEquals([list.rows[0].enrol, list.rows[0].pack, list.rows[0].named, list.rows[0].enrolled, list.rows[0].by], [[{ name: "Taekwondo", n: 2 }], ["2 x Kickstarter"], 4, 2, "efc"]);
    assertStringIncludes(String((await M.familyEfc(F1, true, "Tate")).error), "switched off"); assertEquals(posts.length, 0); assertEquals((await M.setMakeup({ efc: "yes" }, "Tate")).ok, false); await M.setMakeup({ efc: "try" }, "Tate"); // off: nothing can go to EFC
    await db`delete from ama_os.efc_class_scans where school = 'Concord' and ymd = ${back(4)}`; assertStringIncludes(String((await M.familyEfc(F1, true, "Tate")).error), "Still reading"); await db`insert into ama_os.efc_class_scans (school, ymd, present) values ('Concord', ${back(4)}, 5)`; // never from part of the year
    const pv = await M.makeupTick({ preview: true }) as Any; assertEquals([pv.students, pv.credits, pv.sample.limit, pv.sample.haveCredits, posts.length], [2, 3, 2, 1, 0]); // looks only
    mode = "refuse"; assertStringIncludes(String((await M.familyEfc(F1, true, "Tate")).error), "insufficientRole"); assertEquals(bal.k2, 5); assertEquals((await db`select ours, bal from ama_os.makeup_efc where member_id = 'k2'`)[0], { ours: 0, bal: 5 });
    mode = "lost"; assertEquals((await M.familyEfc(F1, true, "Tate")).ok, false); assertEquals(bal.k2, 7); // it went through, but EFC's answer never came
    mode = ""; assertEquals((await M.familyEfc(F1, true, "Tate")).ok, true); assertEquals(bal.k2, 7); assertEquals(await num(), [["k1", 0, 0], ["k2", 2, 2]]); // asked again with the same key: not added twice
    bal.k2--; await tick(); assertEquals(bal.k2, 6); // EFC took one for a booking
    await went("k2", now, 3, "x"); await went("k1", now, 2, "x"); await tick(); assertEquals(bal.k2, 6); assertEquals(await num(), [["k1", 0, 0], ["k2", 1, 1]]); // and the class was attended: one gone, not two
    await went("k2", now, 1, "y"); await tick(); assertEquals(bal.k2, 5); // an extra class EFC didn't take one for: AMA OS does
    assertEquals(bal.k3, 0); await M.setMakeup({ efc: "on" }, "Tate"); await tick(); assertEquals(bal.k3, 1); // everyone, once it's switched on
    assertEquals((await M.familyEfc(["400000002"], false, "Tate")).ok, true); assertEquals(bal.k3, 0); await tick(); assertEquals(bal.k3, 0); assert(posts.every((p) => /^k[23]:-?[12]$/.test(p))); assertEquals(notes, []);
    // one runs out: off EFC, and one note on the account (the made-up week is moved back 13 months instead of waiting a year)
    await M.familyEfc(["400000002"], true, "Tate"); assertEquals(bal.k3, 1); const old = M.monday(shift(ymd(), -396)), sun = M.lastDay(old, 12); assert(sun < now);
    await db`update ama_os.settings set value = ${old} where key = 'makeup_from'`; await db`insert into ama_os.efc_class_scans (school, ymd, present) select s, ${now}::date - g, 5 from unnest(${schools}::text[]) s, generate_series(29, 430) g on conflict do nothing`;
    await db`insert into ama_os.efc_classes (school, ymd, session_id, member_id) select 'Marrickville', ${now}::date - 7 * w, 'z' || w || '-' || g, 'k3' from generate_series(1, 60) w, generate_series(1, 2) g where ${now}::date - 7 * w <> ${old}::date and w > 4`; await db`update ama_os.efc_subs set hist = ${db.json([{ ...hist("Kickstarter")[0], s: "2024-01-01", m: "k3" }])} where member_id = 'k3'`;
    await db`update ama_os.makeup_efc set added_at = ${shift(sun, -10)}::date where member_id = 'k3'`; await db`insert into ama_os.efc_classes (school, ymd, session_id, member_id) values ('Marrickville', ${old}, 'half', 'k3')`;
    await tick(); await tick(); assertEquals(notes, ["k3: " + M.expiredText(old, 1)]); assertEquals(bal.k3, 1); // the newer one stays
    // older registers: read back to the start day, newest first, and stopped when EFC refuses
    await db`delete from ama_os.efc_class_scans where ymd = ${shift(ymd(), -100)}`; await db`update ama_os.cache set at = now() - interval '1 hour' where key = 'makeup_read'`; const r2 = await M.readTick() as Any; assertEquals([r2.days, r2.errs.length >= 3, r2.enrol], [0, true, 0]);
  } finally { globalThis.fetch = real; }
} });
