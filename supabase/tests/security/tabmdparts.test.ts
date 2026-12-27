// My day's last hub parts, worked out by AMA OS (mdparts.ts). Made-up people.
import { assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const sql = testDb();
const M = await import("../../functions/_shared/mdparts.ts");
const NOW = new Date("2026-12-27T06:00:00Z"); // 5pm Sydney

Deno.test("trials just finished: only today's, ended, with nothing recorded", () => {
  const t = (iso: string, o = {}) => ({ id: "x", t: new Date(iso).getTime(), who: "Sam", loc: "Concord", cls: "Dragons", time: "4:00pm", mob: "400000001", status: "No update", ...o });
  const c = M.recNow([t("2026-12-27T05:00:00Z"), t("2026-12-27T05:30:00Z"), t("2026-12-26T05:00:00Z"), t("2026-12-27T04:00:00Z", { status: "Rec sent" }), t("2026-12-27T04:00:00Z", { walkin: true }), t("2026-12-27T04:00:00Z", { status: "Cancelled" })], NOW.getTime());
  assertEquals(c, [{ n: "Sam", s: "Concord", p: "+61400000001", d: "Trial today 4:00pm · Dragons · no recommendation recorded yet", f: "Sam" }]);
});
Deno.test("grading calls: soonest first, Mark's own and later call-backs left out", () => {
  const r = (o: Record<string, unknown>) => ({ student: "A", parent: "P", mobile: "0400 000 001", school: "Auburn", belt_from: "White", belt_to: "Yellow", grading_date: "2027-01-10", tries: 0, note: "", entry_id: "e", ...o });
  const G = M.gradeCards([r({}), r({ student: "B", grading_date: "2026-12-30", tries: 1, note: "called" }), r({ student: "C", for_admin: true }), r({ student: "D", callback_on: "2026-12-28" }), r({ student: "E", grading_date: "" })], "2026-12-27");
  assertEquals(G.map((x) => [x.card.n, x.until]), [["B", 3], ["A", 14], ["E", 99]]);
  assertEquals(G[0].card.d, "White to Yellow · grading Wed 30 Dec · called 1x · called"); assertEquals(G[0].card.p, "0400000001");
});
Deno.test({ name: "roster in the hub's shape, today's activity by name, and marks kept", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await hubSchema(sql, ["0205_myday_parts"]); assertEquals((await sql`select owner from ama_os.automations where key = 'shift_end'`)[0].owner, "hub");
  const src = async (n: string, k: string, d: unknown) => await sql`insert into ama_os.mirror (source, key, data, synced_at) values (${n}, ${k}, ${sql.json(d as never)}, now())`;
  await src("Enquiry alerts", "r2", { Name: "Zed", Sun: "8am-1pm" });
  assertEquals((await M.roster()).find((r: string[]) => r[0] === "Zed"), ["Zed", "", "", "", "", "", "", "8am-1pm"]);
  const a = (k: string, at: string, act: string) => src("Activity log", k, { When: at, Staff: "Zed", Action: act, "Family / ref": "Fam" });
  await a("r10", "2026-12-27T02:00:00.000Z", "Second"); await a("r9", "2026-12-26T20:00:00.000Z", "First"); await a("r8", "2026-12-26T10:00:00.000Z", "Yesterday"); await a("r11", "2026-12-27T03:00:00.000Z", "Signed in");
  assertEquals((await M.actsToday(NOW)).Zed, [["First", "Fam"], ["Second", "Fam"]]);
  assertEquals(await M.spamMark({ name: "Zed" }, { key: "req|zz" }, () => Promise.resolve(true)), { ok: true, kept: true });
  await sql`insert into ama_os.cache (key, data, at) values ('mydayparts_native', '{"on":true}', now()), ('mydayparts:all', '{"spam":[]}', now()) on conflict (key) do update set data = excluded.data`;
  let tagged = ""; assertEquals((await M.spamMark({ name: "Zed" }, { key: "req|yy", cid: "abcdefghijkl", name: "Y" }, (c: string) => { tagged = c; return Promise.resolve(true); })).native, true);
  assertEquals(tagged, "abcdefghijkl"); assertEquals((await M.spamKeys()).filter((x: string) => /zz|yy/.test(x)), ["req|zz", "req|yy"]);
  assertEquals((await sql`select data->'spam' as x from ama_os.cache where key = 'mydayparts:all'`)[0].x, ["req|yy"]);
  await sql`delete from ama_os.cache where key like 'mydayparts%'`; await sql`delete from ama_os.mirror where data->>'Staff' = 'Zed' or data->>'Name' = 'Zed'`;
  await sql`delete from ama_os.hub_outbox where actor = 'Zed'`; await sql`delete from ama_os.md_spam where by = 'Zed'`;
} });
Deno.test({ name: "off: the hub's copy is used and ours compared; the difference is named", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const hub = { ok: true, groups: [], roster: [] }; assertEquals(await M.partsShared(() => Promise.resolve(hub)), hub);
  assertEquals((await sql`select data->>'ok' as ok from ama_os.cache where key = 'mydayparts_check'`)[0].ok, "false"); // no trials list in the test database
  const d = M.partsDiff({ groups: [{ k: "grade", cards: [{ n: "A", d: "1" }] }], info: M.INFO }, { groups: [{ k: "grade", cards: [{ n: "B", d: "1" }] }], info: M.INFO });
  assertEquals(d, { grade: { ama: ["A|1"], hub: ["B|1"] } });
} });
