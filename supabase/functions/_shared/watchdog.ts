// AMA OS watchdog (15 Dec 2026, Mark: "make sure Claude in the OS is checking everything ... let nothing slip through the gap").
// Two checks, run every 10 minutes by the scheduled refresh. Preview: Mark and Tate.
// 1. Waiting on us: every GHL conversation whose last message came IN from a family (text, email, Facebook...), not yet answered.
//    Claude reads the last few messages of each new one and says whether it needs a reply or an action, what kind, and drafts a
//    reply in AMA's voice. Nothing is sent from here unless a person presses Send.
// 2. Wrong people in a sequence: everyone who filled in the website enquiry form (and so started GHL's "Enquiry 2026 - 1b. Not booked
//    follow-up" texts and emails) is checked against AMA's own records. A current member, a family who has cancelled or is on hold, or
//    someone who said no to marketing is flagged with what they wrote, so a person reads it and the sequence can be stopped in one tap.
//    (Loretta Mihaljek, 15 Dec: she used the enquiry form to cancel and then got the day 7 "would you still like to try a class" text.)
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { ghl, cached } from "./ghl.ts";
import { key as secretKey } from "./keys.ts";
import { smsClean } from "./send.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const LOC = "mJHWOMMUzCTf7U6UVESA", BASE = "https://services.leadconnectorhq.com", TZ = "Australia/Sydney";
export const WD_USERS = ["mark", "tate"];
export const SEQ = { enquiry: { form: "FMOarc5awT53QVmGMQxF", workflow: "726f791c-0af5-4024-9a04-6cdd5cac9698", name: "Enquiry 2026 - 1b. Not booked follow-up" } };
const m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const em = (v: unknown) => s(v).trim().toLowerCase();

/** Who AMA already knows, by mobile (last 9 digits) and email: current members, holds, cancellations, staff. */
async function known() {
  return await cached("wd_known", 900, async () => {
    const [stu, par, can, hol, staff] = await Promise.all([tab("EFC students", "_none"), tab("EFC parents", "_none"), tab("Cancellations", "_none"), tab("Holds", "_none"),
      sql`select coalesce(phone, '') as phone, coalesce(email, '') as email from ama_os.staff`]);
    const M: Record<string, string> = {}, E: Record<string, string> = {}, put = (k: string, v: string, T: Record<string, string>) => { if (k && k.length >= 6 && !T[k]) T[k] = v; };
    for (const r of can) { const st = s(r["Status"]); const v = /cancel/i.test(st) || !st ? "cancelled" : "cancelling (" + st + ")"; put(m9(r["Mobile"]), v, M); put(em(r["Email"]), v, E); }
    for (const r of hol) { put(m9(r["Mobile"]), "on hold", M); put(em(r["Email"]), "on hold", E); }
    for (const r of [...stu, ...par]) for (const k of ["Mobile", "Parent mobile", "Phone", "Contact mobile"]) put(m9(r[k]), "member", M);
    for (const r of [...stu, ...par]) for (const k of ["Email", "Parent email", "Contact email"]) put(em(r[k]), "member", E);
    for (const r of staff) { M[m9(r.phone)] = "staff"; if (r.email) E[em(r.email)] = "staff"; }
    delete M[""]; delete E[""];
    return { M, E };
  });
}
/** Looks people up in one copy of known() (27 Dec 2026: it was read and unpacked again for every conversation, which used up CPU time). */
async function whoIs() { const K = await known(); return (phone: unknown, email: unknown) => K.M[m9(phone)] || K.E[em(email)] || ""; }

