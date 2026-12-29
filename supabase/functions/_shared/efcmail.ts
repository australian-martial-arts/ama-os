// 19 Dec 2026 (Tate: "I need a way for the EFC inbox to show up in our email thing and we can send all that"): each school's EFC mailbox
// (Messages in EFC) inside AMA OS: the conversations, their messages, and replies sent from the school's EFC address (email) or its SMS number.
// Reading never marks anything read in EFC (EFC's API can't); AMA OS keeps its own read marks (ama_os.efc_mail_seen, 29 Dec 2026). Every send is a person pressing Send; each is in the audit log.
// EFC needs the mailBoxRead role to read and mailBoxWrite to send; the school's read key is tried first, then its write key.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { ghl, ghlPost, GHL_LOCATION } from "./ghl.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));
const schoolOf = (v: unknown) => SCHOOLS.find((x) => x.toLowerCase() === s(v).trim().toLowerCase()) ?? "";
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/u;

/** GET with the read key; when EFC refuses it (401/403), the same with the school's write key. */
async function get(school: string, path: string): Promise<{ code: number; body: unknown }> {
  const r = await efcGet(school, path);
  if (r.code !== 401 && r.code !== 403 && r.code !== 0) return r;
  const w = await efcWrite(school, "get", path); return { code: w.code, body: w.body ?? (w.text ? (() => { try { return JSON.parse(w.text); } catch { return null; } })() : null) };
}
const why = (code: number) => code === 403 || code === 401 ? "EFC hasn't given AMA OS's key access to Messages for this school (it needs the mailbox roles)." : code === 0 ? "No EFC key for this school." : "EFC said " + code + ".";
const conv = (school: string, c: Row) => ({ school, id: s(c.id), channel: s(c.channel), memberId: s(c.memberId), name: s((c.counterparty as Row)?.name), address: s((c.counterparty as Row)?.address),
  subject: s(c.subject), preview: s(c.preview), at: s(c.lastActivity), n: Number(c.messageCount) || 0, unread: Number(c.unreadCount) || 0 });

// 29 Dec 2026 (Tate: "some of the emails have been replied to but are in unread ... make it work like gmail"): what has been opened or answered.
// EFC and GHL keep their own unread counts, which AMA OS can't clear in EFC, so a conversation is unread here only when EFC/GHL says so AND
// something came in after it was last opened or answered. One shared mark for everyone, as in the info@ inbox.
type Conv = ReturnType<typeof conv>;
const seenKey = (school: string, id: string) => school + "|" + id;
export const outbound = (m: Row) => !["inbound", "received"].includes(s(m.direction)) && s(m.status) !== "received";
const chainOf = (c: Conv) => [c.school, (c.address || c.name).trim().toLowerCase(), c.subject.toLowerCase().replace(/^((re|fw|fwd)\s*:\s*)+/g, "").replace(/\s+/g, " ").trim()].join("|");
export async function markSeen(school: string, ids: string[], read: boolean, by: string) {
  for (const id of ids) await sql`insert into ama_os.efc_mail_seen (key, seen_at, forced, by) values (${seenKey(school, id)}, ${read ? new Date() : null}, ${!read}, ${by})
    on conflict (key) do update set seen_at = coalesce(excluded.seen_at, ama_os.efc_mail_seen.seen_at), forced = excluded.forced, by = excluded.by`;
}
/** Puts AMA OS's read marks on the conversations. newest(c) reads a conversation's messages, to spot a reply sent from EFC itself (only when given). */
export async function applySeen<T extends Conv>(items: T[], newest?: (c: Conv) => Promise<Row | null>): Promise<T[]> {
  if (!items.length) return items;
  const at = (v: unknown) => v ? new Date(v as string).getTime() || 0 : 0;
  const rows = new Map((await sql`select key, seen_at, checked_at, forced from ama_os.efc_mail_seen where key = any(${items.map((c) => seenKey(c.school, c.id))})`).map((r) => [s(r.key), r as Row]));
  const forced = (c: Conv) => !!rows.get(seenKey(c.school, c.id))?.forced;
  for (const c of items) { const r = rows.get(seenKey(c.school, c.id)); if (!r) continue; if (r.forced) c.unread = Math.max(1, c.unread); else if (c.unread && at(r.seen_at) >= at(c.at)) c.unread = 0; }
  // EFC starts a new conversation for each reply: a newer read or sent one in the same email chain means the older ones are dealt with
  const chains = new Map<string, Conv[]>(); for (const c of items) if (c.channel === "email" && c.subject && (c.address || c.name)) { const k = chainOf(c); chains.set(k, [...(chains.get(k) ?? []), c]); }
  if (newest) await Promise.all(items.filter((c) => c.unread && !forced(c) && c.channel === "email" && c.school !== GHL && at(rows.get(seenKey(c.school, c.id))?.checked_at) < at(c.at)).slice(0, 15).map(async (c) => {
    const m = await newest(c).catch(() => null); if (!m) return;
    if (outbound(m)) { c.unread = 0; await markSeen(c.school, [c.id], true, "replied in EFC"); }
    else await sql`insert into ama_os.efc_mail_seen (key, checked_at) values (${seenKey(c.school, c.id)}, now()) on conflict (key) do update set checked_at = now()`; }));
  for (const L of chains.values()) { const read = Math.max(0, ...L.filter((c) => !c.unread).map((c) => at(c.at)));
    for (const c of L) if (c.unread && !forced(c) && at(c.at) < read) { c.unread = 0; await markSeen(c.school, [c.id], true, "answered"); } }
  return items;
}
/** A conversation's newest message in EFC. */
async function newestMsg(c: Conv): Promise<Row | null> {
  const r = await get(c.school, "/version/1/locations/" + await efcLoc(c.school) + "/conversations/" + c.id + "/messages?limit=60");
  if (r.code !== 200 || !Array.isArray(r.body)) return null;
  const t = (m: Row) => Date.parse(s(m.occurredOn) || s(m.createdOn)) || 0;
  return (r.body as Row[]).reduce<Row | null>((a, m) => !a || t(m) > t(a) ? m : a, null);
}

