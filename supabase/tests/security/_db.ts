// Test database helper (22 Dec 2026, security review): a LOCAL Postgres with just the tables the code under test touches, filled with
// fake data. Never production: TEST_DB_URL must point at localhost, or the tests refuse to run.
import postgres from "npm:postgres@3.4.4";
export function testDb() {
  const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
  if (!/@(localhost|127\.0\.0\.1)[:/]|host=\/var\/tmp/.test(url)) throw new Error("TEST_DB_URL must be a local database");
  return postgres(url, { max: 20, prepare: false, onnotice: () => {} });
}
// deno-lint-ignore no-explicit-any
export async function schema(sql: any) {
  await sql`create schema if not exists ama_os`;
  await sql`create table if not exists ama_os.pin_locks (mobile9 text primary key, failed int not null default 0, locked_until timestamptz, updated_at timestamptz default now())`;
  await sql`create table if not exists ama_os.cache (key text primary key, data jsonb, at timestamptz default now())`;
  await sql`truncate ama_os.pin_locks, ama_os.cache`;
}
/** A fresh ama_os schema with the hub's tabs, the queue to the hub and the kept answers, made from the real migrations. Tests that use it
 *  are named tab*.test.ts: the files share one database and run in name order. */
// deno-lint-ignore no-explicit-any
export async function hubSchema(db: any, more: string[] = []) {
  await db.unsafe("drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.staff (email text primary key, name text, role text, preview boolean, active boolean, phone text, hub_role text, synced_at timestamptz, updated_at timestamptz); create table ama_os.cache (key text primary key, data jsonb, at timestamptz default now()); create table ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text default 'hub', moved_at timestamptz, moved_by text);");
  for (const f of ["0005_mirror", "0012_records", "0021_hub_outbox", "0023_outbox_append", "0057_mirror_cols", "0078_outbox_ops", ...more])
    await db.unsafe(Deno.readTextFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
}
