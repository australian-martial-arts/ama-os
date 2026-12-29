// 29 Dec 2026 (Tate: "some of the emails have been replied to but are in unread ... make it work like gmail works with reading emails").
// deno-lint-ignore-file no-explicit-any
import { assertEquals } from "jsr:@std/assert@1";
import { testDb } from "./_db.ts";
Deno.env.set("AMA_OS_DB_URL", Deno.env.get("TEST_DB_URL") ?? "postgres://postgres@localhost:54329/postgres");
const db = testDb(), real = globalThis.fetch;
const { GMAIL_BOX, gmail } = await import("../../functions/_shared/gmail.ts"), W = await import("../../functions/_shared/emailwork.ts"), M = await import("../../functions/_shared/efcmail.ts");
const { sql } = await import("../../functions/_shared/amaos.ts");
const me = { name: "Tate Test", first: "tate", role: "full" }, fam = "Tim Smith <tim@example.com>", us = "AMA <" + GMAIL_BOX + ">";
let box: Record<string, any> = {};
const msg = (id: string, from: string, t: number, labels: string[]) => ({ id, internalDate: String(t), snippet: "hi", labelIds: labels, payload: { headers: [{ name: "From", value: from }, { name: "To", value: from === fam ? us : fam }, { name: "Subject", value: "Hold" }] } });
globalThis.fetch = ((u: any, init: any) => {
  const url = String(u?.url ?? u); if (url.includes("oauth2")) return Promise.resolve(Response.json({ access_token: "x", expires_in: 3600 }));
  const mod = /threads\/([^/?]+)\/modify/.exec(url), th = /threads\/([^/?]+)/.exec(url);
  if (mod) { const b = JSON.parse(init.body); for (const m of box[mod[1]].messages) { m.labelIds = m.labelIds.filter((x: string) => !(b.removeLabelIds ?? []).includes(x)); for (const a of b.addLabelIds ?? []) if (!m.labelIds.includes(a)) m.labelIds.push(a); } return Promise.resolve(Response.json({})); }
  if (th) return Promise.resolve(Response.json(structuredClone(box[th[1]])));
  if (url.includes("/messages/send")) return Promise.resolve(Response.json({ id: "sent" }));
  return Promise.resolve(Response.json({}, { status: 404 }));
}) as typeof fetch;
const T0 = Date.now() - 3600e3, row = async (id: string) => (await db`select unread, hand_unread from ama_os.email_threads where id = ${id}`)[0];
const inGmail = (id: string) => box[id].messages.some((m: any) => m.labelIds.includes("UNREAD"));
Deno.test({ name: "email read state works as Gmail does", sanitizeOps: false, sanitizeResources: false, fn: async (t) => {
  await db.unsafe(`drop schema if exists ama_os cascade; create schema ama_os; create table ama_os.connections (name text primary key, value text, updated_at timestamptz, updated_by text);
    insert into ama_os.connections (name, value) values ('GMAIL_REFRESH','r'),('GMAIL_CLIENT_ID','c'),('GMAIL_CLIENT_SECRET','s'); create table ama_os.audit (actor text, actor_login text, role text, action text, detail jsonb);`);
  for (const f of Array.from(Deno.readDirSync(new URL("../../migrations/", import.meta.url))).map((x) => x.name).filter((n) => /^(0059|0116|0211)_/.test(n) || /alter table ama_os\.email_threads/.test(Deno.readTextFileSync(new URL("../../migrations/" + n, import.meta.url)))).sort())
    for (const q of Deno.readTextFileSync(new URL("../../migrations/" + f, import.meta.url)).replace(/--[^\n]*/g, "").split(/;\s*\n/)) if (/email_threads|efc_mail_seen/.test(q)) await db.unsafe(q);
  const up = (id: string) => W.upsertThread(structuredClone(box[id]));
  await t.step("opening marks it read in Gmail and in the copy at once", async () => {
    box = { a: { id: "a", historyId: "1", messages: [msg("m1", fam, T0, ["INBOX", "UNREAD"])] } }; await up("a"); assertEquals((await row("a")).unread, true);
    const r = await gmail(me, { op: "thread", id: "a", nofam: true }); assertEquals(r.ok, true); assertEquals((await row("a")).unread, false); assertEquals(inGmail("a"), false); });
  await t.step("resting the mouse on it doesn't", async () => {
    await gmail(me, { op: "modify", id: "a", action: "unread" }); const r = await gmail(me, { op: "thread", id: "a", nofam: true, peek: true }); assertEquals([r.unread, (await row("a")).unread, inGmail("a")], [true, true, true]); });
  await t.step("sending a reply marks it read", async () => { const r = await gmail(me, { op: "send", to: "tim@example.com", body: "Hi", subject: "Re: Hold", threadId: "a" }); assertEquals([r.ok, (await row("a")).unread, inGmail("a")], [true, false, false]); });
  await t.step("answered from Gmail clears; Mark as unread sticks until opened; a new email is unread again", async () => {
    box.b = { id: "b", historyId: "1", messages: [msg("m1", fam, T0, ["INBOX", "UNREAD"]), msg("m2", us, T0 + 1e3, ["SENT"])] }; await up("b"); assertEquals([(await row("b")).unread, inGmail("b")], [false, false]);
    await gmail(me, { op: "modify", id: "b", action: "unread" }); await up("b"); assertEquals([(await row("b")).unread, inGmail("b")], [true, true]);
    await gmail(me, { op: "thread", id: "b", nofam: true }); assertEquals(await row("b"), { unread: false, hand_unread: false });
    box.b.messages.push(msg("m3", fam, T0 + 2e3, ["INBOX", "UNREAD"])); await up("b"); assertEquals((await row("b")).unread, true); });
  await t.step("EFC: opened, answered in EFC, answered in a new conversation, marked unread, new message", async () => {
    const c = (id: string, at: number, unread: number, subject = id, school = "Concord") => ({ school, id, channel: "email", memberId: "", name: "Tim", address: "tim@example.com", subject, preview: "", at: new Date(at).toISOString(), n: 1, unread });
    const st = async (l: any[], f?: any) => (await M.applySeen(l as any, f)).map((x) => !!x.unread), inb = () => Promise.resolve({ direction: "inbound" }), out = () => Promise.resolve({ direction: "outbound" });
    assertEquals(await st([c("x", T0, 1)], inb), [true]); await M.markSeen("Concord", ["x"], true, "Tate"); assertEquals(await st([c("x", T0, 1)]), [false]);
    assertEquals(await st([c("x", Date.now() + 5e3, 2)], inb), [true], "the family wrote again");
    assertEquals(await st([c("y", T0, 1)], out), [false], "answered in EFC"); assertEquals(await st([c("y", T0, 1)]), [false], "and it's remembered");
    assertEquals(await st([c("n", T0 + 1e3, 0, "Re: Fees"), c("o", T0, 1, "Fees")], inb), [false, false], "the reply is its own conversation");
    assertEquals(await st([c("p", T0 + 1e3, 1, "Re: Bill"), c("q", T0, 0, "Bill")], inb), [true, false], "a newer email stays unread");
    await M.markSeen("Concord", ["x"], false, "Tate"); assertEquals(await st([c("x", T0, 0)], out), [true], "marked unread by hand"); });
  globalThis.fetch = real; await db.end(); await sql.end?.();
} });
