// 11 Dec 2026 (Mark: "move all things to run natively through the OS"; OK'd sending the family messages with today's wording):
// every hold text and email, sent by AMA OS. The messages are worked out from what has changed on each hold, wherever the change
// was made (AMA OS, the hub, a YES/NO text reply, the signing page), so each one goes once, from one sender.
// Wording is the hub's (holdSignLinkText_, holdExtSignLinkText_, holdSignedText_, holdExceptionText_, holdHandleReply_,
// holdExtend_, holdSignRaw_, holdCareText_), except staff texts now say "in AMA OS" where they said "in the hub".
// Until AMA OS owns 'hold_care' (Automations), nothing is sent: each message is recorded as 'would send' next to what the hub did.
import { dtf } from "./au.ts";
import { sql } from "./amaos.ts";
import { termsText, warmTerms } from "./terms.ts";
import { day } from "./flows.ts";
import { appendRecord, rows, stamp, writeRecord } from "./holds.ts";
import { askDecided, deliver, INFO_EMAIL, owns, routeTo, sendEmail, sendSms, staffQueueFlush, staffTell, uploadPdf } from "./send.ts";

import { designedIf, famHtml, type FamMail, fromText } from "./cxmail.ts";
type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
export const APPROVERS = [{ name: "Mark" }, { name: "Sarah" }, { name: "Tate" }]; // 16 Dec 2026: Tate added (asked by Tate) // hub HOLD.approvers (by name; no phone numbers in the code)
export const SIGN_PAGE = "https://ama-os.train-ama.com/sign/";
const CARE = { hour: 10, backDays: 5, midMinDays: 28 }; // hub HOLDCARE
const TERMS = "Medical freeze (Membership terms v2026.2): if a student cannot train because of an injury or illness, payments can be paused for up to 6 weeks with a medical certificate. Billing restarts on the resume date and the membership is not extended. There is no fee for a freeze.";
const EXCEPTION = "This hold is outside the standard membership terms and has been approved by Australian Martial Arts Academy as a one-off exception. It does not change your membership terms.";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- dates, as the hub writes them ----------
const ms = (v: unknown) => { const t = s(v); if (!t) return 0; const n = Date.parse(t); return isNaN(n) ? 0 : n; };
const atUtc = (d: string) => new Date(d + "T00:00:00Z");
/** holdDateStr_: 7 Dec */
const short = (v: unknown) => { const d = day(v); return d ? parseInt(d.slice(8), 10) + " " + MON[parseInt(d.slice(5, 7), 10) - 1] : s(v); };
/** 'EEE d MMM': Fri 11 Dec */
export const dShort = (v: unknown) => { const d = day(v); return d ? dtf("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(atUtc(d)).replace(",", "") : ""; };
/** cxFmt_: Friday 11 December 2026 */
export const dLong = (v: unknown) => { const d = day(v); return d ? dtf("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(atUtc(d)).replace(",", "") : ""; };
export const dWhen = (v: unknown) => { const n = ms(v); if (!n) return ""; const p = dtf("en-AU", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(n));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return `${g("weekday")} ${g("day")} ${g("month")} ${g("year")}, ${g("hour")}:${g("minute")} ${g("dayPeriod").toUpperCase()}`; };
const todayYmd = () => dtf("en-CA", { timeZone: TZ }).format(new Date());
const hourNow = () => Number(dtf("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
const addDays = (d: string, n: number) => { const t = atUtc(d); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const diffDays = (a: string, b: string) => Math.round((atUtc(a).getTime() - atUtc(b).getTime()) / 864e5);

// ---------- wording (the hub's) ----------
/** holdKids_ */
function kids(t: unknown) {
  const seen = new Set<string>(), n = s(t).split(/,|&|\band\b|\//i).map((x) => x.trim().split(/\s+/)[0]).filter((x) => { if (!x || seen.has(x.toLowerCase())) return false; seen.add(x.toLowerCase()); return true; });
  return { text: !n.length ? "your child" : n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " and " + n[n.length - 1], plural: n.length > 1 };
}
type D = ReturnType<typeof details>;
/** holdDetails_ */
export function details(v: Row) {
  const st = s(v["Status"]), holder = s(v["Account holder"]), cert = s(v["Certificate"]);
  const R: Record<string, string> = { medical: "Injury or illness", travel: "Going away", other: "Other" };
  const outside = s(v["Meets terms"]) === "no";
  return {
    kind: "hold", id: s(v["Request ID"]), holder, first: holder.split(" ")[0], students: s(v["Students"]), location: s(v["Trains at"]),
    reason: R[s(v["Reason"])] || s(v["Reason"]), detail: s(v["Detail"]), words: s(v["In their words"]), staff: s(v["Taken by"]),
    start: dLong(v["Freeze starts"]), end: dLong(v["Freeze ends"]), weeks: s(v["Weeks"]), ext: s(v["Extends"]),
    certificate: s(v["Reason"]) === "medical" ? (cert === "tofollow" ? (s(v["Extends"]) ? "Updated certificate to be provided" : "To be provided before the hold starts") : "Received") : "",
    terms: termsText("holds", TERMS) + (outside ? " " + EXCEPTION : ""), outside, // 11 Dec 2026: from AMA T&Cs
    signedAt: s(v["Signed at"]) ? dWhen(v["Signed at"]) : "", signedName: s(v["Signed name"]),
    closed: /declin|no freeze needed/i.test(st), waiting: /awaiting/i.test(st),
  };
}
const tidyBlank = (a: string[]) => a.filter((l, i, x) => !(l === "" && x[i - 1] === "")).join("\n");
function warmLine(d: D) {
  const k = kids(d.students).text;
  return d.reason === "Injury or illness" ? "We are sorry to hear that " + k + " can’t train for a while, and we wish them a smooth recovery. Their place in class will be kept for them."
    : "We look forward to welcoming " + k + " back on " + d.end + ".";
}
export function signLinkText(d: D, url: string) {
  if (d.ext) return tidyBlank(["Dear " + (d.first || "parent") + ",", "",
    "Thank you for letting " + (d.staff || "us") + " know that " + (d.students || "your child") + " needs more time away from training at AMA " + d.location + ".", "",
    d.reason === "Injury or illness" ? "We hope the recovery is going well. Their place in class will be kept for them." : "We look forward to welcoming them back on " + d.end + ".", "",
    "Please open the link below to check the new dates and sign the hold extension. It takes about a minute.", "", url, "",
    "Extension starts: " + d.start, "Hold ends and billing restarts: " + d.end, "",
    d.certificate === "Updated certificate to be provided" ? "Please send us the updated medical certificate as soon as you can." : "",
    "Once you have signed, we will email you a copy for your records.", "",
    "If any of these details are incorrect, please reply to this email or call us on 02 9569 1943.", "", "Kind regards,", "Australian Martial Arts Academy"]);
  return tidyBlank(["Dear " + (d.first || "parent") + ",", "",
    "Thank you for speaking with " + (d.staff || "us") + " about pausing " + (d.students || "your child") + "’s membership at AMA " + d.location + ".", "",
    warmLine(d), "", "Please open the link below to check the details and sign the hold agreement. It takes about a minute.", "", url, "",
    "Hold starts: " + d.start, "Hold ends and billing restarts: " + d.end, "",
    d.certificate === "To be provided before the hold starts" ? "Please send us the medical certificate before the hold starts." : "",
    "Once you have signed, we will email you a copy for your records.", "",
    "If any of these details are incorrect, please reply to this email or call us on 02 9569 1943.", "", "Kind regards,", "Australian Martial Arts Academy"]);
}
const signLinkSubject = (d: D) => "Please sign your AMA membership hold " + (d.ext ? "extension " : "") + "(" + d.id + ")";
function signedText(d: D, attached: boolean) {
  return ["Dear " + (d.first || "parent") + ",", "",
    d.ext ? "Thank you for signing. This email confirms the extension of the hold on " + (d.students || "your child") + "’s membership at AMA " + d.location + "."
      : "Thank you for signing. This email confirms the hold on " + (d.students || "your child") + "’s membership at AMA " + d.location + ".", "",
    (d.ext ? "Extension starts: " : "Hold starts: ") + d.start, "Hold ends and billing restarts: " + d.end, "",
    attached ? "Your signed copy is attached." : "We have saved your signed copy. Please reply if you would like it sent through.", "",
    "If any of these details are incorrect, please reply to this email or call us on 02 9569 1943.", "", "Kind regards,", "Australian Martial Arts Academy"].join("\n");
}
const signedSubject = (d: D) => "Your signed AMA membership hold " + (d.ext ? "extension " : "") + "(" + d.id + ")";
/** holdExceptionText_ (a new hold outside the terms) */
function askText(v: Row) {
  const k = s(v["Students"]) ? " (" + s(v["Students"]) + ")" : "";
  let words = s(v["In their words"]); if (words.length > 90) words = words.slice(0, 90) + "...";
  const notes = s(v["Staff notes"]);
  return "AMA freeze " + s(v["Request ID"]) + "\n" + s(v["Account holder"]) + k + " - " + s(v["Trains at"]) + "\n" + s(v["Weeks"]) + " weeks, " + short(v["Freeze starts"]) + " to " + short(v["Freeze ends"]) + "\n" +
    "Outside terms: " + s(v["Exception reason"]) + "\n" + (words ? '"' + words + '"\n' : "") + (notes ? "Staff note: " + notes.slice(0, 120) + "\n" : "") + "Taken by " + (s(v["Taken by"]) || "?") + "\n" + "Reply YES to approve, NO to decline.";
}
/** holdExtend_ (an extension outside the terms) */
function extAskText(v: Row) {
  const id = s(v["Request ID"]), wks = Number(v["Weeks"]) || 0, total = (/([\d.]+) weeks in total/.exec(s(v["Prior freezes"])) ?? [])[1] ?? String(wks);
  let words = s(v["In their words"]); if (words.length > 90) words = words.slice(0, 90) + "...";
  return "AMA hold extension " + id + "\n" + s(v["Account holder"]) + (s(v["Students"]) ? " (" + s(v["Students"]) + ")" : "") + " - " + s(v["Trains at"]) + "\n" +
    "Extends " + s(v["Extends"]) + " by " + wks + " week" + (wks === 1 ? "" : "s") + ": back " + dShort(v["Freeze ends"]) + " instead of " + dShort(v["Freeze starts"]) + " (" + total + " weeks in total)\n" +
    "Outside terms: " + s(v["Exception reason"]) + "\n" + (s(v["Reason"]) === "medical" ? "Updated certificate: " + (s(v["Certificate"]) === "received" ? "received" : "to follow") + "\n" : "") +
    '"' + words + '"\nTaken by ' + s(v["Taken by"]) + "\nReply YES " + id + " to approve, NO " + id + " to decline.";
}
/** holdCareText_ */
function careText(kind: string, v: Row) {
  const k = kids(v["Students"]), is = k.plural ? "are" : "is", hi = "Hi " + (s(v["Account holder"]).split(" ")[0] || "there") + ", ", loc = s(v["Trains at"]), endS = dShort(v["Freeze ends"]);
  if (kind === "start") return s(v["Reason"]) === "medical"
    ? hi + "it's the team at AMA " + loc + ". We're thinking of " + k.text + " and hope the recovery goes smoothly. Their spot is saved and we'll check in before they're back. Please let us know if there's anything we can do."
    : hi + "it's the team at AMA " + loc + ". " + k.text + "'s hold starts today. Their spot is saved and we look forward to having them back on " + endS + ". Please let us know if there's anything we can do.";
  if (kind === "mid") return hi + "just checking in from AMA " + loc + ". How " + is + " " + k.text + " going? We're looking forward to having them back on " + endS + ". If they need a little longer, just reply here and we'll sort it.";
  return hi + k.text + " " + is + " due back at AMA " + loc + " from " + endS + ", and the class can't wait to see them. Payments restart from that date, as agreed. If they need more time, please reply here before then.";
}

/** NEW (11 Dec 2026): the one reminder to sign. Off until Mark OKs this wording (setting hold_remind). */
export function remindText(d: D, url: string) {
  return tidyBlank(["Dear " + (d.first || "parent") + ",", "",
    "Just a reminder that the " + (d.ext ? "hold extension" : "hold agreement") + " for " + (d.students || "your child") + "\u2019s membership at AMA " + d.location + " is ready for you to sign.", "",
    "Please open the link below to check the details and sign. It takes about a minute.", "", url, "",
    (d.ext ? "Extension starts: " : "Hold starts: ") + d.start, "Hold ends and billing restarts: " + d.end, "",
    "If any of these details are incorrect, or you have any questions, please reply to this email or call us on 02 9569 1943.", "", "Kind regards,", "Australian Martial Arts Academy"]);
}
export const remindSubject = (d: D) => "Reminder: please sign your AMA membership hold " + (d.ext ? "extension " : "") + "(" + d.id + ")";
/** 2 Jan 2027 (Tate: "Do the hold emails"): the hold emails in AMA's family email look (cxmail.ts), made from the plain text so the words can't differ. */
export function holdMail(kind: "link" | "remind" | "signed", d: D, body: string): FamMail {
  const x = d.ext ? "extension " : "";
  return { subject: kind === "link" ? signLinkSubject(d) : kind === "remind" ? remindSubject(d) : signedSubject(d), label: "Membership hold " + x + d.id, school: d.location,
    title: kind === "signed" ? "Your hold " + x + "is confirmed" : kind === "remind" ? "A reminder to sign" : "Please check and sign", blocks: fromText(body, "Check and sign", /medical certificate/) };
}
const designed = (kind: "link" | "remind" | "signed", d: D, body: string) => designedIf("holdmail_design", () => holdMail(kind, d, body));
/** Made-up family, for the Messages screen: a new hold, then an extension. */
export function holdSample(kind: string) {
  if (kind !== "link" && kind !== "remind" && kind !== "signed") return [];
  const url = SIGN_PAGE + "?sample=1", v = { "Request ID": "H1234", "Account holder": "Morgan Sampleton", Students: "Ruby Sampleton", "Trains at": "Marrickville", "Taken by": "Sam", Reason: "medical", Certificate: "tofollow", "Freeze starts": "2027-01-04", "Freeze ends": "2027-02-01", Status: "approved" };
  return [v, { ...v, "Request ID": "H1235", Extends: "H1234", "Freeze starts": "2027-02-01", "Freeze ends": "2027-02-15" }].map((r) => { const d = details(r), text = kind === "link" ? signLinkText(d, url) : kind === "remind" ? remindText(d, url) : signedText(d, true), m = holdMail(kind, d, text); return { m, text, html: famHtml(m) }; });
}
export async function remindSetting() { const r = await sql`select value from ama_os.settings where key = 'hold_remind'`; return s(r[0]?.value) === "on"; }

// ---------- the sign link (AMA OS's own signing page) ----------
export async function signUrl(flow: string, id: string) {
  const have = await sql`select token from ama_os.sign_links where flow = ${flow} and record_id = ${id} order by created_at desc limit 1`;
  let t = s(have[0]?.token);
  if (!t) { const b = crypto.getRandomValues(new Uint8Array(18)); t = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    await sql`insert into ama_os.sign_links (token, flow, record_id) values (${t}, ${flow}, ${id})`; }
  return SIGN_PAGE + "?t=" + t;
}

// ---------- the watcher ----------
const write = (id: string, f: Row) => writeRecord("Holds", "holds", id, f, "AMA OS");
const careMark = (id: string, mark: string) => appendRecord("Holds", "holds", id, "Care texts", "; " + mark, "AMA OS"); // 12 Dec 2026: append, never rewrite
async function since(): Promise<number> { // messages are only worked out for changes after AMA OS started watching
  const r = await sql`select value from ama_os.settings where key = 'flow_from_holds'`;
  if (r.length) return Date.parse(s(r[0].value)) || Date.now();
  const now = new Date().toISOString();
  await sql`insert into ama_os.settings (key, value, set_by) values ('flow_from_holds', ${now}, 'AMA OS') on conflict (key) do nothing`;
  return Date.parse(now);
}
const isApprover = (n: unknown) => APPROVERS.find((a) => a.name.toLowerCase() === s(n).toLowerCase().split(" ")[0]);
const fam = { flow: "holds" } as const;

/** Works out and sends (or records) every hold message that is due. id: just that hold (right after a change). */
export async function holdTick(id = "") {
  await warmTerms();
  const from = await since(), live = await owns("holds"), all = await rows(), out: string[] = [], remindOn = await remindSetting();
  const list = id ? all.filter((v) => s(v["Request ID"]) === id) : all;
  for (const v of list) {
    const rid = s(v["Request ID"]); if (!rid || /^HOLD-OLD/.test(rid) || /^zz/i.test(s(v["Account holder"]))) continue;
    const st = s(v["Status"]), d = details(v), k = (x: string) => "hold:" + rid + ":" + x;
    try {
      // 1. Mark and Sarah are asked about a hold (or an extension) outside the terms
      if (/awaiting/i.test(st) && ms(v["Logged at"]) > from) {
        const sms = s(v["Extends"]) ? extAskText(v) : askText(v), body = sms.replace(/\nReply YES[^\n]*$/, "\nTap to approve or decline in AMA OS.");
        for (const p of await routeTo("hold_ask")) out.push(rid + " ask " + p + ": " + (await staffTell(k("ask-" + p), "holds", rid, "ask", p, body, "", { title: "Hold to approve: " + d.holder, url: "/#/approvals?id=" + rid, sms, act: { k: "hold", id: rid }, tag: "ask-" + rid }) ? "ok" : "no"));
      }
      // 2. the family is emailed the link to sign (approved, in the terms or by Mark or Sarah)
      let linkRes = s(v["Sign link sent"]);
      const linkDue = /^approved/i.test(st) && !s(v["Signed at"]) && Math.max(ms(v["Approved at"]), ms(v["Logged at"])) > from;
      if (linkDue && (!linkRes || (!live && ms(v["Agreement sent at"]) > from))) {
        const url = await signUrl("holds", rid), body = signLinkText(d, url), subj = signLinkSubject(d);
        const r = await deliver(k("link"), { ...fam, record: rid, kind: "link", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed("link", d, body)));
        out.push(rid + " link: " + r);
        if (live && !r.startsWith("already")) {
          const f: Row = { "Sign link sent": r }; if (/^sent/.test(r)) { f["Agreement sent at"] = stamp(); if (/^approved/.test(st)) f["Status"] = "approved - agreement sent"; }
          await write(rid, f); linkRes = r;
        }
      }
      // 2b. one reminder to sign, 3 days after the link (Mark: yes to the idea, 11 Dec; on once he OKs the wording)
      const sentAt = ms(v["Agreement sent at"]);
      if (remindOn && /^approved/i.test(st) && !s(v["Signed at"]) && sentAt && Date.now() - sentAt > 3 * 864e5 && Date.now() - sentAt < 30 * 864e5 && /@/.test(s(v["Email"]))) {
        const url = await signUrl("holds", rid), body = remindText(d, url), subj = remindSubject(d);
        out.push(rid + " reminder: " + await deliver(k("remind"), { ...fam, record: rid, kind: "remind", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed("remind", d, body))));
      }
      // 3. approved or declined by Mark or Sarah: the others, the staff member and the approver are told
      const ap = isApprover(v["Approved by"]);
      if (ap && ms(v["Approved at"]) > from) {
        const staff = s(v["Taken by"]) || "the staff member", first = d.first, holder = d.holder;
        if (/^approved/i.test(st)) {
          const okSent = /^sent/.test(linkRes) || (!live && ms(v["Agreement sent at"]) > from);
          for (const o of await routeTo("hold_others")) { const t = ap.name + " approved " + rid + " - " + holder + ". Nothing needed from you."; await staffTell(k("decided-" + o), "holds", rid, "decided", o, t, ap.name, { title: "Hold approved", url: "/#/holds" }); }
          let told = false;
          for (const p of await routeTo("hold_staff", staff)) told = await staffTell(k("decided-staff" + (p === staff.toLowerCase().split(" ")[0] ? "" : "-" + p)), "holds", rid, "decided", p, "AMA: " + ap.name + " approved the freeze for " + holder + " (" + rid + "), " + dShort(v["Freeze starts"]) + " to " + dShort(v["Freeze ends"]) + ". " +
            (okSent ? "The hold agreement has been emailed to " + first + " to sign - please let them know to look out for it." : "The agreement could not be emailed (" + (linkRes || "no email") + "), so please call " + first + ".") + " It is on Holds to action in AMA OS.", ap.name, { title: "Hold approved: " + holder, url: "/#/holds" }) || told;
          const me = rid + " approved. " + (okSent ? "The agreement has been emailed to " + first + " to sign. " : "The agreement was not emailed (" + (linkRes || "no email") + "). ") + (told ? staff + " has been told." : (staff === ap.name ? "" : "Tell " + staff + " to let " + first + " know."));
          out.push(rid + " approved: " + await staffTell(k("decided-me"), "holds", rid, "decided", ap.name, me, "", { title: "Hold approved", url: "/#/holds" }));
        } else if (/^declined/i.test(st) && !/cancelling instead/i.test(st)) {
          const callers = await routeTo("hold_call"), callName = callers.map((c) => c[0].toUpperCase() + c.slice(1)).join(" or ") || "Sarah";
          for (const p of await routeTo("hold_staff", s(v["Taken by"]))) if (!callers.includes(p)) await staffTell(k("declined-staff" + (p === staff.toLowerCase().split(" ")[0] ? "" : "-" + p)), "holds", rid, "declined", p, "AMA: " + ap.name + " did not approve the hold for " + holder + " (" + rid + "). " + callName + " will call the family, so nothing is needed from you.", ap.name, { title: "Hold not approved: " + holder, url: "/#/holds" });
          let me: string;
          if (callers.length === 1 && callers[0] === ap.name.toLowerCase()) me = rid + " declined. Please call " + first + " to let them know and talk through the options.";
          else { let sOk = false; for (const c of callers) sOk = await staffTell(k("declined-" + c), "holds", rid, "declined", c, "AMA: " + ap.name + " did not approve the hold for " + holder + " (" + rid + "). Please call " + first + " to let them know and talk through the options. Logged by " + staff + ".", ap.name, { title: "Call " + first + ": hold not approved", url: "/#/holds" }) || sOk;
            me = rid + " declined. " + (sOk ? callName + " has been told to call " + first + "." : callName + " could not be told, so please let them know."); }
          out.push(rid + " declined: " + await staffTell(k("declined-me"), "holds", rid, "declined", ap.name, me, "", { title: "Hold declined", url: "/#/holds" }));
        }
      }
      // 4. signed: the family gets their signed copy (info@ copied), and the staff member is told
      if (ms(v["Signed at"]) > from) {
        const notes = s(v["Notes"]), have = /Signed copy: (sent|failed|off|not sent)/.test(notes);
        if (!have || !live) {
          const pdf = s(v["Agreement PDF"]), hubUrl = (/Signed copy: AMA OS sends (https:\/\/\S+)/.exec(notes) ?? [])[1] ?? "";
          const r = await deliver(k("signed"), { ...fam, record: rid, kind: "signed", channel: "email", to: s(v["Email"]), subject: signedSubject(d), body: signedText(d, true) }, async () => {
            let att = hubUrl ? [hubUrl] : [];
            if (!att.length && pdf.startsWith("amaos:")) { const bytes = await pdfBytes(pdf.slice(6)); if (bytes) { const u = await uploadPdf(v["Mobile"], s(v["Email"]), bytes, "AMA hold " + rid + " - " + d.holder + ".pdf"); if (u) att = [u]; } }
            const body = signedText(d, att.length > 0); return await sendEmail(v["Mobile"], v["Email"], signedSubject(d), body, { cc: [INFO_EMAIL], attachments: att, ...await designed("signed", d, body) });
          });
          out.push(rid + " signed copy: " + r);
          if (live && !r.startsWith("already")) await write(rid, { Notes: notes.replace(/\s*\|?\s*Signed copy: AMA OS sends \S*/, "") + (notes ? " | " : "") + "Signed copy: " + r });
          for (const p of await routeTo("hold_staff", d.staff)) await staffTell(k("signed-staff" + (p === d.staff.toLowerCase().split(" ")[0] ? "" : "-" + p)), "holds", rid, "signed", p, "AMA: " + d.holder + " signed the hold agreement (" + rid + "), " + d.start + " to " + d.end + ". It is on Holds to action in AMA OS to put on in EFC.", "", { title: "Hold signed: " + d.holder, url: "/#/holds" });
        }
      }
    } catch (e) { out.push(rid + " error: " + String((e as Error)?.message ?? e).slice(0, 200)); }
  }
  if (!id) { out.push(...await careTick(all, live)); if (live) await staffQueueFlush(); }
  return out;
}

/** holdCareRun_: the start, half-way and coming-back texts to the family (from 10am). */
async function careTick(all: Row[], live: boolean) {
  const out: string[] = []; if (hourNow() < CARE.hour) return out;
  const t = todayYmd();
  for (const v of all) {
    const st = s(v["Status"]), holder = s(v["Account holder"]), rid = s(v["Request ID"]);
    if (!/^approved|^auto/i.test(st) || /declin|no freeze/i.test(st) || s(v["Resumed at"]) || /^zz/i.test(holder) || !s(v["Mobile"]) || s(v["Extended by"])) continue;
    const s0 = day(v["Freeze starts"]), e0 = day(v["Freeze ends"]); if (!s0 || !e0) continue;
    const days = diffDays(e0, s0), sent = s(v["Care texts"]), due: string[] = [];
    if (!s(v["Extends"]) && !/start/.test(sent) && s0 === t) due.push("start");
    if (!/mid/.test(sent) && days >= CARE.midMinDays) { const mid = addDays(s0, Math.floor(days / 2)); if (t >= mid && t < addDays(e0, -CARE.backDays)) due.push("mid"); }
    if (!/back/.test(sent) && t >= addDays(e0, -CARE.backDays) && t < e0) due.push("back");
    if (!live) for (const kind of ["start", "mid", "back"]) if (sent.includes(kind + " " + t)) due.push(kind); // what the hub sent today, for comparison
    for (const kind of [...new Set(due)]) {
      const body = careText(kind, v);
      const r = await deliver("hold:" + rid + ":care-" + kind, { flow: "holds", record: rid, kind: "care-" + kind, channel: "sms", to: holder, body }, () => sendSms(v["Mobile"], body));
      out.push(rid + " care " + kind + ": " + r);
      if (live && /^sent/.test(r)) await careMark(rid, kind + " " + t);
    }
  }
  return out;
}

// ---------- the signed PDF (private bucket amaos-agreements) ----------
const BUCKET = "amaos-agreements";
async function store(path: string, init: RequestInit) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return await fetch(url + "/storage/v1" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, ...(init.headers ?? {}) } });
}
let bucketOk = false;
export async function savePdf(path: string, bytes: Uint8Array) {
  if (!bucketOk) { await store("/bucket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, allowed_mime_types: ["application/pdf"] }) }).catch(() => null); bucketOk = true; }
  const r = await store("/object/" + BUCKET + "/" + path, { method: "POST", headers: { "content-type": "application/pdf", "x-upsert": "true" }, body: bytes as unknown as BodyInit });
  return r.ok;
}
/** 15 Dec 2026 (Tate): a family's medical certificate from the signing page, kept as a PDF in the same private bucket.
 *  The list of files per hold lives in ama_os.cache (holdcert_<id>) so the hub's sheet sync can never drop it. */
export async function certSave(id: string, mime: string, bytes: Uint8Array, by: string) {
  const { PDFDocument } = await import("npm:pdf-lib@1.17.1");
  let pdf = bytes;
  if (mime !== "application/pdf") {
    const doc = await PDFDocument.create(), img = mime === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const W = 595, H = 842, m = 24, k = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height, 1), w = img.width * k, h = img.height * k;
    doc.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: H - m - h, width: w, height: h }); pdf = await doc.save();
  } else { try { await PDFDocument.load(bytes, { ignoreEncryption: true }); } catch { return ""; } }
  const path = "certs/" + id.replace(/[^A-Za-z0-9-]/g, "") + "-" + Date.now() + ".pdf";
  if (!(await savePdf(path, pdf))) return "";
  await sql`insert into ama_os.cache (key, data, at) values (${"holdcert_" + id}, ${sql.json([{ path, at: new Date().toISOString(), by }] as never)}, now())
    on conflict (key) do update set data = ama_os.cache.data || excluded.data, at = now()`;
  return path;
}
export async function certList(ids: string[]): Promise<Record<string, { path: string; at: string }[]>> {
  if (!ids.length) return {};
  const r = await sql`select key, data from ama_os.cache where key = any(${ids.map((i) => "holdcert_" + i)})`;
  return Object.fromEntries(r.map((x) => [String(x.key).slice(9), (x.data ?? []) as { path: string; at: string }[]]));
}
export async function pdfBytes(path: string): Promise<Uint8Array | null> {
  const r = await store("/object/" + BUCKET + "/" + path, { method: "GET" }).catch(() => null);
  return r && r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}
export async function pdfLink(path: string, bucket = BUCKET) { // a 10-minute link for staff
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const r = await store("/object/sign/" + bucket + "/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 600 }) });
  const j = await r.json().catch(() => ({})) as Row; return j.signedURL ? url + "/storage/v1" + s(j.signedURL) : "";
}

// ---------- native hold actions (used when AMA OS owns the hold messages) ----------
const R2 = (n: number) => Math.round(n * 10) / 10;
async function newId(all: Row[]) { const used = new Set(all.map((r) => s(r["Request ID"]))); for (let i = 0; i < 400; i++) { const id = "H" + Math.floor(1000 + Math.random() * 9000); if (!used.has(id)) return id; } return "H" + String(Date.now()).slice(-5); }

/** hub hubHoldAction_ approve/decline and apprHold_: Mark or Sarah decide a hold waiting for approval (optionally with new dates). */
export async function holdDecide(me: { name: string; first: string }, b: Row) {
  const ap = isApprover(me.first); if (!ap) return { ok: false, error: "Only Mark, Sarah or Tate can approve or decline a hold." };
  const id = s(b.id), all = await rows(), v = all.find((r) => s(r["Request ID"]) === id); if (!v) return { ok: false, error: "Not found" };
  if (!/awaiting/i.test(s(v["Status"]))) return { ok: false, error: "This hold has already been decided." };
  const yes = !(b.yes === false || b.yes === "no" || b.act === "decline");
  const f: Row = { Status: yes ? "approved - agreement not sent" : "declined", "Approved by": ap.name, "Approved at": stamp() };
  if (yes && (b.start || b.end)) {
    const s0 = day(b.start), e0 = day(b.end); if (!s0 || !e0 || e0 <= s0) return { ok: false, error: "Check the dates: the hold must end after it starts." };
    const wks = R2(diffDays(e0, s0) / 7), fmt = (x: string) => short(x) + " " + x.slice(0, 4), was = dShort(v["Freeze starts"]) + " to " + dShort(v["Freeze ends"]);
    Object.assign(f, { "Freeze starts": s0, "Freeze ends": e0, Weeks: wks, "Staff notes": (s(v["Staff notes"]) ? s(v["Staff notes"]) + "\n" : "") +
      `Dates changed by ${me.name} when approving (${fmt(todayYmd())}): asked for ${was}, approved ${fmt(s0)} to ${fmt(e0)} (${wks} weeks).` });
  }
  await write(id, f);
  if (!yes && s(v["Extends"])) { const o = all.find((r) => s(r["Request ID"]) === s(v["Extends"])); if (o && s(o["Extended by"]) === id) await write(s(v["Extends"]), { "Extended by": "" }); }
  // the person deciding sees the result on screen, so they aren't texted it as well
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, status, result) values (${"hold:" + id + ":" + (yes ? "decided" : "declined") + "-me"}, 'holds', ${id}, 'decided', 'sms', ${ap.name}, 'skipped', 'decided in AMA OS') on conflict (key) do nothing`;
  const done = await holdTick(id);
  await askDecided("hold_ask", id, me.first, "Hold " + (yes ? "approved" : "declined") + ": " + s(v["Account holder"]), ap.name.split(" ")[0] + (yes ? " approved" : " declined") + " this hold. Nothing to do.").catch(() => null);
  return { ok: true, decision: yes ? "approved" : "declined", native: true, sent: done };
}

/** Resend the sign link (hub act 'resend'). */
export async function holdResend(me: { name: string }, id: string) {
  const v = (await rows()).find((r) => s(r["Request ID"]) === id); if (!v) return { ok: false, error: "Not found" };
  const d = details(v), url = await signUrl("holds", id), body = signLinkText(d, url), subj = signLinkSubject(d);
  const r = await deliver("hold:" + id + ":link-again-" + Date.now(), { flow: "holds", record: id, kind: "link", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed("link", d, body)));
  if (!/^sent|^would/.test(r)) return { ok: false, error: "Not sent: " + r };
  if (/^sent/.test(r)) await writeRecord("Holds", "holds", id, { "Sign link sent": r, "Agreement sent at": stamp(), ...(/^approved/.test(s(v["Status"])) ? { Status: "approved - agreement sent" } : {}) }, me.name);
  return { ok: true, native: true };
}

/** hub holdLog_ + holdHandleRequest_: a hold request logged by staff. */
function holdFields(me: { name: string }, p: Row, id: string) {
  const tidy = (x: unknown) => s(x).replace(/\s+/g, " ");
  const saved = !!p.saved, meets = !!(p.meets_terms === true || p.meets_terms === "true" || p.meets_terms === "yes");
  const status = saved ? "no freeze needed - make-ups" : (meets ? "approved - agreement not sent" : "awaiting approval");
  const startD = day(p.start), notice = startD ? diffDays(startD, todayYmd()) : "";
  const f: Row = { "Request ID": id, "Logged at": stamp(), Status: status, "Account holder": (s(p.first) + " " + s(p.last)).trim(),
    Mobile: s(p.mobile) ? "+61" + last9(p.mobile) : "", Email: s(p.email), Students: s(p.students), "Trains at": s(p.location), Reason: s(p.reason),
    Detail: s(p.condition || p.other), "In their words": tidy(p.words), "Staff notes": tidy(p.staffNotes || p.staff_notes), "Offered instead": tidy(p.offered),
    Certificate: s(p.certificate), "Freeze starts": s(p.start), "Freeze ends": s(p.end), Weeks: s(p.weeks), "Next payment": s(p.debit), "Notice days": notice,
    "Meets terms": meets ? "yes" : "no", "Exception reason": tidy(p.exception_reason), "Taken by": s(p.staff) || me.name, "Prior freezes": s(p.prior) };
  if (meets && !saved) Object.assign(f, { "Approved by": "Terms v" + (s(p.terms_version) || "2026.2"), "Approved at": stamp() });
  return { f, saved, meets, status };
}
/** 16 Dec 2026 (Tate): what saving this hold request would do, before it is saved: the exact email and what the family sees when they sign. */
export async function holdPreview(me: { name: string }, p: Row) {
  await warmTerms();
  const { f, saved, meets } = holdFields(me, p, "(new)"), d = details(f);
  const rowsOut = [["Account holder", d.holder], ["Students", d.students], ["School", d.location], ["Reason", d.reason + (d.detail ? " - " + d.detail : "")], ["What you told us", d.words],
    ["Spoke with", d.staff], ["Hold starts", d.start], ["Hold ends and billing restarts", d.end], ["Length", d.weeks ? d.weeks + " weeks" : ""], ["Medical certificate", d.certificate]].filter((r) => r[1]);
  return { ok: true, saved, meets, to: s(f["Email"]), rows: rowsOut, staffOnly: [["Notes for Mark and Sarah", s(f["Staff notes"])], ["Offered instead", s(f["Offered instead"])], ["Earlier holds", s(f["Prior freezes"])]].filter((r) => r[1]),
    email: saved ? null : { subject: signLinkSubject(d).replace("((new))", "(new)"), body: signLinkText(d, "[the signing link]") },
    next: saved ? "Only recorded. Nothing is sent to the family." : meets ? "The family is emailed this straight away." : "Mark or Sarah approve it first. Once approved, the family is emailed this." };
}
export async function holdLogNew(me: { name: string }, p: Row) {
  const all = await rows();
  // 16 Dec 2026 (Mark: "there are duplicates appearing in the holds"): the same family logged twice. Stop and show the open one first.
  if (!p.separate) { const m9 = last9(p.mobile), nm = (s(p.first) + " " + s(p.last)).trim().toLowerCase(), t0 = todayYmd();
    const open = all.find((r) => { const st = s(r["Status"]); if (/declin|withdrawn|no freeze needed|^duplicate/i.test(st) || s(r["Resumed at"])) return false;
      const fe = day(r["Freeze ends"]); if (fe && fe < t0 && !/awaiting/i.test(st)) return false;
      return (m9.length === 9 && last9(r["Mobile"]) === m9) || (nm.length > 3 && s(r["Account holder"]).toLowerCase() === nm); });
    if (open) return { ok: false, dup: true, dupId: s(open["Request ID"]), error: "This family already has a hold: " + s(open["Request ID"]) + " (" + s(open["Status"]) + (day(open["Freeze starts"]) ? ", " + dShort(day(open["Freeze starts"])) + " to " + dShort(day(open["Freeze ends"])) : "") + "). Open that one instead, or log this as a separate hold." }; }
  const id = await newId(all), { f, saved, meets, status } = holdFields(me, p, id);
  await writeRecord("Holds", "holds", id, f, me.name, "add");
  if (saved) return { ok: true, id, status, approval: "not needed", saved: true };
  const sent = await holdTick(id);
  return { ok: true, id, status, approval: meets ? "not needed" : "requested", sent, native: true };
}

/** hub holdExtend_: more weeks on an approved hold (a new hold that extends it). */
export async function holdExtendNative(me: { name: string }, b: Row) {
  const all = await rows(), v = all.find((r) => s(r["Request ID"]) === s(b.id)); if (!v) return { ok: false, error: "Hold not found." };
  const st = s(v["Status"]), t = todayYmd();
  if (!/^approved|^auto/i.test(st) || /declin/i.test(st)) return { ok: false, error: "Only an approved hold can be extended." };
  if (s(v["Resumed at"])) return { ok: false, error: "This hold has finished and billing has restarted. Log a new hold request instead." };
  if (s(v["Extended by"])) return { ok: false, error: "This hold already has an extension (" + s(v["Extended by"]) + "). Extend that one instead." };
  const end0 = day(v["Freeze ends"]); if (!end0) return { ok: false, error: "This hold has no end date." };
  if (end0 < t) return { ok: false, error: "This hold ended on " + dShort(end0) + ". Extensions must be asked for before the hold ends, so log a new hold request instead." };
  const wks = Number(b.weeks); if (!(wks >= 1 && wks <= 26)) return { ok: false, error: "Choose how many more weeks." };
  const words = s(b.words).replace(/\s+/g, " "); if (words.length < 5) return { ok: false, error: "Add what the family told you." };
  const newEnd = addDays(end0, Math.round(wks * 7)), medical = s(v["Reason"]) === "medical";
  let first = v, guard = 0; while (s(first["Extends"]) && guard++ < 10) { const p = all.find((r) => s(r["Request ID"]) === s(first["Extends"])); if (!p) break; first = p; }
  const fs = day(first["Freeze starts"]), total = fs ? R2(diffDays(newEnd, fs) / 7) : wks;
  let meets = false, why = "";
  const RW: Record<string, string> = { travel: "going away", other: "other reason" };
  if (!medical) why = "extension of an approved exception (" + (RW[s(v["Reason"])] || s(v["Reason"]) || "not medical") + ")";
  else if (s(first["Meets terms"]) === "no" || s(v["Meets terms"]) === "no") why = "extension of a medical hold that was already approved as an exception";
  else if (total > 6) why = "medical hold would be " + total + " weeks in total, over the 6-week limit";
  else meets = true;
  const id = await newId(all), origId = s(v["Request ID"]);
  const f: Row = { "Request ID": id, "Logged at": stamp(), Status: meets ? "approved - agreement not sent" : "awaiting approval" };
  for (const k of ["Account holder", "Mobile", "Email", "Students", "Trains at", "Reason", "Detail", "Weekly rate"]) f[k] = v[k] ?? "";
  Object.assign(f, { "In their words": words, "Staff notes": s(b.staffNotes).replace(/\s+/g, " "), Certificate: medical ? (b.certificate === "received" ? "received" : "tofollow") : "",
    "Freeze starts": end0, "Freeze ends": newEnd, Weeks: wks, "Next payment": end0, "Notice days": diffDays(end0, t), "Meets terms": meets ? "yes" : "no", "Exception reason": why,
    "Taken by": me.name, "Prior freezes": "Extension of " + origId + " (" + dShort(day(v["Freeze starts"]) || end0) + " to " + dShort(end0) + "). " + total + " weeks in total.", Extends: origId });
  if (meets) Object.assign(f, { "Approved by": "Terms v2026.2", "Approved at": stamp() });
  await writeRecord("Holds", "holds", id, f, me.name, "add");
  await writeRecord("Holds", "holds", origId, { "Extended by": id }, me.name);
  const sent = await holdTick(id);
  const link = (sent.find((x) => x.startsWith(id + " link: ")) ?? "").slice((id + " link: ").length);
  return meets ? { ok: true, id, approval: "not needed", agreement: link || "not sent", total, newEnd: dShort(newEnd), native: true }
    : { ok: true, id, approval: "requested", total, newEnd: dShort(newEnd), native: true };
}

/** What AMA OS has sent (or would have sent) for holds, newest first: for the Automations screen. */
export async function flowLog(flow: string, limit = 80) {
  return await sql`select key, record_id, kind, channel, to_who, subject, body, status, result, at from ama_os.flow_sends where flow = ${flow} order by at desc limit ${limit}`;
}
export { careText as holdCareText };
