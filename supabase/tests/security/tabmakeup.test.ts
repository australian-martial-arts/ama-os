// 30 Dec 2026: make-up classes: the rule, one family from the database, and the notes on EFC profiles (EFC is faked; nothing leaves the test)
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("SUPABASE_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
for (const s of ["MARRICKVILLE", "CONCORD", "SYDENHAM", "WEST", "SYLVANIA"]) Deno.env.set("EFC_API_KEY_" + s, "test");
const M = await import("../../functions/_shared/makeup.ts"), { shift, ymd } = await import("../../functions/_shared/tick.ts");
const db = testDb(), o = { sanitizeOps: false, sanitizeResources: false };
const SUB = (d: string, s = "2026-01-05", e = "", i = d) => ({ i, d, f: "week", a: 53, s, e, m: "x" });
const W = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"], NOW = "2026-11-30";
const run = (went: number[], more: Record<string, unknown> = {}) => M.creditsOf({ subs: [SUB("Kickstarter")], went: new Map([...W, NOW].map((w, i) => [w, went[i] ?? 0])), holds: [], closed: new Set<string>(), weeks: W, now: NOW, keep: 4, ...more });

Deno.test("a missed class is a make-up class, an extra one uses it, oldest first", () => {
  const c = run([1, 0, 3, 2]); assertEquals([c.credits, c.next, c.nextN], [2, "2026-12-13", 2]); // 1 + 2 missed, the extra used the first
  assertEquals(c.weeks.map((w) => [w.w, w.add, w.used]), [[NOW, 0, 0], [W[3], 0, 0], [W[2], 0, 1], [W[1], 2, 0], [W[0], 1, 0]]);
  assertEquals(run([1, 2, 2, 2, 3]).credits, 0); // used this week already
  assertEquals(run([5, 2, 2, 1]).credits, 1); // extra classes beforehand aren't saved up
  assertEquals(run([1, 2, 2, 2]).credits, 1); assertEquals(run([1, 2, 2, 2], { keep: 3 }).credits, 0); // run out
});
Deno.test("weeks that earn nothing: hold, closed, unlimited, not recognised, membership changed", () => {
  assertEquals(run([0, 2, 2, 2], { holds: [{ s: "2026-11-04", e: "2026-11-05" }] }).credits, 0); assertEquals(run([0, 2, 2, 2], { closed: new Set([W[0]]) }).credits, 0);
  assertEquals(run([0, 0, 0, 0], { holds: [{ s: "2026-11-10", e: "" }] }).credits, 2);
  assertEquals(run([], { subs: [SUB("Unlimited")] }).state, "unlimited"); assertEquals(run([], { subs: [SUB("Zzz")] }).state, "unknown"); assertEquals(run([], { subs: [] }).state, "none");
  const up = [SUB("Kickstarter", "2026-01-05", "2026-11-11"), SUB("Gold", "2026-11-12")], c = run([1, 3, 3, 3], { subs: up }); assertEquals([c.credits, c.weeks[3].why], [1, "Membership changed that week"]); // its 3 classes don't use one up
});
Deno.test("one membership on two children counts once; two memberships add up", () => {
  assertEquals(run([1, 2, 2, 2], { subs: [SUB("Kickstarter"), SUB("Kickstarter")] }).credits, 1); assertEquals(run([1, 4, 4, 4], { subs: [SUB("Kickstarter"), SUB("Kickstarter", "2026-01-05", "", "b")] }).credits, 3);
});
Deno.test("the note says what happened and what is left; nothing changed, no note", () => {
  assertEquals(M.weekNote(run([2, 2, 1, 0]), W[3], false), "AMA OS make-up classes. Week of 23 Nov: went to 0 of 2, 2 make-up classes added. 3 make-up classes to use, 1 of them by 20 Dec.");
  assertEquals(M.weekNote(run([1, 2, 2, 3]), W[3], true), "AMA OS make-up classes (shared by the family). Week of 23 Nov: went to 3 of 2, 1 make-up class used. No make-up classes to use."); assertEquals(M.weekNote(run([1, 2, 2, 2]), W[3], false), "");
});
Deno.test({ name: "from the database: the family's number, and one note a week on each EFC profile", ...o, fn: async () => {
  await hubSchema(db, ["0200_tab_owner", "0202_feeds", "0207_hub_timers"]);
  await db.unsafe("create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); create table if not exists ama_os.audit (id bigserial, actor text, action text, detail jsonb); create table if not exists ama_os.connections (name text primary key, value text, set_by text, set_at timestamptz)");
  await db.unsafe(Deno.readTextFileSync(new URL("../../migrations/0219_makeup.sql", import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, "").replace(/do \$\$[\s\S]*?end \$\$;/, ""));
  const schools = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"], now = M.monday(ymd()), last = shift(now, -7), settled = ymd() >= shift(now, 2);
  await db`insert into ama_os.efc_class_scans (school, ymd, present) select s, ${now}::date - g, 5 from unnest(${schools}::text[]) s, generate_series(1, 28) g`;
  for (const s of schools) await db`insert into ama_os.cache (key, data) values (${"efc_loc_" + s}, ${db.json({ id: "L" })}) on conflict (key) do update set data = excluded.data, at = now()`;
  const hist = (d: string) => [{ i: d, d, f: "week", a: 53, s: "2026-01-05", e: "", m: "k1" }];
  for (const [id, m, h] of [["k1", "400000001", hist("Kickstarter")], ["k2", "400000001", []], ["k3", "400000002", hist("Kickstarter")]] as const) { await db`insert into ama_os.efc_people (member_id, school, student, m9) values (${id}, 'Marrickville', ${"Kid " + id}, ${m})`; await db`insert into ama_os.efc_subs (member_id, school, hist) values (${id}, 'Marrickville', ${db.json(h as never)})`; }
  const went = (id: string, w: string, n: number) => db`insert into ama_os.efc_classes (school, ymd, session_id, member_id) select 'Marrickville', ${w}::date, ${id + w} || g, ${id} from generate_series(1, ${n}::int) g`;
  for (const w of [1, 2, 3, 4]) { await went("k3", shift(now, -7 * w), 2); await went(w % 2 ? "k1" : "k2", shift(now, -7 * w), w === 1 ? 1 : 2); }
  const a = await M.makeupFor(["400000001"]); assertEquals([a?.credits, a?.kids, a?.state, a?.efc], [1, 2, "ok", false]); assertEquals((await M.makeupFor(["400000002"]))?.credits, 0); assertEquals(await M.makeupFor(["400000009"]), null);
  await db`insert into ama_os.mirror (source, key, data) values ('Holds', 'H1', ${db.json({ "Request ID": "H1", Mobile: "0400 000 001", Status: "approved - signed", "Freeze starts": last, "Freeze ends": last })})`; assertEquals((await M.makeupFor(["400000001"]))?.credits, 0); await db`delete from ama_os.mirror where key = 'H1'`;
  const real = globalThis.fetch, calls: string[] = []; let code = 500; globalThis.fetch = ((u: string, i?: RequestInit) => { calls.push(i?.method + " " + new URL(u).pathname + " " + i?.body); return Promise.resolve(new Response("{}", { status: code })); }) as typeof fetch;
  try {
    assertEquals(await M.makeupTick(), { ok: true, off: true }); assertEquals(calls, []); // off: EFC isn't touched
    assertEquals((await M.setMakeup({ weeks: 99 }, "Tate")).ok, false); assertEquals((await M.setMakeup({ efc: true }, "Tate")).efc, true);
    if (settled) { // Monday and Tuesday the timer waits for late sign-ins
      assertEquals((await M.makeupTick({ preview: true })).notes, 2); assertEquals(calls, []);
      let r = await M.makeupTick(); assertEquals([r.queued, r.sent, r.failed], [2, 0, 2]); // EFC down: kept for the next run
      const next = () => db`update ama_os.cache set at = now() - interval '1 hour' where key = 'makeup_run'`; code = 201; await next(); r = await M.makeupTick(); assertEquals([r.sent, r.failed], [2, 0]);
      await next(); r = await M.makeupTick(); assertEquals([r.sent, r.failed], [0, 0]); assertEquals(calls.length, 4); assertStringIncludes(calls[3], "/members/k"); assertStringIncludes(calls[3], "1 make-up class added");
    } else assertEquals((await M.makeupTick()).waiting, last);
    code = 201; calls.length = 0; const n = await M.noteNow(["400000001"], "Tate"); assertEquals([n.ok, n.n, calls.length], [true, 2, 2]); assertEquals((await M.noteNow([], "Tate")).ok, false); assert(calls.every((c) => c.startsWith("POST /version/1/locations/L/members/k")));
  } finally { globalThis.fetch = real; }
} });