// 20 Dec 2026 (Tate: "include ghl emails and efc all schools"): GHL's email conversations sit beside the schools as one more mailbox, "GHL",
// so they show in the Team inbox with the rest. Reading doesn't mark anything read in GHL; a reply is a person pressing Send (audit logged).
const GHL = "GHL";
const ghlConv = (c: Row) => ({ school: GHL, id: s(c.id), channel: "email", memberId: s(c.contactId), name: s(c.fullName) || s(c.contactName) || s(c.email), address: s(c.email),
  subject: "", preview: s(c.lastMessageBody).replace(/\s+/g, " ").slice(0, 200), at: c.lastMessageDate ? new Date(Number(c.lastMessageDate) || s(c.lastMessageDate)).toISOString() : "", n: 0, unread: Number(c.unreadCount) || 0 });
// 29 Dec 2026 (Tate: "why cant i mark as done"): Done for these messages, kept in AMA OS only (nothing changes in EFC or GHL). A newer message brings one back.
type Item = { school: string; id: string; channel: string; name: string; address: string; subject: string; at: string };
export function doneKeys(x: Item): string[] {
  const who = (x.address || x.name).trim().toLowerCase(), subj = x.channel === "sms" ? "" : x.subject.toLowerCase().replace(/^((re|fw|fwd)\s*:\s*)+/g, "").replace(/\s+/g, " ").trim();
  return ["c|" + x.school + "|" + x.id, ...(x.school !== GHL && who ? ["k|" + x.school + "|" + x.channel + "|" + who + "|" + subj] : [])].map((k) => k.slice(0, 600));
}
async function doneSplit<T extends Item>(items: T[], done: boolean): Promise<(T & { doneBy?: string })[]> {
  if (!items.length) return [];
  const R = await sql`select k, upto, by_name from ama_os.email_ext_done where k = any(${[...new Set(items.flatMap(doneKeys))]})`, by = new Map(R.map((r) => [s(r.k), r]));
  return items.map((x) => { const hit = doneKeys(x).map((k) => by.get(k)).find((r) => r && (Date.parse(x.at) || 0) <= new Date(r.upto as string).getTime()); return hit ? { ...x, doneBy: s(hit.by_name) } : x; })
    .filter((x) => done === ("doneBy" in x));
}
async function ghlList(lim: number, unread: boolean, done = false) {
  // Only conversations where the family wrote last: GHL also holds every email AMA sent out (the Christmas break notice alone is hundreds)
  const d = await ghl("/conversations/search", { locationId: GHL_LOCATION, lastMessageType: "TYPE_EMAIL", limit: 100, sortBy: "last_message_date", sort: "desc", ...(unread ? { status: "unread" } : {}) });
  return (await doneSplit(((d.conversations ?? []) as Row[]).filter((c) => s(c.lastMessageDirection) === "inbound").map(ghlConv), done)).slice(0, lim);
}
async function ghlThread(id: string) {
  const d = await ghl("/conversations/" + id + "/messages", { limit: 40, type: "TYPE_EMAIL" });
  const list = (((d.messages as Row)?.messages ?? d.messages ?? []) as Row[]).filter((m) => s(m.messageType) === "TYPE_EMAIL").slice(0, 25);
  const out = await Promise.all(list.map(async (m) => {
    const eid = s(((m.meta as Row)?.email as Row)?.messageIds && (((m.meta as Row).email as Row).messageIds as string[])[0]);
    let e: Row = {}; if (eid) { try { e = ((await ghl("/conversations/messages/email/" + eid)).emailMessage ?? {}) as Row; } catch { /* the short body is used */ } }
    const to = Array.isArray(e.to) ? (e.to as string[]).join(", ") : s(e.to);
    return { id: s(m.id), emailId: eid, dir: s(m.direction) === "outbound" ? "outbound" : "inbound", channel: "email", status: s(m.status), memberId: s(m.contactId),
      from: { name: "", address: s(e.from) }, to: { name: "", address: to }, subject: s(e.subject) || s(((m.meta as Row)?.email as Row)?.subject), body: s(e.body) || s(m.body), read: true, at: s(m.dateAdded),
      files: (Array.isArray(m.attachments) ? m.attachments as string[] : []).map((u) => ({ name: decodeURIComponent(String(u).split("/").pop() || "file"), size: 0, url: String(u) })) };
  }));
  return out.sort((a, c) => a.at.localeCompare(c.at));
}

