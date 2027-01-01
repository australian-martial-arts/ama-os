// 11 Dec 2026 (Mark: everything native in AMA OS): every cancellation text and email, sent by AMA OS, worked out from what changed
// on each cancellation wherever the change was made (AMA OS, the hub, a YES/NO reply, the signing page). Same design as holdflow.ts.
// Wording is the hub's (cxSignLinkText_, cxSignedText_, cxEarlyStopText_, cxSubmitRaw_, cxAskApprovers_, cxDecide_,
// cxNotifyCoordinator_, cxCareText_). Staff messages go as AMA OS alerts to the people chosen in Automations (a text to anyone
// with no alerts set up), and say "in AMA OS" where they pointed at the hub.
// Until AMA OS owns 'cancel_care' (Automations), nothing is sent: each message is recorded as 'would send'.
import { dtf } from "./au.ts";
import { sql } from "./amaos.ts";
import { termsText, warmTerms } from "./terms.ts";
import { day } from "./flows.ts";
import { tab } from "./wave1.ts";
import { appendRecord, rows, stamp, writeRecord } from "./holds.ts";
import { dLong, dShort, signUrl } from "./holdflow.ts";
import { askDecided, deliver, INFO_EMAIL, owns, routeTo, sendEmail, sendSms, staffQueueFlush, staffTell, uploadPdf } from "./send.ts";
import { lastMessages } from "./ghl.ts";
import { famHtml, type FamMail } from "./cxmail.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
export const CX_TERMS = "Payments come out in advance for your sessions. To cancel, email info@australianmartialarts.com.au giving 30 days' written notice. If you received a discounted or free uniform or equipment and stop within the first 12 months, the balance of those items is payable on your final payment. (Membership terms v2026.2)";
const NOTICE = 30, CARE = { checkinDays: 10, sendoffDays: 2, winback: [60, 180], earlyMonths: 3, surveyDays: 14 }; // hub CANCEL, CXCARE
export const CX_DECIDERS = ["mark", "sarah", "busra"]; // hub CXAPPROVE
const SELF_APPROVE = ["busra"]; // hub CANCEL.selfApprove
const LIST_URL = "/#/requests", LIST_LINK = "https://ama-os.train-ama.com/#/requests";

