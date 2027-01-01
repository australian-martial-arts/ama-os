// 30 Dec 2026: the class pass page's payment and booking, against a faked Stripe and GHL (nothing leaves the test): the price is ours, nothing
// is booked until Stripe says it is paid, it is booked once, and a paid family is never left without a booking or a call.
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres"); Deno.env.set("GHL_TOKEN", "test"); Deno.env.set("STRIPE_SECRET_KEY", "sk_test_fake");
const dayAt = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(Date.now() + n * 864e5));
const D1 = dayAt(20), D2 = dayAt(21), D3 = dayAt(22), SLOT = D1 + "T16:00:00+11:00"; // D2 is a closed day; 22 days on is past the Christmas break
// deno-lint-ignore no-explicit-any
let calls: { m: string; p: string; b: any }[] = [], contact: Record<string, unknown> | null = null, appts: unknown[] = [], bookCode = 201, failAt = 0;
// deno-lint-ignore no-explicit-any
const cs: Record<string, any> = {}, posts: URLSearchParams[] = []; let stripeDown = false;
globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const u = new URL(String(input)), m = init?.method ?? "GET", b = init?.body && u.hostname !== "api.stripe.com" ? JSON.parse(String(init.body)) : null, j2 = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status }), j = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
  if (u.hostname === "api.stripe.com") { const id = u.pathname.split("/")[4]; await Promise.resolve(); if (m === "POST") { if (stripeDown) return j2({ error: { message: "down" } }, 500); const p = new URLSearchParams(String(init!.body)), n = "cs_" + (Object.keys(cs).length + 1); posts.push(p);
      cs[n] = { id: n, status: "open", payment_status: "unpaid", url: "https://checkout.stripe.com/c/pay/" + n, client_reference_id: p.get("client_reference_id"), amount_total: Number(p.get("line_items[0][quantity]")) * Number(p.get("line_items[0][price_data][unit_amount]")), payment_intent: "pi_" + n }; return j2(cs[n]); }
    return cs[id] ? j2(cs[id]) : j2({ error: { message: "none" } }, 404); }
  if (u.hostname !== "services.leadconnectorhq.com") throw new Error("outside request " + u.hostname); if (m !== "GET") calls.push({ m, p: u.pathname, b }); await Promise.resolve();
  if (u.pathname === "/calendars/groups") return j({ groups: [{ id: "g", name: "Trials - Marrickville" }] });
  if (u.pathname === "/calendars/") return j({ calendars: [{ id: "cal1", name: "Book a Trial | Marrickville | Dragons (6-8 years)", groupId: "g" }, { id: "call", name: "Book a Trial | Marrickville | Little Dragons (3-5 years)", groupId: "g" }, { id: "od", name: "Open Day | Marrickville | Dragons", groupId: "g" }] });
  if (u.pathname.endsWith("/free-slots")) return j({ [D1]: { slots: [SLOT] }, [D2]: { slots: [D2 + "T16:00:00+11:00"] }, [D3]: { slots: [D3 + "T16:00:00+11:00"] } });
  if (u.pathname.includes("/customFields/")) return j({ customField: { picklistOptions: ["Confidence"] } });
  if (u.pathname === "/contacts/search/duplicate") return j({ contact });
  if (u.pathname === "/contacts/upsert") return j({ contact: { id: "c1" } });
  if (u.pathname.endsWith("/appointments") && m === "GET") return j({ events: appts });
  if (u.pathname === "/calendars/events/appointments") return j({ id: "ev" + calls.length }, failAt && calls.filter((c) => c.p === u.pathname).length === failAt ? 400 : bookCode);
  if (u.pathname.startsWith("/contacts/c1")) return j({ contact });
  return j({}, 404);
};
const db = testDb(), o = { sanitizeOps: false, sanitizeResources: false };
await hubSchema(db, ["0222_class_passes", "0223_friend_links"]); await db.unsafe(`create table if not exists ama_os.settings (key text primary key, value text); create table if not exists ama_os.connections (name text, value text);
  create table if not exists ama_os.audit (id bigserial, actor text not null, actor_login text, role text, action text not null, detail jsonb);
  create table if not exists ama_os.callbacks (id bigserial, at timestamptz default now(), name text, mobile text, school text, topic text, students text, details text, source text, status text default 'open')`);
