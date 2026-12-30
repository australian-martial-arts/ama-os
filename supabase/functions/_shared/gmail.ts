// 10 Dec 2026 (Mark): Email inside AMA OS: the shared info@ Gmail inbox for front desk and management, so the team never has to leave AMA OS.
// Connected once by Mark through Google's own sign-in (OAuth, AMA's internal Google app, Gmail access only). The refresh token is kept in
// ama_os.connections (GMAIL_REFRESH) and never shown. Reading, replying, new emails, archive, read/unread, star, AI reply drafts, and
// the AMA family each email is from.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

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
  // Supabase serves function pages as plain text, so send the person straight back to AMA OS with the result in the link.
  const page = (msg: string) => new Response(null, { status: 302, headers: { location: "https://ama-os.train-ama.com/?gm=" + encodeURIComponent(msg) + "#/email" } });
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
export async function g(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: "Bearer " + await access(), "content-type": "application/json", ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error(s((j.error as Row)?.message) || "Gmail said no (" + r.status + ")."); return j;
}

export const hdr = (m: Row, n: string) => s(((m.payload as Row)?.headers as Row[] ?? []).find((h) => s(h.name).toLowerCase() === n.toLowerCase())?.value);
const b64 = (d: string) => { try { const bin = atob(d.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch (_) { return ""; } };
export function parts(p: Row, out: { text: string; html: string; files: Row[] }) {
  const mt = s(p.mimeType), body = (p.body ?? {}) as Row;
  // 16 Dec 2026 (Tate): images inside an email point at a part by its Content-ID ("cid:"); keep it so the page can show them in place
  const cidH = s(((p.headers ?? []) as Row[]).find((h) => s(h.name).toLowerCase() === "content-id")?.value).replace(/^<|>$/g, "");
  if (cidH && /^image\//.test(mt) && !body.attachmentId && body.data) out.files.push({ name: s(p.filename) || "image", type: mt, size: Number(body.size) || 0, cid: cidH, inline: true, data: s(body.data) });
  else if (s(p.filename) && body.attachmentId) out.files.push({ name: s(p.filename), type: mt, size: Number(body.size) || 0, id: s(body.attachmentId), ...(cidH ? { cid: cidH } : {}) });
  else if (cidH && /^image\//.test(mt) && body.attachmentId) out.files.push({ name: "image", type: mt, size: Number(body.size) || 0, id: s(body.attachmentId), cid: cidH, inline: true });
  else if (mt === "text/plain" && body.data && !out.text) out.text = b64(s(body.data));
  else if (mt === "text/html" && body.data && !out.html) out.html = b64(s(body.data));
  ((p.parts ?? []) as Row[]).forEach((x) => parts(x, out));
}
/** The email in Gmail's raw format (plain text, optional attachments), for sending or saving as a draft. */
// 17 Dec 2026 (Tate: "add email bold and all that"): formatted emails. Only simple formatting is kept: bold, italic, underline,
// strikethrough, lists, links (http, https, mailto), text colour, quotes and line breaks; anything else is dropped, its words kept.
const OK_TAGS = new Set(["b", "strong", "i", "em", "u", "s", "strike", "br", "p", "div", "span", "ul", "ol", "li", "a", "blockquote", "font"]);
export function cleanHtml(h: string): string {
  return h.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|iframe|object|embed|head|title|svg|math|template|noscript|textarea|select|button)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g, (_m, close: string, tag: string, attrs: string) => {
      const t = tag.toLowerCase(); if (!OK_TAGS.has(t)) return "";
      if (close) return "</" + t + ">";
      let keep = "";
      if (t === "a") { const h = /href\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs); const u = h ? (h[2] ?? h[3] ?? "").trim() : ""; if (/^(https?:|mailto:)/i.test(u)) keep += ' href="' + u.replace(/"/g, "&quot;") + '"'; }
      const st = /style\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
      if (st) { const ok = (st[2] ?? st[3] ?? "").split(";").map((x) => x.trim()).filter((x) => /^(color|background-color|font-weight|font-style|text-decoration(-line)?)\s*:\s*[#a-zA-Z0-9(),.\s%-]+$/i.test(x)); if (ok.length) keep += ' style="' + ok.join("; ") + '"'; }
      if (t === "font") { const c = /color\s*=\s*"?(#[0-9a-fA-F]{3,6}|[a-zA-Z]+)"?/i.exec(attrs); return c ? '<span style="color: ' + c[1] + '">' : "<span>"; }
      return "<" + t + keep + (t === "br" ? "" : "") + ">";
    }).replace(/<\/font>/g, "</span>");
}

export function buildRaw(b: Row): string | Row {
  const to = s(b.to).trim(), subject = s(b.subject).trim(), body = s(b.body);
  const enc = (t: string) => /[^\x20-\x7E]/.test(t) ? "=?UTF-8?B?" + btoa(String.fromCharCode(...new TextEncoder().encode(t))) + "?=" : t;
  const b64u = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
  const wrap = (t: string) => t.replace(/.{76}/g, "$&\r\n");
  const files = ((b.files ?? []) as Row[]).filter((f) => s(f.data)).slice(0, 10); // attachments: { name, type, data (base64) }
  if (files.reduce((a, f) => a + s(f.data).length * 0.75, 0) > 18e6) return { ok: false, error: "Attachments are too big (18 MB at most)." };
  const head = ["From: Australian Martial Arts <" + GMAIL_BOX + ">", "To: " + to, ...(s(b.cc).trim() ? ["Cc: " + s(b.cc).trim()] : []), "Subject: " + enc(subject || "(no subject)"),
    ...(s(b.inReplyTo) ? ["In-Reply-To: " + s(b.inReplyTo), "References: " + (s(b.refs) ? s(b.refs) + " " : "") + s(b.inReplyTo)] : []), "MIME-Version: 1.0"];
  const bnd = "amaos" + Date.now().toString(36), html = s(b.html).trim() ? cleanHtml(s(b.html)) : s(b.sigHtml) ? s(b.sigBody).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>") : ""; // 30 Dec 2026: the signature card needs the formatted version
  // with formatting: the words as plain text and the formatted version together (multipart/alternative), so every mail app shows one
  const alt = "amaalt" + Date.now().toString(36), bodyPart = html
    ? ['Content-Type: multipart/alternative; boundary="' + alt + '"', "", "--" + alt, "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap(b64u(body)),
      "--" + alt, "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap(b64u('<div style="font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.5">' + html + s(b.sigHtml) + "</div>")), "--" + alt + "--"]
    : ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap(b64u(body))];
  const lines = !files.length ? [...head, ...bodyPart]
    : [...head, 'Content-Type: multipart/mixed; boundary="' + bnd + '"', "", "--" + bnd, ...bodyPart,
      ...files.flatMap((f) => { const nm = s(f.name).replace(/["\r\n]/g, "") || "file"; return ["--" + bnd, "Content-Type: " + (s(f.type) || "application/octet-stream") + '; name="' + enc(nm) + '"', "Content-Transfer-Encoding: base64", 'Content-Disposition: attachment; filename="' + enc(nm) + '"', "", wrap(s(f.data).replace(/\s/g, ""))]; }),
      "--" + bnd + "--"];
  const u8 = new TextEncoder().encode(lines.join("\r\n")); let bin = ""; for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode(...u8.subarray(i, i + 32768)); // big attachments: in chunks
  const raw = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return raw;
}

export async function gmail(me: { name: string; first: string; role: string }, b: Row): Promise<Row> {
  const op = s(b.op);
  try {
    if (op === "sigsave") { const E = await import("./emailsig.ts"); const first = me.name.split(" ")[0]; if (!E.SIG_ON(first)) return { ok: false, error: "Not switched on for you yet." };
      await E.sigSave(first, me.name, b); const g2 = await E.sigFor(me.name, first); return { ok: true, sig: { ...g2, html: E.sigHtml(g2) } }; }
    if (op === "status") { try { const p = await g("/profile"); const first = me.name.split(" ")[0], E = await import("./emailsig.ts");
      const sg = E.SIG_ON(first) ? await E.sigFor(me.name, first).then((x) => ({ ...x, html: E.sigHtml(x) })).catch(() => null) : null;
      return { ok: true, connected: true, box: s(p.emailAddress), staff: first, sig: sg }; } catch (e) { return { ok: true, connected: false, why: String((e as Error).message) === "NOTCONNECTED" ? "" : String((e as Error).message), canConnect: me.first === "mark" || me.first === "tate" }; } }
    if (op === "connect") { if (me.first !== "mark" && me.first !== "tate") return { ok: false, error: "Only Mark connects the inbox." }; return await gmailConnectUrl(me.name); }
    if (op === "list") {
      const box = ({ inbox: "in:inbox", unread: "in:inbox is:unread", starred: "is:starred", sent: "in:sent", all: "" } as Record<string, string>)[s(b.box) || "inbox"] ?? "in:inbox";
      const q = [box, s(b.q)].filter(Boolean).join(" "), u = "/threads?maxResults=25" + (q ? "&q=" + encodeURIComponent(q) : "") + (b.page ? "&pageToken=" + encodeURIComponent(s(b.page)) : "");
      const L = await g(u), T = (L.threads ?? []) as Row[];
      const items = await Promise.all(T.map(async (t) => {
        const th = await g("/threads/" + s(t.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=To");
        const ms = (th.messages ?? []) as Row[], last = ms[ms.length - 1] ?? {}, first = ms[0] ?? {};
        const W = await import("./emailwork.ts"); const v = await W.upsertThread(th).catch(() => null);
        return { id: s(t.id), subject: hdr(first, "Subject") || "(no subject)", from: hdr(last, "From"), to: hdr(last, "To"), at: Number(last.internalDate) || 0, snippet: W.decodeEnt(s(last.snippet)),
          n: ms.length, unread: v ? v.unread : W.threadUnread(ms), starred: ms.some((m) => ((m.labelIds ?? []) as string[]).includes("STARRED")) };
      }));
      // 29 Dec 2026: Unread shows only what is still unread (an answered email Gmail had left unread was just marked read above)
      if (s(b.box) === "unread") items.splice(0, items.length, ...items.filter((x) => x.unread));
      const W = await import("./emailwork.ts"), ids = items.map((x) => x.id);
      const need = ids.length ? await sql`select id from ama_os.email_threads where id in ${sql(ids)} and (tag = '' or tag_n <> n)` : [];
      let tagError = "";
      if (need.length) await W.tagThreads(need.map((r) => s(r.id))).catch((e) => { tagError = String((e as Error).message ?? e).slice(0, 160); console.log("email tag " + tagError); }); // 10 Dec 2026: tagged before answering (only new ones, so later loads are quick)
      const meta = (await W.emailWork(me, { op: "meta", ids }))?.meta ?? {};
      return { ok: true, items: items.map((x) => ({ ...x, meta: (meta as Row)[x.id] ?? null })), next: s(L.nextPageToken), tagError };
    }
    if (op === "thread") {
      const th = await g("/threads/" + encodeURIComponent(s(b.id)) + "?format=full"), ms = (th.messages ?? []) as Row[];
      const out = ms.map((m) => { const o = { text: "", html: "", files: [] as Row[] }; parts(m.payload as Row, o);
        return { id: s(m.id), from: hdr(m, "From"), to: hdr(m, "To"), cc: hdr(m, "Cc"), subject: hdr(m, "Subject"), at: Number(m.internalDate) || 0, msgId: hdr(m, "Message-ID"), refs: hdr(m, "References"), text: o.text, html: o.html, files: o.files, draft: ((m.labelIds ?? []) as string[]).includes("DRAFT") }; });
      const W = await import("./emailwork.ts"), wasUnread = ms.some((m) => ((m.labelIds ?? []) as string[]).includes("UNREAD"));
      // 29 Dec 2026: the labels read above are from before it was marked read; without taking UNREAD off them the copy below said unread again
      if (!b.peek && wasUnread && await W.setRead([s(b.id)], true)) for (const m of ms) m.labelIds = ((m.labelIds ?? []) as string[]).filter((x) => x !== "UNREAD");
      await W.upsertThread(th).catch(() => null);
      const other = out.find((m) => (m.from.match(/<([^>]+)>/)?.[1] ?? m.from).trim().toLowerCase() !== GMAIL_BOX);
      const em = other ? (other.from.match(/<([^>]+)>/)?.[1] ?? other.from).trim() : (out[0]?.to.match(/<([^>]+)>/)?.[1] ?? out[0]?.to ?? "").trim();
      return { ok: true, id: s(b.id), unread: !!b.peek && wasUnread, messages: out, email: em.toLowerCase(), family: b.nofam ? null : await W.familyByEmail(em).catch(() => null) };
    }
    if (op === "attachment") { const a = await g("/messages/" + encodeURIComponent(s(b.msg)) + "/attachments/" + encodeURIComponent(s(b.att))); return { ok: true, data: s(a.data) }; }
    if (op === "modify") {
      const add: string[] = [], rm: string[] = [], a = s(b.action);
      if (a === "archive") rm.push("INBOX"); else if (a === "inbox") add.push("INBOX"); else if (a === "read") rm.push("UNREAD"); else if (a === "unread") add.push("UNREAD"); else if (a === "star") add.push("STARRED"); else if (a === "unstar") rm.push("STARRED");
      else return { ok: false, error: "Unknown action." };
      const W = await import("./emailwork.ts"), id = s(b.id);
      if (a === "read" || a === "unread") return await W.setRead([id], a === "read") ? { ok: true } : { ok: false, error: "Gmail didn't take it. Try again." };
      await g("/threads/" + encodeURIComponent(s(b.id)) + "/modify", { method: "POST", body: JSON.stringify({ addLabelIds: add, removeLabelIds: rm }) });
      if (a === "archive" || a === "inbox") await sql`update ama_os.email_threads set in_inbox = ${a === "inbox"} where id = ${id}`; else await sql`update ama_os.email_threads set starred = ${a === "star"} where id = ${id}`;
      return { ok: true };
    }
    if (op === "send") {
      const to = s(b.to).trim(), subject = s(b.subject).trim(), body = s(b.body).trim();
      if (!to || !body) return { ok: false, error: "Add who it's to and the message." };
      let bb = b; const first = me.name.split(" ")[0], E = await import("./emailsig.ts");
      if (E.SIG_ON(first)) { // 30 Dec 2026: the signature card under "Kind regards,"
        const sg = await E.sigFor(me.name, first), core = E.stripOldSig(s(b.body), first), nm = first.replace(/[^A-Za-z-]/g, "");
        const h = s(b.html).trim() ? s(b.html).replace(new RegExp("(<br\\s*/?>|</div>\\s*<div>|\\s)*" + nm + "\\s*(<br\\s*/?>|</div>\\s*<div>)\\s*Australian Martial Arts\\s*(</div>)?\\s*(<br\\s*/?>|<div><br\\s*/?></div>|\\s)*$", "i"), "$3") : "";
        bb = { ...b, body: core + "\n" + E.sigText(sg), sigBody: core, html: h, sigHtml: E.sigHtml(sg) };
      }
      const rr = buildRaw(bb); if (typeof rr !== "string") return rr; const raw = rr;
      const r = await g("/messages/send", { method: "POST", body: JSON.stringify({ raw, ...(s(b.threadId) ? { threadId: s(b.threadId) } : {}) }) });
      if (s(b.threadId)) await sql`update ama_os.email_threads set last_in = false, last_at = now(), n = n + 1, handler = case when handler = '' then ${me.name} else handler end, handler_at = coalesce(handler_at, now()) where id = ${s(b.threadId)}`.catch(() => {});
      if (s(b.threadId)) { const W = await import("./emailwork.ts"); await W.setRead([s(b.threadId)], true).catch(() => {}); } // 29 Dec 2026: answered = read, as in Gmail
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', ${me.role}, 'email sent', ${sql.json({ to, subject, thread: s(b.threadId) } as never)})`.catch(() => {});
      if (s(b.draftId)) { const W = await import("./emailwork.ts"); await W.draftDelete(s(b.draftId)).catch(() => {}); }
      return { ok: true, id: s(r.id) };
    }
    if (op === "suggest") { const W = await import("./emailwork.ts"); return await W.suggested(me, s(b.id), () => gmail(me, { op: "draft", id: b.id }) as Promise<Row>); }
    if (op === "draft") { // AI reply draft in AMA's voice; staff read and edit it before sending
      const th = await gmail(me, { op: "thread", id: b.id, nofam: true }) as Row; if (!th.ok) return th;
      const W = await import("./emailwork.ts"), ctx = await W.draftContext(s(th.email)).catch(() => W.AMA_FACTS);
      const ms = (th.messages as Row[]).slice(-6).map((m) => "From: " + s(m.from) + "\n" + (s(m.text) || s(m.html).replace(/<[^>]+>/g, " ")).replace(/\n>.*$/gs, "").slice(0, 2500)).join("\n\n---\n\n");
      // 15 Dec 2026 (Mark): AMA's own approved templates (Sarah's included) guide the draft: the ones that fit this email's kind first
      const tg = s((await sql`select tag from ama_os.email_threads where id = ${s(b.id)}`.catch(() => []))[0]?.tag), TW: Record<string, RegExp> = { cancel: /cancel/i, hold: /hold|recovery/i, enquiry: /trial|getting started|join|enrol|welcome|enquir/i, events: /party|camp|birthday|night out/i, billing: /pay|invoice|bill|fee/i, classes: /class|grading|essay|belt|uniform/i };
      const T = (await sql`select name, text from ama_os.email_templates where status = 'approved' order by ord`.catch(() => [])) as unknown as { name: string; text: string }[];
      const fit = T.filter((x) => TW[tg]?.test(x.name + " " + x.text.slice(0, 300))), pick = (fit.length ? fit : T).slice(0, 6);
      const tplTxt = pick.length ? "\n\nAMA's approved email templates" + (fit.length ? " for this kind of email" : "") + ". When one fits, base the reply on it: keep its wording, steps and links, and fill it in for this family. If none fits, write in the same style:\n\n" + pick.map((x) => "### " + x.name + "\n" + x.text.slice(0, 2000)).join("\n\n").slice(0, 9000) : "";
      const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key set up." };
      const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 3000, messages: [{ role: "user", content:
          "You write email replies for the front desk of Australian Martial Arts Academy (AMA), a family martial arts school in Sydney with five schools. Warm, clear, professional, Australian spelling, short paragraphs. " +
          "Never promise anything you don't know (prices, dates, gradings, refunds, discounts); where a staff member must check something, write [check: ...] in square brackets so they fill it in. Never offer discounts. " +
          "Use the family's AMA record below where it helps (children's names, school, class, belt, what is open for them), and only facts it gives. " +
          (s(b.hint).trim() ? "The staff member wants the reply to say: " + s(b.hint).trim().slice(0, 500) + "\n" : "") +
          "Sign off: Kind regards,\n" + me.name.split(" ")[0] + "\nAustralian Martial Arts\n\n" + ctx + tplTxt + "\n\nThe email thread (newest last):\n\n" + ms + "\n\nWrite only the reply body." }] }) });
      const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
      if (!r.ok) return { ok: false, error: j.error?.message ?? "The AI didn't answer." };
      return { ok: true, text: (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim() };
    }
    { const W = await import("./emailwork.ts"); const r = await W.emailWork(me, b); if (r) return r; }
    return { ok: false, error: "Unknown request." };
  } catch (e) { const m = String((e as Error).message); return m === "NOTCONNECTED" ? { ok: false, notConnected: true, error: "The info@ inbox isn't connected yet." } : { ok: false, error: m.slice(0, 200) }; }
}

// 14 Dec 2026 (Mark: "Send through info@ Gmail"): Family emails go from info@ itself, so they show as from info@ and replies land in the
// info@ inbox (and AMA OS). One family per message (never a group To/Bcc), with a one-click unsubscribe header so Gmail and Apple Mail show
// their own Unsubscribe button. Google allows about 2,000 a day from one mailbox; Family emails keeps under its own daily cap.
const b64s = (t: string) => { const b = new TextEncoder().encode(t); let s2 = ""; for (let i = 0; i < b.length; i += 0x8000) s2 += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s2); };
const wrap76 = (t: string) => t.replace(/.{1,76}/g, (m) => m + "\r\n");
export async function gmailSendHtml(to: string, subject: string, html: string, text: string, unsub?: { url: string; post: string }): Promise<string> {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) || /[\r\n,;<>]/.test(to)) return "not sent - no email";
  const bnd = "amaos" + crypto.randomUUID().replace(/-/g, "");
  const head = ["From: Australian Martial Arts Academy <" + GMAIL_BOX + ">", "To: " + to, "Subject: =?UTF-8?B?" + b64s(subject.replace(/[\r\n]+/g, " ")) + "?=", "MIME-Version: 1.0",
    ...(unsub ? ["List-Unsubscribe: <" + unsub.post + ">, <" + unsub.url + ">", "List-Unsubscribe-Post: List-Unsubscribe=One-Click"] : []),
    "Content-Type: multipart/alternative; boundary=\"" + bnd + "\""];
  const raw = head.join("\r\n") + "\r\n\r\n--" + bnd + "\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + wrap76(b64s(text)) +
    "--" + bnd + "\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + wrap76(b64s(html)) + "--" + bnd + "--\r\n";
  try { await g("/messages/send", { method: "POST", body: JSON.stringify({ raw: b64s(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }) }); return "sent"; }
  catch (e) { return "failed - Gmail " + String((e as Error).message ?? e).slice(0, 140); }
}
