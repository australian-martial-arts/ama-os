// 27 Dec 2026 (Tate): the timers ran out of CPU time ("CPU Time exceeded"). These keep the causes from coming back: a date formatter made for
// every row, the scorecard reading everything twice, and the course writers unpacking every page each run. LOCAL test database, fake data, no network.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
Deno.env.set("AMA_OS_DB_URL", url);
const db = testDb(), o = { sanitizeResources: false, sanitizeOps: false };
let made = 0; const Real = Intl.DateTimeFormat;
const counted = async (f: () => unknown) => { made = 0; Intl.DateTimeFormat = new Proxy(Real, { construct(t, a) { made++; return new t(...(a as [])); } }); try { await f(); } finally { Intl.DateTimeFormat = Real; } return made; };
const S = "../../functions/_shared/", { AU, dtf } = await import(S + "au.ts"), F = await import(S + "flows.ts"), W = await import(S + "wave1.ts"), V = await import(S + "review.ts");

Deno.test("a kept formatter gives the same dates as a new one, across daylight saving", () => {
  const O: [string, Intl.DateTimeFormatOptions][] = [["en-CA", { timeZone: "Australia/Sydney" }], ["en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short" }], ["en-AU", { timeZone: "UTC", hour: "numeric", minute: "2-digit", hour12: true }]];
  for (const t of ["2026-04-04T15:59:00Z", "2026-04-04T16:01:00Z", "2026-10-03T15:59:00Z", "2026-10-03T16:01:00Z", "2026-06-16T00:00:00Z"]) for (const [l, x] of O) assertEquals(dtf(l, x).format(new Date(t)), new Real(l, x).format(new Date(t)));
  assert(dtf(...O[0]) === dtf(...O[0])); assert(dtf(...O[0]) !== dtf(...O[1]));
  assertEquals(AU({ timeZone: "UTC", day: "numeric", month: "short" }).format(new Date("2026-06-16T00:00:00Z")), "16 Jun");
});

Deno.test("reading thousands of dates makes only a few formatters", async () => {
  const n = await counted(() => { for (let i = 0; i < 3000; i++) { const t = new Date(1.79e12 - i * 36e5).toISOString(); F.day(t); W.day(t); V.ymd(t); } });
  assert(n <= 5, n + " formatters made");
});

Deno.test({ name: "the scorecard counts the same rows and reads them once", ...o, fn: async () => {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.cache (key text primary key, data jsonb, at timestamptz default now())`;
  await db`create table if not exists ama_os.mirror (source text not null, key text not null, data jsonb not null, synced_at timestamptz default now(), primary key (source, key))`;
  await db`create table if not exists ama_os.hub_outbox (id bigserial primary key, tab text, record_id text, key_col text, op text, fields jsonb, actor text, done_at timestamptz)`;
  await db`create table if not exists ama_os.hold_done_by (request_id text primary key, done_by text)`;
  await db`delete from ama_os.mirror where source in ('Hub staff', 'Contact log', 'Holds')`; await db`delete from ama_os.cache where key = 'kpi_cfg'`; await db`delete from ama_os.hold_done_by`;
  const now = new Date().toISOString(), put = (source: string, key: string, data: Record<string, unknown>) => db`insert into ama_os.mirror (source, key, data) values (${source}, ${key}, ${db.json(data as never)})`;
  await put("Hub staff", "r2", { Name: "Mady Test", Position: "Admin", Active: "TRUE" });
  for (let i = 0; i < 3; i++) await put("Contact log", "r" + (i + 2), { By: i < 2 ? "Madeleine" : "", At: now, Note: "x" });
  await put("Holds", "r2", { "Request ID": "H1", "Taken by": "Oscar", "Approved by": "Mady", "Logged at": now });
  const b = await (await import(S + "kpi.ts")).kpiBoard(), row = (m: string) => b.cards[0].rows.find((r: { m: string }) => r.m === m)?.now;
  assertEquals(b.cards.length, 1); assertEquals(row("Contact log entries"), 2); assertEquals(row("Holds taken"), 1); // credited to who approved it, not who typed it
  assertEquals((Deno.readTextFileSync(new URL(S + "kpi.ts", import.meta.url)).match(/v: weeklyRaw\(\)/g) ?? []).length, 1);
} });

Deno.test({ name: "the database's fingerprint of a lesson is the one the course writers save", ...o, fn: async () => { // a difference would lay every lesson out again, which is paid for
  for (const t of ["", "Lesson é – 1 🥋\nline two", "a".repeat(50000)]) {
    const js = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
    assertEquals((await db`select left(encode(sha256(convert_to(${t}::text, 'UTF8')), 'hex'), 16) as h`)[0].h, js); }
  for (const f of ["bjjgen.ts", "bbcgen.ts"]) assert(Deno.readTextFileSync(new URL(S + f, import.meta.url)).includes("left(encode(sha256(convert_to(body, 'UTF8')), 'hex'), 16) as h"));
} });
