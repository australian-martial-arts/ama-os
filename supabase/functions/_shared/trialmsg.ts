// 12 Dec 2026 (Mark: "keep going"): the hub's trial texts to families (trialMsgTick_ -> trialMsgOne_), worked out by AMA OS.
// For each trial booking in the next 15 days: the "you're booked" text and email (once, only for a booking made in the last 6 hours, after a
// 10-minute wait so a promotion tag can land first), and the 2-hour reminder text (only when the booking was made more than 24 hours ahead).
// Same words as the hub. SHADOW: nothing is sent. Each message is recorded once in ama_os.flow_sends as "would send" (flow 'trialmsg'),
// to check against the hub's GHL notes ("Trial booked messages", "Trial 2-hour reminder"). Promotion families (Black Friday, Starter
// Packs) are left to the hub. Moving it needs Mark's OK on the switch (trial_family_texts) and the hub's side switched off at the same moment.
import { sql } from "./amaos.ts";
import { cached, ghl, promoCids, trialEventsRecent } from "./ghl.ts";
import { deliver } from "./send.ts";

const TZ = "Australia/Sydney", LOOKBACK_H = 6;
const CF = { student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV" };
const s = (v: unknown) => String(v ?? "");
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(ms));
const day = (ms: number) => fmt(ms, { weekday: "short", day: "numeric", month: "short" }).replace(",", ""); // hub trialMsgDay_ 'EEE d MMM'
const time = (ms: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24; return ((h % 12) || 12) + ":" + p.minute + (h < 12 ? "am" : "pm"); }; // hub trialMsgTime_ 'h:mma' lower case (keeps :00)
const titleKids = (t: string) => { const m = /^(.+?) - .+ trial$/i.exec(s(t).trim()); return m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : []; };

export const bookedSms = (first: string, kids: string, loc: string, t: number) =>
  "Hi " + (first || "there") + ", " + (kids ? kids + " is" : "you're") + " booked for a free trial at AMA " + loc + " on " + day(t) + " at " + time(t) + ". We'll email what to bring. Invite a friend and you'll both get $50 off sign up! Any questions, just reply.";
export const twoHourSms = (first: string, kids: string, loc: string, t: number) =>
  "Hi " + (first || "there") + ", looking forward to meeting " + (kids || "you") + " at " + time(t) + " today. Please arrive 10 minutes early so we can say hello. AMA " + loc;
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

/** Every run (shadow): record what AMA OS would send now. Returns what it noted this run. */
export async function tmTick(now = Date.now()) {
  const evs = (await trialEventsRecent()).filter((x) => { const t = new Date(x.e.startTime).getTime(); return x.e.contactId && t > now - 3 * 3600000 && t < now + 15 * 864e5; });
  const promo = new Set(await promoCids().catch(() => [] as string[])), out: string[] = [];
  for (const { loc, e } of evs) {
    const cid = s(e.contactId), start = new Date(e.startTime).getTime(), added = e.dateAdded ? new Date(e.dateAdded).getTime() : 0;
    if (promo.has(cid)) continue; // promotion first classes: the hub (Black Friday / Starter Pack wording)
    if (added && now - added < 10 * 60000) continue; // wait 10 minutes, as the hub
    const bookedDue = added && now - added < LOOKBACK_H * 3600000 && start > now, left = start - now, twoDue = left > 0 && left <= 2 * 3600000 && added && start - added > 864e5;
    if (!bookedDue && !twoDue) continue;
    const w = await who(cid, s(e.title)); if (!w) continue;
    if (bookedDue) {
      if (w.phone) { const body = bookedSms(w.first, w.kids, loc, start); out.push(e.id + " booked sms: " + await deliver("tm:" + e.id + ":booked-sms", { flow: "trialmsg", record: e.id, kind: "booked", channel: "sms", to: w.first || cid, body }, async () => "not sent - shadow")); }
      if (w.email) out.push(e.id + " booked email: " + await deliver("tm:" + e.id + ":booked-email", { flow: "trialmsg", record: e.id, kind: "booked", channel: "email", to: w.first || cid, subject: emailSubject(w.kids, start), body: "(the hub's booked email: what to bring, " + loc + ")" }, async () => "not sent - shadow"));
    }
    if (twoDue && w.phone) { const body = twoHourSms(w.first, w.kids, loc, start); out.push(e.id + " 2h sms: " + await deliver("tm:" + e.id + ":2h", { flow: "trialmsg", record: e.id, kind: "2h", channel: "sms", to: w.first || cid, body }, async () => "not sent - shadow")); }
  }
  return out;
}

/** For the check: what AMA OS has noted lately. */
export async function tmNoted(limit = 40) { return await sql`select key, kind, channel, to_who, subject, body, status, at from ama_os.flow_sends where flow = 'trialmsg' order by at desc limit ${limit}`; }
