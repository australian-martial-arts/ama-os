// 23 Dec 2026 (Tate): comp a camp booking from AMA OS (wave3 campComp), on a LOCAL test database with a fake camp tab. Nothing is sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const db = testDb();
const W = await import("../../functions/_shared/wave3.ts");
const tate = { name: "Tate H", first: "tate", hubRole: "" }, bianca = { name: "Bianca X", first: "bianca", hubRole: "" };

async function setup() {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.mirror (source text, key text, data jsonb, synced_at timestamptz default now(), primary key (source, key))`;
  await db`create table if not exists ama_os.hub_outbox (id bigserial primary key, tab text, record_id text, key_col text, op text, fields jsonb, actor text, at timestamptz default now(), done_at timestamptz, result text)`;
  await db`delete from ama_os.mirror where source = 'Camp bookings'`; await db`truncate ama_os.hub_outbox`;
  const row = (r: number, d: Record<string, unknown>) => db`insert into ama_os.mirror (source, key, data) values ('Camp bookings', ${"r" + r}, ${db.json(d as never)})`;
  await row(2, { "Booking ID": "HC1", Status: "held", Child: "Ava", Total: 225, "Price per day": 75, Notes: "nut allergy" });
  await row(3, { "Booking ID": "HC1", Status: "held", Child: "Leo", Total: 150, "Price per day": 75, Notes: "" });
  await row(4, { "Booking ID": "HC2", Status: "paid", Child: "Mia", Total: 75 });
}
Deno.test("comp: Mark, Hakan and Tate only, with a reason, every child, once", async () => {
  await setup();
  assertEquals((await W.campComp(bianca, { id: "HC1", reason: "staff child" })).ok, false);
  assert(/Say why/.test(String((await W.campComp(tate, { id: "HC1", reason: "" })).error)));
  const r = await W.campComp(tate, { id: "HC1", reason: "staff child" });
  assertEquals([r.ok, r.children], [true, 2]);
  const q = await db`select record_id, key_col, op, fields from ama_os.hub_outbox order by id`;
  assertEquals(q.map((x) => [x.record_id, x.key_col, x.op]), [["2", "_row", "set"], ["3", "_row", "set"]]);
  const f = q[0].fields as Record<string, unknown>;
  assertEquals([f.Status, f.Total, f["Price per day"]], ["paid (comp)", 0, 0]);
  assert(/^nut allergy \| Comped by Tate H .* \(was \$225\): staff child$/.test(String(f.Notes)));
  assert(/Comped by Tate H .* \(was \$150\)/.test(String((q[1].fields as Record<string, unknown>).Notes)));
  assert(/already paid \(comp\)/.test(String((await W.campComp(tate, { id: "HC1", reason: "again" })).error)), "not twice (pending change counts)");
  assert(/already paid/.test(String((await W.campComp(tate, { id: "HC2", reason: "prize" })).error)), "a paid booking stays paid");
  assert(/not found/.test(String((await W.campComp(tate, { id: "NOPE", reason: "prize" })).error)));
});
Deno.test("top-up paid: Mark, Hakan and Tate only, says how, only what's owing", async () => {
  await setup();
  await db`update ama_os.mirror set data = data || '{"Top-up ref":"sq1","Top-up owing":160}' where source = 'Camp bookings' and key = 'r4'`;
  assertEquals((await W.campTopup(bianca, { id: "HC2", how: "cash" })).ok, false);
  assert(/Say how/.test(String((await W.campTopup(tate, { id: "HC2", how: "" })).error)));
  assert(/Nothing owing/.test(String((await W.campTopup(tate, { id: "HC1", how: "cash" })).error)));
  const r = await W.campTopup(tate, { id: "HC2", how: "card at the desk" });
  assertEquals([r.ok, r.paid], [true, 160]);
  const f = (await db`select fields from ama_os.hub_outbox order by id desc limit 1`)[0].fields as Record<string, unknown>;
  assert((f["Top-up paid at"] as Record<string, unknown>).$date);
  assert(/\[Top-up \$160 paid \(card at the desk\), marked by Tate H/.test(String(f.Notes)));
  assert(/Nothing owing/.test(String((await W.campTopup(tate, { id: "HC2", how: "cash" })).error)), "not twice");
  await db.end();
});
