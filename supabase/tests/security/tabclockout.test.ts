// 2 Jan 2027: Clock out on the shift card (_shared/clockin.ts selfOut). Local Postgres, a pretend Deputy, invented staff.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.env.set("DEPUTY_TOKEN", "test"); Deno.env.set("DEPUTY_HOST", "deputy.test");
const db = testDb(), real = globalThis.fetch, now = () => Math.floor(Date.now() / 1000), calls: { path: string; body: Record<string, unknown> }[] = [];
type R = Record<string, unknown>; let ts: R[] = [], ro: R[] = [], refuse = false;
const J = (x: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(x), { status }));
globalThis.fetch = ((u: string | URL | Request, i?: RequestInit) => { const url = new URL(String(u)); if (url.host !== "deputy.test") return real(u, i);
  const p = url.pathname.replace("/api/v1/", ""), b = i?.body ? JSON.parse(String(i.body)) as R : {};
  if (p === "resource/Company") return J([{ Id: 1, CompanyName: "Marrickville" }]); if (p === "resource/OperationalUnit") return J([{ Id: 5, Company: 1, OperationalUnitName: "Mats" }]);
  if (p === "resource/LeaveRules") return J([]); if (p === "resource/Employee/QUERY") return J([{ Id: 9, DisplayName: "Tom Test" }, { Id: 8, DisplayName: "Ana Test" }]);
  if (p === "resource/Roster/QUERY") return J(ro); if (p === "resource/Timesheet/QUERY") { const open = JSON.stringify(b).includes("IsInProgress"); return J(ts.filter((t) => !open || (t.IsInProgress && t.Employee === 9))); }
  if (p.startsWith("supervise/")) { calls.push({ path: p, body: b }); if (refuse) return J({ error: "no" }, 500); const t = ts.find((x) => x.Id === b.intTimesheetId)!;
    if (p.endsWith("/end")) Object.assign(t, { IsInProgress: false, EndTime: now() }); else Object.assign(t, { EndTime: b.intEndTimestamp }); return J(t); }
  if (p.startsWith("resource/Timesheet/")) return J(ts.find((t) => t.Id === Number(p.split("/")[2]))); return J({}, 404); }) as typeof fetch;
const C = await import("../../functions/_shared/clockin.ts");
Deno.test({ name: "home page clock out: only your own running Deputy timesheet, asks when late, keeps a recorded break", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await db.unsafe(`drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.cache (key text primary key, data jsonb, at timestamptz default now()); create table ama_os.connections (name text primary key, value text);
    create table ama_os.checkin_settings (school text primary key, rules jsonb); create table ama_os.staff (email text primary key, name text, phone text, active boolean);
    create table ama_os.audit (id bigserial, at timestamptz default now(), actor text, actor_login text, role text, action text, detail jsonb);
    insert into ama_os.staff values ('tom@test', 'Tom Test', '', true), ('old@test', 'Ana Test', '', false), ('new@test', 'Zed Nobody', '', true)`);
  const me = { email: "tom@test", name: "Tom" }, go = async (why = "", who: { email: string } = me) => { calls.length = 0; return await C.selfOut(who, why) as { ok: boolean; [k: string]: unknown }; };
  const set = (end: number, o: R = {}) => { const st = now() - 3 * 3600; ro = [{ Id: 1, Employee: 9, StartTime: st, EndTime: end, OperationalUnit: 5, MatchedByTimesheet: 3 }];
    ts = [{ Id: 4, Employee: 8, StartTime: st, EndTime: 0, IsInProgress: true, OperationalUnit: 5, Slots: [] }, { Id: 3, Employee: 9, StartTime: st, EndTime: 0, IsInProgress: true, OperationalUnit: 5, Slots: [], MealbreakSlots: "", ...o }]; };
  set(now()); let r = await go(); assert(r.ok, JSON.stringify(r)); assertEquals(calls, [{ path: "supervise/timesheet/end", body: { intTimesheetId: 3, intMealbreakMinute: 0 } }]); assertEquals(ts[0].IsInProgress, true, "nobody else is clocked out");
  r = await go(); assert(r.already); assertEquals(calls, []); // a second tap changes nothing
  const late = now() - 3600; set(late); r = await go(); assert(!r.ok && r.ask && r.rEnd); assertEquals(calls, []); // an hour past the finish: asks first
  r = await go("forgot"); assert(r.ok); assertEquals(calls[1].body.intEndTimestamp, late); assertStringIncludes(String(calls[1].body.strComment), "AMA OS home page"); assertEquals(r.at, new Date(late * 1000).toISOString());
  set(late); r = await go("worked"); assert(r.ok); assertEquals(calls.map((c) => c.path), ["supervise/timesheet/end"], "the shift isn't extended");
  set(now(), { MealbreakSlots: "1-2" }); r = await go(); assert(!r.ok && r.deputy); assertEquals(calls, []);
  set(now()); refuse = true; r = await go(); assert(!r.ok && r.deputy); refuse = false; assertEquals((await db`select detail->>'ok' as ok from ama_os.audit order by id desc limit 1`)[0].ok, "false");
  for (const e of ["old@test", "new@test", "", "nobody@test"]) { r = await go("", { email: e }); assert(!r.ok); assertEquals(calls, []); }
  await db`insert into ama_os.checkin_settings values ('*', '{"clockApp":"matside"}')`; await new Promise((x) => setTimeout(x, 15100)); r = await go(); assert(!r.ok); assertEquals(calls, []); // moved to Matside: Deputy is left alone
  globalThis.fetch = real; await db.end();
} });
