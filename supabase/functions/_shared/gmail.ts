// 10 Dec 2026 (Mark): Email inside AMA OS: the shared info@ Gmail inbox for front desk and management, so the team never has to leave AMA OS.
// Connected once by Mark through Google's own sign-in (OAuth, AMA's internal Google app, Gmail access only). The refresh token is kept in
// ama_os.connections (GMAIL_REFRESH) and never shown. Reading, replying, new emails, archive, read/unread, star, AI reply drafts, and
// the AMA family each email is from.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const GMAIL_BOX = "info@australianmartialarts.com.au";
export const GMAIL_REDIRECT = "https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/amaos-sync?gmail=cb";
const SCOPES = "https://www.googleapis.com/auth/gmail.modify openid email";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";
let tok = { v: "", exp: 0 };

async function hmac(msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode((await key("GMAIL_CLIENT_SECRET")) + ":amaos-gmail"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** The Google sign-in link Mark opens to connect info@ (state is signed and expires in 15 minutes). */
export async function gmailConnectUrl(by: string) {
  const id = await key("GMAIL_CLIENT_ID"); if (!id || !(await key("GMAIL_CLIENT_SECRET"))) return { ok: false, error: "The Gmail app's client ID and secret aren't saved yet (Settings > Connections)." };
  const st = Date.now().toString(36) + "." + encodeURIComponent(by.split(" ")[0]), sig = await hmac(st);
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  Object.entries({ client_id: id, redirect_uri: GMAIL_REDIRECT, response_type: "code", scope: SCOPES, access_type: "offline", prompt: "consent", login_hint: GMAIL_BOX, state: st + "." + sig })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  return { ok: true, url: u.toString() };
}

/** Google sends Mark back here after he allows access. Saves the refresh token if it's info@. Returns a page that goes back to AMA OS. */
export async function gmailCallback(url: URL): Promise<Response> {
  const page = (msg: string) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AMA OS</title><body style="font-family:system-ui;padding:40px;max-width:520px;margin:auto"><h2>AMA OS email</h2><p>${msg}</p><p><a href="https://ama-os.train-ama.com/#/email">Back to AMA OS</a></p><script>setTimeout(function(){location.href='https://ama-os.train-ama.com/#/email'},2500)</script>`, { headers: { "content-type": "text/html; charset=utf-8" } });
  const code = url.searchParams.get("code") ?? "", state = url.searchParams.get("state") ?? "";
  if (!code) return page("Google didn't connect the inbox (" + (url.searchParams.get("error") ?? "no code") + ").");
  const p = state.split("."); if (p.length !== 3 || (await hmac(p[0] + "." + p[1])) !== p[2] || Date.now() - parseInt(p[0], 36) > 900000) return page("That link has expired. Press Connect Gmail again.");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: await key("GMAIL_CLIENT_ID"), client_secret: await key("GMAIL_CLIENT_SECRET"), redirect_uri: GMAIL_REDIRECT, grant_type: "authorization_code" }) });
  const j = await r.json() as Row;
  if (!r.ok || !j.refresh_token) return page("Google didn't hand over access (" + s(j.error_description || j.error || "no refresh token") + ").");
  const who = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + s(j.access_token) } })).json() as Row;
  if (s(who.email).toLowerCase() !== GMAIL_BOX) return page("That was " + s(who.email) + ". Please sign in as " + GMAIL_BOX + ".");
  await sql`insert into ama_os.connections (name, value, set_by) values ('GMAIL_REFRESH', ${s(j.refresh_token)}, ${decodeURIComponent(p[1]) + ' (Gmail sign-in)'}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${decodeURIComponent(p[1])}, '', '', 'gmail connected', ${sql.json({ box: GMAIL_BOX } as never)})`.catch(() => {});
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 };
  return page("Connected. The info@ inbox is now in AMA OS.");
}

async function access(): Promise<string> {
  if (tok.v && Date.now() < tok.exp) return tok.v;
  const rt = (await sql`select value from ama_os.connections where name = 'GMAIL_REFRESH'`)[0]?.value; if (!rt) throw new Error("NOTCONNECTED");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: s(rt), client_id: await key("GMAIL_CLIENT_ID"), client_secret: await key("GMAIL_CLIENT_SECRET"), grant_type: "refresh_token" }) });
  const j = await r.json() as Row; if (!r.ok) throw new Error("Gmail sign-in needs renewing (" + s(j.error) + "). Mark can press Connect Gmail again.");
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 }; return tok.v;
}
async function g(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: "Bearer " + await access(), "content-type": "application/json", ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error(s((j.error as Row)?.message) || "Gmail said no (" + r.status + ")."); return j;
}

const hdr = (m: Row, n: string) => s(((m.payload as Row)?.headers as Row[] ?? []).find((h) => s(h.name).toLowerCase() === n.toLowerCase())?.value);
const b64 = (d: string) => { try { const bin = atob(d.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch (_) { return ""; } };
function parts(p: Row, out: { text: string; html: string; files: Row[] }) {
  const mt = s(p.mimeType), body = (p.body ?? {}) as Row;
  if (s(p.filename) && body.attachmentId) out.files.push({ name: s(p.filename), type: mt, size: Number(body.size) || 0, id: s(body.attachmentId) });
  else if (mt === "text/plain" && body.data && !out.text) out.text = b64(s(body.data));
  else if (mt === "text/html" && body.data && !out.html) out.html = b64(s(body.data));
  ((p.parts ?? []) as Row[]).forEach((x) => parts(x, out));
}
/** The family an email address belongs to, from AMA OS's copy of EFC parents and Enrolments. */
async function familyOf(email: string) {
  const e = email.toLowerCase().trim(); if (!e) return null;
  const r = await sql`select source, data from ama_os.mirror where source in ('EFC parents', 'Enrolments') and lower(data->>'Email') = ${e} limit 3`;
  if (!r.length) return null; const d = r[0].data as Row;
  return { name: s(d["Parent first name"] ? d["Parent first name"] + " " + s(d["Parent last name"]) : d["Account holder"] || d["Parent name"] || d["Name"]).trim(), mobile: s(d["Mobile"]), school: s(d["Location"] || d["School"]) };
}

export async function gmail(me: { name: string; first: string; role: string }, b: Row) {
  const op = s(b.op);
  try {
    if (op === "status") { try { const p = await g("/profile"); return { ok: true, connected: true, box: s(p.emailAddress) }; } catch (e) { return { ok: true, connected: false, why: String((e as Error).message) === "NOTCONNECTED" ? "" : String((e as Error).message), canConnect: me.first === "mark" || me.first === "tate" }; } }
    if (op === "connect") { if (me.first !== "mark" && me.first !== "tate") return { ok: false, error: "Only Mark connects the inbox." }; return await gmailConnectUrl(me.name); }
    if (op === "list") {
      const box = ({ inbox: "in:inbox", unread: "in:inbox is:unread", starred: "is:starred", sent: "in:sent", all: "" } as Record<string, string>)[s(b.box) || "inbox"] ?? "in:inbox";
      const q = [box, s(b.q)].filter(Boolean).join(" "), u = "/threads?maxResults=25" + (q ? "&q=" + encodeURIComponent(q) : "") + (b.page ? "&pageToken=" + encodeURIComponent(s(b.page)) : "");
      const L = await g(u), T = (L.threads ?? []) as Row[];
      const items = await Promise.all(T.map(async (t) => {
        const th = await g("/threads/" + s(t.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=To");
        const ms = (th.messages ?? []) as Row[], last = ms[ms.length - 1] ?? {}, first = ms[0] ?? {};
        return { id: s(t.id), subject: hdr(first, "Subject") || "(no subject)", from: hdr(last, "From"), to: hdr(last, "To"), at: Number(last.internalDate) || 0, snippet: s(last.snippet),
          n: ms.length, unread: ms.some((m) => ((m.labelIds ?? []) as string[]).includes("UNREAD")), starred: ms.some((m) => ((m.labelIds ?? []) as string[]).includes("STARRED")) };
      }));
      return { ok: true, items, next: s(L.nextPageToken) };
    }
    if (op === "thread") {
      const th = await g("/threads/" + encodeURIComponent(s(b.id)) + "?format=full"), ms = (th.messages ?? []) as Row[];
      const out = ms.map((m) => { const o = { text: "", html: "", files: [] as Row[] }; parts(m.payload as Row, o);
        return { id: s(m.id), from: hdr(m, "From"), to: hdr(m, "To"), cc: hdr(m, "Cc"), subject: hdr(m, "Subject"), at: Number(m.internalDate) || 0, msgId: hdr(m, "Message-ID"), refs: hdr(m, "References"), text: o.text, html: o.html, files: o.files }; });
      if (ms.some((m) => ((m.labelIds ?? []) as string[]).includes("UNREAD"))) await g("/threads/" + encodeURIComponent(s(b.id)) + "/modify", { method: "POST", body: JSON.stringify({ removeLabelIds: ["UNREAD"] }) });
      const em = (out[0]?.from.match(/<([^>]+)>/)?.[1] ?? out[0]?.from ?? "").trim();
      return { ok: true, id: s(b.id), messages: out, family: em.toLowerCase() === GMAIL_BOX ? null : await familyOf(em) };
    }
    if (op === "attachment") { const a = await g("/messages/" + encodeURIComponent(s(b.msg)) + "/attachments/" + encodeURIComponent(s(b.att))); return { ok: true, data: s(a.data) }; }
    if (op === "modify") {
      const add: string[] = [], rm: string[] = [], a = s(b.action);
      if (a === "archive") rm.push("INBOX"); else if (a === "inbox") add.push("INBOX"); else if (a === "read") rm.push("UNREAD"); else if (a === "unread") add.push("UNREAD"); else if (a === "star") add.push("STARRED"); else if (a === "unstar") rm.push("STARRED");
      else return { ok: false, error: "Unknown action." };
      await g("/threads/" + encodeURIComponent(s(b.id)) + "/modify", { method: "POST", body: JSON.stringify({ addLabelIds: add, removeLabelIds: rm }) });
      return { ok: true };
    }
    if (op === "send") {
      const to = s(b.to).trim(), subject = s(b.subject).trim(), body = s(b.body).trim();
      if (!to || !body) return { ok: false, error: "Add who it's to and the message." };
      const enc = (t: string) => /[^\x20-\x7E]/.test(t) ? "=?UTF-8?B?" + btoa(String.fromCharCode(...new TextEncoder().encode(t))) + "?=" : t;
      const lines = ["From: Australian Martial Arts <" + GMAIL_BOX + ">", "To: " + to, ...(s(b.cc).trim() ? ["Cc: " + s(b.cc).trim()] : []), "Subject: " + enc(subject || "(no subject)"),
        ...(s(b.inReplyTo) ? ["In-Reply-To: " + s(b.inReplyTo), "References: " + (s(b.refs) ? s(b.refs) + " " : "") + s(b.inReplyTo)] : []),
        "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", btoa(String.fromCharCode(...new TextEncoder().encode(body))).replace(/.{76}/g, "$&\r\n")];
      const raw = btoa(String.fromCharCode(...new TextEncoder().encode(lines.join("\r\n")))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const r = await g("/messages/send", { method: "POST", body: JSON.stringify({ raw, ...(s(b.threadId) ? { threadId: s(b.threadId) } : {}) }) });
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', ${me.role}, 'email sent', ${sql.json({ to, subject, thread: s(b.threadId) } as never)})`.catch(() => {});
      return { ok: true, id: s(r.id) };
    }
    if (op === "draft") { // AI reply draft in AMA's voice; staff read and edit it before sending
      const th = await gmail(me, { op: "thread", id: b.id }) as Row; if (!th.ok) return th;
      const ms = (th.messages as Row[]).slice(-6).map((m) => "From: " + s(m.from) + "\n" + (s(m.text) || s(m.html).replace(/<[^>]+>/g, " ")).replace(/\n>.*$/gs, "").slice(0, 2500)).join("\n\n---\n\n");
      const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key set up." };
      const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 3000, messages: [{ role: "user", content:
          "You write email replies for the front desk of Australian Martial Arts Academy (AMA), a family martial arts school in Sydney with five schools. Warm, clear, professional, Australian spelling, short paragraphs. " +
          "Never promise anything you don't know (prices, dates, gradings, refunds, discounts); where a staff member must check something, write [check: ...] in square brackets so they fill it in. Never offer discounts. " +
          "Sign off: Kind regards,\n" + me.name.split(" ")[0] + "\nAustralian Martial Arts\n\nThe email thread (newest last):\n\n" + ms + "\n\nWrite only the reply body." }] }) });
      const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
      if (!r.ok) return { ok: false, error: j.error?.message ?? "The AI didn't answer." };
      return { ok: true, text: (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim() };
    }
    return { ok: false, error: "Unknown request." };
  } catch (e) { const m = String((e as Error).message); return m === "NOTCONNECTED" ? { ok: false, notConnected: true, error: "The info@ inbox isn't connected yet." } : { ok: false, error: m.slice(0, 200) }; }
}
