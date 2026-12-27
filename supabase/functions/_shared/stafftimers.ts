// 27 Dec 2026 (Tate: "do the 13 hub timers"): three small hub timers. The Monday pay report (hub payTick_), the 8:30pm Staff updates summary
// (updNudge_), and the reply to texts on Christmas closed days (xmasAutoReplyTick_). Same words, people and times as the hub; each sends
// nothing until its own automation is AMA OS's.
import { sql } from "./amaos.ts";
import { AU } from "./au.ts";
import { addUpdate } from "./clock.ts";
import { payWeek } from "./deputy.ts";
import { ghl, GHL_LOCATION } from "./ghl.ts";
import { contactForAddress, deliver, owns, sendEmailHtml, sendSms, staffTell } from "./send.ts";
import { at, claim, clockOf, dowOf, err, gap, HUB_LINK, load, movedAt, type Row, s, save, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

// ---------------- Pay report: Mondays from 9am, checked again hourly while it is a draft ----------------
const PAY = { to: "accounts@australianmartialarts.com.au", copy: "mark.loughran@australianmartialarts.com.au", sms: "busra", from: 9, until: 19 };
const nice = (d: string) => AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T12:00:00Z")).replace(",", "");
type Rep = { mon: string; sun: string; draft: boolean; fix: number; html: string };
export const paySubject = (r: Pick<Rep, "mon" | "sun" | "draft" | "fix">) => "Payroll " + nice(r.mon) + " to " + nice(r.sun) + (r.draft ? " - DRAFT (" + r.fix + " to fix)" : " - FINAL, ready for MYOB");
export const paySms = (r: Pick<Rep, "mon" | "sun" | "draft" | "fix">) => "Hi Busra, the payroll report for " + nice(r.mon) + " to " + nice(r.sun) + " is in the accounts inbox. " +
  (r.draft ? r.fix + " item" + (r.fix === 1 ? "" : "s") + " need fixing in Deputy before the pay run." : "Nothing needs fixing, it is ready for MYOB.") + " Mark";
export type PayState = { mon: string; st: "" | "draft" | "final"; t: number };
/** The week to look at now, or null. A week whose Monday 9am was before the switch is the hub's (it may already have sent it). */
export function payDue(st: PayState | null, now: number, moved: number): PayState | null {
  const day = ymd(now), h = clockOf(now).h, dow = dowOf(day); if (h < PAY.from || h > PAY.until) return null;
  let cur = st; if (dow === 1 && cur?.mon !== shift(day, -7)) cur = { mon: shift(day, -7), st: "", t: 0 };
  if (!cur?.mon || cur.st === "final") return null;
  const start = shift(cur.mon, 7); if (ymd(moved) > start || (ymd(moved) === start && clockOf(moved).h >= PAY.from)) return null;
  if (cur.st === "draft" && (now - cur.t < 55 * 60000 || gap(cur.mon, day) > 13)) return null; // not after the following Sunday
  if (!cur.st && dow !== 1 && gap(cur.mon, day) > 13) return null;
  return cur;
}
export async function payTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (o.preview) { const r = await payWeek({}, tab) as unknown as Rep; return { ok: true, to: PAY.to, copy: PAY.copy, subject: paySubject(r), text: paySms(r), html: r.html.length }; }
  if (!(await owns("payreport"))) return { off: true };
  const now = Date.now(), due = payDue(await load<PayState>("pay_report"), now, await movedAt("pay_report")); if (!due) return { ok: true, due: false };
  if (!(await claim("pay_report_run", 10))) return { busy: true };
  const r = await payWeek({ mon: due.mon }, tab) as unknown as Rep; await save("pay_report", { ...due, t: now }); if (due.st === "draft" && r.draft) return { ok: true, stillDraft: r.fix };
  const kind = r.draft ? "draft" : "final", subject = paySubject(r), cid = await contactForAddress(PAY.to); if (!cid) throw new Error("No GHL contact has the email " + PAY.to);
  const res = await deliver("pay:" + r.mon + ":" + kind, { flow: "payreport", record: r.mon, kind: "report", channel: "email", to: PAY.to, subject, body: "Pay report " + r.mon }, () => sendEmailHtml(cid, PAY.to, subject, r.html, subject));
  if (!/^sent|^already: sent/.test(res)) return { ok: false, email: res }; // tried again next hour, up to 3 times
  await deliver("pay:" + r.mon + ":" + kind + ":copy", { flow: "payreport", record: r.mon, kind: "copy", channel: "email", to: PAY.copy, subject, body: "Pay report " + r.mon }, async () => { const { gmailSendHtml } = await import("./gmail.ts"); return await gmailSendHtml(PAY.copy, subject, r.html, subject); });
  if (!due.st) { const t = paySms(r); if (await staffTell("pay:" + r.mon + ":busra", "payreport", r.mon, "tell", PAY.sms, t, "", { title: "Pay report", now: true })) await addUpdate(t, "Busra"); }
  await save("pay_report", { mon: r.mon, st: kind, t: now }); return { ok: true, sent: kind };
}

