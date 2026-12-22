// 22 Dec 2026 (back-button review, case 1): Back from Square, then "Book and pay" again, must reuse the open checkout, not make a second one.
// Local test database only (fake data); camp.ts is loaded with AMA_OS_DB_URL pointed at it.
import { assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

Deno.test("camp: the same booking sent twice reuses its checkout", async () => {
  const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
  const db = testDb(); Deno.env.set("AMA_OS_DB_URL", url);
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.camp_checkouts (booking_id text primary key, at timestamptz not null default now(), status text not null default 'checkout',
    parent text not null default '', mobile text not null default '', total numeric, order_id text not null default '', link text not null default '', rows jsonb not null default '[]')`;
  await db`truncate ama_os.camp_checkouts`;
  const C = await import("../../functions/_shared/camp.ts"), H = C.CAMP.headers, row = (child: string, days: string) => H.map((h: string) => h === "Child" ? child : h === "Days" ? days : "");
  const out = [row("Test Kid", "2027-01-05, 2027-01-06")];
  await db`insert into ama_os.camp_checkouts (booking_id, mobile, total, link, rows) values ('HCTEST1', '0400000000', 180, 'https://pay.example/1', ${db.json(out)})`;
  assertEquals(await C.sameCheckout("0400000000", 180, [row("test kid", "2027-01-05, 2027-01-06")]), { id: "HCTEST1", link: "https://pay.example/1" });
  assertEquals(await C.sameCheckout("0400000000", 180, [row("Test Kid", "2027-01-07")]), null, "different days: a new checkout");
  assertEquals(await C.sameCheckout("0400000001", 180, out), null, "another family: a new checkout");
  await db`update ama_os.camp_checkouts set at = now() - interval '3 hours'`;
  assertEquals(await C.sameCheckout("0400000000", 180, out), null, "older than 2 hours: a new checkout");
  await db.end(); const A = await import("../../functions/_shared/amaos.ts"); await A.sql.end();
});
