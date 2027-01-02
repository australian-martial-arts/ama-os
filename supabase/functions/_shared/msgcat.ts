// 22 Dec 2026 (Mark: "a master setting section for every SMS and email, by section, where I can see what's set and switch it on").
// Every automatic text, email and staff alert, AMA OS's and the hub's, in one list: who gets it, when, which system sends it, its
// exact words (AMA OS's are drawn from the code that sends them, with a sample family), and whether it is on.
// Each AMA OS message also has its own switch (setting 'msg:<key>'): deliver() and the direct senders check it, so Mark can stop any one
// message without touching the rest. A message only sends when its own switch AND its automation's gates are on.
// The hub's messages are listed so everything is in one place; they are switched by moving them to AMA OS (Automations).
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export type Msg = { key: string; section: string; name: string; channel: "SMS" | "Email" | "Staff alert"; to: string; when: string; runs: "amaos" | "hub";
  auto?: string; setting?: string; manual?: boolean; sample?: string; subject?: string; step?: number; note?: string };

/** The message key deliver() uses: flow:kind (":email" added when the same kind also goes by text). */
export const msgKey = (flow: string, kind: string, channel = "") => flow + ":" + kind + (channel === "email" && /^trialmsg$/.test(flow) ? ":email" : "");

/** Is this message's own switch on? Off only when Mark switched it off. */
export async function msgOn(key: string): Promise<boolean> {
  const r = await sql`select value from ama_os.settings where key = ${"msg:" + key}`.catch(() => [] as Row[]);
  return s(r[0]?.value) !== "off";
}