// ---------------- Staff updates: one summary at 8:30pm of what each hasn't seen ----------------
const UPD = { to: ["mark", "hakan", "sarah"], from: 20 * 60 + 30, link: HUB_LINK + "#updates" };
const ORDER = ["Needs cover", "Off the roster", "Check they are there", "Clocked on away", "Late", "Not rostered", "End of day", "Update"];
const LBL: Record<string, [string, string]> = { "Needs cover": ["no-show", "no-shows"], "Off the roster": ["off the roster", "off the roster"], "Check they are there": ["said here but not clocked on", "said here but not clocked on"],
  "Clocked on away": ["clocked on away from school", "clocked on away from school"], "Late": ["late clock-on", "late clock-ons"], "Not rostered": ["clocked on with no shift", "clocked on with no shift"],
  "End of day": ["end-of-day Deputy check", "end-of-day Deputy checks"], "Update": ["other update", "other updates"] };
export function updText(items: { school: string; type: string; person: string }[]) {
  const by: Record<string, Record<string, string[]>> = {}; for (const x of items) ((by[x.school || "Other"] ??= {})[x.type] ??= []).push(x.person.split(" ")[0]);
  const parts = Object.entries(by).map(([sc, T]) => sc + ": " + ORDER.filter((t) => T[t]).map((t) => { const L = T[t], nm = [...new Set(L.filter(Boolean))]; return L.length + " " + LBL[t][L.length === 1 ? 0 : 1] + (nm.length ? " (" + nm.join(", ") + ")" : ""); }).join(", "));
  return "AMA staff updates today (" + items.length + "). " + parts.join(". ") + ". See and tick off: " + UPD.link;
}
/** When each of them last opened Staff updates: the hub's copy, or AMA OS's newer one. */
async function seenAt(k: string) {
  const { hubSetting } = await import("./hubset.ts"), hub = Number(((await hubSetting("UPD_SEEN")) as Row | null)?.[k]) || 0;
  const r = (await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = ${"UPD_SEEN_" + k} and created_at > now() - interval '2 days' order by id desc limit 1`)[0]; return Math.max(hub, Number(r?.fields) || 0);
}
export async function updTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (!o.preview && !(await owns("updsummary"))) return { off: true };
  const c = clockOf(), day = ymd(); if (!o.preview && c.h * 60 + c.m < UPD.from) return { ok: true, due: false };
  if (!o.preview && !(await claim("upd_summary:" + day, 1e5))) return { ok: true, done: true };
  const rows = (await tab("Staff updates", "Id", true)).map((r) => ({ t: at(r["At"]), school: s(r["School"]), type: ORDER.includes(s(r["Type"])) ? s(r["Type"]) : "Update", person: s(r["Person"]), done: s(r["Handled by"]) })).filter((r) => r.t && ymd(r.t) === day && !r.done), out: string[] = [];
  for (const p of UPD.to) { const seen = await seenAt(p), items = rows.filter((x) => x.t > seen); if (!items.length) continue;
    const t = updText(items); out.push(p + ": " + t); if (!o.preview) await staffTell("updsum:" + day + ":" + p, "updsummary", day, "summary", p, t, "", { title: "Staff updates today", now: true, url: "/#updates", tag: "staff-updates" }); }
  return { ok: true, out };
}

// ---------------- Texts that come in on a Christmas closed day get one reply (families) ----------------
export const CLOSED_DAYS = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-28", "2026-12-31", "2027-01-01"];
export const CLOSED_REPLY = "Thanks for your message! Our schools are closed today for the Christmas break. We'll get back to you when we reopen. Merry Christmas from the AMA team.";
/** Conversations whose newest message is a text from today that nobody has answered. */
export const waiting = (L: Row[], today: string) => L.filter((c) => { const v = c.lastMessageDate, t = Number(v) || Date.parse(s(v)) || 0; return s(c.lastMessageDirection) === "inbound" && s(c.lastMessageType) === "TYPE_SMS" && ymd(t) === today && !!s(c.phone) && !!s(c.contactId); });
export async function closedTick(o: { preview?: boolean } = {}): Promise<Row> {
  const today = ymd(); if (!CLOSED_DAYS.includes(today)) return { ok: true, closed: false, days: CLOSED_DAYS.filter((d) => d >= today) };
  if (!o.preview && !(await owns("closedreply"))) return { off: true };
  const L = waiting(((await ghl("/conversations/search", { locationId: GHL_LOCATION, sortBy: "last_message_date", sort: "desc", limit: 50 })).conversations ?? []) as Row[], today); if (o.preview) return { ok: true, would: L.length, text: CLOSED_REPLY };
  let sent = 0;
  for (const c of L) { const key = "closed:" + today + ":" + s(c.contactId); if ((await sql`select 1 from ama_os.flow_sends where key = ${key}`).length) continue;
    // one a day for each person, the hub's included (it may have replied before the switch). If GHL can't say, leave it for the next run
    const m = (await ghl("/conversations/" + s(c.id) + "/messages", { limit: 50 })).messages as Row | Row[], all = (Array.isArray(m) ? m : (m?.messages as Row[])) ?? [];
    if (all.some((x) => x.direction === "outbound" && ymd(Date.parse(s(x.dateAdded)) || 0) === today && s(x.body).startsWith("Thanks for your message! Our schools are closed today"))) continue;
    if (/^sent/.test(await deliver(key, { flow: "closedreply", record: s(c.contactId), kind: "reply", channel: "sms", to: s(c.phone), body: CLOSED_REPLY }, () => sendSms(c.phone, CLOSED_REPLY)))) sent++; }
  return { ok: true, sent };
}
