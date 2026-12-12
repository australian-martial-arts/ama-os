// 12 Dec 2026 (Mark: "keep going"): Referrals actions done by AMA OS (hub refAction_ / refMemberText_ / refMemberMsg_), used only once AMA OS
// owns the referral texts (automation 'referral_texts' switched to AMA OS, master switch on). Until then the hub does the whole action, texts
// included, so nothing is sent twice or lost. Same rules, same texts (wording approved by Mark 25 Oct), the instructor's notice as a push
// alert (Mark: staff texts become push notifications) with a text only if they have no device set up.
import { canSend, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { stamp } from "./holds.ts";
import { contactByPhone, deliver, e164, sendSms } from "./send.ts";
import { notify } from "./push.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", TAB = "Referral history";
const REWARDS = ["$50 VISA gift card", "Parents Night Out ticket", "$50 off payments", "No reward wanted"];
export const refOwned = () => canSend("referral_texts");

const pretty = (raw: unknown) => { const p = e164(raw); const d = p.replace(/^\+61/, "0"); return d.length === 10 ? d.slice(0, 4) + " " + d.slice(4, 7) + " " + d.slice(7) : s(raw); };
/** hub refWhen_: date (yyyy-mm-dd) + time (HH:MM) in Sydney. */
function when(d: unknown, t: unknown): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s(d)), h = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (!m || !h) return null;
  const guess = new Date(`${m[1]}-${m[2]}-${m[3]}T${h[1].padStart(2, "0")}:${h[2]}:00+11:00`);
  const off = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(guess).find((p) => p.type === "timeZoneName")?.value ?? "GMT+11";
  const hrs = Number((/GMT([+-]\d+)/.exec(off) ?? [0, 11])[1]);
  return new Date(`${m[1]}-${m[2]}-${m[3]}T${h[1].padStart(2, "0")}:${h[2]}:00${hrs >= 0 ? "+" : "-"}${String(Math.abs(hrs)).padStart(2, "0")}:00`);
}
const presentText = (d: Date) => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d);
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? ""; return `${g("weekday")} ${g("day")} ${g("month")}, ${g("hour")}:${g("minute")}${g("dayPeriod").toUpperCase()}`; };
const presentHub = (d: Date) => presentText(d).replace(",", ""); // hub 'EEE d MMM h:mma'
/** hub refMemberMsg_ (wording approved by Mark 25 Oct). */
export function refMemberMsg(kind: string, first: string, studs: string, reward: string, presentOn: Date | null) {
  const hi = "Hi" + (first ? " " + first : "") + ", ";
  if (kind === "vm") return hi + "it's Australian Martial Arts. Thank you so much for referring " + studs + " to us! We have a special thank-you gift for you. Could you please reply and let us know which you'd prefer: a $50 VISA gift card, a free Parents Night Out ticket, or $50 off your next payment? Thank you for helping us build a great community.";
  if (/off payments/i.test(reward)) return hi + "thank you so much for referring " + studs + " to Australian Martial Arts! As a thank-you, we've taken $50 off your next payment, so there's nothing you need to do. Thank you for helping us build a great community.";
  return hi + "thank you so much for referring " + studs + " to Australian Martial Arts! Your thank-you (" + reward + ") will be presented at your class on " + (presentOn ? presentText(presentOn) : "") + ". See you on the mat!";
}