async function samples(): Promise<Record<string, string>> {
  const T = await import("./trialmsg.ts").catch((e) => { console.log("msg sample import ./trialmsg.ts " + String(e).slice(0, 120)); return {} as never; }), RB = await import("./rebooktexts.ts").catch((e) => { console.log("msg sample import ./rebooktexts.ts " + String(e).slice(0, 120)); return {} as never; }), TP = await import("./tcplan.ts").catch((e) => { console.log("msg sample import ./tcplan.ts " + String(e).slice(0, 120)); return {} as never; }), CA = await import("./campam.ts").catch((e) => { console.log("msg sample import ./campam.ts " + String(e).slice(0, 120)); return {} as never; }), MS = await import("./milestones.ts").catch((e) => { console.log("msg sample import ./milestones.ts " + String(e).slice(0, 120)); return {} as never; });
  const VC = await import("./voicecbtext.ts").catch((e) => { console.log("msg sample import ./voicecbtext.ts " + String(e).slice(0, 120)); return {} as never; }), MC = await import("./mcflow.ts").catch((e) => { console.log("msg sample import ./mcflow.ts " + String(e).slice(0, 120)); return {} as never; }), RA = await import("./refact.ts").catch((e) => { console.log("msg sample import ./refact.ts " + String(e).slice(0, 120)); return {} as never; }), RR = await import("./refreward.ts").catch((e) => { console.log("msg sample import ./refreward.ts " + String(e).slice(0, 120)); return {} as never; }), HF = await import("./holdflow.ts").catch((e) => { console.log("msg sample import ./holdflow.ts " + String(e).slice(0, 120)); return {} as never; }), CX = await import("./cxflow.ts").catch((e) => { console.log("msg sample import ./cxflow.ts " + String(e).slice(0, 120)); return {} as never; });
  const XM = await import("./xmashours.ts").catch(() => null); const NA = await import("./nmauto.ts").catch((e) => { console.log("msg sample import ./nmauto.ts " + String(e).slice(0, 120)); return {} as never; }), S3 = await import("./s3auto.ts").catch((e) => { console.log("msg sample import ./s3auto.ts " + String(e).slice(0, 120)); return {} as never; }), WBA = await import("./wbauto.ts").catch((e) => { console.log("msg sample import ./wbauto.ts " + String(e).slice(0, 120)); return {} as never; }), LA = await import("./laterauto.ts").catch((e) => { console.log("msg sample import ./laterauto.ts " + String(e).slice(0, 120)); return {} as never; }); const nx = { parentFirst: "Sarah", students: ["Ava Smith"], school: "Marrickville" };
  const t = Date.parse("2027-01-12T05:40:00Z"), rr = (x: string) => x.replace("{first}", "Sarah").replace("{students}", "Ava").replace("{link}", "(her own link)").replace("{class}", "Dragons").replace("{when}", "Tue 12 Jan 4:40pm").replace("{school}", "AMA Marrickville");
  const hv: Row = { "Account holder": "Sarah Smith", Students: "Ava Smith", "Trains at": "Marrickville", "Freeze ends": "2027-02-15", Reason: "holiday" };
  const ex = HF.details({ "Request ID": "H1234", "Account holder": "Sarah Smith", Students: "Ava", "Trains at": "Marrickville", Reason: "medical", "Freeze starts": "2027-01-04", "Freeze ends": "2027-02-15", Status: "approved - agreement sent" });
  const cx = { first: "Sarah", k: { text: "Ava", plural: false }, loc: "Marrickville", lastS: "Fri 29 Jan", offer: "If cost is the worry, we can look at a cheaper option.", holder: "Sarah Smith", id: "C1234", reason: "cost", students: "Ava Smith", words: "money is tight", months: 3, mobile: "0400 000 000", by: "Bianca", rating: 2, feedback: "classes too full" };
  const c = (k: string) => { try { return (CX as unknown as { cxCareText: (k: string, x: unknown) => string }).cxCareText(k, cx); } catch { return ""; } };
  const h = (k: string) => { try { return (HF as unknown as { holdCareText: (k: string, v: Row) => string }).holdCareText(k, hv); } catch { return ""; } };
  const out: Record<string, string> = {}; await import("./staffmailrun.ts").then((M) => { for (const k of M.KINDS) out["staffmail:" + k] = M.sampleText(k); }).catch((e) => console.log("msg sample staffmail " + String(e).slice(0, 120))); await import("./joinflow.ts").then((M) => { for (const k of ["copy", ...M.KINDS] as const) out["joinflow:" + k] = M.flowSample(k); }).catch((e) => console.log("msg sample joinflow " + String(e).slice(0, 120))); const put = async (k: string, f: () => unknown) => { try { const v = await f(); if (typeof v === "string") out[k] = v; } catch (e) { console.log("msg sample " + k + ": " + String(e).slice(0, 120)); } };
  const P: [string, () => unknown][] = [
    ["trialmsg:booked", () => T.bookedSms("Sarah", "Ava", "Marrickville", t)],
    ["trialmsg:pass", () => T.passSms("Sarah", "Ava", "Marrickville", t)],
    ["trialmsg:booked:email", () => "The \"You're booked\" email: the trial day and time, the address, what to bring, parking, what happens in class, bring a friend ($50 off sign up for both)."],
    ["trialmsg:2h", () => T.twoHourSms("Sarah", "Ava", "Marrickville", t)],
    ["trialmsg:5pm", () => T.remindText("Sarah", "Ava", "4:40pm", "Marrickville")],
    ["trialrebook:day3", () => RB.rebookText("day3", "Ava Smith", "Sarah Smith", "Marrickville")],
    ["trialrebook:day14", () => RB.rebookText("day14", "Ava Smith", "Sarah Smith", "Marrickville")],
    ["trialrebook:monthly", () => RB.rebookText("monthly", "Ava Smith", "Sarah Smith", "Marrickville")],
    ["trialrebook:cancelled", () => RB.rebookText("cancelled", "Ava Smith", "Sarah Smith", "Marrickville")],
    ["tccheck:staff", () => "AMA Marrickville: thanks for running today's trials. Please fill in the after-trial check for the 3 trials (attended or absent, plus any notes). Takes 2 minutes: https://ama-os.train-ama.com"],
    ["tcmorning:staff", () => TP.morningText("Concord", 2, "Monday")],
    ["campam:staff", () => CA.campAmText("Tom", 34, 5, 3)],
    ["milestones:family", () => MS.msText({ student: "Ava Smith", parent: "Sarah Smith", school: "Marrickville", n: 100 })],
    ["trialns:absent", async () => (await import("./trialck.ts")).missedText("Sarah Smith", ["Ava Smith"], "Little Dragons", "Marrickville")],
    ["voicecb:callback", () => VC.cbTextBody("Sarah")],
    ["changes:link", () => MC.mcText({ first: "Sarah", link: "(her own link)", students: "Ava", next: "Ninjas", starts: "Mon 1 Feb" })],
    ["referrals:first", () => rr(RR.MSG.first)],
    ["referrals:firstSuggest", () => rr(RR.MSG.firstSuggest)],
    ["referrals:confirm", () => rr(RR.MSG.confirm)],
    ["referrals:remind", () => rr(RR.MSG.remind)],
    ["referrals:vm", () => RA.refMemberMsg("vm", "Sarah", "Leo", "", null)],
    ["referrals:booked", () => RA.refMemberMsg("booked", "Sarah", "Leo", "$50 VISA gift card", new Date(t))],
    ["holds:care-start", () => h("start")],
    ["holds:care-mid", () => h("mid")],
    ["holds:care-back", () => h("back")],
    ["holds:remind", () => HF.remindText(ex, "https://ama-os.train-ama.com/sign/?t=(their own link)")],
    ...["pno:email", "hub:campemail", "hub:offeremail"].map((k) => [k, async () => { const x = await (await import("./eventmail.ts")).eventSample(k); return x ? "Subject: " + x.m.subject + "\n\n" + x.text : undefined; }] as [string, () => unknown]),
    ["holds:signed", () => HF.holdSample("signed")[0].text],
    ["holds:link", () => HF.signLinkText(ex, "https://ama-os.train-ama.com/sign/?t=(their own link)")],
    ...["link", "signed", "earlystop"].map((k) => ["cancels:" + k, () => { const x = CX.cxSample(k); return x ? "Subject: " + x.m.subject + "\n\n" + x.text : undefined; }] as [string, () => unknown]),
    ["cancels:care-checkin", () => c("checkin")],
    ["cancels:care-sendoff", () => c("sendoff")],
    ["cancels:care-survey", () => c("survey")],
    ["cancels:care-wb60", () => c("wb60")],
    ["cancels:care-wb180", () => c("wb180")],
    ["cancels:care-early", () => c("early")],
    ["cancels:care-staff", () => c("staff")],
    ["cancels:lowrating", () => c("lowrating")],
    ["newmember:text7", () => NA.nmText("text7", nx)],
    ["newmember:text30", () => NA.nmText("text30", nx)],
    ["newmember:text90", () => NA.nmText("text90", nx)],
    ["later:later", () => LA.laterText("Sarah Smith", "Ava Smith", "Marrickville", "Mon 11 Jan")],
    ["winback:remind", () => WBA.wbText({ family: "Sarah Smith", students: "Ava Smith, Leo Smith", school: "Marrickville" })],
    ["closesale:thanks", () => S3.s3ThanksText_("Sarah", "Ava", "Marrickville")],
    ["closesale:day14", () => S3.s3Day14Text_("Sarah", "Ava", "Marrickville")],
    ["preshift:remind30", async () => (await import("./clock.ts")).preText("Tom", "4pm", "Marrickville")],
    ...["in", "why", "out"].map((k) => ["clock:" + k, async () => (await import("./clock.ts")).dpaText(k, { first: "Tom", name: "Tom Smith", school: "Marrickville", when: "4pm", end: "7pm", at: "4:12pm", mgrFirst: "Mark" })] as [string, () => unknown]),
    ["clock:cover", async () => (await import("./clock.ts")).dpaText("mgrNoShow", { first: "Tom", name: "Tom Smith", school: "Marrickville", when: "4pm", end: "7pm", mgrFirst: "Mark" })],
    ["latehu:headsup", async () => (await import("./clock.ts")).lateText("Tom", { late30: 3, ts: [1796014800, 1796274000, 1796533200] }, "Hakan")],
    ["reclog:changed", async () => (await import("./reclog.ts")).changedText("Sarah", "Marrickville", "...")],
    ["closesale:day7", () => "Subject: " + S3.s3Day7Subject_("Ava", "Marrickville") + ". The hub's branded email: Ava's place is still here, who recommended which membership, a JOIN NOW button with her own joining link, and our phone number."],
    ["xmas:family", () => XM ? XM.xmasText("Sarah", "Sylvania", "2026-12-28", true) : ""],
  ];
  for (const [k, f] of P) await put(k, f);
  return out;
}

