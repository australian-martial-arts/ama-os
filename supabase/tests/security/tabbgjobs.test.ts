// 27 Dec 2026 (Tate, CPU limit): amaos-bg runs only the heavy background jobs, only for the database's timers, and the timers send it exactly
// those jobs. LOCAL test database, fake key and data; the web calls are written to a table, so nothing leaves this machine.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres", o = { sanitizeResources: false, sanitizeOps: false };
Deno.env.set("AMA_OS_DB_URL", url);
const db = testDb(), at = (f: string) => new URL("../../" + f, import.meta.url);
const JOBS = ["bgjobs", "staffnums", "w3check", "w3check:evcal"], OTHER = ["email", "absent", "dash", "texts", "camptick", "efcnext", "w3why", "w3checks", "bgjobs2", ""];

Deno.test({ name: "the timers send the background jobs to amaos-bg and everything else to amaos-dash", ...o, fn: async () => {
  await hubSchema(db); await db`create table ama_os.connections (name text primary key, value text)`; await db`insert into ama_os.connections values ('REFRESH_KEY', 'test-key')`;
  await db.unsafe(`create schema if not exists net; create table if not exists ama_os.sent (id bigserial, url text, body jsonb, headers jsonb);
    create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as 'insert into ama_os.sent (url, body, headers) values (url, body, headers) returning id';`);
  await db.unsafe(Deno.readTextFileSync(at("migrations/0208_bg_function.sql")));
  const { isBgJob } = await import("../../functions/_shared/hubcall.ts");
  for (const w of [...JOBS, ...OTHER]) { await db`delete from ama_os.sent`; await db`select ama_os.refresh_call(${w})`;
    const r = (await db`select url, body, headers->>'x-amaos-refresh' as k from ama_os.sent`)[0];
    assert(r.url.endsWith(JOBS.includes(w) ? "/amaos-bg" : "/amaos-dash"), w + " went to " + r.url); assertEquals(isBgJob(w), JOBS.includes(w), w); assertEquals(r.body, { what: w, from: "db" }); assertEquals(r.k, "test-key"); }
  assert(!(await db`select has_function_privilege('public', 'ama_os.refresh_call(text)', 'execute') as x`)[0].x);
} });

Deno.test({ name: "amaos-bg refuses anyone without the refresh key and any other job, and runs a job it is given", ...o, fn: async () => {
  await db`create table if not exists ama_os.staff_pins (phone text)`; await db`insert into ama_os.cache (key, data, at) values ('mdwarm', '{}', now()), ('watchdog', '{}', now()) on conflict (key) do update set at = now()`;
  let h: ((r: Request) => Promise<Response>) | undefined; const real = Deno.serve; // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (f: any) => { h = f; }; try { await import("../../functions/amaos-bg/index.ts"); } finally { Deno.serve = real; }
  const call = async (what: string, key?: string, method = "POST") => { const r = await h!(new Request("http://x/", { method, headers: key ? { "x-amaos-refresh": key } : {}, body: method === "POST" ? JSON.stringify({ what }) : undefined })); await r.body?.cancel(); return r.status; };
  assertEquals(await call("bgjobs"), 401); assertEquals(await call("bgjobs", "wrong"), 401); assertEquals(await call("bgjobs", "test-key", "GET"), 401);
  for (const w of OTHER) assertEquals(await call(w, "test-key"), 400, w);
  assertEquals((await db`select 1 from ama_os.cache where key = 'bgjobs_at'`).length, 0); // nothing ran
  await db`delete from ama_os.sent`; assertEquals(await call("bgjobs", "test-key"), 202);
  for (let i = 0; i < 50 && !(await db`select 1 from ama_os.sent`).length; i++) await new Promise((r) => setTimeout(r, 100));
  assertEquals((await db`select 1 from ama_os.cache where key = 'bgjobs_at'`).length, 1); assertEquals((await db`select body->>'what' as w from ama_os.sent`).map((x) => x.w), ["staffnums"]); // the scorecard run is started after it
} });