export async function refActionNative(me: { name: string }, b: Row) {
  const act = s(b.act), q = (row: number, fields: Row) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${String(row)}, '_row', 'set', ${sql.json(fields as never)}, ${me.name})`;
  if (act === "add") {
    const by = s(b.by), st = s(b.student); if (!by || !st || !b.loc) return { ok: false, error: "Add who referred, who joined and the school." };
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? { $date: new Date(s(b.date) + "T00:00:00+11:00").toISOString() } : stamp(), id = "HUB-" + Date.now();
    const f: Row = { "Enrolled date": d, Location: s(b.loc), "Student who joined": st, "Member who referred": by, "Contact ID": id, Notes: "Added on AMA OS by " + me.name + (b.note ? ": " + s(b.note) : "") };
    if (b.mobile) f["Referrer mobile"] = pretty(b.mobile);
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${id}, 'Contact ID', 'add', ${sql.json(f as never)}, ${me.name})`;
    return { ok: true };
  }
  const all = await tab(TAB, "_row"), byRow = new Map(all.map((r) => [r._row, r]));
  const rows = ((Array.isArray(b.rows) ? b.rows : [b.row]) as unknown[]).map(Number).filter((r) => r >= 2 && byRow.has(r));
  if (!rows.length) return { ok: false, error: "Not found" };
  if (act === "thanked" && !REWARDS.includes(s(b.reward))) return { ok: false, error: "Choose the reward they picked." };
  if (act === "ready" && !b.instructor) return { ok: false, error: "Choose the instructor who will present it." };
  const presentOn = act === "ready" ? when(b.pdate, b.ptime) : null;
  if (act === "ready" && !presentOn) return { ok: false, error: "Choose the date and time it will be presented." };
  if (b.by) for (const r of rows) if (s(byRow.get(r)!["Member who referred"]) !== s(b.by)) return { ok: false, error: "The referral list changed. Please reload and try again." };
  if (!["thanked", "noanswer", "notmember", "ready", "presented", "handedout", "mobile"].includes(act)) return { ok: false, error: "Unknown action" };
  const now = stamp();
  for (const row of rows) {
    const v = byRow.get(row)!, f: Row = {};
    if (act === "thanked") { Object.assign(f, { Action: "Called", "Action date": now, "Done by": me.name, Status: s(b.reward) === "No reward wanted" ? "Thanked - no reward" : "Thanked" }); if (s(b.reward) !== "No reward wanted") f["Reward chosen"] = s(b.reward); }
    else if (act === "noanswer") Object.assign(f, { Action: "Voicemail", "Action date": now, "Done by": me.name });
    else if (act === "notmember") Object.assign(f, { "Action date": now, Status: "Closed - not a member", "Done by": me.name });
    else if (act === "ready") Object.assign(f, { "Reward ready at": now, "Presenting instructor": s(b.instructor), "Reward booked - date": now, "Present on": { $date: presentOn!.toISOString() } });
    else if (act === "presented") Object.assign(f, { "Presented at": now, Status: "Reward presented" });
    else if (act === "handedout") { Object.assign(f, { "Presented at": now, Status: "Reward already handed out (recorded on hub)" }); if (b.instructor) f["Presenting instructor"] = s(b.instructor); }
    else if (act === "mobile") f["Referrer mobile"] = pretty(b.mobile);
    if (s(b.note)) f.Notes = (s(v["Notes"]) ? s(v["Notes"]) + " | " : "") + s(b.note) + " (" + me.name + ")";
    await q(row, f);
  }
  // The member's text (hub refMemberText_): after a voicemail, and when the reward and presenting time are set. Once per referral.
  const kind = act === "noanswer" ? "vm" : act === "ready" ? "booked" : "";
  const first = byRow.get(rows[0])!, reward = act === "thanked" ? s(b.reward) : s(first["Reward chosen"]);
  if (kind && !(kind === "booked" && /no reward/i.test(reward)) && !s(first["Hub texts"]).includes("member-" + kind)) {
    const mob = e164(act === "mobile" ? b.mobile : first["Referrer mobile"]);
    if (mob) {
      let fn = "";
      try { const id = await contactByPhone(mob); if (id) { const tok = (await import("./keys.ts")).key; const r = await fetch("https://services.leadconnectorhq.com/contacts/" + id, { headers: { Authorization: "Bearer " + await tok("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json" }, signal: AbortSignal.timeout(12000) }); fn = s(((await r.json().catch(() => ({}))) as { contact?: { firstName?: string } }).contact?.firstName); } } catch (_) { /* fall back to the name on the row */ }
      if (!fn) { const w = s(first["Member who referred"]).split(/\s+/)[0]; if (w && !/^(brother|sister|sibling|mum|mom|dad|family|friend|cousin|the)$/i.test(w)) fn = w; }
      const kids = rows.map((r) => s(byRow.get(r)!["Student who joined"]).split(/\s+/)[0]).filter(Boolean);
      const studs = kids.length > 1 ? kids.slice(0, -1).join(", ") + " and " + kids[kids.length - 1] : (kids[0] || "a new family");
      const body = refMemberMsg(kind, fn, studs, reward, presentOn);
      const res = await deliver("ref:" + kind + ":" + rows.join(","), { flow: "referrals", record: String(rows[0]), kind, channel: "sms", to: mob, body }, () => sendSms(mob, body));
      const tag = "member-" + kind + " " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date());
      if (/^sent/.test(res)) for (const r of rows) await q(r, { "Hub texts": (s(byRow.get(r)!["Hub texts"]) ? s(byRow.get(r)!["Hub texts"]) + " | " : "") + tag });
    }
  }
  // The presenting instructor's notice (hub staffTell_), as a push alert.
  if (act === "ready" && b.instructor) {
    const students = rows.map((r) => s(byRow.get(r)!["Student who joined"])).join(", "), loc = s(first["Location"]);
    const msg = "AMA referral reward: " + s(first["Member who referred"]) + " referred " + students + " to AMA " + loc + ". Their thank-you (" + reward + ") " +
      (/off payments/i.test(reward) ? "comes off their next payment (the office applies it in EFC). Their referral card is at " + loc + " reception." : "is in an envelope at " + loc + " reception with a referral card.") +
      " Please present it at their class on " + presentHub(presentOn!) + " during mat chat, and video it if you can. Then tap Presented on AMA OS: https://ama-os.train-ama.com/#/referrals";
    const got = await notify([s(b.instructor).split(" ")[0]], { title: "Referral reward to present", body: msg, url: "/#/referrals", tag: "refready" }).catch(() => ({ sent: [] as string[] }));
    if (!((got as { sent?: string[] }).sent ?? []).length) { const { staffMobile } = await import("./send.ts"); const m = await staffMobile(b.instructor); if (m) await deliver("refready:" + rows.join(","), { flow: "referrals", record: String(rows[0]), kind: "staff", channel: "staff", to: m, body: msg }, () => sendSms(m, msg)); }
  }
  return { ok: true };
}