const STAFF_NOTE = "Before switching on: switch off the matching email step in the GHL workflow at the same moment, or staff get both."; // 2 Jan 2027 (Tate)
const JOIN_NOTE = "GoHighLevel sends these until the switch on Connections (Messages after the joining form) is on."; // 2 Jan 2027 (Tate)
const CAT: Msg[] = [
  // Trials (in the order a family meets them)
  { key: "trialmsg:booked", section: "Trials", step: 1, name: "Trial booked: confirmation text", channel: "SMS", to: "Family", when: "Within minutes of a trial being booked", runs: "amaos", auto: "trial_family_texts" },
  { key: "trialmsg:booked:email", section: "Trials", step: 1, name: "Trial booked: \"You're booked\" email", channel: "Email", to: "Family", when: "With the booking text, if we have an email", runs: "amaos", auto: "trial_family_texts" },
  { key: "trialmsg:pass", section: "Trials", step: 1, name: "Class pass booked: confirmation text", channel: "SMS", to: "Family", when: "Within minutes of a class pass (2 classes and a t-shirt) being paid for online", runs: "amaos", auto: "trial_family_texts" },
  { key: "trialmsg:5pm", section: "Trials", step: 2, name: "Day before, 5pm reminder", channel: "SMS", to: "Family", when: "Day before, from 5pm, only if the confirmation call didn't reach them", runs: "amaos", auto: "trial_family_texts" },
  { key: "trialmsg:2h", section: "Trials", step: 3, name: "2 hours before", channel: "SMS", to: "Family", when: "2 hours before, for trials booked more than a day ahead", runs: "amaos", auto: "trial_family_texts" },
  { key: "tccheck:staff", section: "Trials", step: 4, name: "After-trial check reminder", channel: "Staff alert", to: "Admin rostered at the school (else Mady and Sarah)", when: "Evening, 30 minutes after the last trial (fixed times at some schools)", runs: "amaos", auto: "trial_checks" },
  { key: "tcmorning:staff", section: "Trials", step: 5, name: "After-trial check: next-morning nudge", channel: "Staff alert", to: "Same staff plus Mady and Sarah", when: "9:30am, if yesterday's trials still have no check", runs: "amaos", setting: "tc_morning" },
  { key: "hub:absent-sameday", section: "Trials", step: 5, name: "Missed the trial: same evening", channel: "SMS", to: "Family", when: "When staff mark a trial Absent on the day", runs: "amaos", sample: "Hi Sarah, sorry we missed Ava today. No problem at all. Would you like another time? Book here: train.australianmartialarts.com.au/book AMA Marrickville" },
  { key: "trialfu:absent", section: "Trials", step: 5, name: "Missed the trial: Send absent text (button)", channel: "SMS", to: "Family", when: "Only when staff press Send absent text on the trial, after seeing the words", runs: "amaos", sample: "Hi Sarah, we missed Ava at their trial class at AMA Marrickville on Mon 21 Dec. No problem at all. Would you like to book another time? Just reply to this message and we'll find a class that suits." },
  { key: "hub:absent-late", section: "Trials", step: 5, name: "Missed the trial: marked late", channel: "SMS", to: "Family", when: "When staff mark a trial Absent 1 to 3 days late", runs: "amaos", sample: "Hi Sarah, we missed Ava at their trial class at AMA Marrickville on Mon 21 Dec. No problem at all. Would you like to book another time? Just reply to this message and we'll find a class that suits." },
  { key: "trialns:absent", section: "Trials", step: 5, name: "Missed the trial: nobody could call", channel: "SMS", to: "Family", when: "Their trial didn't check in on the tablet and nobody called them within 15 minutes of sign-in closing (Trials can check in on)", runs: "amaos", auto: "trial_noshow_text" },
  { key: "trialrebook:day3", section: "Trials", step: 6, name: "Missed the trial: day 3", channel: "SMS", to: "Family (marked Absent only)", when: "3 days after the trial", runs: "amaos", auto: "trial_rebook_texts" },
  { key: "trialrebook:day14", section: "Trials", step: 7, name: "Missed the trial: day 14 last text", channel: "SMS", to: "Family (marked Absent only)", when: "14 days after the trial", runs: "amaos", auto: "trial_rebook_texts" },
  { key: "trialrebook:monthly", section: "Trials", step: 8, name: "Missed the trial: monthly", channel: "SMS", to: "Family (marked Absent only)", when: "Day 30, 60 and 90", runs: "amaos", auto: "trial_rebook_texts" },
  { key: "trialrebook:cancelled", section: "Trials", step: 6, name: "Cancelled their trial", channel: "SMS", to: "Family", when: "The day after they cancel", runs: "amaos", auto: "trial_rebook_texts" },
  { key: "closesale:thanks", section: "Trials", step: 6, name: "Thank you for coming (attended, no recommendation yet)", channel: "SMS", to: "Family", when: "9am the day after the trial", runs: "amaos", auto: "close_sale_texts" },
  { key: "closesale:day7", section: "Close the sale", step: 1, name: "Day 7 email: your place is still here (with the join link)", channel: "Email", to: "Family", when: "10am, 7 days after the recommendation, if not joined", runs: "amaos", auto: "close_sale_texts" },
  { key: "closesale:day14", section: "Close the sale", step: 2, name: "Day 14 text: keep the place open?", channel: "SMS", to: "Family", when: "10am, 14 days after the recommendation, if not joined", runs: "amaos", auto: "close_sale_texts" },
  { key: "reclog:changed", section: "Close the sale", step: 4, name: "Your recommendation has changed (new joining link)", channel: "SMS", to: "Family", when: "Only when a family already in the joining chase is sent a changed recommendation, and GHL has not texted them", runs: "amaos", auto: "rec_log" },
  { key: "reclog:startlater", section: "Close the sale", step: 5, name: "Family wants to start later", channel: "Staff alert", to: "Bianca and Mady", when: "When staff choose a later start on the recommendation", runs: "amaos", auto: "rec_log" },
  { key: "closesale:resend", section: "Close the sale", step: 3, name: "Resend the joining form (button)", channel: "SMS", to: "Family", when: "Only when staff press Resend on a Close the sale card", runs: "amaos", manual: true, sample: "Hi Sarah, it's Australian Martial Arts. Here's your joining form again - about 2 minutes to complete: https://ama-os.train-ama.com/join/?c=... Once that is done we will text you the payment setup link. Any questions, just reply here." },
  { key: "joinflow:copy", section: "Joining form signed", step: 1, name: "Signed copy, with the payment button", channel: "Email", to: "Family", when: "Straight after the form", runs: "amaos", auto: "join_flow", setting: "join_flow", note: JOIN_NOTE },
  { key: "joinflow:pay", section: "Joining form signed", step: 2, name: "Payment setup link", channel: "SMS", to: "Family", when: "Straight after the form (8am to 8pm)", runs: "amaos", auto: "join_flow", setting: "join_flow", note: JOIN_NOTE },
  { key: "joinflow:nudge1", section: "Joining form signed", step: 3, name: "Payment reminder 1", channel: "SMS", to: "Family", when: "3 hours later, if the payment isn't set up", runs: "amaos", auto: "join_flow", setting: "join_flow", note: JOIN_NOTE },
  { key: "joinflow:nudge2", section: "Joining form signed", step: 4, name: "Payment reminder 2", channel: "SMS", to: "Family", when: "A day after that, if the payment isn't set up", runs: "amaos", auto: "join_flow", setting: "join_flow", note: JOIN_NOTE },
  { key: "joinflow:nudge3", section: "Joining form signed", step: 5, name: "Payment reminder 3: offer to call", channel: "SMS", to: "Family", when: "Two days after that, if the payment isn't set up", runs: "amaos", auto: "join_flow", setting: "join_flow", note: JOIN_NOTE },
  // New members
  { key: "hub:stage4", section: "New members", step: 1, name: "Welcome text and emails", channel: "Email", to: "Family", when: "When they join, then over the first weeks", runs: "hub" },
  { key: "newmember:text7", section: "New members", step: 2, name: "Day 7: first week", channel: "SMS", to: "Family", when: "10am, 7 days after they start (up to 3 days late)", runs: "amaos", auto: "new_member_texts" },
  { key: "newmember:text30", section: "New members", step: 3, name: "Day 30: one month in, with the school's Google review link", channel: "SMS", to: "Family", when: "10am, 30 days after they start", runs: "amaos", auto: "new_member_texts" },
  { key: "newmember:text90", section: "New members", step: 4, name: "Day 90: milestone", channel: "SMS", to: "Family", when: "10am, 90 days after they start", runs: "amaos", auto: "new_member_texts" },
  // Members
  { key: "abs:reply", section: "Absentees", step: 3, name: "Text a family (staff type the words)", channel: "SMS", to: "Family", when: "Only when staff press Text on an absentee card", runs: "amaos", manual: false, sample: "Whatever the staff member types (up to 600 characters)." },
  { key: "abs:login", section: "Absentees", step: 4, name: "Check-in reminder (button)", channel: "SMS", to: "Family", when: "Only when staff press Login reminder (training but not checking in)", runs: "amaos", sample: "Hi Sarah, great to see Ava back at training. Just a reminder for Ava to check in when arriving for each class so their attendance is recorded. If you have any trouble checking in, please let us know. AMA" },
  { key: "hub:absauto", section: "Absentees", step: 1, name: "Absent from class texts", channel: "SMS", to: "Family", when: "10am, after a member misses classes", runs: "hub", auto: "absentee_texts" },
  { key: "winback:remind", section: "Cancellations", step: 10, name: "Win-back reminder: coming back around now?", channel: "SMS", to: "Family on the Win-back list", when: "10am to 6pm, 7 days before their back-by date (paused 21 Dec to 10 Jan)", runs: "amaos", auto: "winback_texts" },
  { key: "milestones:family", section: "Members", step: 1, name: "Class milestones (100, 150, 200...)", channel: "SMS", to: "Family", when: "When a student reaches each 50 classes from 100", runs: "amaos", setting: "milestones" },
  { key: "later:later", section: "Members", step: 2, name: "Later start this week (check the EFC first payment)", channel: "Staff alert", to: "Bianca, Mady and staff rostered at that school that day", when: "Up to 7 days before a family's later start date", runs: "amaos", auto: "later_starts" },
  // Holds
  { key: "holds:link", section: "Holds", step: 1, name: "Hold agreement to sign", channel: "Email", to: "Family", when: "When a hold is approved", runs: "amaos", auto: "hold_care" },
  { key: "holds:remind", section: "Holds", step: 2, name: "Reminder to sign", channel: "Email", to: "Family", when: "3 days after the link, if not signed", runs: "amaos", auto: "hold_care", setting: "hold_remind" },
  { key: "holds:signed", section: "Holds", step: 3, name: "Signed: confirmation", channel: "Email", to: "Family", when: "When they sign", runs: "amaos", auto: "hold_care" },
  { key: "holds:care-start", section: "Holds", step: 4, name: "Hold starts today", channel: "SMS", to: "Family", when: "10am on the first day of the hold", runs: "amaos", auto: "hold_care" },
  { key: "holds:care-mid", section: "Holds", step: 5, name: "Half-way check-in", channel: "SMS", to: "Family", when: "Half-way through a hold of 4 weeks or more", runs: "amaos", auto: "hold_care" },
  { key: "holds:care-back", section: "Holds", step: 6, name: "Coming back soon", channel: "SMS", to: "Family", when: "5 days before the hold ends", runs: "amaos", auto: "hold_care" },
  // Cancellations
  { key: "cancels:link", section: "Cancellations", step: 1, name: "Cancellation form to sign", channel: "Email", to: "Family", when: "When a cancellation is logged", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:signed", section: "Cancellations", step: 2, name: "Signed: confirmation", channel: "Email", to: "Family", when: "When they sign", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-early", section: "Cancellations", step: 2, name: "Early leaver: call them", channel: "Staff alert", to: "Staff on the early-leaver list", when: "When someone under 6 months cancels", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:earlystop", section: "Cancellations", step: 2, name: "Stopping before the notice ends", channel: "Email", to: "Family", when: "When a family asks to stop early", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-checkin", section: "Cancellations", step: 3, name: "Check-in with an offer", channel: "SMS", to: "Family", when: "A week into the notice period", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-sendoff", section: "Cancellations", step: 4, name: "Last class send-off", channel: "SMS", to: "Family", when: "A few days before the last class", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-staff", section: "Cancellations", step: 5, name: "Last class today", channel: "Staff alert", to: "Staff at that school that day", when: "Morning of the last class", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-survey", section: "Cancellations", step: 6, name: "Exit survey", channel: "SMS", to: "Family", when: "The day after the last class", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:lowrating", section: "Cancellations", step: 7, name: "Low survey score", channel: "Staff alert", to: "Staff on the low-rating list", when: "When a family rates 1 or 2 out of 5", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-wb60", section: "Cancellations", step: 8, name: "Win-back: 60 days", channel: "SMS", to: "Family", when: "60 days after the last class", runs: "amaos", auto: "cancel_care" },
  { key: "cancels:care-wb180", section: "Cancellations", step: 9, name: "Win-back: 180 days", channel: "SMS", to: "Family", when: "180 days after the last class", runs: "amaos", auto: "cancel_care" },
  { key: "changes:link", section: "Membership changes", step: 1, name: "Membership change to sign", channel: "SMS", to: "Family", when: "When staff start a membership change", runs: "amaos", auto: "change_texts" },
  // Referrals
  { key: "referrals:first", section: "Referrals", step: 1, name: "Thank you: choose where to get your gift card", channel: "SMS", to: "Member who referred", when: "When the referred family joins", runs: "amaos", auto: "referral_texts" },
  { key: "referrals:firstSuggest", section: "Referrals", step: 1, name: "Thank you: suggested class for the gift card", channel: "SMS", to: "Member who referred", when: "When the referred family joins and we can suggest a class", runs: "amaos", auto: "referral_texts" },
  { key: "referrals:confirm", section: "Referrals", step: 3, name: "Gift card class confirmed", channel: "SMS", to: "Member who referred", when: "When they pick the class", runs: "amaos", auto: "referral_texts" },
  { key: "referrals:remind", section: "Referrals", step: 2, name: "Gift card reminder", channel: "SMS", to: "Member who referred", when: "3 days later, if they haven't picked a class", runs: "amaos", auto: "referral_texts" },
  { key: "referrals:vm", section: "Referrals", step: 2, name: "After a voicemail: which thank-you?", channel: "SMS", to: "Member who referred", when: "When staff log a voicemail on the thank-you call", runs: "amaos", auto: "referral_texts" },
  { key: "referrals:booked", section: "Referrals", step: 3, name: "Your thank-you is booked", channel: "SMS", to: "Member who referred", when: "When the reward and class are set", runs: "amaos", auto: "referral_texts" },
  { key: "hub:refdaily", section: "Referrals", step: 4, name: "New referrals to thank", channel: "Staff alert", to: "Owner and Mark", when: "Daily", runs: "amaos", auto: "referral_daily" },
  // Camp, events, Christmas
  { key: "hub:campco", section: "Holiday camp", step: 1, name: "Payment not finished: reminder", channel: "SMS", to: "Family", when: "An hour after an unpaid checkout", runs: "hub", auto: "camp_texts", sample: "Hi Sarah, you started booking AMA Holiday Camp for Ava but the payment wasn't finished, so nothing is booked yet. Places are only saved once payment is made. To book, please pay $240 here: (their Square link) Any questions, call us on (02) 9569 1943. AMA" },
  { key: "hub:campafterpaid", section: "Holiday camp", step: 2, name: "Booking confirmed", channel: "SMS", to: "Family", when: "When the payment goes through", runs: "hub", auto: "camp_texts" },
  { key: "hub:campremind", section: "Holiday camp", step: 3, name: "Day-before reminder", channel: "SMS", to: "Family", when: "Day before, after 4pm", runs: "hub", auto: "camp_texts" },
  { key: "hub:campemail", section: "Holiday camp", step: 2, name: "Booking confirmed: email", channel: "Email", to: "Family", when: "When the payment goes through", runs: "hub" },
  { key: "campam:staff", section: "Holiday camp", step: 4, name: "Morning staff text", channel: "SMS", to: "Staff approved for that day", when: "7:30am each camp day", runs: "amaos" },
  { key: "camp:resend", section: "Holiday camp", step: 5, name: "Resend payment link (button)", channel: "SMS", to: "Family", when: "Only when Mark, Tate or Hakan press Resend", runs: "amaos", manual: true, sample: "Same words as the payment reminder, with their own link." },
  { key: "hub:pno", section: "Events", step: 1, name: "Parents' Night Out: confirmation and reminder", channel: "SMS", to: "Family", when: "When paid, and the day before", runs: "hub" },
  { key: "pno:email", section: "Events", step: 1, name: "Parents' Night Out: confirmation email", channel: "Email", to: "Family", when: "When paid", runs: "amaos", auto: "pno_email", manual: true },
  { key: "hub:offeremail", section: "Events", step: 1, name: "$195 offer not finished: email", channel: "Email", to: "Family", when: "A day after the reminder text, if they haven't paid, until the offer ends", runs: "hub" },
  { key: "hub:prep", section: "Events", step: 2, name: "Prep sessions: confirmation, 7-day and 2-day reminders", channel: "SMS", to: "Family", when: "When booked, 7 and 2 days before", runs: "hub", auto: "prep_reminders" },
  { key: "hub:evmsg", section: "Events", step: 3, name: "Event messages", channel: "SMS", to: "Family", when: "Hourly checks before events", runs: "hub" },
  { key: "hub:pv", section: "Events", step: 4, name: "Private lessons: monthly ask and reminders", channel: "SMS", to: "Family", when: "1st and 5th of the month, and the day before", runs: "hub" },
  { key: "xmas:family", section: "Christmas", step: 1, name: "We're closed today", channel: "SMS", to: "Families of the closed school", when: "10am on each closed day (not Christmas Day or New Year's Day)", runs: "amaos" },
  { key: "hub:xmasreply", section: "Christmas", step: 2, name: "Auto-reply while closed", channel: "SMS", to: "Anyone who texts in", when: "On closed days", runs: "hub" },
  // Phone (Kate)
  { key: "voicecb:callback", section: "Phone (Kate)", step: 1, name: "We have your message", channel: "SMS", to: "Caller", when: "After Kate takes a message", runs: "amaos", auto: "voice_cb_text" },
  { key: "voicelink:link", section: "Phone (Kate)", step: 2, name: "Booking link for camp or PNO", channel: "SMS", to: "Caller", when: "When Kate offers the link", runs: "amaos", auto: "voice_links" },
  // Staff and management
  { key: "staffreport:sms", section: "Staff", step: 1, name: "Daily team report: short text", channel: "SMS", to: "Mark, Sarah and Busra", when: "7pm daily", runs: "amaos", auto: "staff_reports", sample: "AMA today (Thu 24 Dec): Bianca 31/40 calls, 3/4 wins. Mady 22/30 calls, 2/3 wins. Still on the call list: 18. Full report in your email." },
  { key: "staffreport:email", section: "Staff", step: 1, name: "Daily team report: full email", channel: "Email", to: "Mark, Sarah and Busra", when: "7pm daily", runs: "amaos", auto: "staff_reports", sample: "Targets per person on shift (calls, reached, wins, each win), what is still on the call list, what is still waiting (holds, signed cancellations, Close the sale calls), then every action each staff member logged today." },
  { key: "hub:preshift", section: "Staff", step: 2, name: "Shift starts in 30 minutes", channel: "SMS", to: "Rostered staff", when: "30 minutes before each shift", runs: "hub", auto: "clock_alerts", sample: "Hi Tom, reminder: your 4pm shift at AMA Marrickville starts in 30 minutes. Please clock on in the Deputy app when you arrive." },
  { key: "hub:clock", section: "Staff", step: 3, name: "Clock-on and end-of-shift alerts", channel: "SMS", to: "Staff and manager on duty", when: "When someone hasn't clocked on, and at end of shift", runs: "hub", auto: "clock_alerts" },
  { key: "preshift:remind30", section: "Staff", step: 2, name: "Shift starts in 30 minutes (AMA OS)", channel: "SMS", to: "Rostered staff", when: "30 minutes before each shift, once moved from the hub", runs: "amaos", auto: "shift_reminder" },
  { key: "clock:in", section: "Staff", step: 3, name: "Not clocked on: here, late or not working?", channel: "SMS", to: "Rostered staff", when: "5 minutes after the shift starts", runs: "amaos", auto: "deputy_autopilot" },
  { key: "clock:why", section: "Staff", step: 3, name: "Clocked on late: what happened?", channel: "SMS", to: "Rostered staff", when: "When they clock on more than 5 minutes late", runs: "amaos", auto: "deputy_autopilot" },
  { key: "clock:out", section: "Staff", step: 3, name: "Still clocked on: when did you finish?", channel: "SMS", to: "Rostered staff", when: "20 minutes after the shift ends", runs: "amaos", auto: "deputy_autopilot" },
  { key: "clock:cover", section: "Staff", step: 3, name: "May need cover", channel: "Staff alert", to: "Manager on duty, Mark, Hakan and Sarah", when: "20 minutes in, no clock-on and no reply", runs: "amaos", auto: "deputy_autopilot" },
  { key: "clock:digest", section: "Staff", step: 3, name: "Deputy today: what needs checking", channel: "SMS", to: "Busra", when: "8pm, only if something needs checking", runs: "amaos", auto: "deputy_autopilot" },
  { key: "latehu:headsup", section: "Staff", step: 4, name: "Lateness heads-up (AMA OS)", channel: "SMS", to: "Staff", when: "10am, 3 or more late clock-ons in 30 days, at most once a fortnight", runs: "amaos", auto: "late_huddle" },
  { key: "hub:latehu", section: "Staff", step: 4, name: "Late follow-up", channel: "SMS", to: "Staff", when: "Daily", runs: "hub", auto: "late_huddle" },
  { key: "hub:mgmtweekly", section: "Staff", step: 5, name: "Monday management report", channel: "SMS", to: "Mark and managers", when: "Monday", runs: "hub" },
  { key: "hub:pay", section: "Staff", step: 6, name: "Payroll email and text", channel: "Email", to: "Accounts and Busra", when: "Monday", runs: "hub" },
  { key: "trial_staff_list", section: "Staff", step: 7, name: "Daily trial list", channel: "Staff alert", to: "Rostered staff", when: "Each day", runs: "amaos", auto: "trial_staff_list" },
  { key: "enquiry_alerts", section: "Staff", step: 8, name: "New enquiry alerts", channel: "Staff alert", to: "Front desk", when: "Every 15 minutes, new enquiries", runs: "amaos", auto: "enquiry_alerts" },
  { key: "staffmail:rec", section: "Staff emails", step: 1, name: "New or changed recommendation", channel: "Email", to: "Staff (info@ inbox)", when: "When a recommendation is sent or changed", runs: "amaos", auto: "staff_emails", setting: "staffmail_rec", note: STAFF_NOTE },
  { key: "staffmail:signed", section: "Staff emails", step: 2, name: "Joining form signed", channel: "Email", to: "Staff (info@ inbox)", when: "When a family signs the joining form", runs: "amaos", auto: "staff_emails", setting: "staffmail_signed", note: STAFF_NOTE },
  { key: "staffmail:manual", section: "Staff emails", step: 3, name: "Set up payment by hand, or a later start", channel: "Email", to: "Staff (info@ inbox)", when: "When a signed form needs its payment set up by the office", runs: "amaos", auto: "staff_emails", setting: "staffmail_manual", note: STAFF_NOTE },
  { key: "staffmail:enrolled", section: "Staff emails", step: 4, name: "Enrolled", channel: "Email", to: "Staff (info@ inbox)", when: "When the family moves to Enrolled in GHL", runs: "amaos", auto: "staff_emails", setting: "staffmail_enrolled", note: STAFF_NOTE },
  { key: "staffmail:enquiry", section: "Staff emails", step: 5, name: "New enquiry", channel: "Email", to: "Staff (info@ inbox)", when: "When a new enquiry arrives in GHL", runs: "amaos", auto: "staff_emails", setting: "staffmail_enquiry", note: STAFF_NOTE },
  { key: "staffmail:trial", section: "Staff emails", step: 6, name: "Trial booked", channel: "Email", to: "Staff (info@ inbox)", when: "When a trial is booked", runs: "amaos", auto: "staff_emails", setting: "staffmail_trial", note: STAFF_NOTE },
];

/** The whole list with each message's state, for the Messages screen. */
export async function msgList() {
  const [set, au, sw, smp] = await Promise.all([sql`select key, value, set_by, set_at from ama_os.settings`, sql`select key, owner from ama_os.automations`, sql`select value from ama_os.settings where key = 'sending'`, samples().catch(() => ({} as Record<string, string>))]);
  const S = new Map(set.map((r) => [s(r.key), r])), A = new Map(au.map((r) => [s(r.key), s(r.owner)])), sending = s(sw[0]?.value) === "on";
  const ms = await sql`select data from ama_os.cache where key = 'milestones_cfg'`.catch(() => [] as Row[]), msOn = !!(ms[0]?.data as Row | undefined)?.on;
  const last = await sql`select distinct on (flow, kind) flow, kind, status, at from ama_os.flow_sends order by flow, kind, at desc`.catch(() => [] as Row[]);
  return CAT.map((m) => {
    const own = s(S.get("msg:" + m.key)?.value) !== "off", owner = m.auto ? A.get(m.auto) ?? "hub" : m.runs;
    const setting = m.setting === "milestones" ? msOn : m.setting ? s(S.get(m.setting)?.value) === "on" : true;
    const runsIn = m.runs === "hub" ? "hub" : owner === "amaos" || !m.auto ? "amaos" : "hub";
    // ON means AMA OS really sends it now: its own switch, its gate, and (for a moved automation) AMA OS owning it with sending on. Hub messages show as "in the hub".
    const on = m.runs === "hub" ? null : own && setting && (!m.auto || (owner === "amaos" && sending));
    const lk = last.find((l) => msgKey(s(l.flow), s(l.kind)) === m.key);
    return { ...m, runsIn, on, own, settingOn: setting, sample: m.sample ?? smp[m.key] ?? "", last: lk ? { status: s(lk.status), at: s(lk.at) } : null, by: s(S.get("msg:" + m.key)?.set_by) };
  });
}
/** Switch one message on or off (Mark or Tate). For a message with its own gate (morning nudge, rebook texts, milestones), the gate follows. */
export async function msgSet(key: string, on: boolean, who: string) {
  const m = CAT.find((x) => x.key === key); if (!m) return { ok: false, error: "Unknown message." };
  if (m.runs === "hub") return { ok: false, error: "The hub sends this one. It is switched by moving it to AMA OS." };
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values (${"msg:" + key}, ${on ? "on" : "off"}, ${who}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  if (on && m.setting && m.setting !== "milestones" && m.setting !== "join_flow") await sql`insert into ama_os.settings (key, value, set_by, set_at) values (${m.setting}, 'on', ${who}, now()) on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now()`;
  if (on && m.setting === "milestones") await (await import("./milestones.ts")).msSet(true);
  if (on && m.auto === "trial_rebook_texts") await sql`insert into ama_os.automations (key, name, what, owner, moved_at, moved_by) values ('trial_rebook_texts', 'Missed and cancelled trial rebook texts', 'SMS', 'amaos', now(), ${who}) on conflict (key) do update set owner = 'amaos', moved_at = now(), moved_by = excluded.moved_by`;
  await sql`insert into ama_os.audit (actor, role, action, detail) values (${who}, 'owner', 'message switch', ${sql.json({ key, on } as never)})`.catch(() => {});
  return { ok: true };
}
export const CATALOGUE = CAT;
