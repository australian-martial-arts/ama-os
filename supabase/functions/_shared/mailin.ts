// 27 Dec 2026 (Tate: "do the 13 hub timers"): emails that arrive at info@ go into the person's GHL conversation (hub mailInTick), so staff see
// them next to the texts. Same emails left out, same new-contact rules. Reads Gmail only; nothing is sent to anyone. Each email goes in once
// (its Gmail id is the GHL message's outside id). Nothing until the automation mail_in is AMA OS's.
import { cached, ghl, GHL_LOCATION, ghlPost } from "./ghl.ts";
import { g, GMAIL_BOX, hdr, parts } from "./gmail.ts";
import { key } from "./keys.ts";
import { deliver, owns } from "./send.ts";
import { claim, err, load, movedAt, type Row, s, save } from "./tick.ts";

const QUERY = "in:inbox -from:me -category:promotions -category:social -category:forums", PER_RUN = 12, MAX_FILE = 10 * 1024 * 1024;
export const SKIP = /(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?@|notify@|alerts?@|bounce|@lc\.train-ama\.com|@email\.usercontent\.site|@australianmartialarts\.com\.au|@efcaquila|@zapier|@google\.com|@gohighlevel|@leadconnectorhq|@msgsndr|@stripe|@paypal|@xero|@facebookmail|@linkedin)/i;
export function parseFrom(v: unknown) { const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>/.exec(String(v ?? "")); return m ? { name: m[1].trim(), email: m[2].trim().toLowerCase() } : { name: "", email: s(v).toLowerCase() }; }
/** Why an email is left out ("" = it goes in). */
export function leftOut(m: Row): string {
  const f = parseFrom(hdr(m, "From")); if (!/^[^@\s]+@[^@\s]+$/.test(f.email)) return "no address"; if (SKIP.test(f.email)) return "automatic sender";
  return /bulk|list|junk|auto-|mailto:|https?:/i.test(hdr(m, "List-Unsubscribe") + hdr(m, "Precedence") + hdr(m, "Auto-Submitted")) ? "bulk or automatic" : "";
}
/** Mark's own Gmail is synced with GHL already, so emails from contacts that are Mark's are left out (hub mailin_skip_owner). */
const markId = () => cached("ghl_user_mark", 86400, async () => { const u = (((await ghl("/users/", { locationId: GHL_LOCATION })).users ?? []) as Row[]).find((x) => /mark/i.test(s(x.firstName || x.name)) && /loughran/i.test(s(x.lastName || x.name))); return { id: s(u?.id) }; });
async function contact(f: { name: string; email: string }) {
  const c = (((await ghl("/contacts/", { locationId: GHL_LOCATION, query: f.email })).contacts ?? []) as Row[]).find((x) => s(x.email).toLowerCase() === f.email); if (c) return { id: s(c.id), owner: s(c.assignedTo) };
  const p = f.name.replace(/[^A-Za-z' -]/g, " ").trim().split(/\s+/), r = await ghlPost("/contacts/upsert", { locationId: GHL_LOCATION, firstName: p[0] || "", lastName: p.slice(1).join(" "), email: f.email, source: "Email to info@", tags: ["email enquiry"] }), b = (r.body ?? {}) as Row;
  return { id: s((b.contact as Row)?.id ?? b.id), owner: "" };
}
async function conversation(cid: string) {
  const c = (((await ghl("/conversations/search", { locationId: GHL_LOCATION, contactId: cid })).conversations ?? []) as Row[])[0]; if (c) return s(c.id);
  const b = ((await ghlPost("/conversations/", { locationId: GHL_LOCATION, contactId: cid })).body ?? {}) as Row; return s((b.conversation as Row)?.id ?? b.id);
}
async function files(mid: string, list: Row[], conv: string, cid: string) {
  const urls: string[] = [];
  for (const f of list.slice(0, 5)) try {
    if (Number(f.size) > MAX_FILE) continue;
    const a = await g("/messages/" + mid + "/attachments/" + encodeURIComponent(s(f.id))), bytes = Uint8Array.from(atob(s(a.data).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const fd = new FormData(); fd.set("conversationId", conv); fd.set("locationId", GHL_LOCATION); fd.set("contactId", cid); fd.set("fileAttachment", new Blob([bytes], { type: s(f.type) || "application/octet-stream" }), s(f.name) || "file");
    const r = await fetch("https://services.leadconnectorhq.com/conversations/messages/upload", { method: "POST", body: fd, signal: AbortSignal.timeout(30000), headers: { Authorization: "Bearer " + await key("GHL_TOKEN"), Version: "2021-04-15", Accept: "application/json" } });
    if (r.ok) urls.push(...Object.values(((await r.json()) as Row).uploadedFiles as Row ?? {}).map(s).filter(Boolean)); else console.log("mail in: file " + r.status);
  } catch (e) { console.log("mail in: file " + err(e)); }
  return urls;
}
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
async function put(m: Row): Promise<string> {
  const from = hdr(m, "From"), f = parseFrom(from), c = await contact(f); if (!c.id) return "failed - no contact"; const mark = (await markId().catch(() => ({ id: "" }))).id; if (mark && c.owner === mark) return "not sent - Mark's own contact";
  const conv = await conversation(c.id); if (!conv) return "failed - no conversation";
  const p = { text: "", html: "", files: [] as Row[] }; parts((m.payload ?? {}) as Row, p); const real = p.files.filter((x) => !x.inline && !x.cid && x.id);
  const r = await ghlPost("/conversations/messages/inbound", { type: "Email", conversationId: conv, contactId: c.id, attachments: await files(s(m.id), real, conv, c.id), subject: hdr(m, "Subject") || "(no subject)",
    html: (p.html || "<pre>" + esc(p.text) + "</pre>") + (real.length ? "<p><i>Attachments: " + real.map((x) => esc(s(x.name))).join(", ") + "</i></p>" : ""), emailFrom: from, emailTo: GMAIL_BOX, altId: "gmail-" + s(m.id), date: new Date(Number(m.internalDate)).toISOString() });
  return r.code >= 200 && r.code < 300 ? "sent to GHL" : "failed - GHL " + r.code + " " + r.text.slice(0, 120);
}
/** Every 5 minutes. */
export async function mailTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (!o.preview) { if (!(await owns("mailin"))) return { off: true }; if (!(await claim("mailin_run", 4))) return { busy: true }; }
  const since = o.preview ? Date.now() - 864e5 : Math.max((await load<{ last: number }>("mailin"))?.last ?? 0, await movedAt("mail_in"));
  const ids = ((await g("/messages?maxResults=100&q=" + encodeURIComponent(QUERY + " after:" + Math.floor(since / 1000)))).messages ?? []) as Row[], n: Record<string, number> = {}, add = (k: string) => { n[k] = (n[k] ?? 0) + 1; };
  const L = (await Promise.all(ids.map((x) => g("/messages/" + s(x.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=List-Unsubscribe&metadataHeaders=Precedence&metadataHeaders=Auto-Submitted")))).filter((m) => Number(m.internalDate) > since).sort((a, b) => Number(a.internalDate) - Number(b.internalDate));
  let last = since, done = 0;
  for (const m of L) {
    const why = leftOut(m); if (why) { add(why); last = Number(m.internalDate); continue; } if (o.preview) { add("would go in"); continue; } if (done >= PER_RUN) break;
    done++; const full = await g("/messages/" + s(m.id) + "?format=full");
    const r = await deliver("mailin:" + s(m.id), { flow: "mailin", record: s(m.id), kind: "email", channel: "email", to: "GHL", subject: hdr(full, "Subject").slice(0, 200), body: "" }, () => put(full));
    if (/^failed/.test(r)) { add("failed"); console.log("mail in: " + r); break; } // stays first in line; after 3 tries it is passed over
    add(/^sent/.test(r) ? "went in" : "passed over"); last = Number(m.internalDate);
  }
  if (!o.preview) await save("mailin", { last }); return { ok: true, ...n };
}
