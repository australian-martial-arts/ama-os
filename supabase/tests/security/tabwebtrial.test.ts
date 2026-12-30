// 30 Dec 2026: the public trial page's booking, against a faked GHL (nothing leaves the test): test mode books nothing, a known family is
// never written over, a double tap is one booking, and anything that doesn't finish lands on Calls to return.
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres"); Deno.env.set("GHL_TOKEN", "test");
const dayAt = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(Date.now() + n * 864e5));
const D1 = dayAt(20), D2 = dayAt(21), D3 = dayAt(22), SLOT = D1 + "T16:00:00+11:00"; // D2 is a closed day; 22 days on is past the Christmas break
// deno-lint-ignore no-explicit-any
let calls: { m: string; p: string; b: any }[] = [], contact: Record<string, unknown> | null = null, appts: unknown[] = [], bookCode = 201;
globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const u = new URL(String(input)), m = init?.method ?? "GET", b = init?.body ? JSON.parse(String(init.body)) : null, j = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
  if (u.hostname !== "services.leadconnectorhq.com") throw new Error("outside request " + u.hostname); if (m !== "GET") calls.push({ m, p: u.pathname, b }); await Promise.resolve();
  if (u.pathname === "/calendars/groups") return j({ groups: [{ id: "g", name: "Trials - Marrickville" }] });
  if (u.pathname === "/calendars/") return j({ calendars: [{ id: "cal1", name: "Book a Trial | Marrickville | Dragons (6-8 years)", groupId: "g" }, { id: "calw", name: "Book a Trial | Marrickville | Women's Only Class", groupId: "g" }, { id: "od", name: "Open Day | Marrickville | Dragons", groupId: "g" }] });
  if (u.pathname.endsWith("/free-slots")) return j({ [D1]: { slots: [SLOT] }, [D2]: { slots: [D2 + "T16:00:00+11:00"] }, [D3]: { slots: [D3 + "T16:00:00+11:00"] } });
  if (u.pathname.includes("/customFields/")) return j({ customField: { picklistOptions: ["Confidence"] } });
  if (u.pathname === "/contacts/search/duplicate") return j({ contact });
  if (u.pathname === "/contacts/upsert") return j({ contact: { id: "c1" } });
  if (u.pathname.endsWith("/appointments") && m === "GET") return j({ events: appts });
  if (u.pathname === "/calendars/events/appointments") return j({ id: "ev" + calls.length }, bookCode);
  if (u.pathname.startsWith("/contacts/c1")) return j({ contact });
  return j({}, 404);
};
const db = testDb(), o = { sanitizeOps: false, sanitizeResources: false };
await hubSchema(db, ["0222_class_passes", "0223_friend_links"]); await db.unsafe(`create table if not exists ama_os.settings (key text primary key, value text); create table if not exists ama_os.connections (name text, value text);
  create table if not exists ama_os.audit (id bigserial, actor text not null, actor_login text, role text, action text not null, detail jsonb);
  create table if not exists ama_os.callbacks (id bigserial, at timestamptz default now(), name text, mobile text, school text, topic text, students text, details text, source text, status text default 'open')`);
await db`insert into ama_os.mirror (source, key, data) values ('Closed dates', 'r1', ${db.json({ Date: D2, Reason: "Test" })})`;
const W = await import("../../functions/_shared/webtrial.ts"), FL = await import("../../functions/_shared/friendlink.ts"), T = await import("../../functions/_shared/trialmsg.ts"), RB = await import("../../functions/_shared/rebooktexts.ts");
const BORN = (a: number) => { const d = new Date(Date.now() - 100 * 864e5); return (d.getUTCFullYear() - a) + d.toISOString().slice(4, 10).replace("02-29", "02-28"); };
const kid = (first = "Leo") => ({ first, last: "Ng", dob: BORN(7), medical: "", calendarId: "cal1", slot: SLOT });
let n = 0; const ask = (x: Record<string, unknown> = {}) => W.wtBook({ first: "Sam", last: "Ng", mobile: "04000001" + String(10 + n), email: "sam@example.com", consent: true, key: "k" + n++, students: [kid()], ...x }, "ip" + n);
const reset = () => { calls = []; contact = null; appts = []; bookCode = 201; }, booked = () => calls.filter((c) => c.p === "/calendars/events/appointments"), upsert = () => calls.find((c) => c.p === "/contacts/upsert")!.b;
const backs = async () => { const r = await db`select details from ama_os.callbacks order by id`; await db`truncate ama_os.callbacks`; return r.map((x) => String(x.details)); };

