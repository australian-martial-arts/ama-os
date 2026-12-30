// 12 Dec 2026 (Mark: "keep going"): the hub's trial texts to families (trialMsgTick_ -> trialMsgOne_), worked out by AMA OS.
// For each trial booking in the next 15 days: the "you're booked" text and email (once, only for a booking made in the last 6 hours, after a
// 10-minute wait so a promotion tag can land first), and the 2-hour reminder text (only when the booking was made more than 24 hours ahead).
// Same words as the hub, plus the 5pm day-before reminder (call24RemindTick_). Until AMA OS owns trial_family_texts nothing is sent. Each message is recorded once in ama_os.flow_sends as "would send" (flow 'trialmsg'),
// to check against the hub's GHL notes ("Trial booked messages", "Trial 2-hour reminder"). Promotion families (Black Friday, Starter
// Packs) are left to the hub. Moving it needs Mark's OK on the switch (trial_family_texts) and the hub's side switched off at the same moment.
import { sql } from "./amaos.ts";
import { cached, ghl, promoCids, trialEvents, trialEventsRecent } from "./ghl.ts";
import { deliver } from "./send.ts";
import { type Link, textLink, webEvents } from "./friendlink.ts";

const TZ = "Australia/Sydney", LOOKBACK_H = 6;
const CF = { student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV" };
const s = (v: unknown) => String(v ?? "");
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(ms));
const day = (ms: number) => fmt(ms, { weekday: "short", day: "numeric", month: "short" }).replace(",", ""); // hub trialMsgDay_ 'EEE d MMM'
const time = (ms: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24; return ((h % 12) || 12) + ":" + p.minute + (h < 12 ? "am" : "pm"); }; // hub trialMsgTime_ 'h:mma' lower case (keeps :00)
const titleKids = (t: string) => { const m = /^(.+?) - .+ trial$/i.exec(s(t).trim()); return m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : []; };

// 12 Dec 2026 (Mark): "are booked" for two or more children (the hub said "is")
// link: 30 Dec 2026 (Tate), only once Mark has OK'd it (friendlink.ts textLink). Without it, the words are exactly as before.
export const bookedSms = (first: string, kids: string, loc: string, t: number, link = "") =>
  "Hi " + (first || "there") + ", " + (kids ? kids + (/ and /.test(kids) ? " are" : " is") : "you're") + " booked for a free trial at AMA " + loc + " on " + day(t) + " at " + time(t) + ". We'll email what to bring. Invite a friend and you'll both get $50 off sign up! " + (link ? "They can book the same class here: " + link + " " : "") + "Any questions, just reply.";
export const twoHourSms = (first: string, kids: string, loc: string, t: number) =>
  "Hi " + (first || "there") + ", looking forward to meeting " + (kids || "you") + " at " + time(t) + " today. Please arrive 10 minutes early so we can say hello. AMA " + loc;
// 30 Dec 2026 (Tate): the class pass (2 classes and a t-shirt, paid for online). Never "free trial". Only used once the class pass page is
// switched on (settings 'class_pass'), which needs Mark's OK on these words. One text for both classes; the second gets its own 2-hour reminder.
export const passOf = (title: unknown) => Number(/\(2 classes \+ shirt (\d) of 2\) trial$/i.exec(s(title).trim())?.[1] ?? 0);
export const passSms = (first: string, kids: string, loc: string, t: number, link = "") =>
  "Hi " + (first || "there") + ", " + (kids ? kids + (/ and /.test(kids) ? " are" : " is") : "you're") + " booked in at AMA " + loc + ". The first class is on " + day(t) + " at " + time(t) + ". We'll email what to bring, and the AMA t-shirt will be ready at that class. " + (link ? "Invite a friend and you'll both get $50 off sign up! They can book the same classes here: " + link + " " : "") + "Any questions, just reply.";