export async function efcMail(me: { name: string; login?: string; role?: string }, b: Row): Promise<Row> {
  const op = s(b.op) || "list";
  const isG = s(b.school) === GHL;
  if (op === "done" || op === "undone") {
    const school = isG ? GHL : schoolOf(b.school), ids = (Array.isArray(b.ids) ? b.ids : []).map(s).filter((x) => /^[A-Za-z0-9-]{10,40}$/.test(x)).slice(0, 60); if (!school || !ids.length) return { ok: false, error: "Pick a conversation." };
    const ks = [...new Set(ids.flatMap((id) => doneKeys({ school, id, channel: s(b.channel), name: s(b.name), address: s(b.address), subject: s(b.subject), at: "" })))];
    if (op === "undone") { await sql`delete from ama_os.email_ext_done where k = any(${ks})`; return { ok: true }; }
    const t = Number(b.upto) || 0; if (t <= 0) return { ok: false, error: "Refresh the list and try again." };
    const upto = new Date(Math.min(t, Date.now() + 3 * 60e3)); // never past now (3 minutes covers a reply EFC is still sending), so a new message always shows
    await sql`insert into ama_os.email_ext_done ${sql(ks.map((k) => ({ k, upto, by_name: me.name })) as never, "k", "upto", "by_name")} on conflict (k) do update set upto = excluded.upto, by_name = excluded.by_name, at = now()`;
    return { ok: true };
  }
  if (op === "thread" && isG) {
    const id = s(b.id); if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return { ok: false, error: "Pick a conversation." };
    try { const messages = await ghlThread(id); if (!b.peek) await markSeen(GHL, [id], true, me.name).catch(() => {}); return { ok: true, school: GHL, id, messages }; } catch (e) { return { ok: false, error: "GHL: " + String((e as Error).message ?? e).slice(0, 120) }; }
  }
  if (op === "mark") { // read or unread, kept in AMA OS
    const school = isG ? GHL : schoolOf(b.school), ids = ((b.ids ?? []) as unknown[]).map(s).filter((x) => /^[A-Za-z0-9-]{10,40}$/.test(x)).slice(0, 50);
    if (!school || !ids.length) return { ok: false, error: "Pick a conversation." };
    await markSeen(school, ids, !b.unread, me.name); return { ok: true };
  }
  if (op === "send" && isG) {
    const contactId = s(b.memberId), text = s(b.body).replace(/\r\n/g, "\n").trim(), subject = s(b.subject).trim().slice(0, 200);
    if (!/^[A-Za-z0-9]{10,40}$/.test(contactId)) return { ok: false, error: "Which family is it to?" };
    if (!text || !subject) return { ok: false, error: "Add a subject and the message." };
    const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[c]);
    const html = text.split(/\n{2,}/).map((p) => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join("");
    const r = await ghlPost("/conversations/messages", { type: "Email", contactId, subject, html, ...(s(b.replyTo) ? { replyMessageId: s(b.replyTo) } : {}) });
    const ok = r.code >= 200 && r.code < 300;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${s(me.login)}, ${s(me.role)}, 'ghl email sent', ${sql.json({ to: s(b.to), contactId, conversation: s(b.conversationId), subject, ok, code: r.code } as never)})`.catch(() => {});
    if (ok && /^[A-Za-z0-9]{10,40}$/.test(s(b.conversationId))) await markSeen(GHL, [s(b.conversationId)], true, me.name).catch(() => {});
    return ok ? { ok: true, id: s((r.body as Row)?.messageId), status: "sent" } : { ok: false, error: "GHL didn't take it (" + r.code + "): " + r.text.slice(0, 160) };
  }
  if (op === "summary") { // unread conversations at each school
    const out = await Promise.all(SCHOOLS.map(async (school) => { try { const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/conversations?limit=50&unread=true");
      return r.code === 200 && Array.isArray(r.body) ? { school, unread: (await applySeen(await doneSplit((r.body as Row[]).map((c) => conv(school, c)), false))).filter((c) => c.unread).length } : { school, error: why(r.code) }; } catch (e) { return { school, error: String((e as Error).message ?? e).slice(0, 120) }; } }));
    try { out.push({ school: GHL, unread: (await applySeen(await ghlList(100, true))).filter((c) => c.unread).length }); }
    catch (e) { out.push({ school: GHL, error: String((e as Error).message ?? e).slice(0, 120) }); }
    return { ok: true, schools: out };
  }
  if (op === "list") { // one school (with paging) or every school (newest first, first page of each)
    const unread0 = !!b.unread, done = !!b.done, only = <T extends Conv>(l: T[]) => unread0 ? l.filter((c) => c.unread) : l;
    if (isG) { try { return { ok: true, items: only(await applySeen(await ghlList(40, unread0, done))), errors: [], next: "" }; } catch (e) { return { ok: true, items: [], errors: [{ school: GHL, error: String((e as Error).message ?? e).slice(0, 120) }], next: "" }; } }
    const ghlP = s(b.school) ? null : ghlList(done ? 40 : 20, unread0, done).then((items) => ({ school: GHL, items, error: "" })).catch((e) => ({ school: GHL, items: [] as ReturnType<typeof conv>[], error: String((e as Error).message ?? e).slice(0, 120) }));
    const one = schoolOf(b.school), list = one ? [one] : SCHOOLS, unread = !!b.unread, lim = 40, show = one || done ? 40 : 15; let lastId = "", full = false;
    const res = await Promise.all(list.map(async (school) => { try {
      const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/conversations?limit=" + lim + (unread ? "&unread=true" : "") + (one && s(b.cursor) ? "&cursor=" + encodeURIComponent(s(b.cursor)) : ""));
      if (r.code !== 200 || !Array.isArray(r.body)) return { school, items: [] as ReturnType<typeof conv>[], error: why(r.code) };
      const all = (r.body as Row[]).map((c) => conv(school, c)); if (one) { full = all.length === lim; lastId = all[all.length - 1]?.id ?? ""; }
      return { school, items: (await doneSplit(all, done)).slice(0, show) }; } catch (e) { return { school, items: [] as ReturnType<typeof conv>[], error: String((e as Error).message ?? e).slice(0, 120) }; } }));
    if (ghlP) res.push(await ghlP);
    const items = res.flatMap((x) => x.items).sort((p, q) => q.at.localeCompare(p.at));
    return { ok: true, items: only(await applySeen(items, newestMsg)), errors: res.filter((x) => x.error).map((x) => ({ school: x.school, error: x.error })), next: one && full ? lastId : "" };
  }
  if (op === "thread") {
    const school = schoolOf(b.school), id = s(b.id); if (!school || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Pick a conversation." };
    const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/conversations/" + id + "/messages?limit=60");
    if (r.code !== 200 || !Array.isArray(r.body)) return { ok: false, error: why(r.code) };
    const msgs = (r.body as Row[]).map((m) => ({ id: s(m.id), dir: s(m.direction), channel: s(m.channel), status: s(m.status), memberId: s(m.memberId),
      from: { name: s((m.from as Row)?.name), address: s((m.from as Row)?.address) }, to: { name: s((m.to as Row)?.name), address: s((m.to as Row)?.address) },
      subject: s(m.subject), body: s(m.body), read: !!m.read, at: s(m.occurredOn) || s(m.createdOn),
      files: (Array.isArray(m.attachments) ? m.attachments as Row[] : []).map((a) => ({ name: s(a.fileName), size: Number(a.size) || 0, url: s(a.url) })) })).reverse();
    if (!b.peek) await markSeen(school, [id], true, me.name).catch(() => {});
    return { ok: true, school, id, messages: msgs };
  }
  if (op === "send") {
    const school = schoolOf(b.school); if (!school) return { ok: false, error: "Pick a school." };
    const channel = s(b.channel) === "sms" ? "sms" : "email", to = s(b.to).trim(), name = s(b.name).trim().slice(0, 120), memberId = /^[0-9a-f-]{36}$/i.test(s(b.memberId)) ? s(b.memberId) : undefined;
    const text = s(b.body).replace(/\r\n/g, "\n").trim(); if (!to || !text) return { ok: false, error: "Add who it's to and the message." };
    const L = "/version/1/locations/" + await efcLoc(school) + "/messages/";
    let r;
    if (channel === "sms") {
      if (EMOJI.test(text)) return { ok: false, error: "Take the emoji out: AMA texts have no emoji." };
      if (text.length > 640) return { ok: false, error: "That's too long for a text (640 characters at most)." };
      r = await efcWrite(school, "post", L + "sms", { memberId, toNumber: to, recipientName: name || undefined, content: text });
    } else {
      const subject = s(b.subject).trim().slice(0, 200); if (!subject) return { ok: false, error: "Add a subject." };
      const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[c]);
      const html = text.split(/\n{2,}/).map((p) => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join("");
      r = await efcWrite(school, "post", L + "email", { memberId, toAddress: to, recipientName: name || undefined, subject, body: html });
    }
    const ok = r.code >= 200 && r.code < 300;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${s(me.login)}, ${s(me.role)}, ${"efc " + channel + " sent"}, ${sql.json({ school, to, memberId: memberId ?? "", conversation: s(b.conversationId), subject: s(b.subject).slice(0, 200), ok, code: r.code } as never)})`.catch(() => {});
    if (!ok) return { ok: false, error: r.code === 403 || r.code === 401 ? "EFC hasn't given AMA OS's key permission to send from Messages for " + school + "." : "EFC didn't take it (" + r.code + "): " + r.text.slice(0, 160) };
    if (/^[0-9a-f-]{36}$/i.test(s(b.conversationId))) await markSeen(school, [s(b.conversationId)], true, me.name).catch(() => {});
    return { ok: true, id: s((r.body as Row)?.id), status: s((r.body as Row)?.status) || "pending" };
  }
  return { ok: false, error: "Unknown action." };
}