const ms = (v: unknown) => { const t = s(v); if (!t) return 0; const n = Date.parse(t); return isNaN(n) ? 0 : n; };
const todayYmd = () => dtf("en-CA", { timeZone: TZ }).format(new Date());
const hourNow = () => Number(dtf("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
const addDays = (d: string, n: number) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const yYmd = (d: string) => d ? dtf("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : ""; // cxDateText_
function kids(t: unknown) {
  const seen = new Set<string>(), n = s(t).split(/,|&|\band\b|\//i).map((x) => x.trim().split(/\s+/)[0]).filter((x) => { if (!x || seen.has(x.toLowerCase())) return false; seen.add(x.toLowerCase()); return true; });
  return { text: !n.length ? "your child" : n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " and " + n[n.length - 1], plural: n.length > 1 };
}
function uniformText(u: unknown) {
  const x = s(u);
  if (/^Applies/i.test(x)) return "The balance of any discounted or free uniform or equipment will be added to your final payment.";
  if (/^Not sure/i.test(x)) return "We will check whether a uniform or equipment balance applies and let you know before your final payment.";
  return "No uniform or equipment balance applies.";
}
const dWhen = (v: unknown) => { const n = ms(v); if (!n) return ""; const p = dtf("en-AU", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(n));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return `${g("weekday")} ${g("day")} ${g("month")} ${g("year")}, ${g("hour")}:${g("minute")} ${g("dayPeriod").toUpperCase()}`; };

/** cxDetails_ */
export function cxDetails(v: Row) {
  const st = s(v["Status"]), recv = s(v["Notice email received"]), pending = !recv, holder = s(v["Account holder"]);
  return { kind: "cancel", id: s(v["Request ID"]), holder, first: holder.split(" ")[0], students: s(v["Students"]), location: s(v["Trains at"]), reason: s(v["Reason"]),
    words: s(v["In their words"]), offered: s(v["Offered"]), staff: s(v["Taken by"]), pending,
    noticeFrom: pending ? "The day you sign" : dLong(recv), noticeEnds: pending ? "30 days after the day you sign" : dLong(v["Notice ends"]),
    lastClass: pending ? "" : dLong(s(v["Last class"]) || v["Notice ends"]), uniform: uniformText(v["Uniform balance"]), terms: termsText("cancels", CX_TERMS),
    signedAt: s(v["Signed at"]) ? dWhen(v["Signed at"]) : "", signedName: s(v["Signed name"]), closed: /^saved|^withdrawn/i.test(st) };
}
type D = ReturnType<typeof cxDetails>;
function signLinkText(d: D, url: string) {
  return ["Hi " + (d.first || "there") + ",", "", "Thanks for talking with " + (d.staff || "us") + " about " + (d.students || "your child") + " finishing up at AMA " + d.location + ".", "",
    "Please open the link below to check the details, agree to the dates and sign. It takes about a minute.", "", url, "",
    d.pending ? "Your 30 days' notice starts on the day you sign, and payments continue until 30 days after that." : "Your 30 days' notice started on " + d.noticeFrom + ", so payments continue until " + d.noticeEnds + ".", "",
    "Once you have signed, we will email you a copy for your records.", "", "If anything isn't right, just reply to this email or call us on 02 9569 1943.", "",
    "Thank you for training with us,", "Australian Martial Arts Academy"].join("\n");
}
function signedText(d: D, attached: boolean) {
  return ["Hi " + (d.first || "there") + ",", "", "Thank you for signing. This email confirms your cancellation notice for " + (d.students || "your child") + " at AMA " + d.location + ".", "",
    "Notice started: " + d.noticeFrom, "Payments continue until: " + d.noticeEnds, "Last class: " + (d.lastClass || d.noticeEnds), "", d.uniform, "",
    attached ? "Your signed copy is attached." : "We have saved your signed copy. Just reply if you would like it sent through.", "",
    "If anything isn't right, reply to this email or call us on 02 9569 1943.", "", "Thank you for training with us,", "Australian Martial Arts Academy"].join("\n");
}
function earlyStopText(d: D) {
  return ["Dear " + (d.first || "parent") + ",", "", "Further to your cancellation notice, we have approved your request for " + (d.students || "your child") + " to finish at AMA " + d.location + " before the end of the 30-day notice period.", "",
    "Your updated dates are:", "• Last class: " + (d.lastClass || d.noticeEnds), "• Final payment: " + d.noticeEnds, "",
    "These dates replace those in your earlier confirmation. " + d.uniform, "", "If any of these details are incorrect, please reply to this email or call us on 02 9569 1943.", "",
    "Kind regards,", "Australian Martial Arts Academy"].join("\n");
}
/** 2 Jan 2027 (Tate): the same three emails as designed emails (cxmail.ts). Same words as the plain text above: change both together (cxmail.test.ts checks). */
export function cxMail(kind: "link" | "signed" | "earlystop", d: D, x: { url?: string; attached?: boolean } = {}): FamMail {
  const kid = d.students || "your child", wrong = "If anything isn't right, reply to this email or call us on 02 9569 1943.", bye = { p: "Thank you for training with us,\nAustralian Martial Arts Academy" }, base = { school: d.location };
  if (kind === "link") return { ...base, subject: "Please confirm your AMA cancellation", label: "Cancellation", title: "Please check and sign", blocks: [{ p: "Hi " + (d.first || "there") + "," },
    { p: "Thanks for talking with " + (d.staff || "us") + " about " + kid + " finishing up at AMA " + d.location + "." }, { p: "Please open the link below to check the details, agree to the dates and sign. It takes about a minute." },
    { button: "Check and sign", url: x.url ?? "" },
    { box: d.pending ? "Your 30 days' notice starts on the day you sign, and payments continue until 30 days after that." : "Your 30 days' notice started on " + d.noticeFrom + ", so payments continue until " + d.noticeEnds + "." },
    { p: "Once you have signed, we will email you a copy for your records." }, { p: "If anything isn't right, just reply to this email or call us on 02 9569 1943." }, bye] };
  if (kind === "signed") return { ...base, subject: "Your signed AMA cancellation (" + d.id + ")", label: "Cancellation " + d.id, title: "Your notice is confirmed", blocks: [{ p: "Hi " + (d.first || "there") + "," },
    { p: "Thank you for signing. This email confirms your cancellation notice for " + kid + " at AMA " + d.location + "." }, { rows: [["Notice started", d.noticeFrom], ["Payments continue until", d.noticeEnds], ["Last class", d.lastClass || d.noticeEnds]] },
    { p: d.uniform }, { p: x.attached ? "Your signed copy is attached." : "We have saved your signed copy. Just reply if you would like it sent through." }, { p: wrong }, bye] };
  return { ...base, subject: "Updated cancellation dates – AMA reference " + d.id, label: "Cancellation " + d.id, title: "Your updated dates", blocks: [{ p: "Dear " + (d.first || "parent") + "," },
    { p: "Further to your cancellation notice, we have approved your request for " + kid + " to finish at AMA " + d.location + " before the end of the 30-day notice period." }, { p: "Your updated dates are:" },
    { rows: [["Last class", d.lastClass || d.noticeEnds], ["Final payment", d.noticeEnds]] }, { p: "These dates replace those in your earlier confirmation. " + d.uniform },
    { p: "If any of these details are incorrect, please reply to this email or call us on 02 9569 1943." }, { p: "Kind regards,\nAustralian Martial Arts Academy" }] };
}
/** The designed email while the setting cxmail_design is 'on'; "" (plain text, as before) otherwise or if anything goes wrong. */
async function designed(m: FamMail): Promise<{ html?: string }> {
  try { const r = await sql`select value from ama_os.settings where key = 'cxmail_design'`; return s(r[0]?.value) === "on" ? { html: famHtml(m) } : {}; } catch (e) { console.log("cxmail " + String(e).slice(0, 150)); return {}; }
}
/** Made-up family, for the Messages screen: the exact words, and "Email me a sample". */
export function cxSample(kind: string) {
  const d = cxDetails({ "Request ID": "C1234", "Account holder": "Morgan Sampleton", Students: "Ruby Sampleton", "Trains at": "Marrickville", "Taken by": "Sam", Status: "notice running", "Uniform balance": "No", "Notice email received": "2027-01-04",
    "Notice ends": kind === "earlystop" ? "2027-01-20" : "2027-02-03", "Last class": kind === "earlystop" ? "2027-01-20" : "2027-02-03" });
  const url = "https://ama-os.train-ama.com/sign/?sample=1"; // opens no family's form
  if (kind !== "link" && kind !== "signed" && kind !== "earlystop") return null;
  const m = cxMail(kind, d, { url, attached: true }); return { m, html: famHtml(m), text: kind === "link" ? signLinkText(d, url) : kind === "signed" ? signedText(d, true) : earlyStopText(d) };
}
function careOffer(reason: string, k: string) {
  const r = reason.toLowerCase();
  if (/moved|far/.test(r)) return "If one of our other schools would be closer, " + k + " can switch over and keep their progress.";
  if (/time/.test(r)) return "If a different class day or time would make it easier, we'd be happy to find one that fits.";
  if (/cost|money/.test(r)) return "If a lighter schedule would help, we can drop to fewer classes a week so it costs less and " + k + " keeps their progress.";
  if (/injur|ill/.test(r)) return "If it's about recovering, we can pause with a medical freeze instead, so there's no need to cancel.";
  if (/interest/.test(r)) return "If you like, we can book a free 10-minute chat with their instructor before class. A quick one-on-one often makes a real difference.";
  if (/going away|travel|holiday/.test(r)) return "If it's time away, we can make up the classes when " + k + " is back instead.";
  return "";
}
function winbackLead(reason: string, k: string) {
  const r = reason.toLowerCase();
  if (/moved|far/.test(r)) return "If one of our five schools is close to you now, " + k + " would be very welcome back.";
  if (/time/.test(r)) return "Our timetable changes through the year, so there may now be a class time that fits.";
  if (/cost|money/.test(r)) return "We have memberships from one class a week, so it can fit the budget.";
  if (/injur|ill/.test(r)) return "We hope " + k + " is fully recovered.";
  if (/interest/.test(r)) return "Kids often come back keen after a break, and we would love to see " + k + " on the mat again.";
  if (/going away|travel|holiday/.test(r)) return "We hope you had a great time away.";
  return "We would love to see " + k + " back on the mat.";
}
function careText(kind: string, x: { first: string; k: ReturnType<typeof kids>; loc: string; lastS: string; offer: string; holder: string; id: string; reason: string; students: string; words: string; months: number | null; mobile: string; by: string; rating?: string | number; feedback?: string }) {
  const hi = "Hi " + (x.first || "there") + ", ", k = x.k.text, is = x.k.plural ? "are" : "is";
  if (kind === "checkin") return hi + "just a note from AMA " + x.loc + ". " + k + " " + is + " welcome in class until " + x.lastS + ". " + x.offer + " No pressure at all, just reply here if that would help.";
  if (kind === "sendoff") return hi + k + "'s last class at AMA " + x.loc + " is on " + x.lastS + ". We'd love to give them a proper send-off, so we hope to see them there.";
  if (kind === "staff") return "AMA: " + k + "'s last class at " + x.loc + " is today (" + x.holder + ", " + x.id + "). If you see them, please give them a send-off in front of the class.";
  if (kind === "survey") return hi + "thank you for being part of AMA " + x.loc + ". How would you rate " + k + "'s time with us, from 1 to 5? And is there one thing we could have done better? Just reply here.";
  if (kind === "wb60") return hi + "it's AMA " + x.loc + ". " + winbackLead(x.reason, k) + " " + k + "'s first class back is on us, so just reply here and we'll book it in.";
  if (kind === "wb180") return hi + "it's been a while since we've seen " + k + " at AMA " + x.loc + ". " + winbackLead(x.reason, k) + " Their first class back is on us, so just reply here and we will book it in.";
  if (kind === "early") return "AMA early leaver: " + x.id + " " + x.holder + " (" + x.loc + ", " + x.students + ") is cancelling after " + x.months + " month" + (x.months === 1 ? "" : "s") + ". Reason: " + x.reason + '. "' + x.words.slice(0, 160) + '" Please call them in the next 48 hours: ' + x.mobile + ". Taken by " + x.by + ".";
  if (kind === "lowrating") return "AMA exit survey: " + x.holder + " (" + x.loc + ", " + x.id + ") rated their time " + x.rating + '/5: "' + s(x.feedback).slice(0, 220) + '" Worth a call.';
  return "";
}
const pretty = (m: unknown) => { const d = last9(m); return d.length === 9 ? "0" + d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : s(m); };

// ---------- the watcher ----------
const write = (id: string, f: Row) => writeRecord("Cancellations", "cancellations", id, f, "AMA OS");
const careMark = (id: string, mark: string) => appendRecord("Cancellations", "cancellations", id, "Care texts", "; " + mark, "AMA OS"); // 12 Dec 2026: append, never rewrite
async function since(): Promise<number> {
  const r = await sql`select value from ama_os.settings where key = 'flow_from_cancels'`;
  if (r.length) return Date.parse(s(r[0].value)) || Date.now();
  const now = new Date().toISOString();
  await sql`insert into ama_os.settings (key, value, set_by) values ('flow_from_cancels', ${now}, 'AMA OS') on conflict (key) do nothing`;
  return Date.parse(now);
}
const cap = (n: string) => n ? n[0].toUpperCase() + n.slice(1) : n;
const fam = { flow: "cancels" } as const;

export async function cxTick(id = "") {
  await warmTerms();
  const from = await since(), live = await owns("cancels"), all = await rows("cancellations", "Cancellations"), out: string[] = [];
  const list = id ? all.filter((v) => s(v["Request ID"]) === id) : all;
  for (const v of list) {
    const rid = s(v["Request ID"]); if (!rid || /^zz/i.test(s(v["Account holder"]))) continue;
    const st = s(v["Status"]), d = cxDetails(v), k = (x: string) => "cx:" + rid + ":" + x, staff = s(v["Taken by"]), holder = d.holder, loc = d.location || "?";
    const wanted = day(v["Wanted last class"]), ends = day(v["Notice ends"]);
    try {
      const logged = ms(v["Logged at"]) > from;
      // 1. the family is emailed the link to sign (everything except a save)
      let linkRes = s(v["Sign link sent"]);
      if (logged && !/^saved|^withdrawn/i.test(st) && !s(v["Signed at"]) && (!linkRes || !live)) {
        const url = await signUrl("cancels", rid), body = signLinkText(d, url), subj = "Please confirm your AMA cancellation";
        const r = await deliver(k("link"), { ...fam, record: rid, kind: "link", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed(cxMail("link", d, { url }))));
        out.push(rid + " link: " + r); if (live && !r.startsWith("already")) { await write(rid, { "Sign link sent": r }); linkRes = r; }
      }
      // 2. a complaint with the cancellation
      if (logged && /^yes/i.test(s(v["Complaint"])) && !/^saved/i.test(st))
        for (const p of await routeTo("cx_complaint")) await staffTell(k("complaint-" + p), "cancels", rid, "complaint", p, "AMA complaint with a cancellation: " + rid + " " + holder + " (" + loc + "). " + s(v["In their words"]).slice(0, 300) + " - taken by " + staff, "", { title: "Complaint with a cancellation", url: LIST_URL });
      // 3. an early stop waiting for Mark or Sarah
      if (/awaiting approval/i.test(st) && (logged || ms(v["Signed at"]) > from)) {
        const signedNow = !!s(v["Signed at"]);
        const sms = signedNow
          ? "AMA cancellation needs a yes/no: " + rid + " " + holder + " (" + (s(v["Trains at"]) || "-") + ", " + d.students + "). Signed online today. Wants last class " + dShort(wanted) + " but 30 days notice runs to " + dShort(ends) + ". Reason: " + d.reason + (d.offered ? ". Offered: " + d.offered + " - declined" : "") + ". Taken by " + staff + ". Reply YES " + rid + " to let them stop early, NO " + rid + " to hold to 30 days."
          : "AMA cancellation needs a yes/no: " + rid + " " + holder + " (" + loc + ", " + d.students + "). Wants last class " + dShort(wanted) + " but 30 days notice runs to " + dShort(ends) + ". Reason: " + d.reason + (d.offered ? ". Offered: " + d.offered + " - declined" : "") + ". Taken by " + staff + ". Reply YES " + rid + " to let them stop early, NO " + rid + " to hold to 30 days.";
        const body = sms.replace(/ Reply YES .*$/, " Tap to decide in AMA OS.");
        for (const p of await routeTo("cx_ask")) await staffTell(k("ask-" + p), "cancels", rid, "ask", p, body, "", { title: "Early stop to decide: " + holder, url: "/#/approvals?id=" + rid, sms, act: { k: "cx", id: rid }, tag: "ask-" + rid });
      }
      // 4. an early stop decided (Mark, Sarah or Busra; or Busra's own as co-coordinator)
      const by = s(v["Approved by"]), byFirst = by.toLowerCase().split(" ")[0], co = /\(co-coordinator\)/.test(by);
      if (CX_DECIDERS.includes(byFirst) && ms(v["Approved at"]) > from && !/fast-track/i.test(by) && /approved early stop|notice running/i.test(st) && (/approved early stop/i.test(st) || /held to 30 days/.test(by))) {
        const yes = /approved early stop/i.test(st), who = cap(byFirst), lastTxt = dShort(yes && wanted ? wanted : ends), first = d.first;
        if (co && !s(v["Signed at"])) { // Busra approved her own at logging: an FYI (cxSubmitRaw_)
          const t = "FYI " + by.replace(/ \(co-coordinator\)/, "") + " approved an early stop: " + holder + " (" + (s(v["Trains at"]) || "-") + "). Last class " + dShort(wanted) + " instead of " + dShort(addDays(day(v["Notice email received"]) || todayYmd(), NOTICE)) + ". Reason: " + (d.reason || "-") + ". No reply needed.";
          for (const p of await routeTo("cx_others")) await staffTell(k("fyi-" + p), "cancels", rid, "decided", p, t, byFirst, { title: "Early stop approved", url: LIST_URL });
        } else {
          const t = (co ? by : who) + (yes ? " approved the early stop for " : " held to 30 days: ") + rid + " - " + holder + ". Nothing needed from you.";
          for (const p of await routeTo("cx_others")) await staffTell(k("decided-" + p), "cancels", rid, "decided", p, t, byFirst, { title: yes ? "Early stop approved" : "Held to 30 days", url: LIST_URL });
          if (yes && wanted) { const subj = "Updated cancellation dates – AMA reference " + rid, body = earlyStopText(d);
            out.push(rid + " early stop email: " + await deliver(k("earlystop"), { ...fam, record: rid, kind: "earlystop", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed(cxMail("earlystop", d))))); }
          let told = false;
          for (const p of await routeTo("cx_staff", staff)) told = await staffTell(k("decided-staff" + (p === staff.toLowerCase().split(" ")[0] ? "" : "-" + p)), "cancels", rid, "decided", p,
            "AMA: " + who + (yes ? " approved the early stop for " : " said no to stopping early for ") + holder + " (" + rid + "). Last class and last payment: " + lastTxt + ". Please let " + first + " know.", byFirst, { title: (yes ? "Early stop approved: " : "Held to 30 days: ") + holder, url: LIST_URL }) || told;
          if (!co) { const me = rid + (yes ? " approved. Last class and last payment " : " held to 30 days. Last class and last payment ") + lastTxt + ". " + (told ? staff + " has been told to tell " + first + "." : (staff.toLowerCase().split(" ")[0] === byFirst ? "Please let " + first + " know." : staff + " needs to tell " + first + "."));
            out.push(rid + " decided: " + await staffTell(k("decided-me"), "cancels", rid, "decided", byFirst, me, "", { title: yes ? "Early stop approved" : "Held to 30 days", url: LIST_URL })); }
        }
      }
      // 5. signed: the signed copy (info@ copied) and the coordinators
      if (ms(v["Signed at"]) > from) {
        const pe = s(v["Parent email"]), have = /^Signed copy: (sent|failed|off|not sent)/.test(pe);
        if (!have || !live) {
          const pdf = s(v["Agreement PDF"]), hubUrl = (/Signed copy: AMA OS sends (https:\/\/\S+)/.exec(pe) ?? [])[1] ?? "";
          const subj = "Your signed AMA cancellation (" + rid + ")";
          const r = await deliver(k("signed"), { ...fam, record: rid, kind: "signed", channel: "email", to: s(v["Email"]), subject: subj, body: signedText(d, true) }, async () => {
            let att = hubUrl ? [hubUrl] : [];
            if (!att.length && pdf.startsWith("amaos:")) { const { pdfBytes } = await import("./holdflow.ts"); const b = await pdfBytes(pdf.slice(6)); if (b) { const u = await uploadPdf(v["Mobile"], s(v["Email"]), b, "AMA cancellation " + rid + " - " + holder + ".pdf"); if (u) att = [u]; } }
            return await sendEmail(v["Mobile"], v["Email"], subj, signedText(d, att.length > 0), { cc: [INFO_EMAIL], attachments: att, ...await designed(cxMail("signed", d, { attached: att.length > 0 })) });
          });
          out.push(rid + " signed copy: " + r);
          if (live && !r.startsWith("already")) await write(rid, { "Parent email": "Signed copy: " + r });
          const waiting = /awaiting approval/i.test(st);
          const t = "AMA cancellation to action in EFC: " + holder + (d.students ? " (" + d.students + ")" : "") + ", " + d.location + ". Signed today. Last payment " + d.noticeEnds + (waiting ? " unless Mark or Sarah approve the early stop they asked for" : "") + ". " + d.uniform + " Details and signed PDF: " + LIST_LINK;
          for (const p of await routeTo("cx_coord")) await staffTell(k("coord-" + p), "cancels", rid, "signed", p, t.replace(" Details and signed PDF: " + LIST_LINK, " Details and signed PDF are in AMA OS."), "", { title: "Cancellation to action in EFC", url: LIST_URL, sms: t });
        }
      }
    } catch (e) { out.push(rid + " error: " + String((e as Error)?.message ?? e).slice(0, 200)); }
  }
  if (!id) { out.push(...await careTick(all, live)); if (live) await staffQueueFlush(); }
  return out;
}

/** cxCareRun_: early-leaver call, check-in, send-off, last-day staff alert, exit survey (and reading the reply), win-back. */
async function careTick(all: Row[], live: boolean) {
  const out: string[] = [], h = hourNow(), familyHours = h >= 10 && h < 18, staffHours = h >= 8 && h < 20, t = todayYmd();
  let rejoined: Map<string, string> | null = null;
  for (const v of all) {
    const st = s(v["Status"]), holder = s(v["Account holder"]), rid = s(v["Request ID"]);
    if (!rid || /^zz/i.test(holder) || /^saved|withdrawn/i.test(st)) continue;
    const sent = s(v["Care texts"]), has = (k: string) => new RegExp("\\b" + k + "\\b").test(sent), sentToday = (k: string) => sent.includes(k + " " + t);
    const lastD = day(v["Last class"]), kk = kids(v["Students"]), months = s(v["Months a member"]) === "" ? null : Number(v["Months a member"]);
    const x = { id: rid, holder, first: holder.split(" ")[0], k: kk, students: s(v["Students"]), loc: s(v["Trains at"]), reason: s(v["Reason"]), words: s(v["In their words"]),
      mobile: pretty(v["Mobile"]), by: s(v["Taken by"]), months, lastS: lastD ? dShort(lastD) : "", offer: careOffer(s(v["Reason"]), kk.text) };
    const going = /notice running|approved early|awaiting|waiting/i.test(st), signedOrRunning = /notice running|approved early/i.test(st);
    const fam1 = async (kind: string, body: string) => {
      const r = await deliver("cx:" + rid + ":care-" + kind, { flow: "cancels", record: rid, kind: "care-" + kind, channel: "sms", to: holder, body }, () => sendSms(v["Mobile"], body));
      out.push(rid + " " + kind + ": " + r); if (live && /^sent/.test(r)) await careMark(rid, kind + " " + t);
    };
    const staffCare = async (kind: string, route: string, body: string, title: string, school?: { loc: string; ymd: string }) => {
      for (const p of await routeTo(route, "", school)) await staffTell("cx:" + rid + ":care-" + kind + "-" + p, "cancels", rid, "care-" + kind, p, body, "", { title, url: LIST_URL });
      if (live) await careMark(rid, kind + " " + t);
    };
    if ((!has("early") || (!live && sentToday("early"))) && staffHours && months !== null && !isNaN(months) && months < CARE.earlyMonths && going) await staffCare("early", "cx_early", careText("early", x), "Early leaver: please call " + x.first);
    if (!lastD || !s(v["Mobile"])) continue;
    const base = day(s(v["Signed at"]) || s(v["Notice email received"]) || v["Logged at"]);
    const due = (k: string) => !has(k) || (!live && sentToday(k));
    if (due("checkin") && familyHours && signedOrRunning && x.offer && !/^yes/i.test(s(v["Complaint"])) && base && t >= addDays(base, CARE.checkinDays) && t <= addDays(lastD, -3)) await fam1("checkin", careText("checkin", x));
    if (due("sendoff") && familyHours && signedOrRunning && t >= addDays(lastD, -CARE.sendoffDays) && t < lastD) await fam1("sendoff", careText("sendoff", x));
    if (due("staff") && staffHours && signedOrRunning && t === lastD && h >= 9) await staffCare("staff", "cx_lastday", careText("staff", x), "Last class today: " + kk.text, { loc: x.loc, ymd: t });
    if (t <= lastD) continue;
    if (due("survey") && familyHours && t >= addDays(lastD, 1) && t < addDays(lastD, 21)) await fam1("survey", careText("survey", x));
    // the survey reply (1 to 5): saved on the record; a 1 or 2 goes to the people chosen
    const sv = /survey (\d{4}-\d{2}-\d{2})/.exec(sent);
    if (live && sv && !s(v["Exit feedback"]) && t <= addDays(sv[1], CARE.surveyDays)) {
      try {
        const got = (await lastMessages(["+61" + last9(v["Mobile"])]).catch(() => ({}))) as Record<string, { dir: string; t: string; ms: number }>;
        const m = Object.values(got)[0];
        if (m && m.dir === "inbound" && m.ms > Date.parse(sv[1] + "T00:00:00+11:00")) {
          const r5 = /\b([1-5])\b/.exec(m.t), rating = r5 ? Number(r5[1]) : "";
          await write(rid, { "Exit rating": rating, "Exit feedback": m.t });
          out.push(rid + " survey reply: " + (rating || "?"));
          if (rating && rating <= 2) for (const p of await routeTo("cx_lowrating")) await staffTell("cx:" + rid + ":lowrating-" + p, "cancels", rid, "lowrating", p, careText("lowrating", { ...x, rating, feedback: m.t }), "", { title: "Exit survey " + rating + "/5: " + holder, url: LIST_URL });
        }
      } catch (e) { out.push(rid + " survey read: " + String(e).slice(0, 100)); }
    }
    if (/^yes/i.test(s(v["Complaint"])) || /unhappy/i.test(x.reason) || s(v["Rejoined"])) continue;
    if (!rejoined) { rejoined = new Map(); for (const r of (await sql`select data from ama_os.mirror where source = 'Enrolments'`)) { const dd = r.data as Row, m9 = last9(dd["Mobile"]), dt = day(dd["Enrolled date"]); if (m9 && dt && (!rejoined.has(m9) || dt > (rejoined.get(m9) ?? ""))) rejoined.set(m9, dt); } }
    const rj = rejoined.get(last9(v["Mobile"]));
    if (rj && rj > lastD) { if (live) await write(rid, { Rejoined: { $day: rj } }); continue; }
    for (const n of CARE.winback) { const kw = "wb" + n; if (due(kw) && familyHours && t >= addDays(lastD, n) && t < addDays(lastD, n + 14)) await fam1(kw, careText(kw, x)); }
  }
  return out;
}

// ---------- native actions (used when AMA OS owns the cancellation messages) ----------
async function newId(all: Row[]) { const used = new Set(all.map((r) => s(r["Request ID"]))); for (let i = 0; i < 400; i++) { const id = "C" + Math.floor(1000 + Math.random() * 9000); if (!used.has(id)) return id; } return "C" + String(Date.now()).slice(-5); }

/** hub cxDecide_ (from cxApprove_): Mark, Sarah or Busra decide an early stop. */
export async function cxDecide(me: { name: string; first: string }, b: Row) {
  if (!CX_DECIDERS.includes(me.first)) return { ok: false, error: "Only Mark, Sarah or Busra can approve." };
  const id = s(b.id), v = (await rows("cancellations", "Cancellations")).find((r) => s(r["Request ID"]) === id); if (!v) return { ok: false, error: "Not found" };
  const st = s(v["Status"]); if (st !== "awaiting approval") return { ok: false, error: "Already decided (" + st + "). Refresh the list." };
  const yes = !(b.yes === false || b.yes === "no"), wanted = day(v["Wanted last class"]), ends = day(v["Notice ends"]), who = cap(me.first);
  const f: Row = { Status: yes ? "approved early stop" : "notice running", "Last class": { $day: yes && wanted ? wanted : ends }, "Approved by": who + (yes ? "" : " (held to 30 days)"), "Approved at": stamp() };
  if (yes && wanted) f["Notice ends"] = { $day: wanted };
  await writeRecord("Cancellations", "cancellations", id, f, me.name);
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, status, result) values (${"cx:" + id + ":decided-me"}, 'cancels', ${id}, 'decided', 'staff', ${who}, 'skipped', 'decided in AMA OS') on conflict (key) do nothing`;
  const sent = await cxTick(id);
  await askDecided("cx_ask", id, me.first, (yes ? "Early stop approved: " : "Held to 30 days: ") + s(v["Account holder"]), who + (yes ? " approved the early stop." : " kept the 30 days' notice.") + " Nothing to do.").catch(() => null);
  return { ok: true, id, decision: yes ? "approved" : "held", by: who, native: true, sent };
}

/** Resend the sign link (hub cxAction_ resend). */
export async function cxResend(me: { name: string }, id: string) {
  const v = (await rows("cancellations", "Cancellations")).find((r) => s(r["Request ID"]) === id); if (!v) return { ok: false, error: "Not found" };
  const d = cxDetails(v), url = await signUrl("cancels", id), body = signLinkText(d, url), subj = "Please confirm your AMA cancellation";
  const r = await deliver("cx:" + id + ":link-again-" + Date.now(), { flow: "cancels", record: id, kind: "link", channel: "email", to: s(v["Email"]), subject: subj, body }, async () => sendEmail(v["Mobile"], v["Email"], subj, body, await designed(cxMail("link", d, { url }))));
  if (!/^sent|^would/.test(r)) return { ok: false, error: "Not sent: " + r };
  if (/^sent/.test(r)) await writeRecord("Cancellations", "cancellations", id, { "Sign link sent": r }, me.name);
  return { ok: true, native: true };
}

/** hub cxSubmit_ (cxSubmitRaw_ + cxApplyDates_ + cxCloseRequests_): a cancellation logged by staff. */
function cxFields(me: { name: string; first: string }, b: Row, id: string, inPerson: boolean) {
  const t = todayYmd(), holder = (s(b.first) + " " + s(b.last)).trim();
  const lastPay = day(b.lastPay), wanted = day(b.wanted);
  const notes = [s(b.notes).replace(/\s+/g, " "), lastPay ? "Last payment (EFC billing): " + lastPay : ""].filter(Boolean).join(" | ");
  const f: Row = { "Request ID": id, "Logged at": stamp(), "Account holder": holder, Mobile: s(b.mobile) ? "+61" + last9(b.mobile) : "", Email: s(b.email), Students: s(b.students),
    "Student count": s(b.students).split(/,|&|\band\b/i).map((x) => x.trim()).filter(Boolean).length || 1, "Trains at": s(b.location), Reason: s(b.reasonText || b.reason),
    "In their words": s(b.words).replace(/\s+/g, " "), Offered: s(b.offered), Complaint: b.complaint ? "yes" : "", Joined: s(b.joined), "Months a member": s(b.months),
    "Uniform balance": s(b.uniform), "Taken by": me.name, Notes: notes };
  let status: string;
  if (b.saved) status = "saved - " + (s(b.offered) || "stayed");
  else if (s(b.emailIn) !== "yes" && !inPerson) { status = "waiting for signature"; if (wanted) { f["Wanted last class"] = { $day: wanted }; if (b.pushBack) f["Short notice"] = "asked"; } }
  else {
    const recv = inPerson ? t : (day(b.emailDate) || t), ends = addDays(recv, NOTICE), short = !!(wanted && wanted < ends);
    Object.assign(f, { "Notice given": inPerson ? "In person to " + me.name : "Email", "Notice email received": { $day: recv }, "Notice ends": { $day: ends }, "Short notice": short ? "yes" : "no" });
    if (wanted) f["Wanted last class"] = { $day: wanted };
    if (short && b.pushBack) {
      if (SELF_APPROVE.includes(me.first)) { status = "approved early stop"; Object.assign(f, { "Last class": { $day: wanted }, "Notice ends": { $day: wanted }, "Approved by": me.name + " (co-coordinator)", "Approved at": stamp() }); }
      else { status = "awaiting approval"; f["Last class"] = { $day: ends }; }
    } else { status = "notice running"; f["Last class"] = { $day: wanted && wanted > ends ? wanted : ends }; }
    if (lastPay && /notice running|awaiting approval/.test(status)) f["Notice ends"] = { $day: lastPay };
  }
  f.Status = status;
  return { f, status };
}
/** 16 Dec 2026 (Tate): what logging this cancellation would do, before it is saved: the exact email and what the family sees when they sign. */
export function cxPreview(me: { name: string; first: string }, b: Row) {
  const inPerson = s(b.emailIn) === "inperson" && !b.saved, { f, status } = cxFields(me, b, "(new)", inPerson);
  const flat = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, x && typeof x === "object" ? ((x as Row).$day ?? "") : x])), d = cxDetails(flat);
  const rowsOut = [["Account holder", d.holder], ["Students", d.students], ["School", d.location], ["Reason", d.reason], ["What you told us", d.words],
    ["Options discussed", d.offered ? d.offered + " (declined)" : ""], ["Spoke with", d.staff], ["Notice starts", d.noticeFrom], ["Payments continue until", d.noticeEnds],
    ["Last class", d.lastClass], ["Uniform or equipment", d.uniform]].filter((r) => r[1]);
  const saved = /^saved/i.test(status);
  return { ok: true, saved, status, to: s(f["Email"]), rows: rowsOut, staffOnly: [["Notes for the Coordinator", s(f["Notes"])]].filter((r) => r[1]),
    email: saved ? null : { subject: "Please confirm your AMA cancellation", body: signLinkText(d, "[the signing link]") },
    next: saved ? "Recorded as a save. Nothing is sent to the family." : /awaiting/.test(status) ? "The family is emailed this now; the early stop waits for Mark or Sarah." : "The family is emailed this straight away." };
}
export async function cxLogNew(me: { name: string; first: string; role?: string }, b: Row, canInPerson: boolean) {
  const inPerson = s(b.emailIn) === "inperson" && !b.saved;
  if (inPerson && !canInPerson) return { ok: false, error: "Only head instructors can take notice in person. Ask them to email instead." };
  if (!b.saved && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s(b.email))) return { ok: false, error: "Add the parent's email so they can sign the cancellation." };
  const all = await rows("cancellations", "Cancellations"), holder0 = (s(b.first) + " " + s(b.last)).trim();
  if (!b.separate && !b.saved) { const m9 = last9(b.mobile), nm = holder0.toLowerCase(); // 16 Dec 2026 (Mark): the same family logged twice. Stop and show the open one first.
    const open = all.find((r) => { const st = s(r["Status"]); if (/declin|withdrawn|test|^saved|^duplicate|^completed|cancelled in efc|^done/i.test(st) || s(r["EFC actioned at"])) return false;
      return (m9.length === 9 && last9(r["Mobile"]) === m9) || (nm.length > 3 && s(r["Account holder"]).toLowerCase() === nm); });
    if (open) return { ok: false, dup: true, dupId: s(open["Request ID"]), error: "This family already has a cancellation: " + s(open["Request ID"]) + " (" + s(open["Status"]) + "). Open that one instead, or log this as a separate cancellation." }; }
  const id = await newId(all), { f, status } = cxFields(me, b, id, inPerson);
  await writeRecord("Cancellations", "cancellations", id, f, me.name, "add");
  const holder = s(f["Account holder"]);
  // close matching cancellation requests waiting in Requests received (hub cxCloseRequests_)
  try {
    const norm = (x: unknown) => s(x).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
    const names = s(b.students).split(/[,&\n]| and /i).map(norm).filter((x) => x.split(" ").length >= 2), hn = norm(holder), m9 = last9(b.mobile);
    for (const r of await tab("Requests received", "ID")) { if (s(r["Status"]) !== "received" || /hold/i.test(s(r["Type"]))) continue;
      const hay = norm([r["Students"], r["From"], r["Summary"]].join(" ")), rm = last9(r["Mobile"]);
      if (!((m9 && rm && m9 === rm) || names.some((x) => hay.includes(x)) || (hn.split(" ").length >= 2 && hay.includes(hn)))) continue;
      await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Requests received', ${s(r["ID"])}, 'ID', 'set', ${sql.json({ Status: "logged in the hub", "Linked ID": id, "Actioned by": me.name, "Actioned at": stamp(), Notes: (s(r["Notes"]) ? s(r["Notes"]) + " | " : "") + "Closed automatically when " + id + " was logged" } as never)}, ${me.name})`; }
  } catch (_) { /* requests are tidied by the hub too */ }
  const sent = await cxTick(id);
  return { ok: true, id, status, emailed: (sent.find((x) => x.startsWith(id + " link: ")) ?? "").slice((id + " link: ").length), noticeEnds: s(f["Notice ends"] && (f["Notice ends"] as Row).$day) ? yYmd(s((f["Notice ends"] as Row).$day)) : "", native: true };
}

/** The family signs on AMA OS's page (hub cxSignRaw_): signing starts the notice when none was given yet. Returns the fields to save. */
export function cxSignFields(v: Row, name: string) {
  const f: Row = { "Signed at": stamp(), "Signed name": name };
  let askEarly = false, self = false;
  if (!s(v["Notice email received"])) {
    const recv = todayYmd(), ends = addDays(recv, NOTICE), wanted = day(v["Wanted last class"]);
    Object.assign(f, { "Notice given": "Signed online", "Notice email received": { $day: recv }, "Notice ends": { $day: ends }, "Last class": { $day: ends } });
    askEarly = s(v["Short notice"]) === "asked" && !!wanted && wanted < ends;
    f.Status = askEarly ? "awaiting approval" : "notice running";
    if (wanted && wanted > ends) f["Last class"] = { $day: wanted }; // cxApplyDates_
    const lp = /Last payment \(EFC billing\): (\d{4}-\d{2}-\d{2})/.exec(s(v["Notes"])); if (lp) f["Notice ends"] = { $day: lp[1] };
    if (askEarly) { f["Short notice"] = "yes"; if (SELF_APPROVE.includes(s(v["Taken by"]).toLowerCase().split(" ")[0])) { self = true;
      Object.assign(f, { Status: "approved early stop", "Last class": { $day: wanted }, "Notice ends": { $day: wanted }, "Approved by": s(v["Taken by"]) + " (co-coordinator)", "Approved at": stamp() }); } }
  }
  return { f, askEarly, self };
}
export { careText as cxCareText };