export const passSubject = (kids: string, t: number) => "You're booked: " + (kids ? kids + "'s first class" : "your first class") + " on " + fmt(t, { weekday: "long" });
export const passEmail = (first: string, kids: string, loc: string, start: number, link = "") => bookedEmail(first, kids, loc, start, link).replace("you booked a free trial class at", "you booked classes at");
export const emailSubject = (kids: string, t: number) => "You're booked: " + (kids ? kids + "'s trial" : "your trial") + " on " + fmt(t, { weekday: "long" });

type Who = { first: string; phone: string; email: string; kids: string };
async function who(cid: string, title: string): Promise<Who | null> { // hub trialMsgWho_
  return await cached("ghl_tm_" + cid, 600, async () => {
    try { const d = await ghl("/contacts/" + cid), c = d.contact ?? d, by: Record<string, string> = {}; (c.customFields ?? []).forEach((f: { id: string; value: unknown }) => { by[f.id] = s(f.value); });
      const tk = titleKids(title), names = (tk.length ? tk : [by[CF.student_1], by[CF.student_2]].filter(Boolean)).map((x) => s(x).trim().split(" ")[0]).filter(Boolean);
      const first = s(c.firstName).trim(), kids = names.filter((n) => n.toLowerCase() !== first.toLowerCase());
      return { first, phone: s(c.phone), email: s(c.email), kids: kids.join(" and ") };
    } catch { return null; }
  }).catch(() => null);
}

/** Every run: what is due now. Shadow ("would send", nothing sent) until AMA OS owns trial_family_texts; then sent, with the hub's GHL notes. */
export async function tmTick(now = Date.now()) {
  // 30 Dec 2026: a booking made on the website is confirmed however far ahead its class is (staff bookings stay at 15 days)
  const web = await webEvents();
  const far = web.size ? (await trialEvents(now + 13 * 864e5, now + 60 * 864e5, "ghl_web_events", 120).catch(() => [])).filter((x) => web.has(s(x.e.id)) && x.e.contactId) : [];
  const evs = (await trialEventsRecent()).filter((x) => { const t = new Date(x.e.startTime).getTime(); return x.e.contactId && t > now - 3 * 3600000 && t < now + 15 * 864e5; });
  const promo = new Set(await promoCids().catch(() => [] as string[])), out: string[] = [];
  const { sendSms, sendEmailHtml } = await import("./send.ts");
  for (const x of far) if (!evs.some((y) => y.e.id === x.e.id)) evs.push(x);
  for (const { loc, e } of evs) {
    const cid = s(e.contactId), start = new Date(e.startTime).getTime(), added = e.dateAdded ? new Date(e.dateAdded).getTime() : 0;
    if (promo.has(cid)) continue; // promotion first classes: the hub (Black Friday / Starter Pack wording)
    if (added && now - added < 10 * 60000) continue; // wait 10 minutes, as the hub
    const bookedDue = added && now - added < LOOKBACK_H * 3600000 && start > now, left = start - now, twoDue = left > 0 && left <= 2 * 3600000 && added && start - added > 864e5;
    if (!bookedDue && !twoDue) continue;
    const w = await who(cid, s(e.title)); if (!w) continue;
    const pass = passOf(e.title);
    if (bookedDue && pass < 2) {
      const L: Link = { kind: pass ? "pass" : "trial", calendarId: s((e as { calendarId?: string }).calendarId), slot: new Date(start).toISOString(), first: w.first, cid, eventId: s(e.id) }, link = L.calendarId ? await textLink(L) : "";
      const lines: string[] = [], subj = (pass ? passSubject : emailSubject)(w.kids, start);
      if (w.phone) { const body = (pass ? passSms : bookedSms)(w.first, w.kids, loc, start, link), r = await deliver("tm:" + e.id + ":booked-sms", { flow: "trialmsg", record: e.id, kind: pass ? "pass" : "booked", channel: "sms", to: w.first || cid, body }, () => sendSms(w.phone, body));
        out.push(e.id + " booked sms: " + r); if (/^sent|^failed|^not sent/.test(r)) lines.push("SMS " + (/^sent/.test(r) ? "sent" : "NOT sent") + ": " + body); }
      if (w.email) { const r = await deliver("tm:" + e.id + ":booked-email", { flow: "trialmsg", record: e.id, kind: "booked", channel: "email", to: w.first || cid, subject: subj, body: "(booked email: what to bring, " + loc + ")" }, () => sendEmailHtml(cid, w.email, subj, (pass ? passEmail : bookedEmail)(w.first, w.kids, loc, start, link), subj));
        out.push(e.id + " booked email: " + r); if (/^sent|^failed|^not sent/.test(r)) lines.push('Email "' + subj + '" ' + (/^sent/.test(r) ? "sent" : "NOT sent")); }
      if (lines.length) await note(cid, "Trial booked messages (" + loc + ", " + day(start) + " " + time(start) + "):\n" + lines.join("\n"));
    }
    if (twoDue && w.phone) { const body = twoHourSms(w.first, w.kids, loc, start), r = await deliver("tm:" + e.id + ":2h", { flow: "trialmsg", record: e.id, kind: "2h", channel: "sms", to: w.first || cid, body }, () => sendSms(w.phone, body));
      out.push(e.id + " 2h sms: " + r); if (/^sent|^failed|^not sent/.test(r)) await note(cid, "Trial 2-hour reminder " + (/^sent/.test(r) ? "sent" : "NOT sent") + ": " + body); }
  }
  out.push(...await remind5pm(now));
  return out;
}
const note = async (cid: string, body: string) => { try { const { ghlPost } = await import("./send.ts"); await ghlPost("/contacts/" + cid + "/notes", { body }); } catch (_) { /* as the hub: a note is best-effort */ } };

