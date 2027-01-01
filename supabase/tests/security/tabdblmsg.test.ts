// 2 Jan 2027: a message on the double class tablet (_shared/dblmsg.ts). Local Postgres only.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { dayEnd, msgFor, msgList, msgOk, msgSet } from "../../functions/_shared/dblmsg.ts";
import { testDb } from "./_db.ts";
Deno.test("double class message: set, replace, OK, take off, time up, limits", async () => {
  const sql = testDb(); try {
    await sql`create schema if not exists ama_os`; await sql`drop table if exists ama_os.settings`;
    await sql`create table ama_os.settings (key text primary key, value text not null, set_by text, set_at timestamptz not null default now())`;
    await sql`insert into ama_os.settings (key, value) values ('other', 'not json')`;
    assertEquals(await msgFor(sql, "Marrickville"), null);
    for (const bad of ["", "  \n ", null, "x".repeat(161)]) assert(!(await msgSet(sql, "Marrickville", "Tester", bad, 60)).ok);
    const a = (await msgSet(sql, "Marrickville", "Tester", " Finish\n5 minutes   early ", 10)).msg!;
    assertEquals(a.text, "Finish 5 minutes early"); assertEquals(Math.round((+new Date(a.until) - +new Date(a.at)) / 60000), 10);
    assertEquals((await msgFor(sql, "Marrickville"))?.id, a.id); assertEquals(await msgFor(sql, "Concord"), null, "only that school");
    const b = (await msgSet(sql, "Marrickville", "Tester", "Second", 0)).msg!;
    assert(!(await msgOk(sql, "Marrickville", a.id)), "OK on the old message leaves the new one"); assertEquals((await msgFor(sql, "Marrickville"))?.id, b.id);
    assert(await msgOk(sql, "Marrickville", b.id)); assertEquals(await msgFor(sql, "Marrickville"), null); assert((await msgList(sql)).Marrickville.okAt);
    await msgSet(sql, "Marrickville", "Tester", "Third", 999); assert(await msgOk(sql, "Marrickville")); const l = (await msgList(sql)).Marrickville; assert(!l.live && !l.okAt, "taken off in AMA OS");
    await sql`update ama_os.settings set value = ${JSON.stringify({ ...a, until: new Date(Date.now() - 1000).toISOString() })} where key = 'dbl_msg:Marrickville'`; assertEquals(await msgFor(sql, "Marrickville"), null, "time up");
    assertEquals(dayEnd(new Date("2027-01-02T00:30:00Z")).toISOString(), "2027-01-02T13:00:00.000Z"); assertEquals(dayEnd(new Date("2027-07-01T15:00:00Z")).toISOString(), "2027-07-02T14:00:00.000Z");
  } finally { await sql.end(); }
});
