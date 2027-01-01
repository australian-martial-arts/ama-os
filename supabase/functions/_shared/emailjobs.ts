// 30 Dec 2026 (Tate: "build a way for u to do it under my account"): the email jobs Claude queues for Tate (ama_os.email_jobs, added from the
// database side only; no web request can add one). The 5-minute timer runs them as Tate, through the same code as the Email screen.
//  unread  {}                                       what is in Unread: info@, every school's EFC inbox and GHL
//  thread  {box, id}                                one conversation, read without marking it read
//  done    {box, id, upto, channel, name, address, subject}   Done; refused when something newer than upto (ms) has come in
//  reopen  {box, id, channel, name, address, subject}
//  draft   {id, upto, body}                         a reply draft on an info@ email, to whoever wrote last. Never over an existing draft
//  payments {mobile}                               2 Jan 2027 (Tate): one family's memberships read from EFC now, students who have left included
//                                                   (theirs are otherwise read every 14 days, and a payment can still sit there). EFC is only read.
// box is "info", a school, or "GHL". There is no send here on purpose: a person presses Send, once Mark has OK'd the wording.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Me = { name: string; first: string; role: string };
export type Io = { mail: (me: Me, b: Row) => Promise<Row>; ext: (me: Me, b: Row) => Promise<Row>; pays: (m9: string) => Promise<Row[]> };
/** Reads a family's memberships from EFC into ama_os.efc_subs: current students through the usual family check, then those who left. */
export async function familyPays(m9: string): Promise<Row[]> {
  const E = await import("./efcuse.ts"); await E.checkFamily(m9);
  for (const p of await sql`select member_id, school from ama_os.efc_people where m9 = ${m9} and left_on is not null` as unknown as { member_id: string; school: string }[]) {
    const all = await E.readSubs(p); if (!all) throw new Error("EFC did not answer for a student who left."); await E.keepSubs(p.member_id, p.school, all);
  }
  return await sql`select p.member_id, p.student, p.school, p.left_on::text as left_on, x.subs, x.hist, x.at from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) where p.m9 = ${m9} order by p.left_on nulls first, p.student` as unknown as Row[];
}
const s = (v: unknown) => String(v ?? "");
const OURS = /@(.*\.)?(australianmartialarts\.com\.au|train-ama\.com|aquilamailservice\.net)$|no-?reply|mailer-daemon/i;
export const addr = (f: string) => (f.match(/<([^>]+)>/)?.[1] ?? f).trim().toLowerCase();
export const plain = (t: string) => t.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/\s*\n\s*\n\s*/g, "\n\n").trim();
const must = (r: Row) => { if (!r.ok) throw new Error(s(r.error) || "It wasn't taken."); return r; };

