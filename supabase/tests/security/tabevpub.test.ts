// The public events calendar without the hub (evpub.ts). Made-up people; nothing is sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const db = testDb(), E = await import("../../functions/_shared/evpub.ts");
const Y = new Date().getFullYear() + 1, D = Y + "-05-09";
const wipe = async () => { await db`delete from ama_os.mirror where source in ('Events calendar', 'Community Growth Days', 'CGD people')`; await db`delete from ama_os.hub_outbox where tab in ('Events calendar', 'Community Growth Days', 'CGD people')`; await db`delete from ama_os.cache where key like 'evbk_%' or key = 'evcal_live'`; };
const ev = (id: string, o = {}) => db`insert into ama_os.mirror (source, key, data, synced_at) values ('Events calendar', ${"r" + id}, ${db.json({ Id: id, On: "Yes", Title: "Bootcamp " + id, Kind: "bootcamp", Job: "Lead", Schools: "Concord", Start: D, End: D, Times: "10am", Booking: "Free booking", Cap: "2", Owners: '{"Concord":"Boss"}', Data: '{"notes":"private"}', ...o })}, now())`;
const book = (o = {}) => E.evBook({ id: "E1", school: "Concord", first: "Pat", last: "Test", mobile: "0400 000 001", people: [{ name: "Sam", age: "7" }], ...o });

Deno.test({ name: "events pages: public list, booking checks, places, invite link", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await hubSchema(db); await ev("1", { Id: "E1" }); await ev("2", { Id: "E2", On: "No" }); await ev("3", { Id: "E3", Booking: "Camp page" });
  const p = await E.evPub(), L = p.events as Record<string, unknown>[]; assertEquals(L.map((x) => x.id), ["E1", "E3"]); assertEquals(p.live, false);
  assert(!/private|Boss/.test(JSON.stringify(p))); // no staff notes or owners on a public page
  for (const [o, m] of [[{ id: "E2" }, "not taking bookings"], [{ id: "E3" }, "own page"], [{ school: "Auburn" }, "pick a school"], [{ mobile: "123" }, "mobile"], [{ people: [] }, "who is coming"], [{ last: "" }, "last name"], [{ website: "x" }, "try again"]] as [Record<string, unknown>, string][]) { const r = await book(o); assertEquals(r.ok, false); assert(String(r.error).includes(m), String(r.error)); }
  const t = await book(); assertEquals([t.ok, t.live], [true, false]); // test mode: marked TEST, not counted
  const rows = await db`select fields from ama_os.hub_outbox where tab = 'CGD people'`; assertEquals(rows[0].fields.Status, "TEST (not live yet)"); assertEquals((await db`select count(*)::int as n from ama_os.hub_outbox where tab = 'Community Growth Days'`)[0].n, 1);
  assertEquals(await E.evRef(t.id), { ok: true, by: "Sam", parent: "Pat" }); assertEquals(await E.evRef("' or 1=1"), { ok: true });
  await db`insert into ama_os.cache (key, data) values ('evcal_live', '{"live":true}')`;
  const both = await Promise.all([1, 2, 3].map((i) => book({ mobile: "040000001" + i }))); assertEquals(both.filter((x) => x.ok).length, 2); assertEquals(both.filter((x) => x.full).length, 1); // three at once, two places
  assertEquals(((await E.evPub()).events as Record<string, unknown>[])[0].urgency, "Full"); await wipe(); } });
Deno.test({ name: "events pages: five bookings from a mobile, then a call", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await wipe(); await ev("1", { Id: "E1" }); const r = []; for (let i = 0; i < 6; i++) r.push((await book()).ok); assertEquals(r, [true, true, true, true, true, false]); await wipe(); } });
Deno.test({ name: "staff changes: editors only, saved to the calendar, staff lists follow the new date", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await wipe(); await ev("1", { Id: "E1" }); assertEquals((await E.evSave({ name: "Mady X" }, { act: "save", id: "E1", ev: {} }))?.ok, false); assertEquals(await E.evSave({ name: "Mark L" }, { act: "msgs" }), null);
  await book(); assertEquals(await E.evSave({ name: "Mark L" }, { act: "shift", id: "E1", days: 7 }), { ok: true, id: "E1" });
  assertEquals((await E.evPub()).events && ((await E.evPub()).events as Record<string, unknown>[])[0].start, Y + "-05-16");
  assertEquals((await db`select fields->>'Date' as d from ama_os.hub_outbox where tab = 'Community Growth Days' and op = 'set'`)[0].d, "'" + Y + "-05-16");
  const c = await E.evSave({ name: "Mark L" }, { act: "dup", id: "E1" }); assert(c?.ok && c.id !== "E1"); assertEquals(((await E.evPub()).events as unknown[]).length, 1); await wipe(); } });
