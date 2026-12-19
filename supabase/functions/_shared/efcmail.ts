// 19 Dec 2026 (Tate: "I need a way for the EFC inbox to show up in our email thing and we can send all that"): each school's EFC mailbox
// (Messages in EFC) inside AMA OS: the conversations, their messages, and replies sent from the school's EFC address (email) or its SMS number.
// Reading never marks anything read in EFC (EFC's API can't). Every send is a person pressing Send; each is in the audit log.
// EFC needs the mailBoxRead role to read and mailBoxWrite to send; the school's read key is tried first, then its write key.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";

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

export async function efcMail(me: { name: string; login?: string; role?: string }, b: Row): Promise<Row> {
  const op = s(b.op) || "list";
  if (op === "summary") { // unread conversations at each school
    const out = await Promise.all(SCHOOLS.map(async (school) => { try { const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/mailbox");
      return r.code === 200 ? { school, unread: Number((r.body as Row)?.unreadConversations) || 0 } : { school, error: why(r.code) }; } catch (e) { return { school, error: String((e as Error).message ?? e).slice(0, 120) }; } }));
    return { ok: true, schools: out };
  }
  if (op === "list") { // one school (with paging) or every school (newest first, first page of each)
    const one = schoolOf(b.school), list = one ? [one] : SCHOOLS, unread = !!b.unread, lim = one ? 40 : 15;
    const res = await Promise.all(list.map(async (school) => { try {
      const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/conversations?limit=" + lim + (unread ? "&unread=true" : "") + (one && s(b.cursor) ? "&cursor=" + encodeURIComponent(s(b.cursor)) : ""));
      if (r.code !== 200 || !Array.isArray(r.body)) return { school, items: [] as ReturnType<typeof conv>[], error: why(r.code) };
      return { school, items: (r.body as Row[]).map((c) => conv(school, c)) }; } catch (e) { return { school, items: [] as ReturnType<typeof conv>[], error: String((e as Error).message ?? e).slice(0, 120) }; } }));
    const items = res.flatMap((x) => x.items).sort((p, q) => q.at.localeCompare(p.at));
    return { ok: true, items, errors: res.filter((x) => x.error).map((x) => ({ school: x.school, error: x.error })), next: one && items.length === lim ? items[items.length - 1].id : "" };
  }
  if (op === "thread") {
    const school = schoolOf(b.school), id = s(b.id); if (!school || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Pick a conversation." };
    const r = await get(school, "/version/1/locations/" + await efcLoc(school) + "/conversations/" + id + "/messages?limit=60");
    if (r.code !== 200 || !Array.isArray(r.body)) return { ok: false, error: why(r.code) };
    const msgs = (r.body as Row[]).map((m) => ({ id: s(m.id), dir: s(m.direction), channel: s(m.channel), status: s(m.status), memberId: s(m.memberId),
      from: { name: s((m.from as Row)?.name), address: s((m.from as Row)?.address) }, to: { name: s((m.to as Row)?.name), address: s((m.to as Row)?.address) },
      subject: s(m.subject), body: s(m.body), read: !!m.read, at: s(m.occurredOn) || s(m.createdOn),
      files: (Array.isArray(m.attachments) ? m.attachments as Row[] : []).map((a) => ({ name: s(a.fileName), size: Number(a.size) || 0, url: s(a.url) })) })).reverse();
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
    return { ok: true, id: s((r.body as Row)?.id), status: s((r.body as Row)?.status) || "pending" };
  }
  return { ok: false, error: "Unknown action." };
}