export async function runJob(me: Me, op: string, a: Row, io: Io): Promise<Row> {
  const box = s(a.box) || "info", id = s(a.id), info = box === "info", upto = Number(a.upto) || 0;
  if (op === "payments") {
    const m = s(a.mobile).replace(/\D/g, "").slice(-9); if (m.length !== 9) throw new Error("Which mobile?");
    return { mobile: m, family: await io.pays(m) };
  }
  if (op === "unread") {
    const m = must(await io.mail(me, { op: "list", box: "unread" })), e = must(await io.ext(me, { op: "list", unread: true }));
    return { info: ((m.items ?? []) as Row[]).map((x) => ({ box: "info", id: x.id, subject: x.subject, from: x.from, at: x.at, n: x.n, snippet: x.snippet })), infoMore: !!m.next,
      ext: ((e.items ?? []) as Row[]).map((x) => ({ box: x.school, id: x.id, channel: x.channel, name: x.name, address: x.address, subject: x.subject, at: Date.parse(s(x.at)) || 0, snippet: x.preview })), errors: e.errors ?? [] };
  }
  if (!id) throw new Error("Which conversation?");
  const infoMsgs = async () => { const t = must(await io.mail(me, { op: "thread", id, peek: true, nofam: true })); return ((t.messages ?? []) as Row[]).filter((x) => !x.draft); };
  if (op === "thread") {
    const ms = info ? (await infoMsgs()).map((x) => ({ from: x.from, to: x.to, subject: x.subject, at: x.at, text: (s(x.text) || plain(s(x.html))).slice(0, 6000), files: ((x.files ?? []) as Row[]).map((f) => s(f.name)) }))
      : ((must(await io.ext(me, { op: "thread", school: box, id, peek: true })).messages ?? []) as Row[]).map((x) => ({ dir: x.dir, from: s((x.from as Row)?.address) || s((x.from as Row)?.name), subject: x.subject, at: Date.parse(s(x.at)) || 0, text: plain(s(x.body)).slice(0, 6000), files: ((x.files ?? []) as Row[]).map((f) => s(f.name)) }));
    return { box, id, messages: ms.slice(-12) };
  }
  const who = { channel: s(a.channel), name: s(a.name), address: s(a.address), subject: s(a.subject) };
  if (op === "reopen") { must(info ? await io.mail(me, { op: "reopen", id }) : await io.ext(me, { op: "undone", school: box, ids: [id], ...who })); return { box, id }; }
  if (upto <= 0) throw new Error("upto is missing: the time of the newest message that was read.");
  if (op === "done" && !info) { must(await io.ext(me, { op: "done", school: box, ids: [id], upto, ...who })); return { box, id }; } // a newer message brings it back by itself
  if (!info) throw new Error("Drafts are for info@ emails only: EFC and GHL messages have no drafts.");
  const ms = await infoMsgs(), last = ms[ms.length - 1]; if (!last) throw new Error("No messages in it.");
  if (Number(last.at) > upto) throw new Error("Something newer has come in since it was read. Read it again first.");
  if (op === "done") { must(await io.mail(me, { op: "done", id })); return { box, id }; }
  if (op === "draft") {
    const to = addr(s(last.from)), body = s(a.body).trim(), subj = s(last.subject) || "(no subject)"; if (!body) throw new Error("The draft is empty.");
    if (!to || OURS.test(to)) throw new Error("The newest message isn't from a family, so there is nobody to reply to here.");
    const have = must(await io.mail(me, { op: "draftget", threadId: id })); if (have.draft) throw new Error("There is already a draft on this email. Nothing was changed.");
    const r = must(await io.mail(me, { op: "draftsave", threadId: id, to, subject: /^re:/i.test(subj) ? subj : "Re: " + subj, body, inReplyTo: s(last.msgId), refs: (s(last.refs) + " " + s(last.msgId)).trim() }));
    return { box, id, to, draftId: r.draftId };
  }
  throw new Error("Unknown job.");
}

/** The timer (every 5 minutes): the jobs waiting, oldest first. Each is taken once and never tried again by itself. */
export async function emailJobsTick(io: Io, ms = 45000): Promise<string[]> {
  await sql`update ama_os.email_jobs set result = null where result is not null and done_at < now() - interval '7 days'`;
  if (!(await sql`select 1 from ama_os.email_jobs where status = 'new' limit 1`).length) return [];
  const t = (await sql`select name from ama_os.staff where active and lower(split_part(trim(name), ' ', 1)) = 'tate'`) as unknown as { name: string }[];
  if (t.length !== 1) return ["not run: Tate's staff record wasn't found"];
  const me: Me = { name: t[0].name, first: "tate", role: "staff" }, out: string[] = [], t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const j = (await sql`update ama_os.email_jobs set status = 'running' where id = (select id from ama_os.email_jobs where status = 'new' and at > now() - interval '1 day' order by id limit 1 for update skip locked) returning id, op, args`)[0];
    if (!j) break;
    let ok = true, r: Row; try { r = await runJob(me, s(j.op), (j.args ?? {}) as Row, io); } catch (e) { ok = false; r = { error: s((e as Error).message ?? e).slice(0, 300) }; }
    await sql`update ama_os.email_jobs set status = ${ok ? "ok" : "failed"}, result = ${sql.json(r as never)}, done_at = now() where id = ${Number(j.id)}`;
    if (!["unread", "thread"].includes(s(j.op))) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', 'staff', ${"email " + s(j.op) + " by Claude for Tate"}, ${sql.json({ job: Number(j.id), box: s((j.args as Row)?.box) || "info", thread: s((j.args as Row)?.id), ok } as never)})`.catch(() => {});
    out.push(s(j.id) + " " + s(j.op) + (ok ? "" : " failed"));
  }
  return out;
}
