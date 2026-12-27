// 27 Dec 2026 (Tate): the four EFC tabs and the hub's tidying, done by AMA OS (migration 0202). LOCAL test database, fake data, no network.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
Deno.env.set("AMA_OS_DB_URL", url); Deno.env.set("AMAOS_SYNC_KEY", "test-key");
const db = testDb();
let handler: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handler = h; return {}; };
await import("../../functions/amaos-sync/index.ts");
const F = await import("../../functions/_shared/feeds.ts"), K = await import("../../functions/_shared/tabkeep.ts");
const { sql } = await import("../../functions/_shared/amaos.ts");
type R = Record<string, unknown>;
const T = "2026-12-14", o = { sanitizeResources: false, sanitizeOps: false };

Deno.test("classes a week match the hub's own code", () => {
  const src = Deno.readTextFileSync(new URL("../../../apps-script/Code.gs", import.meta.url)), a = src.indexOf("function efcUsePerWeek_("), b = src.indexOf("\n}", a) + 2;
  const hub = new Function(src.slice(a, b) + "; return efcUsePerWeek_;")() as (d: string, a: number) => { n: number; unl?: boolean };
  for (const [d, amt] of [["Kickstarter", 53], ["2 x Kickstarters", 106], ["Gold + BBC", 80], ["Unlimited", 70], ["Once per week", 35], ["1 x pw TKD", 35], ["Online Sign Up", 53], ["Online Sign Up", 35], ["Online sign up", 70], ["BJJ", 50], ["BJJ", 30],
    ["KS + sparring", 60], ["Masters Club", 20], ["MC x 2", 40], ["2 classes a week", 50], ["8 classes per month", 60], ["Membership fee", 99], ["Georgia", 10], ["", 0], ["Ninjas", 35], ["twice", 40], ["something else", 40], ["Prestige + Black Belt Club", 90], ["3x KS (family)", 150]] as [string, number][]) {
    const h = hub(d, amt), m = F.perWeek(d, amt); assertEquals([d, m.base + m.up, m.unl], [d, h.n, !!h.unl]);
  }
});
Deno.test("usual classes, and the latest few when there is no pattern", () => {
  const a = (ymd: string, name = "Dragons", start = "16:30", school = "Concord") => ({ member_id: "1", ymd, name, start, school });
  const h = F.habits([a("2026-12-11"), a("2026-12-04"), a("2026-12-05", "Family Class", "10:00", "Sydenham"), a("2026-10-01")], "Concord", T);
  assertEquals([h.usual, h.days, h.c6, h.c30], ["Fri 4:30pm Dragons", "Fri", 3, 3]);
  const g = F.habits([a("2026-12-05", "Family Class", "12:00", "Sydenham"), a("2026-11-10")], "Concord", T);
  assertEquals([g.usual, g.c6, g.c30], ["Lately: Tue 4:30pm Dragons; Sat 12pm Family Class (Sydenham)", 2, 1]);
  assertEquals(F.habits([], "Concord", T), { c6: 0, c30: 0, usual: "", days: "" });
});
Deno.test("register reading: today hourly, last 3 days nightly, older once", () => {
  const now = Date.now(), all: { school: string; ymd: string; at: string }[] = [], n0 = F.scanDue(T, []).length;
  assertEquals(n0, 86 * 5); // 12 weeks, for Enrolled vs attending
  for (let d = 0; d <= 85; d++) for (const school of ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"]) all.push({ school, ymd: F.shift(T, -d), at: new Date(now - 2 * 36e5).toISOString() });
  assertEquals(F.scanDue(T, all, now).length, 5); assertEquals(F.scanDue(T, all, now + 21 * 36e5).length, 20);
});
const mem = (id: string, x: R = {}): R => ({ "Member ID": id, "School": "Concord", "Student": "Ann Lee", "First name": "Ann", "Last name": "Lee", "Parent": "Bo Lee", "Mobile": "0400000001", "Last attended": "2026-12-11", ...x });
const src = (x: R = {}) => ({ today: T, pulledAt: "2026-12-14 09:00", stamp: "14/12/2026, 9:00:00 am", members: [], att: new Map(), grades: [], subs: new Map(), old: { students: new Map(), grading: new Map() }, passes: {}, ...x }) as never;
Deno.test("grading tab: who is on it, and the hub's own classes needed", () => {
  const g = (efc_id: string, programme: string, belt: string, dob = "2015-01-01", promoted_on = "2026-09-07", classes = 9) => ({ efc_id, programme, belt, promoted_on, classes, dob });
  const L = "Taekwondo - Little Dragon";
  const rows = F.buildGrading(src({ members: ["a", "b", "c", "d", "e", "f", "g"].map((i) => mem(i)), att: new Map([["f", [{ member_id: "f", ymd: "2026-12-13", name: "D", start: "10:00", school: "Concord" }]]]),
    grades: [g("a", "Taekwondo", "Yellow Belt"), g("b", "Taekwondo", "Cho Dan Bo"), g("c", L, "White Belt", "2021-02-23"), g("d", L, "White Belt", "2021-04-01"), g("e", L, "Master Belt", "2020-06-01"), g("e", "Taekwondo", "White Belt"), g("f", "Taekwondo", "Red Belt"), g("zz", "Taekwondo", "White Belt")],
    passes: { "f|taekwondo": { belt: "Red Two", date: "2026-12-12", programme: "Taekwondo" } } }));
  const by = Object.fromEntries(rows.map((r) => [r.key, r.data]));
  assertEquals(Object.keys(by).sort(), ["a", "c", "e", "f"]); // not Cho Dan Bo, not under 6 yet, not someone who left
  assertEquals([by.a["Classes needed"], by.a["Next belt"], by.a["Rank"], by.a["Weeks at belt"], by.a["Promoted"]], [20, "Orange Belt", 22, 14, "2026-09-07T00:00:00+10:00"]);
  assertEquals([by.c["Programme"], by.c["Next belt"], by.c["Classes needed"]], ["Little Dragon", "Yellow Belt", undefined]);
  assertEquals([by.e["Programme"], by.f["Belt"], by.f["Classes since belt"]], ["Taekwondo", "Red Two Belt", 1]); // a newer Toolkit pass wins
});
Deno.test("tidying: absentees, new families, referrals, requests, close the sale", () => {
  const ab = (r: number, x: R) => ({ _row: r, "EFC member ID": "m1", "First name": "Al", "Last name": "Ko", "Days absent": "9", "Last attended": "2026-12-01", "Received at": "2026-12-10T09:00:00+11:00", ...x }) as never;
  const out = (rows: never[], cx: R[] = []) => K.planAbs(rows, [], cx, T).map((x) => x.id + " " + x.f["Outcome"]);
  assertEquals(out([ab(2, {}), ab(3, {}), ab(4, { "Last attended": "2026-12-05" })]), ["3 Duplicate", "2 Back (trained since)"]);
  assertEquals(out([ab(2, { "Last attended": "2026-11-20" })]), ["2 Back (no 14-day alert)"]);
  assertEquals(out([ab(2, { "Last attended": "2026-11-20" }), ab(3, { "Days absent": "14", "Last attended": "2026-11-20", "Status": "Closed" })]), []);
  assertEquals(out([ab(2, { "Mobile": "0400000009" })], [{ "Mobile": "0400000009", "Status": "Cancelled", "Last class": "2026-12-01" }]), ["2 Cancelled (left)"]);
  const en = (x: R) => ({ "Student name": "Kit Ray", "Parent first name": "Jo", "Parent last name": "Ray", "Mobile": "0400000002", "Contact ID": "c1", "Enrolled date": "2026-12-08T00:00:00+11:00", "Location": "Concord", "Referral": "Yes", "Referred by member": "Sam Tan", ...x });
  const nm = K.planNew([en({}), en({ "Student name": "Mo Ray" }), en({ "Student name": "zz test", "Mobile": "0400000003" }), en({ "Mobile": "0400000004", "Enrolled date": "2026-08-01" })], [], [], T);
  assertEquals(nm.map((x) => [x.id, x.f["Students"], x.f["Start date"]]), [["m400000002", "Kit Ray, Mo Ray", { $day: "2026-12-08" }]]);
  assertEquals(K.planNew([en({})], [], [{ Key: "m400000002" }], T), []);
  assertEquals(K.planRef([en({}), en({}), en({ "Student name": "Mo Ray", "Referral": "No" })], []).length, 1); assertEquals(K.planRef([en({})], [{ "Contact ID": "c1", "Student who joined": "kit ray" }]), []);
  const rq = (x: R) => ({ ID: "RC1", Status: "received", Type: "cancel", Email: "noreply@x.com", Summary: "Weekly report", ...x });
  assertEquals(K.planReq([rq({ Email: "mum@gmail.com" }), rq({ Type: "other" })], () => "P1"), { req: [], party: [] }); // a family's email is never closed
  const p = K.planReq([rq({ Summary: "Birthday party enquiry Name of Parent: Lu Chen Mobile: +61400000005 Email: lu@x.com" })], () => "P1");
  assertEquals([p.party[0].f["Parent"], p.party[0].f["Mobile"], p.party[0].f["Email"], p.req[0].f["Notes"]], ["Lu Chen", "0400000005", "lu@x.com", "Moved to Birthday Parties (P1)"]);
  const op = (id: string, stage: string, x: R = {}) => ({ id, cid: "c" + id, stage, name: "Ray", phone: "0400000002", since: "2026-12-10T00:00:00Z", created: "2026-12-10T00:00:00Z", ...x }) as never;
  const ch = K.planChase([op("1", "Recommendation Sent"), op("2", "Recommendation Sent"), op("3", "Enrolled"), op("4", "Joining Form Completed"), op("5", "Contact list")], [{ "Opportunity ID": "2" }, { "Opportunity ID": "3" }, { "Opportunity ID": "S:3" }, { "Opportunity ID": "5" }], [], [{ "Contact ID": "c2" }]);
  assertEquals(ch.ops.map((x) => x.op + " " + x.id + " " + (x.f["Outcome"] ?? "")), ["add 1 ", "set 2 Joined", "set 3 Joined - Enrolled", "set S:3 Enrolled", "add S:4 ", "set 5 Not going ahead (GHL)"]);
});

async function setup() {
  await db.unsafe("drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.staff (email text primary key, name text, role text, preview boolean, active boolean, phone text, hub_role text, synced_at timestamptz, updated_at timestamptz);");
  for (const f of ["0005_mirror", "0012_records", "0021_hub_outbox", "0023_outbox_append", "0057_mirror_cols", "0078_outbox_ops", "0200_tab_owner", "0202_feeds"])
    await db.unsafe(Deno.readTextFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
  await db.unsafe("create table if not exists ama_os.cache (key text primary key, data jsonb, at timestamptz default now())");
}
const sync = async (b: unknown) => await (await handler(new Request("http://x/", { method: "POST", headers: { "x-amaos-sync-key": "test-key" }, body: JSON.stringify(b) }))).json();
const pull = async (n: number, at = new Date().toISOString()) => { for (const [i, sc] of ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"].entries())
  await db`insert into ama_os.cache (key, data) values (${"efc_school_" + sc}, ${db.json({ at, rows: Array.from({ length: n }, (_, k) => mem(i + "-" + k, { School: sc })) } as never)}) on conflict (key) do update set data = excluded.data`; };
const count = async () => (await db`select count(*)::int n, count(*) filter (where data->>'Student' = 'Hub row')::int h from ama_os.mirror where source = 'EFC live'`)[0];
Deno.test({ name: "a feed: compared only, then owned, protected from the hub's old copy, and able to go back", ...o, fn: async () => {
  await setup(); await pull(20);
  const hub = { source: "EFC live", rows: Array.from({ length: 100 }, (_, i) => ({ key: "r" + (i + 2), data: { "Member ID": Math.floor(i / 20) + "-" + (i % 20), "Student": "Hub row" } })) }; await sync(hub);
  let r = await F.buildFeeds(); assertEquals([r["EFC live"].ready, r["EFC live"].written, r["EFC live"].both], [true, false, 100]); assertEquals((await count()).h, 100); // the hub owns it: nothing written
  assert(/class registers/.test(String(r["EFC students"].why))); assert(/hasn't been run|class registers/.test(String(r["Grading EFC"].why)));
  await db`select ama_os.tab_move('EFC live', 'amaos', 'Test')`; r = await F.buildFeeds("EFC live"); assertEquals(r["EFC live"].written, true); assertEquals({ ...(await count()) }, { n: 100, h: 0 });
  assertEquals((await sync(hub)).owned, true); assertEquals((await count()).h, 0); assertEquals((await db`select drift from ama_os.tab_owner where tab = 'EFC live'`)[0].drift, null);
  await pull(10); r = await F.buildFeeds("EFC live"); assertEquals(r["EFC live"].written, false); assertEquals((await count()).n, 100); // half the members gone at once: kept as it was
  await pull(20, new Date(Date.now() - 5 * 36e5).toISOString()); r = await F.buildFeeds("EFC live"); assert(/3 hours/.test(String(r["EFC live"].why)));
  const b0 = (await db`select count(*)::int n from ama_os.mirror_runs`)[0].n; await db`select ama_os.tab_beat()`; assertEquals((await db`select count(*)::int n from ama_os.mirror_runs`)[0].n, b0); // never marked fresh without a rebuild
  assertEquals((await db`select ama_os.tab_move('EFC live', 'hub', 'Test') as r`)[0].r, "ok"); await sync(hub); assertEquals((await count()).h, 100);
} });
Deno.test({ name: "a class register: saved whole, and kept when EFC gives a bad answer", ...o, fn: async () => {
  await setup(); await db`insert into ama_os.cache (key, data) values ('efc_loc_Concord', ${db.json({ id: "L1" })})`; Deno.env.set("EFC_API_KEY_CONCORD", "k");
  let bad = false; const real = globalThis.fetch;
  globalThis.fetch = ((u: string) => Promise.resolve(bad ? new Response("no", { status: 500 }) : Response.json(String(u).includes("/bookings") ?
    [{ bookable: { id: "s1" }, member: { id: "m1" }, attended: true }, { bookable: { id: "s1" }, member: { id: "m2" }, checkIn: { status: "present" } }, { bookable: { id: "s1" }, member: { id: "m3" } }, { bookable: { id: "s1" }, member: { id: "m4" }, attended: true, status: "cancelled" }] :
    [{ id: "s1", name: "Dragons", startTime: "16:30:00", date: T, location: { id: "L1" } }]))) as never;
  try { assertEquals(await F.scanDay("Concord", T), 2); bad = true; assertEquals(await F.scanDay("Concord", T).catch(() => "refused"), "refused"); assertEquals((await db`select count(*)::int n from ama_os.efc_classes`)[0].n, 2); }
  finally { globalThis.fetch = real; }
  await sql.end(); await db.end();
} });
