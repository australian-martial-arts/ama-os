// 2 Jan 2027: Little Dragons go up by themselves once they have the stripes (_shared/ldbelts.ts). Invented children.
import { assertEquals as eq } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.test("Little Dragons go up when they have the stripes", { sanitizeOps: false, sanitizeResources: false }, async (t) => {
  const db = testDb(); await hubSchema(db);
  await db.unsafe("create table if not exists ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz default now())");
  await db.unsafe(Deno.readTextFileSync(new URL("../../migrations/0174_ld_belts.sql", import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
  await db.unsafe(Deno.readTextFileSync(new URL("../../migrations/0241_ld_efc.sql", import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
  const L = await import("../../functions/_shared/ldbelts.ts");
  const kid = (id: string, belt: number, adj: number) => db`insert into ama_os.ld_belts (member_id, name, school, belt, adj, since) values (${id}, ${"Kid " + id}, 'Concord', ${belt}, ${adj}, now() - interval '9 days')`;
  const cls = (id: string, n: number) => db`insert into ama_os.ld_classes (member_id, session_id, ymd, class_at) select ${id}, 's' || g, current_date - 1, now() - interval '1 day' from generate_series(1, ${n}) g`;
  const at = async (id: string) => { const [k] = await L.ldKids([id]); return [k.beltName, k.stripes, k.up, k.ready]; };
  await kid("a", 0, 7); await cls("a", 2); await kid("b", 0, 7); await kid("c", 8, 26); await kid("m", 9, 90); await kid("z", 1, 10); await cls("z", 1);
  await t.step("two runs at once promote once, and spare stripes carry over", async () => {
    await Promise.all([L.autoUp(), L.autoUp(), L.autoUp()]);
    eq(await at("a"), ["Yellow", 1, true, false]); eq(await at("b"), ["White", 7, false, false]); eq(await at("c"), ["Little Dragon Master Belt", 0, true, false]); eq(await at("m"), ["Little Dragon Master Belt", 90, false, false]);
    eq(Number((await db`select count(*) from ama_os.ld_belt_log`)[0].count), 2); eq((await L.autoUp()).length, 0);
  });
  await t.step("a class that arrives late still counts", async () => { await db`insert into ama_os.ld_classes (member_id, session_id, ymd, class_at) values ('a', 'late', current_date - 2, now() - interval '2 days')`; eq(await at("a"), ["Yellow", 2, true, false]); });
  await t.step("New belt goes the next day; a night one stays for the next class", async () => {
    await db`update ama_os.ld_belt_log set at = ((now() at time zone 'Australia/Sydney')::date - 3 + time '16:30') at time zone 'Australia/Sydney'`; eq((await at("c"))[2], false);
    await db`update ama_os.ld_belt_log set at = ((now() at time zone 'Australia/Sydney')::date - 3 + time '22:17') at time zone 'Australia/Sydney'`; eq((await at("c"))[2], true); eq((await at("a"))[2], false);
  });
  await t.step("a correction to enough stripes goes up; an old screen can't promote twice", async () => {
    await db`insert into ama_os.cache (key, data) values ('efc_school_concord', '{"rows":[]}') on conflict do nothing`;
    const r = await L.ldBeltSet("Tester", { member: "b", op: "set", belt: 0, stripes: 8 }) as { ok: boolean; kid: { beltName: string; stripes: number } }; eq([r.ok, r.kid.beltName, r.kid.stripes], [true, "Yellow", 0]);
    eq((await L.ldBeltSet("Tester", { member: "b", op: "promote" })).ok, false); eq((await at("b"))[0], "Yellow");
  });
  await t.step("to EFC: names match, never down unless it was ours, dated the class that earned it", async () => {
    const E = await import("../../functions/_shared/ldefc.ts"), lad = E.EFC_LD.map((n, i) => ({ id: "g" + i, name: n + " Belt", rank: i + 1 })), d = (efc: string, belt: number, ours = "") => { const r = E.decideLd(lad, efc, belt, ours); return r.status + " " + (r.grade?.name ?? ""); };
    eq(L.LADDER.length, lad.length); eq(L.LADDER.every((_, i) => d("", i) === "update " + lad[i].name), true);
    eq([d("White Belt", 8), d("Red/Black Belt", 8), d("Master Belt", 5), d("Green Belt", 2, "Green Belt"), d("Green Belt", 2, "Yellow Belt"), d("Odd Belt", 2)], ["update Red/Black Belt", "same Red/Black Belt", "ahead Purple Belt", "update Orange Belt", "ahead Orange Belt", "nobelt "]);
    await db.unsafe("create table if not exists ama_os.efc_classes (member_id text, ymd date, name text, start text, school text)");
    await kid("e", 1, 2); for (const x of ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]) await db`insert into ama_os.efc_classes values ('e', ${x}, 'Little Dragons', '16:00', 'Concord')`;
    eq(await E.dayGot(db, "e", "2026-02-01"), "2026-11-09"); eq(await E.dayGot(db, "e", "2026-11-20"), "2026-11-20", "never before EFC's last belt");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()); eq(await E.dayGot(db, "b", ""), today, "went up today");
  });
  await db.end(); await (await import("../../functions/_shared/amaos.ts")).sql.end();
});
