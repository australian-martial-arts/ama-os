// 2 Jan 2027: the joining form's student photo step (_shared/joinphoto.ts): what is accepted, who sees it, and that a photo only ever
// lands on the right student, and never over a newer one. Fake data.
import { assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const J = await import("../../functions/_shared/joinphoto.ts"), opt = { sanitizeOps: false, sanitizeResources: false };
const jpg = (n: number) => { const b = new Uint8Array(900).fill(n); b.set([0xff, 0xd8, 0xff]); return b; }, url = (b: Uint8Array, t = "jpeg") => "data:image/" + t + ";base64," + btoa(String.fromCharCode(...b));
const mem = (id: string, name: string, mob = "0400 000 001") => ({ "Member ID": id, Student: name, Mobile: mob, Reference: "R" + id, school: "Concord" });

Deno.test("student photo: only real JPEGs are taken, one place per student", () => {
  const r = J.readPhotos([url(jpg(1)), "", url(jpg(2), "svg+xml"), url(jpg(3))], 3); assertEquals(r.map((x) => !!x), [true, false, false]);
  assertEquals(J.readPhotos([url(new Uint8Array(900).fill(60))], 1), [null]); assertEquals(J.readPhotos(["data:image/jpeg;base64," + "A".repeat(600000)], 1), [null]);
  assertEquals(J.readPhotos("x", 2), [null, null]); assertEquals(J.readPhotos(undefined, 1), [null]);
});
Deno.test("student photo: matched by mobile and name, never a guess", () => {
  const L = [mem("1", "Leo Ng"), mem("2", "Mia Ng"), mem("3", "Leo Ng", "0400 000 009")], who = (name: string, m9 = "400000001") => J.memberFor({ name, m9 }, L)?.["Member ID"] ?? null;
  assertEquals([who("leo  ng"), who("Mia Tran"), who("Sam Ng"), who("Leo Ng", ""), who("Leo Ng", "400000555"), who("")], ["1", "2", null, null, null, null]);
  assertEquals(J.memberFor({ name: "Leo Ng", m9: "400000001" }, [mem("1", "Leo Ng"), mem("7", "Leo Ng")]), null); // two the same: wait, don't guess
});
Deno.test({ name: "student photo: waits until the student is in EFC, goes on their profile once, never over a newer one; switch", ...opt, fn: async () => {
  const db = testDb();
  try {
    await hubSchema(db); await db.unsafe("create table ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz)");
    const mig = (f: string) => Deno.readTextFileSync(new URL("../../migrations/" + f, import.meta.url));
    await db.unsafe(mig("0027_profile_photos.sql").split("create or replace function")[0]); await db.unsafe(mig("0239_join_photos.sql"));
    assertEquals([await J.photoOn(true), await J.photoOn(false)], [true, false]); await db`update ama_os.settings set value = 'on'`; assertEquals(await J.photoOn(false), true); await db`update ama_os.settings set value = 'off'`; assertEquals(await J.photoOn(true), false);
    assertEquals(await J.savePhotos("c1", { names: ["Leo Ng", "Mia Ng", "Sam Ng"], phone: "0400 000 001", school: "Concord" }, [jpg(1), jpg(2), null]), 2);
    assertEquals(await J.placePhotos([]), { waiting: 2, placed: 0 });
    await db`insert into ama_os.profile_photos (member_key, img, src_updated_at) values ('efc:2', ${jpg(9)}, now() + interval '1 hour')`;
    assertEquals(await J.placePhotos([mem("1", "Leo Ng"), mem("2", "Mia Ng")]), { waiting: 0, placed: 2 });
    const r = await db`select member_key, name_key, m9, school, get_byte(img, 10) b from ama_os.profile_photos order by 1`;
    assertEquals(r.map((x) => [x.member_key, x.b]), [["efc:1", 1], ["efc:2", 9]]); assertEquals([r[0].name_key, r[0].m9, r[0].school], ["leo ng", "400000001", "Concord"]);
    assertEquals((await db`select count(*)::int n from ama_os.join_photos where img is null and placed_at is not null`)[0].n, 2); assertEquals(await J.placePhotos([mem("1", "Leo Ng")]), { waiting: 0, placed: 0 });
  } finally { await db.end(); }
} });
