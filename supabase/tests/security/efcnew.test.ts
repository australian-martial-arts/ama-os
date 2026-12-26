// 27 Dec 2026 (Tate): new EFC members to GHL in place of Zapier (_shared/efcnew.ts), on a LOCAL test database with fake members.
// The GHL webhook is a fake local fetch: nothing leaves the machine.
import { assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.env.set("GHL_NEWMEMBER_HOOK", "https://hook.test/fake");
const db = testDb();
const posted: Record<string, unknown>[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = ((u: string | URL | Request, init?: RequestInit) => {
  if (String(u).startsWith("https://hook.test/")) { posted.push(JSON.parse(String(init?.body))); return Promise.resolve(new Response("ok")); }
  return realFetch(u, init);
}) as typeof fetch;
const N = await import("../../functions/_shared/efcnew.ts");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
const mem = (id: string, enrolledOn = today) => ({ id, firstName: "Kid", lastName: id, contactFirstName: "Pat", contactLastName: id, telephoneMobile: "0400000000", email: id + "@example.com", enrolledOn });

async function setup(owner: string) {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.connections (name text primary key, value text)`.catch(() => {});
  await db`create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz default now())`;
  await db`create table if not exists ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text not null default 'hub', moved_at timestamptz, moved_by text)`;
  await db`drop table if exists ama_os.efc_new_members`;
  await db.unsafe(Deno.readTextFileSync(new URL("../../migrations/0192_efc_new_members.sql", import.meta.url)).replace(/(revoke|grant) [^;]*;/g, ""));
  await db`insert into ama_os.settings (key, value) values ('sending', 'on') on conflict (key) do update set value = 'on'`;
  await db`update ama_os.automations set owner = ${owner} where key = 'efc_new_member_ghl'`;
  posted.length = 0;
}

Deno.test("first pull only notes who is there; nobody is sent", async () => {
  await setup("amaos");
  assertEquals((await N.efcNewCheck("Concord", [mem("a"), mem("b")])).noted, 2);
  assertEquals(posted.length, 0);
});
Deno.test("Zapier still owns it: a new member is noted as 'would', nothing sent", async () => {
  await setup("hub");
  await N.efcNewCheck("Concord", [mem("a")]);
  await N.efcNewCheck("Concord", [mem("a"), mem("c")]);
  assertEquals(posted.length, 0);
  assertEquals((await db`select status from ama_os.efc_new_members where member_id = 'c'`)[0].status, "would");
});
Deno.test("AMA OS owns it: a new member is sent once; an old one coming back is not", async () => {
  await setup("amaos");
  await N.efcNewCheck("Concord", [mem("a")]);
  await N.efcNewCheck("Concord", [mem("a"), mem("c"), mem("old", "2024-03-01")]);
  await N.efcNewCheck("Concord", [mem("a"), mem("c"), mem("old", "2024-03-01")]);
  assertEquals(posted.map((p) => [p.memberId, p.school, p.email]), [["c", "Concord", "c@example.com"]]);
  assertEquals((await db`select status from ama_os.efc_new_members where member_id = 'old'`)[0].status, "old");
});
Deno.test("16 new at once looks like an EFC hiccup: held, nothing sent", async () => {
  await setup("amaos");
  await N.efcNewCheck("Concord", [mem("a")]);
  await N.efcNewCheck("Concord", [mem("a"), ...Array.from({ length: 16 }, (_, i) => mem("n" + i))]);
  assertEquals(posted.length, 0);
});
