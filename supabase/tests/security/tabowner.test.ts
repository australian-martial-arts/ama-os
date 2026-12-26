// 27 Dec 2026 (Tate): AMA OS's own tables become the master, one hub tab at a time (migration 0200). LOCAL test database, fake data.
// Runs the real amaos-sync function, with a stand-in for the hub that copies the queue into its "sheet" as amaosOutboxTick does.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
Deno.env.set("AMA_OS_DB_URL", url); Deno.env.set("AMAOS_SYNC_KEY", "test-key");
const db = testDb();
let handler: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handler = h; return {}; };
await import("../../functions/amaos-sync/index.ts");
const sync = async (b: unknown) => await (await handler(new Request("http://x/", { method: "POST", headers: { "x-amaos-sync-key": "test-key" }, body: JSON.stringify(b) }))).json();
const T = "Test tab";
type R = Record<string, unknown>;
let sheet: R[] = [];
const push = () => sync({ source: T, rows: sheet.map((d, i) => ({ key: "r" + (i + 2), data: Object.fromEntries(Object.entries(d).filter(([, v]) => v !== "")) })) });
async function hubTick() { // the hub's amaosOutboxTick
  const { items } = await sync({ outbox: "take" }) as { items: { id: number; tab: string; op: string; record_id: string; key_col: string; fields: R }[] };
  const done: R[] = [];
  for (const it of items) {
    const f = Object.fromEntries(Object.entries(it.fields).map(([k, v]) => [k, v && typeof v === "object" ? String((v as R).$date ?? (v as R).$day) : v]));
    if (it.op === "add") sheet.push({ ...f, [it.key_col]: it.record_id });
    else { const i = it.key_col === "_row" ? Number(it.record_id) - 2 : sheet.findIndex((r) => String(r[it.key_col]) === it.record_id);
      if (!sheet[i]) { done.push({ id: it.id, result: "Row not found" }); continue; }
      if (it.op === "delete") sheet.splice(i, 1); else for (const [k, v] of Object.entries(f)) sheet[i][k] = it.op === "append" ? String(sheet[i][k] ?? "") + v : v; }
    done.push({ id: it.id, result: "ok" });
  }
  await sync({ outbox: "done", done }); return items.length;
}
const q = (op: string, id: string, f: R, kc = "ID") => db`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${T}, ${id}, ${kc}, ${op}, ${db.json(f as never)}, 'Test')`;
const mine = async () => (await db`select key, data from ama_os.mirror where source = ${T} order by substring(key from 2)::int`).map((r) => ({ k: r.key, ...r.data }));
const move = async (o: string) => (await db`select ama_os.tab_move(${T}, ${o}, 'Test') as r`)[0].r;

async function setup() {
  await db.unsafe("drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.staff (email text primary key, name text, role text, preview boolean, active boolean, phone text, hub_role text, synced_at timestamptz, updated_at timestamptz);");
  for (const f of ["0005_mirror", "0012_records", "0021_hub_outbox", "0023_outbox_append", "0057_mirror_cols", "0078_outbox_ops", "0200_tab_owner", "0202_feeds"])
    await db.unsafe(Deno.readTextFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
  sheet = [{ ID: "a", Name: "One", Notes: "x" }, { ID: "b", Name: "Two" }];
  await push();
}
Deno.test({ name: "a tab the hub owns works as before", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup();
  await q("set", "a", { Name: "Uno" });
  assertEquals((await mine())[0].Name, "One"); // laid on top by tab() until the hub copies it
  assertEquals(await hubTick(), 1); await push();
  assertEquals((await mine())[0].Name, "Uno");
} });
Deno.test({ name: "owned: changes land at once, once, and still reach the sheet", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup(); assertEquals(await move("amaos"), "ok");
  await q("append", "a", { Notes: "+y" }); await q("add", "c", { Name: "Three", "New PIN": "1234", At: { $date: "2026-12-26T22:30:00.000Z" }, Day: { $day: "2026-07-01" }, Empty: "" });
  await q("set", "3", { Name: "" }, "_row");
  assertEquals(await mine(), [{ k: "r2", ID: "a", Name: "One", Notes: "x+y" }, { k: "r3", ID: "b" }, { k: "r4", ID: "c", Name: "Three", At: "2026-12-27T09:30:00+11:00", Day: "2026-07-01T00:00:00+10:00" }]);
  assertEquals((await db`select count(*)::int n from ama_os.hub_outbox where done_at is null`)[0].n, 0); // nothing for readers to lay on top twice
  assertEquals((await push()).owned, true); assertEquals((await mine()).length, 3); // the hub's older copy doesn't undo it
  assertEquals(await hubTick(), 3); assertEquals(await hubTick(), 0);
  assertEquals(sheet[0].Notes, "x+y"); assertEquals(sheet[2].Name, "Three");
  delete sheet[2]["New PIN"]; await push();
  assertEquals((await db`select drift from ama_os.tab_owner where tab = ${T}`)[0].drift, null); // same both sides
} });
Deno.test({ name: "owned: something in the hub still writing is noticed and not taken in", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup(); await move("amaos");
  sheet[1].Name = "Changed in the hub"; sheet.push({ ID: "z" }); await push();
  const d = (await db`select drift from ama_os.tab_owner where tab = ${T}`)[0].drift;
  assertEquals([d.hubOnly, d.changed, d.cols], [1, 1, ["Name"]]);
  assert(!JSON.stringify(d).includes("Changed")); assertEquals((await mine())[1].Name, "Two");
} });
Deno.test({ name: "owned: deleting keeps row numbers in step; a missing row fails the save", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup(); await move("amaos");
  await q("delete", "a", {}); await q("set", "2", { Name: "Second" }, "_row");
  assertEquals(await mine(), [{ k: "r2", ID: "b", Name: "Second" }]);
  await hubTick(); assertEquals(sheet, [{ ID: "b", Name: "Second" }]);
  await assertRejects(() => q("set", "nope", { Name: "x" }).then((x) => x));
} });
Deno.test({ name: "handing over and back only when both sides are level", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup(); await q("set", "a", { Name: "W" });
  assert(/waiting/.test(await move("amaos"))); await hubTick();
  assert(/since our last change/.test(await move("amaos"))); await push(); assertEquals(await move("amaos"), "ok");
  await q("set", "a", { Name: "V" }); assert(/still being copied/.test(await move("hub")));
  await hubTick(); assertEquals(await move("hub"), "ok"); await push(); assertEquals((await mine())[0].Name, "V");
  await db`update ama_os.mirror_runs set at = now() - interval '1 hour'`; assert(/35 minutes/.test(await move("amaos")));
} });
Deno.test({ name: "two people adding at once both land", sanitizeResources: false, sanitizeOps: false, fn: async () => {
  await setup(); await move("amaos"); await Promise.all(Array.from({ length: 10 }, (_, i) => q("add", "n" + i, { Name: "N" + i })));
  assertEquals((await mine()).length, 12); await db`select ama_os.tab_beat()`; await db.end();
} });