await db`insert into ama_os.mirror (source, key, data) values ('Closed dates', 'r1', ${db.json({ Date: D2, Reason: "Test" })})`;
const W = await import("../../functions/_shared/webpass.ts");
const T = await import("../../functions/_shared/trialmsg.ts");
await db.unsafe(`create table if not exists ama_os.trial_programs (id bigserial, cid text, student text, program text, size int, booked_by text, created_at timestamptz default now(), closed_at timestamptz)`);
const BORN = (a: number) => { const d = new Date(Date.now() - 100 * 864e5); return (d.getUTCFullYear() - a) + d.toISOString().slice(4, 10).replace("02-29", "02-28"); };
const kid = (x: Record<string, unknown> = {}) => ({ first: "Leo", last: "Ng", dob: BORN(7), medical: "", calendarId: "cal1", slot: SLOT, slot2: D3 + "T16:00:00+11:00", size: "Kids 6-8", ...x });
let n = 0; const ask = (x: Record<string, unknown> = {}) => W.wpBook({ first: "Sam", last: "Ng", mobile: "04000002" + String(10 + n), email: "sam@example.com", consent: true, key: "p" + n++, students: [kid()], ...x }, "ip" + n);
const reset = async () => { calls = []; contact = null; appts = []; bookCode = 201; failAt = 0; stripeDown = false; posts.length = 0; await db`truncate ama_os.class_passes, ama_os.callbacks, ama_os.trial_programs`; };
const booked = () => calls.filter((c) => c.p === "/calendars/events/appointments"), row = async () => (await db`select * from ama_os.class_passes order by at desc limit 1`)[0], backs = async () => (await db`select details from ama_os.callbacks`).map((x) => String(x.details));
const pay = async () => { const r = await row(); Object.assign(cs[r.session_id], { status: "complete", payment_status: "paid" }); return String(r.id); };

