// C2 and H3 (security review, 22 Dec 2026). Run: deno test -A supabase/tests/security/  (local Postgres on port 54329)
import { assert, assertEquals } from "jsr:@std/assert@1";
import { hitLimit, overLimit, pinAttempt, pinClear } from "../../functions/_shared/seclimit.ts";
import { schema, testDb } from "./_db.ts";

Deno.test("C2: 300 PIN guesses sent at once for one mobile: at most 5 are checked", async () => {
  const sql = testDb(); try {
    await schema(sql);
    const res = await Promise.all(Array.from({ length: 300 }, () => pinAttempt(sql, "400000001")));
    const checked = res.filter((r) => r.ok).length;
    assertEquals(checked, 5, "only 5 guesses may reach the PIN check");
    assert(res.some((r) => !r.ok && r.mins >= 14), "the mobile is locked for about 15 minutes");
  } finally { await sql.end(); }
});

Deno.test("C2: a right PIN clears the count; a stale lock starts again", async () => {
  const sql = testDb(); try {
    await schema(sql);
    for (let i = 0; i < 4; i++) assert((await pinAttempt(sql, "400000002")).ok);
    await pinClear(sql, "400000002");
    for (let i = 0; i < 5; i++) assert((await pinAttempt(sql, "400000002")).ok, "5 more tries after a right PIN");
    assert(!(await pinAttempt(sql, "400000002")).ok);
    await sql`update ama_os.pin_locks set locked_until = now() - interval '1 minute' where mobile9 = '400000002'`;
    assert((await pinAttempt(sql, "400000002")).ok, "after the lock ends, tries start again");
  } finally { await sql.end(); }
});

Deno.test("H3: a code counter still limits after its first window has passed", async () => {
  const sql = testDb(); try {
    await schema(sql);
    // the first window, long ago (this is what production's tablet pairing counter looked like: stuck since 12 Dec)
    await sql`insert into ama_os.cache (key, data, at) values ('checkin_pairfail', '{"n":1}', now() - interval '10 days')`;
    const res = await Promise.all(Array.from({ length: 100 }, () => hitLimit(sql, "checkin_pairfail", 30, 900)));
    assertEquals(res.filter(Boolean).length, 30, "30 tries in the new window, the rest refused");
    assert(await overLimit(sql, "checkin_pairfail", 30, 900));
  } finally { await sql.end(); }
});