/** Hub call24RemindTick_: from 5pm, the day before, a text to families the 24-hour confirmation call didn't reach. */
export const remindText = (first: string, kids: string, tm: string, loc: string) =>
  "Hi " + (first || "there") + ", see you tomorrow at " + s(tm).replace(" ", "") + " for " + (kids ? kids + "'s" : "your") + " trial at AMA " + loc + ", " + (ADDRESS[loc] || "") + ". Comfortable clothes and water is all " + (kids ? "they need" : "you need") + ".";
const kidsOf = (w: string) => { const x = s(w).trim(); if (!x || /\(parent\)$/.test(x)) return ""; return x.split(" & ").map((y) => y.trim().split(" ")[0]).filter(Boolean).join(" and "); }; // hub call24Kids_
const FROM_DAY = "2026-12-13"; // the hub already sent 12 Dec's 5pm reminders
async function remind5pm(now: number) {
  const hr = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date(now))), today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(now));
  if (hr < 17 || today < FROM_DAY) return [] as string[];
  const { confirmLists } = await import("./myday.ts"), L = await confirmLists().catch(() => ({ ok: false })) as { ok: boolean; call24?: Record<string, unknown>[] };
  if (!L.ok) return [] as string[];
  const { sendSms } = await import("./send.ts"), out: string[] = [];
  const passIds = new Set((L.call24 ?? []).length ? (await trialEventsRecent().catch(() => [])).filter((x) => passOf(x.e.title)).map((x) => s(x.e.id)) : []);
  for (const x of L.call24 ?? []) {
    const cid = s(x.cid); if (!cid) continue;
    const c = await ghl("/contacts/" + cid).then((d) => d.contact ?? d).catch(() => null) as Record<string, unknown> | null; if (!c || !s(c.phone)) continue;
    let body = remindText(s(c.firstName).trim(), kidsOf(s(x.who)), s(x.time), s(x.loc)); if (passIds.has(s(x.id))) body = body.replace(" trial at AMA ", " class at AMA ");
    const r = await deliver("tm:" + s(x.id) + ":5pm-" + today, { flow: "trialmsg", record: s(x.id), kind: "5pm", channel: "sms", to: s(c.firstName) || cid, body }, () => sendSms(c.phone, body));
    out.push(s(x.id) + " 5pm: " + r); if (/^sent|^failed|^not sent/.test(r)) await note(cid, "Trial reminder text " + (/^sent/.test(r) ? "sent" : "NOT sent") + " (no answer to the 24-hour call): " + body);
  }
  return out;
}