Deno.test({ name: "preview: everything is checked, no payment page is made and nothing is booked", ...o, fn: async () => { await reset(); const r = await ask(); assertEquals([r.ok, r.test, (r.friends as unknown[]).length], [true, true, 1]); assertEquals([posts.length, calls.length, (await db`select 1 from ama_os.class_passes`).length], [0, 0, 0]); } });
Deno.test({ name: "the price is the server's, and nothing is booked before it is paid", ...o, fn: async () => {
  await db`insert into ama_os.settings values ('class_pass', 'on')`; await reset(); const r = await ask({ cents: 1, students: [kid(), kid({ first: "Mia", size: "Kids 4-6" })] }); assertMatch(String(r.url), /^https:\/\/checkout\.stripe\.com\//);
  assertEquals([posts[0].get("line_items[0][quantity]"), posts[0].get("line_items[0][price_data][unit_amount]"), posts[0].get("line_items[0][price_data][currency]")], ["2", "2995", "aud"]); const id = String((await row()).id);
  assertEquals((await W.wpDone({ id })).status, "pending"); assertEquals(booked().length, 0);
} });
Deno.test({ name: "paid: both classes booked once, however many times it is checked", ...o, fn: async () => {
  await reset(); await ask({ students: [kid(), kid({ first: "Mia", size: "Kids 4-6", slot2: "" })] }); const id = await pay(); await Promise.all([W.wpDone({ id }), W.wpDone({ id }), W.passTick()]); const r = await W.wpDone({ id }); assertEquals([r.status, r.missed], ["booked", []]); assertMatch(String((r.friends as { url: string }[])[0].url), /\/class-pass\/\?f=/);
  assertEquals(booked().map((c) => c.b.title).sort(), ["Leo Ng - Dragons (6-8 years) (2 classes + shirt 1 of 2) trial", "Leo Ng - Dragons (6-8 years) (2 classes + shirt 2 of 2) trial", "Mia Ng - Dragons (6-8 years) (2 classes + shirt 1 of 2) trial"]);
  assert(booked().every((c) => c.b.toNotify === false), "GHL's own trial texts stay quiet"); assertMatch(calls.find((c) => c.p.endsWith("/notes"))!.b.body, /PAID \$59\.90 online.*Shirts: Leo Kids 6-8, Mia Kids 4-6/);
  assertEquals((await db`select student, size from ama_os.trial_programs order by id`).map((x) => [x.student, x.size]), [["Leo Ng", 2], ["Mia Ng", 2]]); assertEquals(await backs(), []); const p = await row(); assertEquals([p.payment, p.cents], ["pi_" + p.session_id, 5990]);
  assert(!/mobile|0400|@/.test(JSON.stringify(r)), "the thanks page gives no contact details");
} });
Deno.test({ name: "paid, then the page was closed: the timer books it", ...o, fn: async () => { await reset(); await ask(); await pay(); await W.passTick(); assertEquals(booked().length, 0, "left to the page for a minute"); await db`update ama_os.class_passes set at = now() - interval '2 minutes'`; await W.passTick(); assertEquals([booked().length, (await row()).status], [2, "booked"]); } });
Deno.test({ name: "paid but GHL says no, to all or to one: staff are told, twice for two payments", ...o, fn: async () => {
  await reset(); bookCode = 400; await ask({ mobile: "0400000300" }); let id = await pay(); assertEquals([(await W.wpDone({ id })).status, (await W.wpDone({ id })).missed], ["problem", ["Leo"]]); await ask({ mobile: "0400000300" }); id = await pay(); await W.wpDone({ id });
  const l = await backs(); assertEquals(l.length, 2); assertMatch(l[0], /PAID \$29\.95.*NOT all booked: Leo.*Kids 6-8 shirt/);
  await reset(); failAt = 2; await ask(); id = await pay(); const r = await W.wpDone({ id }); assertEquals([r.status, r.missed], ["booked", ["Leo"]]); assertEquals((await backs()).length, 1);
} });
Deno.test({ name: "a booking that stopped half way is never booked again: staff check it", ...o, fn: async () => { await reset(); await ask(); await db`update ama_os.class_passes set status = 'booking', paid_at = now() - interval '11 minutes'`; await W.passTick(); assertEquals([(await row()).status, (await backs()).length, booked().length], ["problem", 1, 0]); } });
Deno.test({ name: "a double tap is one payment page, and a paid one is never charged again", ...o, fn: async () => {
  await reset(); const x = { key: "same", mobile: "0400000400" }; await Promise.all([ask(x), ask(x)]); assertMatch(String((await ask(x)).url), /stripe/); assertEquals(posts.length, 1); const id = await pay(); assertEquals((await ask(x)).paid, id); await W.wpDone({ id }); assertEquals((await ask(x)).paid, id); assertEquals(posts.length, 1);
} });
Deno.test({ name: "never paid: it closes, books nothing, and the same booking can be tried again", ...o, fn: async () => {
  await reset(); const x = { key: "again", mobile: "0400000500" }; await ask(x); const r = await row(); cs[r.session_id].status = "expired"; assertEquals((await W.wpDone({ id: r.id })).status, "expired"); assertEquals(booked().length, 0); assertMatch(String((await ask(x)).url), /stripe/); assertEquals(posts.length, 2);
} });
Deno.test({ name: "the wrong amount, a made-up id, no size, the same time twice, and Stripe down", ...o, fn: async () => {
  await reset(); await ask(); const id = await pay(); cs[(await row()).session_id].amount_total = 100; assertEquals((await W.wpDone({ id })).status, "pending"); assertEquals(booked().length, 0); assertEquals((await W.wpDone({ id: crypto.randomUUID() })).ok, false); assertEquals((await W.wpDone({ id: "x' or 1=1" })).ok, false);
  for (const k of [{ size: "Huge" }, { size: "Kids 2-4" }, { slot2: SLOT }, { slot2: D2 + "T16:00:00+11:00" }, { dob: BORN(12) }]) assertEquals((await ask({ students: [kid(k)] })).ok, false); assertEquals(posts.length, 1);
  stripeDown = true; assertMatch(String((await ask()).error), /No payment was taken/); assertEquals((await db`select 1 from ama_os.class_passes`).length, 1);
} });
Deno.test({ name: "the messages: never a free trial, and only one confirmation for the two classes", ...o, fn: () => {
  const t = Date.parse(SLOT); assertEquals([1, 2].map((k) => T.passOf(`Leo Ng - Dragons (6-8 years) (2 classes + shirt ${k} of 2) trial`)), [1, 2]); assertEquals(T.passOf("Leo Ng - Dragons (6-8 years) trial"), 0);
  for (const x of [T.passSms("Sam", "Leo", "Marrickville", t), T.passSubject("Leo", t), T.passEmail("Sam", "Leo", "Marrickville", t)]) assert(!/trial/i.test(x), x.replace(/<[^>]+>/g, " ").match(/.{60}trial.{40}/i)?.[0]);
} });
Deno.test({ name: "Little Dragons get the purple shirt: three sizes, and the note says so", ...o, fn: async () => {
  const info = await W.wpInfo(), of = (r: RegExp) => info.schools.flatMap((x) => x.classes).find((c) => r.test(c.name))!.sizes; assertEquals(of(/^Little/), ["Kids 2-4", "Kids 4-6", "Kids 6-8"]); assertEquals([of(/^Dragons/)[0], of(/^Dragons/).length], ["Kids 4-6", 12]);
  await reset(); assertEquals((await ask({ students: [kid({ dob: BORN(4), calendarId: "call", size: "Kids 8-10" })] })).ok, false); assertEquals(posts.length, 0);
  await ask({ students: [kid({ dob: BORN(4), calendarId: "call", size: "Kids 2-4" })] }); await W.wpDone({ id: await pay() }); assertMatch(JSON.stringify(calls.find((c) => c.p.endsWith("/notes"))!.b), /Leo Kids 2-4 purple/);
} });
