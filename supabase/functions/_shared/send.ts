// 11 Dec 2026 (Mark: everything runs natively in AMA OS): AMA OS's own texts and emails to families and staff, through GHL,
// the same way the hub sends them (hub sendSms_, cxGhlEmail_, cxContactForEmail_, cxGhlUpload_, staffTell_).
// Every message goes through deliver(): it is recorded once in ama_os.flow_sends (so nothing is ever sent twice) and is only
// really sent when AMA OS owns that automation and the master switch is on (canSend). Otherwise it is recorded as 'would send'.
import { canSend, sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";
import { textTime } from "./clockin.ts";

type Row = Record<string, unknown>;
const BASE = "https://services.leadconnectorhq.com", LOC = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney";
export const INFO_EMAIL = "info@australianmartialarts.com.au";
const s = (v: unknown) => String(v ?? "").trim();

async function gh(method: string, path: string, body?: unknown, version = "2021-07-28") {
  const tok = await secretKey("GHL_TOKEN");
  const r = await fetch(BASE + path, { method, signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + tok, Version: version, Accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined }).catch((e) => ({ ok: false, status: 0, text: async () => String(e), json: async () => ({}) }) as unknown as Response);
  const text = await r.text().catch(() => "");
  let json: Row = {}; try { json = JSON.parse(text); } catch (_) { /* not JSON */ }
  return { ok: r.ok, status: r.status, json, text };
}

/** Same as the hub's smsClean_: plain quotes and dashes, no emoji (Mark: no emoji in any SMS). */
export function smsClean(t: unknown) {
  return String(t ?? "")
    .replace(/[‘’‚‛′]/g, "'").replace(/[“”„″]/g, '"')
    .replace(/[‒–—―]/g, "-").replace(/…/g, "...").replace(/[•·]/g, "-").replace(/ /g, " ")
    .replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2460}-\u{24FF}\u{25A0}-\u{27BF}\u{2900}-\u{297F}\u{2B00}-\u{2BFF}\u{3030}\u{303D}\u{3297}\u{3299}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu, "")
    .replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n").replace(/ +([!?.,])/g, "$1").trim();
}
/** Same as the hub's normalisePhone_. */
export function e164(raw: unknown) {
  const d = s(raw).replace(/\D/g, "");
  if (d.startsWith("61") && d.length === 11) return "+" + d;
  if (d.length === 10 && d.startsWith("0")) return "+61" + d.slice(1);
  if (d.length === 9) return "+61" + d;
  return d ? "+" + d : "";
}
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);