Deno.test({ name: "only trial classes are shown, without closed days", ...o, fn: async () => {
  const i = await W.wtInfo(); assertEquals(i.test, true); assertEquals(i.schools.map((x) => [x.name, x.classes.map((c) => c.id)]), [["Marrickville", ["cal1", "calw"]]]);
  const t = await W.wtTimes({ calendarId: "cal1" }) as { days: { d: string }[] }; assertEquals(t.days.map((d) => d.d), [D1, D3]); assertEquals((await W.wtTimes({ calendarId: "od" })).ok, false);
} });
Deno.test({ name: "test mode checks everything and books nothing", ...o, fn: async () => { reset(); const r = await ask(); assertEquals([r.ok, r.test, (r.friends as unknown[]).length], [true, true, 1]); assertEquals(calls, []); } });
Deno.test({ name: "a new family is booked, and shows as an online booking to confirm", ...o, fn: async () => {
  await db`insert into ama_os.settings values ('trial_page', 'on')`; reset(); const r = await ask({ why: "Confidence", students: [kid(), kid("Mia")] }); assertEquals([r.ok, r.missed, (r.friends as unknown[]).length], [true, [], 1]);
  assertEquals(booked().map((c) => c.b.title), ["Leo Ng - Dragons (6-8 years) trial", "Mia Ng - Dragons (6-8 years) trial"]); assertEquals([upsert().firstName, upsert().email, upsert().source], ["Sam", "sam@example.com", "Website trial page"]);
  assertMatch(calls.find((c) => c.p.endsWith("/notes"))!.b.body, /Booked online by the family\. Leo: age 7\./); assertMatch(calls.find((c) => c.p.endsWith("/notes"))!.b.body, new RegExp("Date of birth: Leo " + BORN(7))); assertEquals((await db`select 1 from ama_os.hub_outbox`).length, 0); assertEquals(await backs(), []);
} });
Deno.test({ name: "a family we know keeps its own name, email and source", ...o, fn: async () => {
  reset(); contact = { id: "c1", firstName: "Kim", lastName: "Lee", email: "kim@example.com", source: "Facebook" }; assertEquals((await ask()).ok, true); assertEquals([upsert().firstName, upsert().lastName, upsert().email, upsert().source], ["Kim", "Lee", "kim@example.com", "Facebook"]);
  assertMatch(calls.find((c) => c.p.endsWith("/notes"))!.b.body, /Name typed: Sam Ng\. Email typed: sam@example\.com\./);
} });
Deno.test({ name: "a double tap and a retry are one booking", ...o, fn: async () => {
  reset(); const x = { key: "same", mobile: "0400000200" }, r = await Promise.all([ask(x), ask(x)]); assert(r.some((y) => y.ok)); // the other tap gets the same answer, or "still saving"
  assertEquals((await ask(x)).ok, true); assertEquals(booked().length, 1);
} });
Deno.test({ name: "already booked: nothing new, no details given away, and a call to return", ...o, fn: async () => {
  reset(); appts = [{ id: "e", startTime: D3 + " 16:00:00", appointmentStatus: "confirmed", calendarId: "cal1" }]; const r = await ask(); assertEquals([r.ok, r.dup], [false, true]); assert(!/Dragons|16:00|4:00/.test(String(r.error))); assertEquals(booked().length, 0); assertEquals((await backs()).length, 1);
} });
Deno.test({ name: "GHL says no: the family is told, and staff get their details", ...o, fn: async () => {
  reset(); bookCode = 400; const r = await ask(); assertEquals([r.ok, r.call], [false, true]); assertMatch((await backs())[0], /didn't finish.*Leo: Dragons/);
} });
Deno.test({ name: "a time that isn't free, a closed day, the wrong age and the spam trap are refused", ...o, fn: async () => {
  reset(); for (const slot of [D1 + "T17:00:00+11:00", D2 + "T16:00:00+11:00"]) assertEquals((await ask({ students: [{ ...kid(), slot }] })).gone, true); assertEquals((await ask({ students: [{ ...kid(), dob: BORN(12) }] })).ok, false); assertEquals((await ask({ website: "x" })).ok, false); assertEquals((await ask({ students: [{ ...kid(), calendarId: "od" }] })).ok, false); assertEquals(booked().length, 0);
} });
Deno.test({ name: "one mobile can't be used over and over", ...o, fn: async () => { reset(); let r; for (let i = 0; i < 8; i++) r = await ask({ mobile: "0400000300", students: [{ ...kid(), dob: BORN(12) }] }); assertMatch(String(r!.error), /few tries/); } });

Deno.test({ name: "bring a friend: the link opens on the same class and time, gives nothing private, and staff see who sent them", ...o, fn: async () => {
  await db`truncate ama_os.friend_links`; reset(); const r = await ask({ last: "Secret" }), code = String((r.friends as { url: string }[])[0].url).split("?f=")[1], i = await FL.friendInfo(code); assertEquals([i.first, i.calendarId, new Date(String(i.slot)).getTime(), i.slot2], ["Sam", "cal1", Date.parse(SLOT), ""]); assert(!/Secret|Leo|0400|@|c1/.test(JSON.stringify({ ...i, calendarId: "" })), "only a first name");
  assertEquals((await FL.friendInfo("' or 1=1")).ok, false); reset(); await db`update ama_os.friend_links set event_id = event_id || '-first'`; assertEquals((await ask({ first: "Kim", friend: code })).ok, true); const notes = calls.filter((c) => c.p.endsWith("/notes")).map((c) => c.b.body).join("\n"); assertMatch(notes, /Referred by: Sam Secret/); assertMatch(notes, /\$50 off sign up each/);
  reset(); assertEquals((await ask({ friend: "zzzzzzzzzz" })).ok, true, "a bad link never stops a booking");
} });
Deno.test({ name: "the link stays out of texts until Mark's OK, and while its page is in preview", ...o, fn: async () => {
  const L = { kind: "trial" as const, calendarId: "cal1", slot: SLOT, first: "Sam", eventId: "evtxt" }; assertEquals(await FL.textLink(L), ""); await db`insert into ama_os.settings values ('friend_link', 'on')`; const a = await FL.textLink(L); assertMatch(a, /^https:\/\/ama-os\.train-ama\.com\/trial\/\?f=[a-z2-9]{10}$/); assertEquals(await FL.textLink(L), a, "the same booking keeps its link");
  assertEquals(await FL.textLink({ ...L, kind: "pass", eventId: "evp" }), ""); assertEquals(await FL.textLink({ ...L, calendarId: "od", eventId: "evo" }), ""); await db`update ama_os.settings set value = 'off' where key = 'trial_page'`; assertEquals(await FL.textLink(L), ""); await db`update ama_os.settings set value = 'on' where key = 'trial_page'`;
  const t = Date.parse(SLOT); assertEquals(T.bookedSms("Sam", "Leo", "Marrickville", t).split("sign up! ")[1], "Any questions, just reply."); assertMatch(T.bookedSms("Sam", "Leo", "Marrickville", t, a), /same class here: https/); assertMatch(T.bookedEmail("Sam", "Leo", "Marrickville", t), /Just reply with their name/); assert(T.bookedEmail("Sam", "Leo", "Marrickville", t, a).includes('href="' + a + '"'));
  for (const k of ["day3", "day14", "monthly", "cancelled"] as const) assert(!/trial/i.test(RB.passRebookText(k, "Leo Ng", "Sam Ng", "Marrickville")));
} });
Deno.test({ name: "only website bookings far ahead get the early confirmation", ...o, fn: async () => { await db`truncate ama_os.friend_links`; reset(); await ask(); await FL.makeLink({ kind: "trial", calendarId: "cal1", slot: SLOT, first: "Kim", eventId: "staff1" }); const w = await FL.webEvents(); assertEquals([w.size, w.has("staff1")], [1, false]); } });
Deno.test({ name: "the women's class needs female, whatever the page sends", ...o, fn: async () => {
  reset(); for (const x of [{}, { gender: "Male" }, { gender: "x" }, { gender: "Female" }]) { const r = await ask({ students: [{ ...kid(), dob: "", calendarId: "calw", ...x }] }); assertEquals(r.ok, (x as { gender?: string }).gender === "Female", JSON.stringify(r)); } assertEquals(booked().length, 1);
  assertEquals((await ask({ students: [{ ...kid(), dob: BORN(12), gender: "Female", calendarId: "calw" }] })).ok, false);
} });
