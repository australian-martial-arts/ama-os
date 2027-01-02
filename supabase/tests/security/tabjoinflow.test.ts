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
    tag: (a: string) => { w.log.push("tag " + a); return Promise.resolve(true); },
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
  assertEquals(await run(0), ["leave", "tag efc link sent automatically", "move form", "mail+link", "pay"]); assertEquals(await run(0.1), []); assertEquals(await run(2.9), []); assertEquals(await run(3), ["nudge1"]);
  assertEquals(await run(26), []); assertEquals(await run(27), ["nudge2"]); assertEquals(await run(74), []); assertEquals(await run(75), ["nudge3"]); await run(76); assertEquals(w.saved.stop, "all sent"); assertEquals(await run(200), []);
});
Deno.test("after the joining form: nothing is texted at night; the email and the card don't wait", async () => {
  const { run } = world(); assertEquals(await run(12), ["leave", "tag efc link sent automatically", "move form", "mail+link"]); assertEquals(await run(21), []); assertEquals(await run(22), ["pay"]); // 10pm, 7am, 8am
  assertEquals([7, 8, 19, 20].map((h) => J.awake(Date.parse("2027-01-12T00:00:00+11:00") + h * H)), [false, true, true, false]);
});
Deno.test("after the joining form: nobody is reminded once they've paid, moved on, been re-quoted, or while EFC isn't answering", async () => {
  for (const [x, why] of [[{ paid: () => Promise.resolve(true) }, "payment set up"], [{ stage: () => Promise.resolve("Enrolled — payment set up") }, "enrolled"], [{ stage: () => Promise.resolve("DND / STOP - MANUALLY CLICK ON DND ALL CHANNELS") }, "opted out"], [{ stage: () => Promise.resolve("Contact list / NRN") }, "not going ahead"], [{ stage: () => Promise.resolve("Manual billing needed") }, "the office sets it up"], [{ newer: () => Promise.resolve(true) }, "a newer recommendation or form"]] as const) {
    const { w, run } = world(x); w.saved = { by: "amaos", out: true, tagged: true, moved: true, mail: "sent", sent: [{ k: "pay", at: new Date(T0).toISOString(), r: "sent" }] }; assertEquals(await run(4), []); assertEquals(w.saved.stop, why); }
  const { w, run } = world({ paid: () => Promise.resolve(null) }); assertEquals((await run(0)).at(-1), "pay"); assertEquals(await run(4), []); assertEquals(w.saved.stop, undefined);
});
Deno.test("after the joining form: a payment the office sets up gets the signed copy and no payment text, ever", async () => {
  const { w, run } = world({ payLink: () => Promise.resolve("") }); assertEquals(await run(0), ["leave", "tag awaiting efc payment", "move manual", "mail"]); assertEquals(w.saved.stop, "the office sets it up"); assertEquals(await run(5), []);
});
Deno.test("after the joining form: a failed message is tried again, then left; a missing card never holds up the text", async () => {
  let ok = false; const a = world({ text: () => Promise.resolve(ok ? "sent" : "failed - GHL 500") }); await a.run(0); assertEquals(a.w.saved.sent, undefined); ok = true; await a.run(0.1); assertEquals(a.w.saved.sent?.length, 1);
  const b = world({ text: () => Promise.resolve("already: failed - GHL 400") }); b.w.fails.pay = 3; await b.run(0); assertEquals(b.w.saved.sent?.length, 1);
  const c = world({ move: () => Promise.resolve(false), leaveRec: () => Promise.reject(new Error("x")) }); assertEquals(await c.run(0), ["tag efc link sent automatically", "mail+link", "pay"]); assertEquals([c.w.saved.moved, c.w.saved.moveTries, c.w.saved.out], [false, 1, false]);
  let n = 0; const d = world({ payLink: () => Promise.resolve(""), tag: () => Promise.resolve(++n > 1) }); // the office's families: not finished until the tags are in
  await d.run(0); assertEquals(d.w.saved.stop, undefined); await d.run(0.1); assertEquals([d.w.saved.stop, d.w.saved.tagged, n], ["the office sets it up", true, 2]);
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
    // the student's history reads the signed forms kept here: their own family and name only, and never one that failed to save
    await db`delete from ama_os.joins`; await db`insert into ama_os.joins (data, result) values ('{"phone":"+61 400 000 001","names":["Ava  Sample","Leo Sample"]}', 'ok'), ('{"phone":"0400000001","names":["Ava Sample"]}', 'failed: x'), ('{"phone":"0400000002","names":["Ava Sample"]}', 'ok')`;
    const { formsFor } = await import("../../functions/_shared/stucard.ts"), n = async (m: string[], x: string) => (await formsFor(m, x)).length;
    assertEquals([await n(["400000001"], "ava sample"), await n(["400000001"], "leo"), await n(["400000001"], "mia sample"), await n([], "ava sample")], [1, 1, 0, 0]);
  } finally { await db.end(); }
} });
Deno.test("signed PDF: the amounts are the ones the form showed, for every kind of start", async () => {
  const { agreedOf, agreedRows, JF, payLines } = await import("../../functions/_shared/efcjoin.ts"), page = Deno.readTextFileSync(new URL("../../../site/join/index.html", import.meta.url));
  const src = page.slice(page.indexOf("  const dOf = (d) =>"), page.indexOf("  const payBoxes = (fp)")), on = (D: unknown, today: string) => new Function("D", "money", src.replace(/const sydToday = .*;/, "const sydToday = () => '" + today + "';") + "return payRows();")(D, (n: number) => "$" + Number(n).toFixed(2)) as [string, number, string][];
  const P = { today: 0, first: 264, date: "2027-01-12", weekly: 59, fees: "uniform and joining fees", freeWeek: false }, T = "2027-01-12"; let n = 0;
  for (const plan of [P, { ...P, first: 59 }, { ...P, date: "2027-01-20" }, { ...P, today: 205, first: 59, date: "2027-02-10" }, { ...P, freeWeek: true, date: "2027-01-19", fees: "joining costs" }, { ...P, per: 2, first: 323 }, { ...P, per: 2, first: 118, date: "2027-01-30" }, { ...P, first: 40 }, null])
    for (const payer of [null, { every: "week" }, { every: "twoWeeks" }]) for (const [w, u] of [["59", "264"], ["59", ""], ["59", "59"]]) {
      const a = on({ rec: { weekly: w, upfront: u }, plan, payer }, T), b = payLines(plan, payer, Number(w), u ? Number(u) : NaN, T); assertEquals(b.map((x) => [x[1], x[2]]), a.map((x) => [x[1], x[2]])); n++; }
  assertEquals(n, 81);
  const cf = (x: Record<string, string>) => ({ [JF.params]: "w=94.00&u=504.00", [JF.weekly]: "94.00", [JF.rate[0]]: "59", [JF.rate[1]]: "35", ...x }), K = [{ name: "Ruby", tier: "Kickstarter", now: true }, { name: "Theo", tier: "1 Per Week" }];
  assertEquals(agreedRows(agreedOf(cf({}), K, { ...P, weekly: 94, first: 504 }, null, T)), [["Memberships", "Ruby: Kickstarter, $59.00 a week (current member)"], ["", "Theo: 1 Per Week, $35.00 a week"], ["Family total", "$94.00 a week"], ["First payment, when you set it up", "$504.00 (Uniform and joining fees and first week)"], ["Then each week from Tue 19 Jan 2027", "$94.00 (Direct debit, paid in advance)"]]);
  assertEquals(agreedRows(agreedOf(cf({ [JF.rate[1]]: "40" }), K, null, null, T)), [["Memberships", "Ruby: Kickstarter (current member)"], ["", "Theo: 1 Per Week"], ["To get started", "$504.00"], ["Each week", "$94.00"]]); // rates that don't add up are never shown
});
Deno.test("signed PDF, designed: draws for the shortest and the longest forms, and a broken signature or odd letters don't stop it", async () => {
  const { joinPdf } = await import("../../functions/_shared/joinpdf.ts"), { PDFDocument } = await import("npm:pdf-lib@1.17.1"), long = "Asthma, carries a puffer. ".repeat(80), one = "x".repeat(300);
  const base = { version: "2026.3", school: "Marrickville", details: [["Name", "Morgan"]] as [string, string][], training: [] as [string, string][], agreed: null, terms: ["Payment. Short."], agree: "I agree.", sig: "data:image/png;base64,AAAA", name: "Morgan", signed: "12 Jan 2027, 10:05 am" };
  const pages = async (b: Uint8Array) => (await PDFDocument.load(b)).getPageCount();
  assertEquals(await pages(await joinPdf(base)), 1);
  const n = await pages(await joinPdf({ ...base, details: [["Name", "\u9ec4 \u{1F600} Ng\u2019s"], ["Email", one + "@example.com"]], training: [["Medical", long + "\n" + long]], agreed: { members: Array.from({ length: 4 }, () => ({ name: one, tier: "Gold", price: "$59.00 a week", now: true })), total: "$236.00 a week", pays: [["When you set up your payment", "$205.00", long], ["First payment, Wed 10 Feb 2027", "$59.00", ""], ["Then each week from Wed 17 Feb 2027", "$59.00", "Direct debit"]], free: true }, terms: Array.from({ length: 30 }, (_, i) => "Term " + i + ". " + long) }));
  assert(n > 3, "long forms run on to more pages, " + n);
});
Deno.test("EFC group: Kickboxing and Kung Fu from 5, younger ones go by age", async () => {
  const { planOf } = await import("../../functions/_shared/efcenrol.ts"), g = (a: string, n: number) => { const x = planOf(a, n); return x.programme + "/" + x.group; };
  assertEquals([g("Kickboxing", 2), g("Kickboxing", 4), g("Kickboxing", 5), g("Kickboxing", 18), g("Kung Fu", 4), g("Kung Fu", 5)], ["Taekwondo - Mini Dragon/Mini Dragons", "Taekwondo - Little Dragon/Little Dragons", "Kick Boxing/Teens", "Kick Boxing/Adults", "Taekwondo - Little Dragon/Little Dragons", "Kung Fu/Cubs"]);
});
