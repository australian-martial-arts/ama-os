// 27 Dec 2026 (Tate): the Toolkit links and the recommendation log by AMA OS. LOCAL test database, made-up families.
import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
const db = testDb();
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
Deno.env.set("SSO_SECRET", "test-secret");
const { skipList, skipWho, tkSso } = await import("../../functions/_shared/toolkit.ts"), { recLog, recProblem, refState } = await import("../../functions/_shared/reclog.ts"), { pauses } = await import("../../functions/_shared/wave1.ts");
type R = Record<string, unknown>;
let hook: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { hook = h; return {}; };
await import("../../functions/amaos-hook/index.ts");
const call = (b: unknown, q = "") => hook(new Request("http://x/" + q, { method: "POST", body: JSON.stringify(b) }));

async function setup() {
  await db.unsafe("drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.staff (email text primary key, name text, role text, preview boolean, active boolean, phone text, hub_role text, synced_at timestamptz, updated_at timestamptz); create table ama_os.cache (key text primary key, data jsonb, at timestamptz); create table ama_os.settings (key text primary key, value text); create table ama_os.automations (key text primary key, name text, what text, owner text default 'hub', hub_trigger text, moved_at timestamptz, moved_by text);");
  for (const f of ["0005_mirror", "0009_connections", "0012_records", "0021_hub_outbox", "0023_outbox_append", "0057_mirror_cols", "0078_outbox_ops", "0200_tab_owner", "0201_toolkit_rec"])
    await db.unsafe(Deno.readTextFileSync(new URL(`../../migrations/${f}.sql`, import.meta.url)).replace(/^\s*(revoke|grant) [^;]*;/gm, ""));
}
Deno.test({ name: "Toolkit sign-in link: signed, 2 minutes, only the Toolkit's own pages", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const r = await tkSso({ name: "Tom Smith", mobile: "0400 000 001" }, "/grading/") as { url: string }, [p, sig] = r.url.split("#token=")[1].split("."), raw = (x: string) => Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode("test-secret"), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]); assert(await crypto.subtle.verify("HMAC", k, raw(sig), raw(p)));
  const b = JSON.parse(new TextDecoder().decode(raw(p))); assertEquals([b.m, b.iss, b.next], ["400000001", "ama-hub", "/grading/"]); assert(b.exp - Date.now() / 1000 <= 120);
  const bad = await tkSso({ name: "Tom", mobile: "0400000001" }, "https://evil.example/") as { url: string }; assert(!JSON.parse(new TextDecoder().decode(raw(bad.url.split("#token=")[1].split(".")[0]))).next);
  assertEquals((await tkSso({ name: "Tom", mobile: "" }, "/")).ok, false);
} });
Deno.test("skip list: cancelling, on hold, not enrolled, and the ones never skipped", () => {
  const P = pauses([], [], "2027-02-03"); P.can["400000001"] = { gone: false, text: "x" }; P.hold["400000002"] = { active: true, end: "", text: "On hold to 5 Mar" }; P.hold["400000003"] = { active: false, end: "", text: "Hold from May" };
  const st = (id: string, phone = "") => ({ efc_id: id, full_name: id.toUpperCase(), phone }), en = new Map(["a", "b", "c", "d"].map((x, i) => [x, { name: x, mobile: "040000000" + (i + 1) }]));
  assertEquals(skipList([st("a"), st("b"), st("c"), st("d"), st("e"), st("e"), st("test:tate2"), st("077ddba7-06ce-4a1f-9bb1-d8381ceacb5b")], en, P).map((x) => x.efc_id + ":" + x.reason), ["a:Cancelled", "b:On hold to 5 Mar", "e:Not enrolled in EFC"]);
  // someone skipped has gone from the Toolkit's own list: still skipped while the reason holds, back once it doesn't
  const who = skipWho([st("d")], [{ "Member ID": "a", "First name": "A", "Last name": "B", Mobile: "" }], [{ efc_id: "b", full_name: "B" }, { efc_id: "c", full_name: "C" }]);
  assertEquals(skipList(who, en, P).map((x) => x.efc_id + ":" + x.reason), ["a:Cancelled", "b:On hold to 5 Mar"]);
});
Deno.test("prices only Mark, Sarah or Busra may set are refused for everyone else", () => {
  assertStringIncludes(recProblem({ adjusts: [{ amt: 10 }] }, "phu"), "Only Mark"); assertEquals(recProblem({ adjusts: [{ amt: 10 }] }, "sarah"), "");
  assertStringIncludes(recProblem({ snap: { ".mem:0": "FREE" } }, "mark"), "not on the approved list"); assertStringIncludes(recProblem({ snap: { "#promoSel": "Half price" } }, "phu"), "promotion"); assertEquals(recProblem({ snap: { ".mem:0": "K", "#promoSel": "Black Friday" } }, "phu"), "");
});
Deno.test({ name: "join links and the log", sanitizeOps: false, sanitizeResources: false, fn: async (t) => {
  await setup();
  await db`insert into ama_os.mirror (source, key, data) values ('Recommendations', 'r9', ${db.json({ Ref: "aaaaaa9", Mobile: "0400000001" })}), ('Recommendations', 'r10', ${db.json({ Ref: "aaaaaa10", Mobile: "+61400000001" })}), ('Recommendations', 'r11', ${db.json({ Ref: "bbbbbb11", Mobile: "0400000002" })})`;
  await t.step("the newest link for a mobile works, older ones close, unknown ones say so", async () => { assertEquals(await refState("aaaaaa10"), "current"); assertEquals(await refState("aaaaaa9"), "replaced"); assertEquals(await refState("bbbbbb11"), "current"); assertEquals(await refState("zzzzzzz"), "unknown"); assertEquals(await refState("' or 1=1"), "unknown"); });
  const real = globalThis.fetch; globalThis.fetch = (() => Promise.reject(new Error("no network in tests"))) as typeof fetch; // GHL can't be reached: the recommendation must still be saved
  try {
    await t.step("a recommendation is saved, with the walk-in, the referral and the activity line; the old link closes at once", async () => {
      const r = await recLog({ loc: "Concord", first: "Ann", last: "Lee", mobile: "0400000001", students: "Bo", staff: "Phu Tran", ref: "cccccc12", snap: { "#cnt": 1 }, referrals: [{ student: "Bo", by: "Cy" }] }, { name: "Phu Tran", first: "phu" }) as R;
      assertEquals([r.ok, r.walkin], [true, true]);
      const tabs = (await db`select tab from ama_os.hub_outbox order by id`).map((x) => x.tab); for (const n of ["Trial follow-up", "Recommendations", "Referral rewards", "Activity log"]) assert(tabs.includes(n), n + " in " + tabs);
      assertEquals(await refState("cccccc12"), "current"); assertEquals(await refState("aaaaaa10"), "replaced");
    });
    await t.step("a refused one saves nothing and its link is closed", async () => {
      const n = (await db`select count(*)::int as n from ama_os.hub_outbox where tab = 'Recommendations'`)[0].n, r = await recLog({ mobile: "0400000005", ref: "dddddd13", adjusts: [{ amt: 5 }] }, { name: "Phu Tran", first: "phu" });
      assertEquals(r.ok, false); assertEquals((await db`select count(*)::int as n from ama_os.hub_outbox where tab = 'Recommendations'`)[0].n, n); assertEquals(await refState("dddddd13"), "replaced");
    });
    await t.step("the public address: link check for anyone, family replies only with the key", async () => {
      assertEquals(await (await call({ kind: "joinref", r: "cccccc12" })).json(), { ok: true, state: "current" }); assertEquals((await call({ kind: "cbreply", phone: "0400000001", message: "YES" })).status, 403); assertEquals((await call({ kind: "cbreply" }, "?k=wrong")).status, 403); assertEquals((await call({ kind: "other" })).status, 400);
    });
    await t.step("everything new starts with the hub", async () => assertEquals((await db`select count(*)::int as n from ama_os.automations where owner <> 'hub'`)[0].n, 0));
  } finally { globalThis.fetch = real; }
} });