/** The GHL contact with this mobile (never creates one for a text, as the hub). Kept for a day. */
export async function contactByPhone(phone: unknown): Promise<string> {
  const p = e164(phone); if (!p) return "";
  const k = "ghlc_" + p, hit = await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '1 day'`;
  if (hit.length && s((hit[0].data as Row)?.id)) return s((hit[0].data as Row).id);
  const r = await gh("GET", `/contacts/search/duplicate?locationId=${LOC}&number=${encodeURIComponent(p)}`);
  let id = s((r.json.contact as Row)?.id);
  if (!id) { const q = await gh("GET", `/contacts/?locationId=${LOC}&query=${encodeURIComponent(p)}`); id = s(((q.json.contacts as Row[]) ?? []).find((c) => e164(c.phone) === p)?.id); }
  if (id) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ id } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return id;
}

/** Hub cxContactForEmail_: the contact for this mobile if it has this email (adding it when the contact has none), else the contact with that email. */
async function contactForEmail(mobile: unknown, email: string): Promise<{ id: string; match: boolean }> {
  const want = email.toLowerCase(), pid = await contactByPhone(mobile);
  if (pid && want) {
    const c = ((await gh("GET", "/contacts/" + pid)).json.contact ?? {}) as Row;
    const have = [c.email, ...((c.additionalEmails as unknown[]) ?? []).map((x) => (x as Row)?.email ?? x)].filter(Boolean).map((x) => s(x).toLowerCase());
    if (have.includes(want)) return { id: pid, match: true };
    if (!c.email) { const u = await gh("PUT", "/contacts/" + pid, { email }); if (u.ok) return { id: pid, match: true }; }
  }
  if (want) {
    const q = await gh("GET", `/contacts/?locationId=${LOC}&query=${encodeURIComponent(want)}&limit=10`);
    const hit = ((q.json.contacts as Row[]) ?? []).find((x) => s(x.email).toLowerCase() === want);
    if (hit) return { id: s(hit.id), match: true };
  }
  return { id: pid, match: false };
}

/** One text through GHL. Returns 'sent ...' or why not. */
export async function sendSms(to: unknown, body: string): Promise<string> {
  const p = e164(to); if (!p) return "not sent - no mobile";
  let text = smsClean(body); if (text.length > 1500) text = text.slice(0, 1497) + "...";
  const cid = await contactByPhone(p); if (!cid) return "not sent - no GHL contact for " + p;
  const r = await gh("POST", "/conversations/messages", { type: "SMS", contactId: cid, message: text }, "2021-04-15");
  return r.ok ? "sent" : "failed - GHL " + r.status + " " + r.text.replace(/\s+/g, " ").slice(0, 160);
}

/** 12 Dec 2026: the hub's trialMsgSendEmail_: an HTML email on the family's GHL contact. */
export async function sendEmailHtml(cid: string, to: string, subject: string, html: string, text: string, from?: string): Promise<string> {
  if (!cid || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return "not sent - no email";
  const r = await gh("POST", "/conversations/messages", { type: "Email", contactId: cid, emailTo: to, subject, html, message: text, ...(from ? { emailFrom: from } : {}) }, "2021-04-15");
  return r.ok ? "sent" : "failed - GHL " + r.status + " " + r.text.replace(/\s+/g, " ").slice(0, 160);
}
/** The GHL contact with exactly this email ("" if none; never made here). */
export async function contactForAddress(email: string): Promise<string> { return s(((await gh("GET", `/contacts/search/duplicate?locationId=${LOC}&email=${encodeURIComponent(email)}`)).json.contact as Row)?.id); }
/** A GHL POST (notes and the like). */
export async function ghlPost(path: string, body: unknown) { return await gh("POST", path, body); }
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** One email to a family through GHL, exactly as the hub's cxGhlEmail_ (plain text with links made clickable). */
export async function sendEmail(mobile: unknown, email: unknown, subject: string, text: string, extra: { cc?: string[]; attachments?: string[]; html?: string } = {}): Promise<string> {
  let to = s(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return "not sent - no email";
  const who = await contactForEmail(mobile, to);
  if (!who.id && (e164(mobile) || to)) { // no GHL contact yet: create one so the email can go (hub does the same)
    const up = await gh("POST", "/contacts/upsert", { locationId: LOC, phone: e164(mobile) || undefined, email: to, source: "AMA OS" });
    const c = (up.json.contact ?? {}) as Row; if (s(c.id)) { who.id = s(c.id); who.match = true; }
  }
  if (!who.id) return "not sent - no GHL contact for that mobile or email";
  if (!who.match) to = "";
  const html = extra.html || text.split("\n").map((l) => l ? esc(l).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>') : "").join("<br>");
  const payload: Row = { type: "Email", contactId: who.id, subject, html, message: text };
  if (to) payload.emailTo = to;
  if (extra.cc?.length) payload.emailCc = extra.cc;
  if (extra.attachments?.length) payload.attachments = extra.attachments;
  let r = await gh("POST", "/conversations/messages", payload, "2021-04-15");
  if (!r.ok && who.match && /not under contact/i.test(r.text)) { delete payload.emailTo; r = await gh("POST", "/conversations/messages", payload, "2021-04-15"); }
  return r.ok ? "sent " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date())
    : "failed - GHL " + r.status + " " + r.text.replace(/\s+/g, " ").slice(0, 160);
}

/** Hub cxGhlUpload_: put a PDF in the family's GHL conversation so it goes as a real attachment. Returns its URL. */
export async function uploadPdf(mobile: unknown, email: string, bytes: Uint8Array, name: string): Promise<string> {
  const who = await contactForEmail(mobile, email); if (!who.id) return "";
  const conv = await gh("GET", `/conversations/search?locationId=${LOC}&contactId=${who.id}`, undefined, "2021-04-15");
  const cid = s(((conv.json.conversations as Row[]) ?? [])[0]?.id); if (!cid) return "";
  const fd = new FormData(); fd.set("conversationId", cid); fd.set("locationId", LOC);
  fd.set("fileAttachment", new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }), name);
  const r = await fetch(BASE + "/conversations/messages/upload", { method: "POST", body: fd, signal: AbortSignal.timeout(30000),
    headers: { Authorization: "Bearer " + await secretKey("GHL_TOKEN"), Version: "2021-04-15", Accept: "application/json" } }).catch(() => null);
  if (!r || !r.ok) return "";
  const files = ((await r.json().catch(() => ({}))) as Row).uploadedFiles as Row ?? {};
  return s(Object.values(files)[0]);
}

/** A staff member's mobile (+61...) from AMA OS's staff list (first name). */
export async function staffMobile(name: unknown): Promise<string> {
  const f = s(name).toLowerCase().split(/\s+/)[0]; if (!f) return "";
  const r = await sql`select phone from ama_os.staff where active and split_part(lower(trim(name)), ' ', 1) = ${f} and coalesce(phone, '') <> '' limit 1`;
  const m = last9(r[0]?.phone); return m.length === 9 ? "+61" + m : "";
}

// ------------------------------------------------------------------------------------------------------------------------------
export type Msg = { flow: string; record: string; kind: string; channel: "sms" | "email" | "staff"; to: string; subject?: string; body: string };
const AUTOMATION: Record<string, string> = { staffmail: "staff_emails", staffreport: "staff_reports", later: "later_starts", winback: "winback_texts", newmember: "new_member_texts", closesale: "close_sale_texts", joinflow: "join_flow", holds: "hold_care", cancels: "cancel_care", changes: "change_texts", referrals: "referral_texts", trialmsg: "trial_family_texts", trialrebook: "trial_rebook_texts", trialns: "trial_noshow_text", voicelink: "voice_links", voicecb: "voice_cb_text", clock: "deputy_autopilot", preshift: "shift_reminder", latehu: "late_huddle", tkskip: "toolkit_skip", reclog: "rec_log", calsync: "calendar_sync", gnsheet: "grading_sheet", shiftend: "shift_end", leavealerts: "leave_alerts", promostaff: "promo_staff", payreport: "pay_report", updsummary: "updates_summary", closedreply: "closed_reply", mailin: "mail_in", efcbill: "efc_billing", ldgask: "ldg_asks", efcuse: "efc_use", shoptick: "shop_checks", tkphotos: "toolkit_photos" };
/** Every flow the hub stands down for (its AMAOS_OWNS setting), and the automation that says who owns it. One list, because the whole
 *  setting is rewritten at each switch: a flow missing from it would start again in the hub. */
export const HUB_FLOWS: Record<string, string> = { staffreport: "staff_reports", later: "later_starts", winback: "winback_texts", newmember: "new_member_texts", closesale: "close_sale_texts", holds: "hold_care", cancels: "cancel_care", changes: "change_texts", referrals: "referral_texts",
  staffpush: "staff_push", enquiry: "enquiry_alerts", trialchecks: "trial_checks", triallist: "trial_staff_list", execremind: "exec_remind", trialmsg: "trial_family_texts", clock: "deputy_autopilot", preshift: "shift_reminder", latehu: "late_huddle", tkskip: "toolkit_skip", reclog: "rec_log", calsync: "calendar_sync", gnsheet: "grading_sheet", shiftend: "shift_end", leavealerts: "leave_alerts", promostaff: "promo_staff", payreport: "pay_report", updsummary: "updates_summary", closedreply: "closed_reply", mailin: "mail_in", efcbill: "efc_billing", ldgask: "ldg_asks", efcuse: "efc_use", shoptick: "shop_checks", tkphotos: "toolkit_photos" };
export async function owns(flow: string) { return await canSend(AUTOMATION[flow] ?? "-"); }

/** Send (or, while the hub still owns the flow, record what would be sent) exactly once per key. Failed sends are tried again
 *  on later runs, up to 3 times. Returns the result text ('sent ...', 'would send', 'already', or why it failed). */
export async function deliver(key: string, m: Msg, run: () => Promise<string>): Promise<string> {
  const have = await sql`select status, tries, result from ama_os.flow_sends where key = ${key}`;
  const newKind = m.kind === "remind"; // AMA OS's own new messages (the hub never sent them), so a 'would send' from before the switch still goes
  if (have.length && !(newKind && have[0].status === "would send") && (have[0].status !== "failed" || Number(have[0].tries) >= 3)) return "already: " + s(have[0].result || have[0].status);
  const live = await owns(m.flow);
  // 22 Dec 2026 (Mark): every message also has its own switch on the Messages screen. Switched off = not sent and not recorded, so it sends normally once switched back on.
  if (live) { const MC = await import("./msgcat.ts"); if (!(await MC.msgOn(MC.msgKey(m.flow, m.kind, m.channel)))) return "not sent - switched off in Messages"; }
  // 22 Dec 2026 (bill review, approved limits): automated texts stay short, and Kate texts at most so many links a day
  if (live && m.channel === "sms") {
    const CG = await import("./costguard.ts"), L = await CG.limits(), parts = CG.smsSegments(smsClean(m.body));
    let stop = parts > L.sms_max_segments ? "not sent - too long (" + parts + " text parts, the limit is " + L.sms_max_segments + ")" : "";
    if (!stop && /^voice/.test(m.flow)) {
      const k = await sql`select count(*)::int as n from ama_os.flow_sends where flow ~ '^voice' and channel = 'sms' and status = 'sent' and at > now() - interval '1 day'`;
      if (Number(k[0]?.n) >= L.kate_links_day) stop = "not sent - Kate's daily text limit (" + L.kate_links_day + ")";
    }
    if (stop) { await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, subject, body, status, result)
      values (${key}, ${m.flow}, ${m.record}, ${m.kind}, ${m.channel}, ${m.to}, ${m.subject ?? ""}, ${m.body}, 'failed', ${stop})
      on conflict (key) do update set status = 'failed', result = excluded.result, tries = ama_os.flow_sends.tries + 1, at = now()`; return stop; }
  }
  let status = "would send", result = "the hub still sends this";
  if (live) { try { result = await run(); } catch (e) { result = "failed - " + String((e as Error)?.message ?? e).slice(0, 200); } status = /^sent|^queued/.test(result) ? (result.startsWith("queued") ? "queued" : "sent") : /^not sent/.test(result) ? "skipped" : "failed"; }
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, subject, body, status, result)
    values (${key}, ${m.flow}, ${m.record}, ${m.kind}, ${m.channel}, ${m.to}, ${m.subject ?? ""}, ${m.body}, ${status}, ${result})
    on conflict (key) do update set status = excluded.status, result = excluded.result, body = excluded.body, tries = ama_os.flow_sends.tries + 1, at = now()`;
  return live ? result : "would send";
}

/** Who gets each staff alert (ama_os.alert_routes): first names, plus the staff member who logged it when that route says so. */
// the hub's per-day school lists (TRIALCHECK_TO), for alerts that go to "the staff at that school that day"
const SCHOOL_DAY: Record<string, Record<string, string[]>> = {
  Mon: { Marrickville: ["mady"], Sydenham: ["busra"], Auburn: ["bianca"], Sylvania: ["phu"] },
  Tue: { Concord: ["mady"], Marrickville: ["bianca"], Sydenham: ["phu"], Sylvania: ["phu"] },
  Wed: { Marrickville: ["mady"], Sydenham: ["tate"], Sylvania: ["phu"] },
  Thu: { Concord: ["mady"], Marrickville: ["sarah"], Sydenham: ["phu"], Sylvania: ["phu"] },
  Fri: { Auburn: ["bianca"], Marrickville: ["tate"], Concord: ["mady"], Sylvania: ["phu"] },
  Sat: { Marrickville: ["tate"], Sylvania: ["phu"] },
  Sun: { Marrickville: ["bianca"], Sylvania: ["phu"] } };
export async function routeTo(kind: string, logger = "", school?: { loc: string; ymd: string }): Promise<string[]> {
  const r = await sql`select people, logger, coalesce(school_day, false) as school_day from ama_os.alert_routes where kind = ${kind}`;
  const out = ((r[0]?.people ?? []) as string[]).map((x) => s(x).toLowerCase());
  if (r[0]?.school_day && school?.ymd) { const wd = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short" }).format(new Date(school.ymd + "T00:00:00Z")).slice(0, 3); out.push(...(SCHOOL_DAY[wd]?.[school.loc] ?? [])); }
  const lg = s(logger).toLowerCase().split(/\s+/)[0];
  if (r[0]?.logger && lg && lg !== "the") out.push(lg);
  return [...new Set(out.filter(Boolean))];
}

/** 11 Dec 2026 (Mark: all staff texts become AMA OS alerts, to only the people we want). A staff alert: an AMA OS push alert
 *  on every device they turned alerts on for; anyone with no device set up gets a text instead (sms, if given, else the same
 *  words), so nothing is missed. Rostered staff get it during their shift (hub staffTell_); otherwise it waits for their next one.
 *  Not sent to notFirst (the person who made the decision). true when it went, is waiting, or would go. */
export async function staffTell(key: string, flow: string, record: string, kind: string, name: unknown, text: string, notFirst = "",
  o: { title?: string; url?: string; sms?: string; act?: { k: "hold" | "cx"; id: string }; tag?: string; now?: boolean } = {}): Promise<boolean> {
  const first = s(name).toLowerCase().split(/\s+/)[0];
  if (!first || first === "the" || (notFirst && first === s(notFirst).toLowerCase().split(/\s+/)[0])) return false;
  const title = o.title ?? "AMA", url = o.url ?? "/", sms = o.sms ?? text;
  const r = await deliver(key, { flow, record, kind, channel: "staff", to: s(name), body: text }, async () => {
    const when = o.now ? Date.now() : await textTime(s(name)); // now: messages the hub texts straight away, on shift or not (tomorrow's list goes out tonight)
    if (when <= Date.now() + 60000) return await alertNow(first, title, text, url, sms, o.act, o.tag);
    await sql`insert into ama_os.staff_queue (send_key, name, mobile, body, due_at, title, url, sms) values (${key}, ${first}, ${await staffMobile(first)}, ${text}, ${new Date(when)}, ${title}, ${url}, ${sms})`;
    return "queued until " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(when));
  });
  return !/^failed|^not sent/.test(r);
}
async function alertNow(first: string, title: string, text: string, url: string, sms: string, act?: { k: "hold" | "cx"; id: string }, tag?: string): Promise<string> {
  const { notify } = await import("./push.ts");
  const p = await notify([first], { title, body: text, url, tag: tag || "flow-" + first + "-" + Date.now(), act });
  if (p.sent.length) return "sent (AMA OS alert)";
  const mob = await staffMobile(first); if (!mob) return "not sent - no AMA OS alerts and no mobile for " + first;
  const t = await sendSms(mob, sms); return /^sent/.test(t) ? "sent (text: no AMA OS alerts set up)" : t;
}
/** Staff alerts whose shift has started. */
export async function staffQueueFlush() {
  const due = await sql`select id, send_key, name, body, title, url, sms from ama_os.staff_queue where sent_at is null and due_at <= now() order by id limit 20`;
  for (const q of due) {
    const r = await alertNow(s(q.name).toLowerCase(), s(q.title) || "AMA", s(q.body), s(q.url) || "/", s(q.sms) || s(q.body));
    await sql`update ama_os.staff_queue set sent_at = now(), result = ${r} where id = ${q.id}`;
    await sql`update ama_os.flow_sends set status = ${/^sent/.test(r) ? "sent" : "failed"}, result = ${r + " (at their shift)"} where key = ${q.send_key}`;
  }
  return due.length;
}

/** 13 Dec 2026 (Mark): once a request is decided, everyone else who was asked gets an update with the same label, so on Android and computers
    their "to approve" alert turns into "decided" (iPhones show it as a new alert). AMA OS alerts only: no text. */
export async function askDecided(kind: string, id: string, decider: string, title: string, body: string) {
  const { notify } = await import("./push.ts"), d = s(decider).toLowerCase().split(/\s+/)[0];
  const to = (await routeTo(kind)).map((x) => s(x).toLowerCase().split(/\s+/)[0]).filter((x) => x && x !== d);
  if (to.length) await notify(to, { title, body, url: "/#/approvals", tag: "ask-" + id }).catch(() => null);
}