/** For the check: what AMA OS has noted lately. */
export async function tmNoted(limit = 40) { return await sql`select key, kind, channel, to_who, subject, body, status, at from ama_os.flow_sends where flow = 'trialmsg' order by at desc limit ${limit}`; }

// ---- Live sending (once AMA OS owns trial_family_texts; Mark's OK 12 Dec 2026) ----
const PHONE = "02 9569 1943";
export const PARKING: Record<string, string> = { Auburn: "Street parking on Queen Street.", Concord: "Parking at the community centre.", Marrickville: "Parking inside the Addison Road Centre grounds.", Sydenham: "Street parking nearby.", Sylvania: "Parking on site." };
const PHOTO = "https://www.australianmartialarts.com.au/wp-content/uploads/2026/09/Marrickville-Martial-Arts-Students-with-their-broken-boards-celebrating.png";
const LOGO = "https://www.australianmartialarts.com.au/wp-content/uploads/2019/12/logo1.png";
export const ADDRESS: Record<string, string> = { Auburn: "27 Queen Street, Auburn", Concord: "Concord Community Centre, Gipps Street, Concord", Marrickville: "Studio 35, 142 Addison Road, Marrickville", Sydenham: "47-51 Unwins Bridge Road, Sydenham", Sylvania: "17 Bellingara Road, Sylvania" };
const esc = (x: unknown) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The hub's trialMsgEmail_, word for word. */
export function bookedEmail(first: string, kids: string, loc: string, start: number, link = "") {
  const E = esc, who = kids || 'you', addr = (ADDRESS[loc] || ''), when = fmt(start, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '') + ' at ' + time(start);
  const li = function (t: string) { return '<tr><td width="24" valign="top" style="padding:10px 0;"><div style="width:9px;height:9px;background:#0B6A35;margin-top:8px;"></div></td><td valign="top" style="padding:10px 0;font-size:16px;line-height:1.55;color:#2B2B2B;">' + t + '</td></tr>'; };
  const meta = '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">' +
    '<style>body{margin:0;padding:0;background:#E9E6DE;width:100% !important;-webkit-text-size-adjust:100%;}.wrap{width:100% !important;max-width:600px !important;}@media (max-width:620px){.pad{padding-left:24px !important;padding-right:24px !important;}.hero-title{font-size:32px !important;}}</style>';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' + meta + '</head><body style="margin:0;padding:0;background:#E9E6DE;">' + meta +
    '<div style="display:none;max-height:0;overflow:hidden;">' + E(fmt(start, { weekday: 'long' }) + ' at ' + time(start) + ', AMA ' + loc + '. Here is what to bring.') + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9E6DE;"><tr><td align="center" style="padding:20px 10px;">' +
    '<table role="presentation" class="wrap" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;">' +
    '<tr><td align="center" style="background:#0E0E0E;padding:26px 40px 22px;"><img src="' + LOGO + '" width="72" alt="Australian Martial Arts Academy" style="display:block;width:72px;height:auto;border:0;">' +
    '<div style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:600;font-size:15px;letter-spacing:4px;color:#FFFFFF;padding-top:12px;">AUSTRALIAN MARTIAL ARTS ACADEMY</div>' +
    '<div style="font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:10px;letter-spacing:3px;color:#FFD200;padding-top:6px;">' + E(loc.toUpperCase()) + '</div></td></tr>' +
    '<tr><td style="padding:0;"><img src="' + PHOTO + '" width="600" alt="AMA students celebrating with their broken boards" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>' +
    '<tr><td class="pad" style="background:#0B6A35;padding:28px 40px 32px;"><div style="font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:12px;letter-spacing:3px;color:#FFD200;">YOU\'RE BOOKED IN</div>' +
    '<div class="hero-title" style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:700;font-size:40px;line-height:1.05;text-transform:uppercase;color:#FFFFFF;padding-top:10px;">See you ' + E(fmt(start, { weekday: 'long' })) + '.</div></td></tr>' +
    '<tr><td class="pad" style="padding:36px 40px 0;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.65;color:#2B2B2B;">' +
    '<p style="margin:0 0 16px;">Hi ' + E(first || 'there') + ',</p>' +
    '<p style="margin:0 0 20px;">We\'re looking forward to meeting ' + E(who) + ' on <b>' + E(when) + '</b> at <b>AMA ' + E(loc) + ', ' + E(addr) + '</b>.</p>' +
    '<div style="font-size:12px;font-weight:bold;letter-spacing:3px;color:#0B6A35;padding-bottom:4px;">BEFORE YOU COME</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
    li('Arrive 10 minutes early so we can say hello and show you around.') + li('Comfortable clothes (shorts or trackpants and a t-shirt). Training is barefoot.') + li('A water bottle, and hair tied back.') + li(E(PARKING[loc] || '')) + '</table>' +
    '<p style="margin:22px 0 14px;"><b>In the class</b> the instructor will make sure ' + E(who) + (kids ? ' feels' : ' feel') + ' welcome, ' + (kids ? 'learns' : 'learn') + ' a few real techniques and ' + (kids ? 'has' : 'have') + ' fun.' + (kids ? " You're welcome to watch." : '') + '</p>' +
    '<p style="margin:0 0 22px;"><b>After class</b> the instructor will tell you how ' + E(kids || 'you') + ' went and which class would suit ' + (kids ? 'them' : 'you') + ' best. No pressure to decide on the day.</p></td></tr>' +
    '<tr><td class="pad" style="padding:0 40px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFD200;"><tr><td style="padding:22px 26px;font-family:Arial,Helvetica,sans-serif;">' +
    '<div style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-weight:700;font-size:21px;letter-spacing:1px;color:#0E0E0E;">BRING A FRIEND</div>' +
    '<div style="font-size:15px;line-height:1.55;color:#2B2B2B;padding-top:6px;">If they join too, you\'ll both get $50 off sign up. ' + (link ? 'Send them this link. It opens on the same class and time, so they only add their details:<br><a href="' + E(link) + '" style="color:#0B6A35;font-weight:bold;">' + E(link.replace('https://', '')) + '</a>' : "Just reply with their name and we'll book them into the same class.") + '</div></td></tr></table></td></tr>' +
    '<tr><td class="pad" style="padding:30px 40px 40px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.65;color:#2B2B2B;">' +
    '<p style="margin:0 0 18px;">Need to change the time? Just reply to this email or call <a href="tel:0295691943" style="color:#0B6A35;">' + PHONE + '</a>.</p>' +
    '<p style="margin:0;font-weight:bold;color:#1A1A1A;">The AMA team</p><p style="margin:0;font-size:14px;color:#555555;">Australian Martial Arts Academy</p></td></tr>' +
    '<tr><td class="pad" style="background:#0E0E0E;padding:30px 40px;font-family:Arial,Helvetica,sans-serif;"><div style="font-family:Oswald,\'Arial Narrow\',Arial,sans-serif;font-size:13px;letter-spacing:3px;color:#FFD200;">MARRICKVILLE &middot; SYDENHAM &middot; CONCORD &middot; AUBURN &middot; SYLVANIA</div>' +
    '<div style="height:1px;background:#2A2A2A;margin:16px 0;line-height:1px;font-size:1px;">&nbsp;</div><div style="font-size:11px;line-height:1.6;color:#8A8A8A;"><a href="https://www.australianmartialarts.com.au" style="color:#8A8A8A;">australianmartialarts.com.au</a> &middot; ' + PHONE + '<br>You\'re receiving this because you booked a free trial class at Australian Martial Arts Academy.</div></td></tr>' +
    '</table></td></tr></table></body></html>';
}
