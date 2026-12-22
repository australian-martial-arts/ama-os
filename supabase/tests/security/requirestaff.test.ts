// C1 and H5 (security review, 22 Dec 2026): requireStaff against a local database and a stand-in for Supabase Auth. Fake people only.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { schema, testDb } from "./_db.ts";

const USERS: Record<string, { id: string; email: string; phone: string }> = {
  "tok-owner": { id: "00000000-0000-0000-0000-000000000001", email: "owner@example.test", phone: "61400000011" },
  "tok-fake": { id: "00000000-0000-0000-0000-000000000002", email: "fake@example.test", phone: "61400000012" },
  "tok-skip": { id: "00000000-0000-0000-0000-000000000003", email: "skip@example.test", phone: "61400000013" },
};
const jwt = (sub: string, aal: string) => "h." + btoa(JSON.stringify({ sub, aal, amr: [{ method: "password" }] })).replace(/=+$/, "") + ".s";
const auth = Deno.serve({ port: 54330, onListen() {} }, (req) => {
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const p = JSON.parse(atob(t.split(".")[1])); const u = Object.values(USERS).find((x) => x.id === p.sub);
  return u ? Response.json({ ...u, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" }) : Response.json({ msg: "no" }, { status: 401 });
});
Deno.env.set("SUPABASE_URL", "http://localhost:54330"); Deno.env.set("SUPABASE_ANON_KEY", "test");
Deno.env.set("AMA_OS_DB_URL", "postgres://postgres@localhost:54329/postgres");
const A = await import("../../functions/_shared/amaos.ts");

async function setup() {
  const sql = testDb(); await schema(sql);
  await sql`create table if not exists ama_os.staff (email text, name text, role text, preview boolean, active boolean, phone text, hub_role text, need_passkey boolean default false, skip_second_step boolean default false)`;
  await sql`create table if not exists ama_os.permissions (email text, perm text)`;
  await sql`create table if not exists ama_os.stepup (token_hash text, user_id uuid, method text, expires_at timestamptz)`;
  await sql`create table if not exists ama_os.staff_pins (phone text, login_email text)`;
  await sql`create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz)`;
  await sql`truncate ama_os.staff, ama_os.permissions, ama_os.settings`;
  await sql`insert into ama_os.staff (email, name, role, preview, active, phone, skip_second_step) values
    ('owner@example.test', 'Mark Testowner', 'full', true, true, '0400000011', false),
    ('fake@example.test', 'Mark Impostor', 'instructor', true, true, '0400000012', false),
    ('skip@example.test', 'Sam Skip', 'full', true, true, '0400000013', true)`;
  await sql`insert into ama_os.settings (key, value) values ('named_staff', '{"mark":"owner@example.test"}')`;
  await sql.end();
}
const req = (tok: string, origin: string) => new Request("http://x/", { method: "POST", headers: { authorization: "Bearer " + jwt(USERS[tok].id, "aal1"), origin } });

Deno.test({ name: "requireStaff", sanitizeOps: false, sanitizeResources: false, async fn(t) {
  await setup();
  await t.step("C1: an owner with only a PIN is asked for the second step, even claiming the second address", async () => {
    const r = await A.requireStaff(req("tok-owner", "https://ama-os.australianmartialarts.com.au"));
    assertEquals(r.status, 403); assertEquals(r.error, "Confirm it's you first.");
  });
  await t.step("C1: 'Second step off' on Staff access still lets that person in with a PIN", async () => {
    const r = await A.requireStaff(req("tok-skip", "https://ama-os.train-ama.com"));
    assert(r.staff, String(r.error));
  });
  await t.step("H5: someone else named Mark doesn't get Mark's first name", async () => {
    const r = await A.requireStaff(req("tok-fake", "https://ama-os.train-ama.com"));
    assert(r.staff, String(r.error)); assertEquals(r.staff!.first, "mark?"); assert(String(r.staff!.name).startsWith("?"));
  });
  await A.sql.end(); await auth.shutdown();
} });
