// 27 Dec 2026: the hub's photo copying gets through every photo, including big groups saved at the same moment. The hub's own
// tkphTick_ runs here against the real list; made-up people, LOCAL test database, no network.
import { assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const L = await import("../../functions/_shared/photolist.ts"), db = testDb();
const CODE = Deno.readTextFileSync(new URL("../../../apps-script/Code.gs", import.meta.url));
const from = CODE.indexOf("\nfunction tkphTick_("), body = CODE.slice(from, CODE.indexOf("\n}\n", from) + 2);
// deno-lint-ignore no-explicit-any
type Any = any;
/** The hub's tkphTick_ as it is, with its web calls answered from `pages` (one list answer per run). */
function hubRun(props: Record<string, string>, sheet: string[], photos: Any[], asked: (since: string) => void) {
  const res = (x: Any) => ({ getContentText: () => JSON.stringify(x), getResponseCode: () => 200, getBlob: () => ({ setName: () => ({}) }) });
  const env: Any = {
    amaosOwns_: () => false, AMAOS_SYNC: { keyProp: "K" }, TKPH: { list: "list", get: "get", curProp: "C", perTick: 15 }, MHPH: { tab: "t", cols: [] }, mhphRows_: () => [], mhubEfc_: () => [{ id: "m1", student: "Ann Lee", key: "" }],
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k], setProperty: (k: string, v: string) => props[k] = v }) },
    UF_: { fetch: (u: string, o: Any) => u === "list" ? (asked(JSON.parse(o.payload).since), res({ ok: true, photos })) : u === "get" ? res({ url: "img" }) : res({}) },
    staffSheet_: () => ({ getLastRow: () => sheet.length + 1, getRange: () => ({ getValues: () => sheet.map((x) => [x]) }), appendRow: (r: string[]) => sheet.push(r[0]) }), mhphFolder_: () => ({ createFile: () => ({ getId: () => "f" }) }),
  };
  return new Function(...Object.keys(env), body + "; return tkphTick_();")(...Object.values(env));
}
Deno.test({ name: "every photo reaches the hub once, from where it is stuck now", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  await hubSchema(db);
  await db.unsafe(`drop view if exists ama_os.grading_photos; drop table if exists ama_os.grading_photos cascade;
    create table ama_os.grading_photos (photo_id text, kind text, member_key text, efc_reference text, full_name text, belt_to text, grading_date date, location text, photo_path text, photo_at timestamptz);
    insert into ama_os.grading_photos select 'student:' || md5(n::text), 'student', case when n = 40 then 'efc:gone' else 'efc:m1' end, '', 'Ann Lee', 'Red', '2026-11-29', 'Concord', n || '.jpg',
      case when n <= 23 then '2026-11-29 21:45:06.476207+00' when n <= 106 then '2026-12-05 04:02:36.113061+00' when n <= 107 then '2026-12-05 04:02:36.113999+00' else '2026-12-07 01:21:51.79+00' end::timestamptz from generate_series(1, 175) n`);
  const all = (await db`select photo_id, photo_at from ama_os.grading_photos order by photo_at, photo_id`) as Any[];
  // the old way: a time cut to the millisecond keeps giving the same 15
  const oldPage = async (since: string) => (await db`select photo_id, photo_at from ama_os.grading_photos where photo_at > ${since}::text::timestamptz order by photo_at, photo_id limit 15`) as Any[];
  const o1 = await oldPage("2026-01-01T00:00:00Z"); assertEquals((await oldPage(o1[14].photo_at.toISOString())).map((r) => r.photo_id), o1.map((r) => r.photo_id));
  // the hub as it is today: 15 copied, stuck on that time
  const sheet = all.slice(0, 15).map((r) => "tk:" + r.photo_id), props: Record<string, string> = { K: "k", C: "2026-11-29T21:45:06.476Z" };
  let runs = 0; for (; runs < 40; runs++) { const page = await L.photoList(props.C, 15); if (!page.length) break; hubRun(props, sheet, page, (s) => assertEquals(s, props.C)); }
  assertEquals(runs, 12); assertEquals(sheet.length, 174); assertEquals(new Set(sheet).size, 174); // all but the student who left
  await db.unsafe("drop table ama_os.grading_photos"); await db.end();
} });
Deno.test("markers: new, old and nonsense", () => {
  assertEquals(L.marker("2026-11-29T21:45:06.476207Z|student:ab"), { at: "2026-11-29T21:45:06.476207Z", id: "student:ab" }); assertEquals(L.marker("2026-01-01T00:00:00Z"), { at: "2026-01-01T00:00:00Z", id: "" });
  for (const x of ["", null, "x|y", "2026-01-01T00:00:00Z'; drop|"]) assertEquals(L.marker(x).at, "2000-01-01T00:00:00Z");
});
