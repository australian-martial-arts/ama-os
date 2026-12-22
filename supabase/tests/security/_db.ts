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
