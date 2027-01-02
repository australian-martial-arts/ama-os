// 2 Jan 2027: after the joining form, in place of the GHL workflow (_shared/joinflow.ts): the words, the gaps, who is never texted, and that
// two runs at once can't send twice. Fake families.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { hubSchema, testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const J = await import("../../functions/_shared/joinflow.ts"), { smsClean } = await import("../../functions/_shared/send.ts"), { famHtml } = await import("../../functions/_shared/cxmail.ts");
const H = 3600e3, T0 = Date.parse("2027-01-11T23:00:00Z"); // 10am Tue 12 Jan, Sydney
function world(x: Partial<import("../../functions/_shared/joinflow.ts").Io> = {}) {
  const w = { t: T0, log: [] as string[], saved: {} as import("../../functions/_shared/joinflow.ts").Flow, fails: {} as Record<string, number> };
  const io = { now: () => w.t, payLink: () => Promise.resolve("https://pay/x"), stage: () => Promise.resolve("Joining form completed"), move: (to: string) => { w.log.push("move " + to); return Promise.resolve(true); }, leaveRec: () => { w.log.push("leave"); return Promise.resolve(true); },
    newer: () => Promise.resolve(false), paid: () => Promise.resolve(false as boolean | null), mail: (l: string) => { w.log.push("mail" + (l ? "+link" : "")); return Promise.resolve("sent"); }, text: (k: string) => { w.log.push(k); return Promise.resolve("sent"); }, save: (f: typeof w.saved) => { w.saved = structuredClone(f); return Promise.resolve(); }, ...x };
  const run = async (h = 0) => { w.t = T0 + h * H; const n = w.log.length; await J.process(structuredClone(w.saved), (k) => Promise.resolve(w.fails[k] ?? 0), io); return w.log.slice(n); };
  w.saved = { by: "amaos" }; return { w, run };
}
Deno.test("after the joining form: the texts are GHL's own words, one or two parts, no emoji", () => {
  assertEquals(J.joinText("pay", "Sarah", "L"), "Thanks Sarah, joining form received. Last step is setting up your direct debit with our billing provider, Educational Funding Company: L Your enrolment is confirmed once that is done. Any trouble, reply here or call 02 9569 1943.");
  assertEquals(J.joinText("nudge1", "Sarah", "L"), "Hi Sarah, you are one step from being enrolled - we just need the direct debit set up: L Takes 2 minutes. Reply here if you get stuck.");
  assertEquals(J.joinText("nudge2", "", "L"), "Hi there, just the direct debit left to set up and you're all enrolled: L Any trouble, just reply here. AMA");
  assertEquals(J.joinText("nudge3", "Sarah", "L"), "Hi Sarah, we're holding your place at AMA. Would it be easier to set up the payment over the phone? Call 02 9569 1943, or reply here and we'll call you.");
  for (const k of J.KINDS) { const t = J.joinText(k, "Sarah", "L"); assertEquals(smsClean(t), t); }
});
Deno.test("after the joining form: everything in order, at GHL's gaps, then it stops", async () => {
  const { w, run } = world();
  assertEquals(await run(0), ["leave", "move form", "mail+link", "pay"]); assertEquals(await run(0.1), []); assertEquals(await run(2.9), []); assertEquals(await run(3), ["nudge1"]);
  assertEquals(await run(26), []); assertEquals(await run(27), ["nudge2"]); assertEquals(await run(74), []); assertEquals(await run(75), ["nudge3"]); await run(76); assertEquals(w.saved.stop, "all sent"); assertEquals(await run(200), []);
});
Deno.test("after the joining form: nothing is texted at night; the email and the card don't wait", async () => {
  const { run } = world(); assertEquals(await run(12), ["leave", "move form", "mail+link"]); assertEquals(await run(21), []); assertEquals(await run(22), ["pay"]); // 10pm, 7am, 8am
  assertEquals([7, 8, 19, 20].map((h) => J.awake(Date.parse("2027-01-12T00:00:00+11:00") + h * H)), [false, true, true, false]);
});
Deno.test("after the joining form: nobody is reminded once they've paid, moved on, been re-quoted, or while EFC isn't answering", async () => {
  for (const [x, why] of [[{ paid: () => Promise.resolve(true) }, "payment set up"], [{ stage: () => Promise.resolve("Enrolled — payment set up") }, "enrolled"], [{ stage: () => Promise.resolve("DND / STOP - MANUALLY CLICK ON DND ALL CHANNELS") }, "opted out"], [{ stage: () => Promise.resolve("Contact list / NRN") }, "not going ahead"], [{ stage: () => Promise.resolve("Manual billing needed") }, "the office sets it up"], [{ newer: () => Promise.resolve(true) }, "a newer recommendation or form"]] as const) {
    const { w, run } = world(x); w.saved = { by: "amaos", out: true, moved: true, mail: "sent", sent: [{ k: "pay", at: new Date(T0).toISOString(), r: "sent" }] }; assertEquals(await run(4), []); assertEquals(w.saved.stop, why); }
  const { w, run } = world({ paid: () => Promise.resolve(null) }); assertEquals((await run(0)).at(-1), "pay"); assertEquals(await run(4), []); assertEquals(w.saved.stop, undefined);
});
Deno.test("after the joining form: a payment the office sets up gets the signed copy and no payment text, ever", async () => {
  const { w, run } = world({ payLink: () => Promise.resolve("") }); assertEquals(await run(0), ["leave", "move manual", "mail"]); assertEquals(w.saved.stop, "the office sets it up"); assertEquals(await run(5), []);
});
Deno.test("after the joining form: a failed message is tried again, then left; a missing card never holds up the text", async () => {
  let ok = false; const a = world({ text: () => Promise.resolve(ok ? "sent" : "failed - GHL 500") }); await a.run(0); assertEquals(a.w.saved.sent, undefined); ok = true; await a.run(0.1); assertEquals(a.w.saved.sent?.length, 1);
  const b = world({ text: () => Promise.resolve("already: failed - GHL 400") }); b.w.fails.pay = 3; await b.run(0); assertEquals(b.w.saved.sent?.length, 1);
  const c = world({ move: () => Promise.resolve(false), leaveRec: () => Promise.reject(new Error("x")) }); assertEquals(await c.run(0), ["mail+link", "pay"]); assertEquals([c.w.saved.moved, c.w.saved.moveTries, c.w.saved.out], [false, 1, false]);
});
Deno.test("signed copy: says the same as its plain text, and only offers a payment button when there is a link", () => {
  const o = { first: "Sarah", school: "Marrickville", students: ["Ava", "Leo", "Mia"], link: "https://pay/x", attached: true }, m = J.signedCopy(o), h = famHtml(m);
  assert(h.includes("for Ava, Leo and Mia.") && h.includes('href="https://pay/x"') && m.text.includes("https://pay/x") && m.text.includes("is attached"));
  const n = J.signedCopy({ ...o, link: "", attached: false }); assert(!/direct debit/i.test(famHtml(n)) && n.text.includes("Our office will set up your payment") && !n.text.includes("is attached"));
  assert(!famHtml(J.signedCopy({ ...o, first: "<img src=x>" })).includes("<img src=x"));
});
Deno.test({ name: "after the joining form: off unless switched on, test only takes test names, one run at a time", sanitizeOps: false, sanitizeResources: false, fn: async () => {
  const db = testDb();
  try {
    await hubSchema(db); await db.unsafe("drop table if exists ama_os.settings, ama_os.joins; create table ama_os.settings (key text primary key, value text, set_by text, set_at timestamptz); drop table if exists ama_os.automations; create table ama_os.automations (key text primary key, name text, what text, hub_trigger text, owner text, moved_at timestamptz, moved_by text); create table ama_os.joins (id bigint generated always as identity primary key, cid text, data jsonb, sig_path text, pdf_path text, result text, ip text, ua text, at timestamptz default now())");
    await db.unsafe(Deno.readTextFileSync(new URL("../../migrations/0244_join_flow.sql", import.meta.url))); await db`insert into ama_os.settings (key, value) values ('sending', 'on')`;
    assertEquals([await J.flowOurs(false), await J.flowOurs(true)], [false, false]);
    await db`insert into ama_os.settings (key, value) values ('join_flow', 'test')`; assertEquals([await J.flowOurs(false), await J.flowOurs(true)], [false, true]);
    await db`update ama_os.settings set value = 'on' where key = 'join_flow'`; assertEquals(await J.flowOurs(false), true);
    await db`insert into ama_os.joins (cid, data, result, flow, flow_lock) values ('c1', '{}', 'ok', '{"by":"amaos"}', now()), ('c2', '{}', 'ok', null, null), ('c3', '{}', 'ok', '{"by":"amaos","stop":"enrolled"}', null)`;
    for (const id of [1, 2, 3]) assertEquals(await J.joinFlowRun(id), "busy or finished"); // being done now, GHL's, finished
    await db`update ama_os.joins set at = now() - interval '20 days' where cid = 'c1'`; assertEquals((await J.joinFlowTick()).n, 0); assertEquals((await db`select flow->>'stop' s from ama_os.joins where cid = 'c1'`)[0].s, "too old");
    await db`update ama_os.settings set value = 'off' where key = 'sending'`; assertEquals(await J.flowOurs(true), false);
  } finally { await db.end(); }
} });
