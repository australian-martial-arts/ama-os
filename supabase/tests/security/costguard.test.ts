// 22 Dec 2026 (bill review, approved limits): spending limits, on a LOCAL test database with fake usage rows. Claude is mocked
// (globalThis.fetch is replaced), so these tests never call a paid service.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";

const url = Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres";
Deno.env.set("AMA_OS_DB_URL", url);
const db = testDb();
async function setup() {
  await db`create schema if not exists ama_os`;
  await db`create table if not exists ama_os.settings (key text primary key, value text not null, set_by text, set_at timestamptz default now())`;
  await db`create table if not exists ama_os.cache (key text primary key, data jsonb, at timestamptz default now())`;
  await db`create table if not exists ama_os.connections (name text primary key, value text)`;
  await db`create table if not exists ama_os.ai_usage (id bigserial primary key, at timestamptz not null default now(), model text not null default '', purpose text not null default '',
    ref text not null default '', in_tok int not null default 0, out_tok int not null default 0, cache_read int not null default 0, cache_write int not null default 0, who text not null default '')`;
  await db`truncate ama_os.settings, ama_os.cache, ama_os.connections, ama_os.ai_usage`;
}
const CG = await import("../../functions/_shared/costguard.ts");
const opus = (who: string, n: number, out = 0) => db`insert into ama_os.ai_usage (model, in_tok, out_tok, who) select 'claude-opus-5-5', 1000, ${out}, ${who} from generate_series(1, ${n})`;

Deno.test("AI: a staff member is held to 30 calls an hour", async () => {
  await setup(); CG.clearLimitsCache();
  await opus("staff@test", 29); assertEquals(await CG.aiAllowed("staff@test"), null);
  await opus("staff@test", 1); assert(/this hour/.test(String(await CG.aiAllowed("staff@test"))));
  assertEquals(await CG.aiAllowed("other@test"), null, "someone else isn't affected");
});
Deno.test("AI: US$10 a day per staff member, US$40 a day for the app", async () => {
  await setup(); CG.clearLimitsCache();
  await db`insert into ama_os.ai_usage (model, out_tok, who, at) values ('claude-opus-5-5', 500000, 'big@test', now() - interval '2 hours')`; // $10 of output
  assert(/your AI limit for today/.test(String(await CG.aiAllowed("big@test"))));
  await db`insert into ama_os.ai_usage (model, out_tok, at) values ('claude-opus-5-5', 1500000, now() - interval '2 hours')`; // +$30, a timer: $40 in all
  assert(/whole of AMA OS/.test(String(await CG.aiAllowed(""))), "timers stop too");
  assert(/whole of AMA OS/.test(String(await CG.aiAllowed("new@test"))));
});
Deno.test("AI: the off switch and a changed limit come from settings", async () => {
  await setup(); CG.clearLimitsCache();
  await db`insert into ama_os.settings (key, value) values ('cost_limits', '{"ai_on": false}')`;
  assert(/switched off/.test(String(await CG.aiAllowed("x@test"))));
  await db`update ama_os.settings set value = '{"ai_staff_hour": 2}' where key = 'cost_limits'`; CG.clearLimitsCache();
  await opus("x@test", 2); assert(/this hour/.test(String(await CG.aiAllowed("x@test"))));
});
Deno.test("claudeFetch: over the limit nothing is sent; a 429 no longer moves to the backup key", async () => {
  await setup(); CG.clearLimitsCache();
  const C = await import("../../functions/_shared/claude.ts"), A = await import("../../functions/_shared/aictx.ts");
  await db`insert into ama_os.connections (name, value) values ('ANTHROPIC_API_KEY_BACKUP', 'backup-test')`;
  const real = globalThis.fetch; let calls = 0, status = 200;
  globalThis.fetch = ((u: string | URL | Request, i?: RequestInit) => { if (!String(u).includes("api.anthropic.com")) return real(u, i); calls++;
    return Promise.resolve(new Response(JSON.stringify(status === 200 ? { model: "claude-haiku-5-5", usage: { input_tokens: 10, output_tokens: 5 }, content: [] } : { error: { message: "rate" } }), { status })); }) as typeof fetch;
  try {
    const call = () => C.claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": "main-test" }, body: "{}" });
    await A.aiCtx.run({ who: "w@test" }, async () => {
      assertEquals((await call()).status, 200); assertEquals(calls, 1);
      assertEquals((await db`select who from ama_os.ai_usage`)[0].who, "w@test", "usage is logged against the staff member");
      status = 429; assertEquals((await call()).status, 429); assertEquals(calls, 2, "429: not retried on the backup key");
      await opus("w@test", 40); const r = await call(); const j = await r.json();
      assertEquals(r.status, 429); assertEquals(calls, 2, "held: Claude was not called"); assert(/this hour/.test(j.error.message));
    });
  } finally { globalThis.fetch = real; }
});
Deno.test("course builders: 3 tries a piece, then a person decides; the off switch stops them", async () => {
  await setup(); CG.clearLimitsCache();
  assertEquals([await CG.builderOk("bjj:a"), await CG.builderOk("bjj:a"), await CG.builderOk("bjj:a"), await CG.builderOk("bjj:a")], [true, true, true, false]);
  await CG.builderReset("bjj:a"); assertEquals(await CG.builderOk("bjj:a"), true, "a manual run starts again");
  await db`insert into ama_os.settings (key, value) values ('cost_limits', '{"builders_on": false}')`; CG.clearLimitsCache();
  assertEquals(await CG.builderOk("bjj:b"), false);
});
Deno.test("SMS segments", () => {
  assertEquals(CG.smsSegments("x".repeat(160)), 1); assertEquals(CG.smsSegments("x".repeat(161)), 2); assertEquals(CG.smsSegments("x".repeat(612)), 4);
  assertEquals(CG.smsSegments("x".repeat(613)), 5); assertEquals(CG.smsSegments("😀" + "x".repeat(69)), 2, "an emoji makes it the short kind");
});
Deno.test({ name: "close", fn: async () => { await db.end(); const A = await import("../../functions/_shared/amaos.ts"); await A.sql.end(); }, sanitizeOps: false, sanitizeResources: false });
