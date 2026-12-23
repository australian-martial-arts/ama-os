// 23 Dec 2026 (Tate): Parents' Night Out bookings in AMA OS (_shared/pno.ts), on a LOCAL test database. No Square, nothing sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.env.delete("SQUARE_TOKEN");
const db = testDb();
const P = await import("../../functions/_shared/pno.ts");
const tate = { name: "Tate H" }, laurie = { name: "Laurie M" }, nobody = { name: "Sam Smith" };

async function setup(open = false) {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.cache (key text primary key, data jsonb, at timestamptz default now())`;
  await db`create table if not exists ama_os.settings (key text primary key, value jsonb, set_by text, set_at timestamptz default now())`;
  await db`create table if not exists ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text not null default 'hub', moved_at timestamptz, moved_by text)`;
  await db`create table if not exists ama_os.flow_sends (key text primary key, flow text, record_id text, kind text, channel text, to_who text, subject text, body text, status text, result text, tries int default 0, at timestamptz default now())`;
  await db`create table if not exists ama_os.hub_outbox (id bigserial primary key, tab text, record_id text, key_col text, op text, fields jsonb, actor text, done_at timestamptz, result text)`;
  await db`drop table if exists ama_os.pno_bookings`; await db`drop table if exists ama_os.pno_nights`;
  const m = Deno.readTextFileSync(new URL("../../migrations/0184_pno_native.sql", import.meta.url)).split("-- Texts and emails")[0].replace(/grant [^;]*;/g, "");
  await db.unsafe(m); await db`truncate ama_os.hub_outbox`; await db`delete from ama_os.flow_sends`; await db`delete from ama_os.cache`;
  await db`update ama_os.pno_nights set date = (now() at time zone 'Australia/Sydney')::date + 30, open = ${open}`;
}
const fam = (o: Record<string, unknown> = {}) => ({ first: "Sarah", last: "Smith", mobile: "0412 345 678", email: "sarah@example.com", emergency: "Aunty, 0400 111 222",
  kids: [{ name: "Leo Smith", age: 7, member: "No", allergies: "peanuts" }, { name: "Mia Smith", age: 5, member: "Yes" }], ...o });

Deno.test("closed night: info says not live, booking refused unless preview, preview makes TEST rows only", async () => {
  await setup(false);
  const i = await P.pnoInfo() as Record<string, unknown>;
  assertEquals([i.live, i.date !== undefined, i.title], [false, true, "Valentine's Parents' Night Out"]);
  assertEquals((await P.pnoBook(fam()) as Record<string, unknown>).notLive, true);
  const r = await P.pnoBook(fam({ preview: true })) as Record<string, unknown>;
  assertEquals([r.ok, r.live, r.pay], [true, false, ""]);
  const rows = await db`select status, child, allergies from ama_os.pno_bookings order by row_no`;
  assertEquals(rows.map((x) => [x.status, x.child, x.allergies]), [["TEST", "Leo Smith", "peanuts"], ["TEST", "Mia Smith", ""]]);
  assertEquals((await db`select count(*)::int n from ama_os.hub_outbox`)[0].n, 0, "tests never go to the hub");
});
Deno.test("checks: names, mobile, email, emergency, ages", async () => {
  await setup(false);
  assert(/first and last/.test(String((await P.pnoBook(fam({ preview: true, last: "" }))).error)));
  assert(/Australian mobile/.test(String((await P.pnoBook(fam({ preview: true, mobile: "12345" }))).error)));
  assert(/valid email/.test(String((await P.pnoBook(fam({ preview: true, email: "x" }))).error)));
  assert(/emergency/.test(String((await P.pnoBook(fam({ preview: true, emergency: "" }))).error)));
  assert(/ages 3 to 12/.test(String((await P.pnoBook(fam({ preview: true, kids: [{ name: "Big Kid", age: 14 }] }))).error)));
});
Deno.test("open night without Square: no booking is left half made", async () => {
  await setup(true);
  const r = await P.pnoBook(fam()) as Record<string, unknown>;
  assertEquals(r.ok, false); assert(/payment page/.test(String(r.error)));
  assertEquals((await db`select distinct status from ama_os.pno_bookings`).map((x) => x.status), ["not paid - closed"], "no places held");
});
Deno.test("staff: view, cash and comp for admins, copy to the hub as Booked with texts marked, cancel follows", async () => {
  await setup(true);
  await db`insert into ama_os.pno_bookings (booking_id, night_id, status, parent_first, parent_last, mobile, email, child, age, member, emergency, price) values
    ('PX1223AAAAA', 'val2027', 'checkout', 'Sarah', 'Smith', '0412345678', 's@x.com', 'Leo Smith', 7, 'No', 'Aunty', 60),
    ('PX1223AAAAA', 'val2027', 'checkout', 'Sarah', 'Smith', '0412345678', 's@x.com', 'Mia Smith', 5, 'Yes', 'Aunty', 60),
    ('PX1223BBBBB', 'val2027', 'checkout', 'Jo', 'Lee', '0412000000', 'j@x.com', 'Ava Lee', 6, 'No', 'Nan', 60)`;
  assertEquals((await P.pnoStaff(nobody, {}) as Record<string, unknown>).ok, false);
  const L = await P.pnoStaff(laurie, {}) as Record<string, unknown>;
  assertEquals([L.ok, L.admin, (L.rows as unknown[]).length, L.taken], [true, true, 3, 3]);
  assertEquals((await P.pnoStaff({ name: "Sarah K" }, {}) as Record<string, unknown>).admin, false, "Sarah can look, not change");
  assert(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(String((L.words as Record<string, unknown>).confirm)), "no emoji in the text");
  assert(/Red and pink outfits welcome\./.test(String((L.words as Record<string, unknown>).confirm)));
  assertEquals((await P.pnoStaff({ name: "Sarah K" }, { act: "cash", id: "PX1223AAAAA" }) as Record<string, unknown>).ok, false);
  assert(/Say why/.test(String((await P.pnoStaff(tate, { act: "comp", id: "PX1223BBBBB" }) as Record<string, unknown>).error)));
  assertEquals((await P.pnoStaff(tate, { act: "cash", id: "PX1223AAAAA" }) as Record<string, unknown>).n, 2);
  assertEquals((await P.pnoStaff(tate, { act: "comp", id: "PX1223BBBBB", reason: "staff child" }) as Record<string, unknown>).ok, true);
  const b = await db`select status, price from ama_os.pno_bookings order by row_no`;
  assertEquals(b.map((x) => [x.status, x.price]), [["paid (cash)", 60], ["paid (cash)", 60], ["paid (comp)", 0]]);
  const o = await db`select tab, record_id, key_col, op, fields from ama_os.hub_outbox order by id`;
  assertEquals(o.map((x) => [x.tab, x.key_col, x.op]), [["PNO bookings", "Id", "add"], ["PNO bookings", "Id", "add"], ["PNO bookings", "Id", "add"]]);
  const f = o[0].fields as Record<string, unknown>, d = JSON.parse(String(f.Data));
  assertEquals([f["Event id"], f.Status, f.Name, f.Mobile, d.texts, d.paid], ["PNMXZJXAZ9", "Booked", "Leo Smith", "'0412345678", "AMA OS", "Paid"]);
  assert(/already|isn't waiting/.test(String((await P.pnoStaff(tate, { act: "cash", id: "PX1223AAAAA" }) as Record<string, unknown>).error)), "not twice");
  await P.pnoStaff(tate, { act: "cancel", id: "PX1223BBBBB", reason: "sick" });
  const c = await db`select op, fields from ama_os.hub_outbox where op = 'set'`;
  assertEquals(c.map((x) => (x.fields as Record<string, unknown>).Status), ["Cancelled"]);
  assertEquals((await P.pnoRef("PX1223AAAAA") as Record<string, unknown>).kids, ["Leo", "Mia"]);
});
Deno.test("staff add: cash and card are paid straight away, comp only for Mark, Hakan and Tate, a link needs Square", async () => {
  await setup(false);
  const add = { act: "add", first: "Kim", last: "Ng", mobile: "0412 111 222", kids: [{ name: "Zoe Ng", age: 6 }, { name: "Ben Ng", age: 9 }] };
  assertEquals((await P.pnoStaff(nobody, { ...add, pay: "cash" }) as Record<string, unknown>).ok, false);
  assert(/how they're paying/.test(String((await P.pnoStaff(laurie, add) as Record<string, unknown>).error)));
  assert(/age/.test(String((await P.pnoStaff(laurie, { ...add, pay: "cash", kids: [{ name: "Big", age: 15 }] }) as Record<string, unknown>).error)));
  const r = await P.pnoStaff(laurie, { ...add, pay: "cash" }) as Record<string, unknown>;
  assertEquals([r.ok, r.total], [true, 120]);
  const rows = await db`select status, paid_how, price from ama_os.pno_bookings where booking_id = ${String(r.id)}`;
  assertEquals(rows.map((x) => x.status), ["paid (cash)", "paid (cash)"]); assert(/Cash, Laurie M/.test(String(rows[0].paid_how)));
  assertEquals((await db`select count(*)::int n from ama_os.hub_outbox where tab = 'PNO bookings'`)[0].n, 2, "copied to the hub");
  assertEquals((await P.pnoStaff(laurie, { ...add, pay: "card" }) as Record<string, unknown>).ok, true);
  assert(/Only Mark, Hakan or Tate/.test(String((await P.pnoStaff(laurie, { ...add, pay: "comp", reason: "x" }) as Record<string, unknown>).error)));
  assertEquals((await P.pnoStaff(tate, { ...add, pay: "comp", reason: "staff child" }) as Record<string, unknown>).total, 0);
  const l = await P.pnoStaff(laurie, { ...add, pay: "link" }) as Record<string, unknown>;
  assertEquals(l.ok, false); assert(/Square/.test(String(l.error)));
  assertEquals((await db`select count(*)::int n from ama_os.flow_sends where kind = 'confirm'`)[0].n >= 1, true, "confirmation recorded (not sent: texts not owned)");
  assertEquals((await db`select count(*)::int n from ama_os.flow_sends where status = 'sent'`)[0].n, 0, "nothing sent");
});
Deno.test("open bookings: Mark or Tate only", async () => {
  await setup(false);
  assertEquals((await P.pnoStaff({ name: "Hakan K" }, { act: "open", on: true }) as Record<string, unknown>).ok, false);
  assertEquals((await P.pnoStaff(tate, { act: "open", on: true }) as Record<string, unknown>).open, true);
  assertEquals((await P.pnoInfo() as Record<string, unknown>).live, true);
});
