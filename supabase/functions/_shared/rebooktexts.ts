// 22 Dec 2026 (Mark, trial audit; wording OK'd 22 Dec 3:46pm): rebook texts for families who missed or cancelled a free trial.
//  - Day 3 after a trial marked Absent by staff (only when we're sure they didn't come: never for a trial with no report).
//  - Day 14 after it: the last text.
//  - Then monthly: day 30, 60 and 90.
//  - A family who cancelled their trial: the next day.
// From the after-trial follow-up list, so a family who has enrolled, booked another trial, said not interested, or has a call
// booked by staff ("Call again") is never texted. Sent 10am to 7pm, once each (ama_os.flow_sends, flow 'trialrebook'), through GHL
// (which respects do not disturb). Owned by AMA OS (automation trial_rebook_texts); the hub never sent these.
import { m9, passMobiles } from "./friendlink.ts";
import { deliver, owns, sendSms } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const cap = (w: string) => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
function names(child: unknown, parent: unknown) {
  const first = cap(s(parent).split(/\s+/)[0]), kids = s(child).split(/\s*(?:&|,|\band\b)\s*/i).map((k) => cap(k.trim().split(/\s+/)[0])).filter(Boolean);
  const self = !kids.length || (kids.length === 1 && kids[0].toLowerCase() === first.toLowerCase());
  const k = kids.length < 2 ? (kids[0] ?? "") : kids.slice(0, -1).join(", ") + " and " + kids[kids.length - 1];
  return { first: first || "there", kids: k, self };
}
// 1 Jan 2027 (Tate, trial review): these invite a family back, so each one says how to stop them (Spam Act). GHL blocks texts to anyone who replies STOP.
const OPT_OUT = " Reply STOP to opt out.";
export function rebookText(step: "day3" | "day14" | "monthly" | "cancelled", child: unknown, parent: unknown, loc: string) {
  const n = names(child, parent), poss = n.self ? "your" : n.kids + "'s", them = n.self ? "you" : n.kids;
  if (step === "day3") return "Hi " + n.first + ", just checking in after " + poss + " missed trial at AMA " + loc + ". We'd love to see " + them + " on the mats. Would you like another time? Just reply here and we'll book one in." + OPT_OUT;
  if (step === "day14") return "Hi " + n.first + ", we still have a free trial waiting for " + them + " at AMA " + loc + ". If you'd like to give it another go, just reply and we'll find a class that suits. No pressure at all." + OPT_OUT;
  if (step === "monthly") return "Hi " + n.first + ", it's AMA " + loc + ". If " + (n.self ? "you'd" : n.kids + " would") + " still like to try martial arts, " + (n.self ? "your" : "the") + " free trial is still waiting. Reply anytime and we'll book a class that suits." + OPT_OUT;
  return "Hi " + n.first + ", we saw " + poss + " trial at AMA " + loc + " was cancelled. No problem at all. Would you like to book another time? Just reply here and we'll find a class that suits." + OPT_OUT;
}
// 30 Dec 2026 (Tate): the same steps for a family who paid for a class pass (2 classes and a t-shirt) online: never "free trial". Nobody can
// have one until the class pass page is switched on, which needs Mark's OK on these words.
export function passRebookText(step: "day3" | "day14" | "monthly" | "cancelled", child: unknown, parent: unknown, loc: string) {
  const n = names(child, parent), poss = n.self ? "your" : n.kids + "'s", has = n.self ? "you still have" : n.kids + (/ and /.test(n.kids) ? " still have" : " still has");
  if (step === "day3") return "Hi " + n.first + ", just checking in after " + poss + " missed class at AMA " + loc + ". Would you like another time? Just reply here and we'll book one in." + OPT_OUT;
  if (step === "day14") return "Hi " + n.first + ", " + has + " a class to use at AMA " + loc + ". Just reply and we'll find a time that suits." + OPT_OUT;
  if (step === "monthly") return "Hi " + n.first + ", it's AMA " + loc + ". " + has[0].toUpperCase() + has.slice(1) + " a class to use. Reply anytime and we'll book it in." + OPT_OUT;
  return "Hi " + n.first + ", we saw " + poss + " class at AMA " + loc + " was cancelled. No problem at all. Would you like to book another time? Just reply here and we'll find one that suits." + OPT_OUT;
}
function stepFor(kind: string, days: number): { step: "day3" | "day14" | "monthly" | "cancelled"; tag: string } | null {
  if (kind === "cancelled") return days >= 1 && days <= 6 ? { step: "cancelled", tag: "cancelled" } : null;
  if (kind !== "rebook") return null; // only trials staff marked Absent
  if (days >= 3 && days <= 6) return { step: "day3", tag: "day3" };
  if (days >= 14 && days <= 20) return { step: "day14", tag: "day14" };
  for (const m of [30, 60, 90]) if (days >= m && days <= m + 4) return { step: "monthly", tag: "m" + m };
  return null;
}
export async function rebookTick(opt: { preview?: boolean } = {}) {
  const hr = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (!opt.preview && (hr < 10 || hr >= 19)) return [];
  if (!opt.preview && !(await owns("trialrebook"))) return []; // nothing noted until it is switched on, so nothing is held back afterwards
  const W2 = await import("./wave2.ts"), L = await W2.followupList({ name: "AMA OS" }, { dry: true }) as Row, out: string[] = [];
  const paid = await passMobiles();
  for (const x of (L.items ?? []) as Row[]) {
    if (s(x.last) && !/no answer/i.test(s(x.last))) continue; // staff have it in hand (a call booked, or an outcome recorded)
    const st = stepFor(s(x.kind), Number(x.days) || 0); if (!st || !s(x.mobile) || !s(x.loc)) continue;
    if (st.step === "day3" && /Absent text sent/i.test(s(x.notes)) && Number(x.days) <= 4) continue; // marked absent late: the missed-trial text has only just gone
    const body = (paid.has(m9(x.mobile)) ? passRebookText : rebookText)(st.step, x.child, x.parent, s(x.loc));
    if (opt.preview) { out.push(st.tag + " | " + body); continue; }
    const r = await deliver("tr:" + s(x.id) + ":" + st.tag, { flow: "trialrebook", record: s(x.id), kind: st.step, channel: "sms", to: names(x.child, x.parent).first, body }, () => sendSms(x.mobile, body));
    out.push(st.tag + ": " + r.split(" - ")[0]);
  }
  return out;
}
