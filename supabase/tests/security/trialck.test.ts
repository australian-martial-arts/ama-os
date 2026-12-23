// 23 Dec 2026 (Tate): trial check-in and no-shows (_shared/trialck.ts), on a LOCAL test database with fake trials. Nothing is sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const db = testDb();
const T = await import("../../functions/_shared/trialck.ts");
const mig = await Deno.readTextFile(new URL("../../migrations/0178_trial_checkin.sql", import.meta.url));

async function setup() {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text not null default 'hub')`;
  await db.unsafe(mig);
  await db`create table if not exists ama_os.checkin_signins (id bigserial primary key, school text, ymd date, session_id text, class_name text, class_start text, member_id text, student text, device_id uuid, by_staff text, at timestamptz default now(), efc_result text, efc_ok boolean, removed_at timestamptz, removed_by text)`;
  await db`create table if not exists ama_os.trial_followups (id text primary key, data jsonb not null default '{}', updated_at timestamptz default now())`;
  await db`create table if not exists ama_os.calls (id text primary key, conv_id text not null default '', contact_id text, dir text not null, status text, duration int not null default 0, at timestamptz not null)`;
  await db`truncate ama_os.trial_noshow, ama_os.checkin_signins, ama_os.trial_followups, ama_os.calls`;
}
const add = (ev: string, mins = 20) => db`insert into ama_os.trial_noshow (ev_id, ymd, school, cid, parent, kids, mobile, cls, start_at, stage, texted_at)
  values (${ev}, (now() at time zone 'Australia/Sydney')::date, 'Marrickville', ${"c_" + ev}, 'Sarah Smith', 'Ava Smith', '+61400000000', 'Little Dragons', now() - ${mins + " minutes"}::interval, 'texted', now() - interval '5 minutes')`;

Deno.test("the missed-trial text is the hub's, word for word", () => {
  assertEquals(T.missedText("Sarah Smith", ["Ava Smith"], "Little Dragons", "Marrickville"),
    "Hi Sarah, sorry we missed Ava today. No problem at all. Would you like another time? Book here: train.australianmartialarts.com.au/book AMA Marrickville");
  assert(T.missedText("Sarah Smith", ["Ava Smith", "Leo Smith"], "Dragons", "Concord").includes("sorry we missed Ava and Leo today"));
  assert(T.missedText("Adriana Lee", ["Adriana Lee"], "Kickboxing", "Sydenham").includes("sorry we missed you today"), "adult trial");
  assert(T.missedText("Tom Ng", ["Tom Ng"], "Adults BJJ", "Auburn").includes("missed you"));
  assert(!/[\u{1F300}-\u{1FAFF}]/u.test(T.missedText("Sarah", ["Ava"], "x", "Marrickville")), "no emoji");
});
Deno.test("My Day: a missed trial stays until a check-in, the after-trial check or a call settles it", async () => {
  await setup();
  await add("e1"); await add("e2"); await add("e3"); await add("e4");
  assertEquals((await T.trialNsOpen()).length, 4);
  await db`insert into ama_os.checkin_signins (school, ymd, session_id, member_id) values ('Marrickville', current_date, 's', 'promo:p_e1_0')`; // came late
  await db`insert into ama_os.trial_followups (id, data) values ('e2', '{"Attended":"Rebooked"}')`; // someone sorted it
  await db`insert into ama_os.calls (id, contact_id, dir, status, duration, at) values ('k1', 'c_e3', 'out', 'completed', 40, now())`; // Bianca called them
  await db`insert into ama_os.calls (id, contact_id, dir, status, duration, at) values ('k2', 'c_e4', 'out', 'completed', 0, now())`; // rang out, no answer: still open
  const left = await T.trialNsOpen();
  assertEquals(left.map((x) => x.ev), ["e4"]);
  const st = await db`select ev_id, stage, how from ama_os.trial_noshow order by ev_id`;
  assertEquals(st.map((r) => r.stage), ["sorted", "sorted", "sorted", "texted"]);
  assertEquals(st[2].how, "called");
});
Deno.test("off by default: the text is a hub-owned automation until switched", async () => {
  await setup();
  const a = await db`select owner from ama_os.automations where key = 'trial_noshow_text'`;
  assertEquals(a[0].owner, "hub");
});
Deno.test({ name: "close", fn: async () => { await db.end(); const A = await import("../../functions/_shared/amaos.ts"); await A.sql.end(); }, sanitizeOps: false, sanitizeResources: false });