async function claude(system: string, user: string, max = 4000) {
  const k = await secretKey("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(120000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: max, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "AI " + r.status);
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("").trim();
}
const TRIAGE = `You are AMA's front desk watchdog. AMA is Australian Martial Arts Academy, martial arts schools for kids and adults in Sydney.
For each conversation, the last messages are given oldest first (IN = from the family, OUT = from AMA, AUTO = an automated AMA message).
Decide if AMA owes a response. Output ONLY a JSON array, one object per conversation, same order:
{"id": the id, "needs": "reply" | "action" | "none", "kind": one of "question", "booking", "cancel", "hold", "payment", "complaint", "opt-out", "not interested", "thanks", "grading", "other",
 "why": one short line for staff, "action": what staff should do (e.g. "Mark the enquiry as not interested and stop the follow-up texts"), "reply": a short suggested reply in AMA's warm plain Australian voice, no emoji, signed "AMA", or "" when no reply is needed}
The LATEST line is the newest message in full; earlier lines may say "text not shown" for emails.
"none" also for out-of-office and automatic replies, newsletters, adverts and other bulk email sent to AMA, delivery or system notices, and anything not from a family or a person who wants something from AMA.
"none" only when nothing is owed: a thank-you or "ok" closing a finished conversation, or an automatic message. A "No", "STOP" or "not interested" after an automated AMA follow-up is "action" (stop messaging them, record it), with a brief courteous reply only if it fits. Cancellations, holds, payments, complaints and questions always need a person. Never invent prices, dates or policies in a reply; say someone will confirm.`;

/** Check 1: conversations waiting on us. */
async function waiting() {
  const r = await ghl("/conversations/search", { locationId: LOC, limit: 100, sortBy: "last_message_date", sort: "desc", lastMessageDirection: "inbound" }) as { conversations?: Row[] };
  const now = Date.now(), cs = (r.conversations ?? []).filter((c) => { const t = Number(c.lastMessageDate) || 0; return t > now - 14 * 864e5 && t < now - 15 * 60000 && s(c.lastMessageDirection || "inbound") === "inbound"; });
  const prev = ((await sql`select data from ama_os.cache where key = 'wd_triage2'`)[0]?.data ?? {}) as Record<string, Row>, out: Row[] = [], todo: Row[] = [], who = await whoIs();
  for (const c of cs.slice(0, 80)) {
    const id = s(c.id), at = Number(c.lastMessageDate) || 0, fam = who(c.phone, c.email);
    if (fam === "staff") continue;
    const item: Row = { id, cid: s(c.contactId), name: s(c.fullName || c.contactName || c.phone || c.email), phone: s(c.phone), email: s(c.email), at, type: s(c.lastMessageType).replace("TYPE_", "").toLowerCase(), last: s(c.lastMessageBody).slice(0, 400), family: fam, unread: Number(c.unreadCount) || 0 };
    const p = prev[id]; if (p && Number(p.at) === at) Object.assign(item, { needs: p.needs, kind: p.kind, why: p.why, action: p.action, reply: p.reply }); else todo.push(item);
    out.push(item);
  }
  // Claude reads up to 10 new ones per run (every 10 minutes), with their last few messages; the rest wait for the next run
  for (const it of todo.slice(10)) Object.assign(it, { needs: "reply", pending: true, why: "Claude hasn't read this one yet (next check in 10 minutes)." });
  const fresh = todo.slice(0, 10);
  for (let i = 0; i < fresh.length; i += 10) {
    const chunk = fresh.slice(i, i + 10);
    const convo = await Promise.all(chunk.map(async (it) => { try { const m = await ghl("/conversations/" + it.id + "/messages", { limit: 8 }) as { messages?: { messages?: Row[] } };
      const L = (m.messages?.messages ?? []).slice(0, 8).reverse().map((x) => (s(x.direction) === "inbound" ? "IN" : (x.source === "workflow" || x.source === "bulk_actions" || x.userId == null) ? "AUTO" : "OUT") + ": " + (s(x.body).replace(/\s+/g, " ").slice(0, 300) || "(" + s(x.messageType).replace("TYPE_", "").toLowerCase() + ", text not shown)"));
      L.push("LATEST, IN: " + s(it.last).replace(/\s+/g, " ").slice(0, 400)); return L.join("\n"); } catch (_) { return "LATEST, IN: " + s(it.last); } })); // emails often show no text in the message list: the latest one comes from the conversation itself
    try {
      const txt = await claude(TRIAGE, chunk.map((it, k) => `### id ${it.id} (${it.type}${it.family ? ", AMA record: " + it.family : ""})\n${convo[k]}`).join("\n\n"));
      const a = txt.indexOf("["), z = txt.lastIndexOf("]"), arr = JSON.parse(txt.slice(a, z + 1)) as Row[];
      for (const x of arr) { const it = chunk.find((c) => c.id === s(x.id)); if (!it) continue; Object.assign(it, { needs: s(x.needs) || "reply", kind: s(x.kind), why: s(x.why).slice(0, 200), action: s(x.action).slice(0, 200), reply: smsClean(x.reply).slice(0, 480) }); }
    } catch (e) { for (const it of chunk) if (!it.needs) Object.assign(it, { needs: "reply", why: "Not checked by Claude yet (" + String((e as Error).message ?? e).slice(0, 60) + ")" }); }
  }
  const keep: Record<string, Row> = {}; for (const it of out) if (it.needs && !it.pending) keep[s(it.id)] = { at: it.at, needs: it.needs, kind: it.kind, why: it.why, action: it.action, reply: it.reply };
  await sql`insert into ama_os.cache (key, data, at) values ('wd_triage2', ${sql.json(keep as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out.filter((x) => x.needs !== "none");
}

/** Check 2: enquiry-form people AMA already knows (members, holds, cancellations), in the not-booked sequence. */
async function wrongPeople() {
  const end = new Date(), start = new Date(Date.now() - 16 * 864e5), ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
  const r = await ghl("/forms/submissions", { locationId: LOC, formId: SEQ.enquiry.form, startAt: ymd(start), endAt: ymd(end), limit: 100 }) as { submissions?: Row[] };
  const stopped = ((await sql`select data from ama_os.cache where key = 'wd_stopped'`)[0]?.data ?? {}) as Record<string, Row>, out: Row[] = [], who = await whoIs();
  for (const x of r.submissions ?? []) {
    const o = (x.others ?? {}) as Row, phone = x.phone ?? o.phone, email = x.email ?? o.email, fam = who(phone, email);
    const consent = Object.entries(o).find(([k]) => /marketing/i.test(k))?.[1];
    const noMkt = /no/i.test(s(consent));
    if (!fam && !noMkt) continue;
    const msg = Object.entries(o).filter(([k, v]) => typeof v === "string" && /message|comment|question|enquiry|note|tell us|anything/i.test(k)).map(([, v]) => s(v)).join(" ").slice(0, 400);
    out.push({ cid: s(x.contactId), name: s(x.name || [o.first_name, o.last_name].filter(Boolean).join(" ")), phone: s(phone), email: s(email), at: s(x.createdAt), family: fam || "", noMarketing: noMkt, message: msg, stopped: stopped[s(x.contactId)] ?? null });
  }
  return out;
}

// Mark, 15 Dec 2026: "YES": AMA OS stops the not-booked sequence by itself for a current member, someone on hold or someone whose
// cancellation notice is running (a family who cancelled in the past and enquires again is a real lead: flagged only, not stopped).
export const AUTO_STOP = true;
const autoStops = (fam: string) => fam === "member" || fam === "on hold" || /^cancelling/.test(fam);
export async function watchScan() {
  const [w, p] = await Promise.allSettled([waiting(), wrongPeople()]);
  if (AUTO_STOP && p.status === "fulfilled") for (const x of p.value) if (!x.stopped && autoStops(s(x.family))) {
    const r = await watchStop({ name: "AMA OS watchdog" }, s(x.cid)).catch(() => ({ ok: false }));
    if ((r as Row).ok) x.stopped = { by: "AMA OS watchdog", at: Date.now(), auto: true };
  }
  const data = { at: Date.now(), waiting: w.status === "fulfilled" ? w.value : [], wrong: p.status === "fulfilled" ? p.value : [], errors: [w, p].filter((x) => x.status === "rejected").map((x) => String((x as PromiseRejectedResult).reason).slice(0, 160)) };
  await sql`insert into ama_os.cache (key, data, at) values ('watchdog', ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { waiting: data.waiting.length, wrong: data.wrong.length, errors: data.errors };
}
export async function watchGet() { const r = await sql`select data from ama_os.cache where key = 'watchdog'`; return { ok: true, ...((r[0]?.data ?? { at: 0, waiting: [], wrong: [], errors: [] }) as Row), sequence: SEQ.enquiry.name }; }

/** Stop GHL's not-booked sequence for one contact (Mark or Tate pressed it). Sends nothing. */
export async function watchStop(me: { name: string }, cid: string) {
  if (!/^[A-Za-z0-9]{10,40}$/.test(cid)) return { ok: false, error: "Bad contact." };
  const tok = await secretKey("GHL_TOKEN");
  const r = await fetch(BASE + "/contacts/" + cid + "/workflow/" + SEQ.enquiry.workflow, { method: "DELETE", signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + tok, Version: "2021-07-28", Accept: "application/json" } });
  const txt = await r.text().catch(() => "");
  if (!r.ok && r.status !== 404) return { ok: false, error: "GHL said " + r.status + " " + txt.slice(0, 120) };
  const k = (await sql`select data from ama_os.cache where key = 'wd_stopped'`)[0]?.data as Record<string, Row> ?? {};
  k[cid] = { by: me.name, at: Date.now() };
  await sql`insert into ama_os.cache (key, data, at) values ('wd_stopped', ${sql.json(k as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"stopped GHL not-booked sequence"}, ${sql.json({ cid, workflow: SEQ.enquiry.workflow, already: r.status === 404 } as never)})`;
  return { ok: true, already: r.status === 404 };
}
/** Mark a waiting conversation as dealt with (it drops off until a new message comes in). */
export async function watchDone(me: { name: string }, id: string) {
  const k = ((await sql`select data from ama_os.cache where key = 'wd_triage2'`)[0]?.data ?? {}) as Record<string, Row>;
  if (k[id]) k[id].needs = "none"; else k[id] = { at: 0, needs: "none" };
  const d = (await sql`select data from ama_os.cache where key = 'watchdog'`)[0]?.data as Row | undefined;
  const at = Number(((d?.waiting ?? []) as Row[]).find((x) => x.id === id)?.at) || 0; k[id].at = at;
  await sql`insert into ama_os.cache (key, data, at) values ('wd_triage2', ${sql.json(k as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  if (d) { d.waiting = ((d.waiting ?? []) as Row[]).filter((x) => x.id !== id); await sql`update ama_os.cache set data = ${sql.json(d as never)} where key = 'watchdog'`; }
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"watchdog: dealt with"}, ${sql.json({ id } as never)})`;
  return { ok: true };
}
