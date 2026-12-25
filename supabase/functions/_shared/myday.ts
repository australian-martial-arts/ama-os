// 8 Dec 2026 (Mark: "keep building"): My Day built by AMA OS. The hub's My Day (mydayQueues_ / mydayPlan_ / myday_) ported unchanged.
// The ten lists AMA OS already runs natively (enquiries, after-trial follow-up, close the sale, new members, absentees, referrals,
// requests, holds, cancellations) are built here. The hub sends the rest in one quick call from its saved My Day (no rebuild):
// online bookings to confirm, tomorrow's confirmation calls, trials just finished, win-backs, grading calls and desk counts, plus the
// shift roster, today's activity and promotion desk tasks (hub mydayParts_). Same order, ranking, owners and wording as the hub.
import { AU } from "./au.ts";
import { holdList } from "./holds.ts";
import { absentList, cancelList, chaseList, newMemberList, referralList, requestList } from "./wave1.ts";
import { followupList, replyList } from "./wave2.ts";
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const REFRESHING = new Set<string>(); let BG: Promise<unknown> = Promise.resolve(); // background refreshes of the GHL lists, one at a time
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const e164 = (v: unknown) => { const m = last9(v); return m.length === 9 ? "+61" + m : ""; };

const MYDAY = { sundayCalls: 20, customerFrom: 16 * 60, perHourBefore: 10, perHourAfter: 3, reach: 0.5, winsPerHours: 3, minWins: 2 };
const MYPLAN = {
  roles: { bianca: "sales", mady: "holds", busra: "cancels" } as Record<string, string>,
  school: { Concord: "mady", Auburn: "bianca" } as Record<string, string>,
  owner: { gradeurg: "sales", grade: "sales", recnow: "sales", close: "sales", follow: "sales", hold: "holds", cx: "cancels", winback: "cancels" } as Record<string, string>,
  backup: { cancels: ["cancels", "holds", "sales"], holds: ["holds", "cancels", "sales"], sales: ["sales", "holds", "cancels"] } as Record<string, string[]>,
  rank: {
    sales: { reply: 1, recnow: 1.5, confirm: 2, winback: 6, gradeurg: 2.5, grade: 10.5, call24: 3, absreply: 4, req: 5, close: 10, follow: 11, newmem: 20, absent: 21, hold: 30, cx: 31, ref: 40 },
    cancels: { reply: 1, recnow: 1.5, confirm: 2, winback: 6, gradeurg: 2.5, grade: 10.5, call24: 3, absreply: 4, req: 5, cx: 10, hold: 12, close: 13, follow: 14, newmem: 20, absent: 21, ref: 40 },
    holds: { reply: 1, recnow: 1.5, confirm: 2, winback: 6, gradeurg: 2.5, grade: 10.5, call24: 3, absreply: 4, req: 5, hold: 10, cx: 11, close: 12, follow: 13, newmem: 20, absent: 21, ref: 40 },
    all: { reply: 1, recnow: 1.5, confirm: 2, winback: 6, gradeurg: 2.5, grade: 10.5, call24: 3, absreply: 4, req: 5, close: 10, follow: 11, hold: 12, newmem: 20, absent: 21, cx: 30, ref: 40 },
  } as Record<string, Record<string, number>>,
};
const MYDESK = {
  callFrom: { 1: 540, 2: 540, 3: 540, 4: 540, 5: 540, 6: 540, 7: 570 } as Record<number, number>,
  classes: {
    Marrickville: { 1: [[570, 675], [960, 1230]], 2: [[960, 1230]], 3: [[960, 1230]], 4: [[570, 675], [960, 1230]], 5: [[450, 490], [570, 675], [960, 1230]], 6: [[480, 760]], 7: [[480, 800]] },
    Sydenham: { 1: [[960, 1260]], 2: [[960, 1260]], 3: [[960, 1260]], 4: [[960, 1260]], 5: [[960, 1075]], 6: [[540, 645], [750, 990]], 7: [[810, 1050]] },
    Concord: { 2: [[960, 1120]], 4: [[960, 1120]], 5: [[960, 1120]] },
    Auburn: { 1: [[1030, 1200]], 5: [[1030, 1200]] },
    Sylvania: { 1: [[960, 1080]], 3: [[960, 1080]], 6: [[540, 660]] },
  } as Record<string, Record<number, number[][]>>,
  lastGrading: "2026-12-11",
};

/** Sydney clock: ISO weekday (1 = Monday), minutes after midnight, yyyy-MM-dd. */
function clock(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  const dow = ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 } as Record<string, number>)[p.weekday] ?? 1;
  return { dow, min: (Number(p.hour) % 24) * 60 + Number(p.minute), ymd: `${p.year}-${p.month}-${p.day}` };
}
/** Same text as the hub's Utilities.formatDate(now, tz, 'EEE d MMM, h:mm a'), e.g. "Tue 8 Dec, 11:20 AM". */
function nowText(d: Date) {
  const p = Object.fromEntries(AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute} ${String(p.dayPeriod ?? "").toUpperCase()}`;
}

function parseHours(v: unknown): number[][] {
  return s(v).split(/,|;|&| and /).map((part) => {
    const m = part.trim().toLowerCase().replace(/\s+/g, "").match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm)?(?:-|–|to)(\d{1,2})(?:[:.](\d{2}))?(am|pm)?$/);
    if (!m) return null;
    const t = (h: string, mi: string | undefined, ap: string | undefined) => { let x = Number(h); if (ap === "pm" && x < 12) x += 12; if (ap === "am" && x === 12) x = 0; return x * 60 + Number(mi || 0); };
    let a = t(m[1], m[2], m[3]), b = t(m[4], m[5], m[6]);
    if (!m[3] && m[6] === "pm" && a + 720 < b) a += 720;
    if (!m[3] && !m[6] && b <= a) b += 720;
    return b > a ? [a, b] : null;
  }).filter(Boolean) as number[][];
}
type Shift = { text: string; on: boolean; now: boolean; pre: number; post: number };
function shiftOf(roster: string[][], name: string, d: Date): Shift {
  const first = s(name).toLowerCase().split(" ")[0], c = clock(d), col = 1 + (c.dow - 1);
  const r = roster.slice(1).find((x) => s(x[0]).toLowerCase().split(" ")[0] === first);
  const spans = r ? parseHours(r[col]) : [];
  let pre = 0, post = 0;
  for (const sp of spans) { pre += Math.max(0, Math.min(sp[1], MYDAY.customerFrom) - sp[0]); post += Math.max(0, sp[1] - Math.max(sp[0], MYDAY.customerFrom)); }
  return { text: r ? s(r[col]) : "", on: spans.length > 0, now: spans.some((sp) => c.min >= sp[0] - 15 && c.min < sp[1]), pre: Math.round(pre / 6) / 10, post: Math.round(post / 6) / 10 };
}
function targets(sh: Shift, d: Date) {
  const hrs = sh.pre + sh.post; let calls = Math.round(sh.pre * MYDAY.perHourBefore + sh.post * MYDAY.perHourAfter);
  if (clock(d).dow === 7) calls = Math.min(calls, MYDAY.sundayCalls);
  return { calls, reached: Math.round(calls * MYDAY.reach), wins: hrs ? Math.max(MYDAY.minWins, Math.round(hrs / MYDAY.winsPerHours)) : 0 };
}
function actKind(a: string) {
  if (/not saved/i.test(a)) return "none";
  if (/no answer|left a message/i.test(a)) return "attempt";
  if (/enrolled|joining now|recommendation sent|trial booked|return class booked|second class confirmed|saved - family stayed|came back to class|reward booked/i.test(a)) return "win";
  if (/^call:|absentee call|trial follow-up|trial confirmed|new member call|member thanked|enquiry marked replied|already joined|not going ahead|concern raised|did not come/i.test(a)) return "reached";
  return "admin";
}
function score(rows: string[][]) {
  const o = { calls: 0, reached: 0, wins: 0, admin: 0, winList: [] as string[] };
  for (const r of rows || []) { const k = actKind(s(r[0])); if (k === "none") continue; if (k === "admin") { o.admin++; continue; } o.calls++; if (k !== "attempt") o.reached++; if (k === "win") { o.wins++; o.winList.push(s(r[0]) + (r[1] ? " - " + r[1] : "")); } }
  return o;
}

const ph = (v: unknown) => s(v).replace(/[^\d+]/g, "");
const kids = (a: unknown) => typeof a === "string" ? a.trim() : ((a as unknown[]) || []).map((m) => typeof m === "string" ? m : s((m as Row)?.name)).filter(Boolean).join(" & ");
/** hub mydayCards_ for the lists AMA OS builds (the hub's own groups arrive with their cards). */
function cards(k: string, items: Row[]) {
  return items.slice(0, 80).map((x) => {
    switch (k) {
      case "callback": return { ...(x.source === "Missed call AI" ? { r: 0.5 } : {}), n: s(x.name), s: s(x.school), p: e164(x.mobile), d: (x.source === "Missed call AI" ? "URGENT, we missed their call. " : "") + (({ cancel: "Wants to cancel", hold: "Wants to pause (hold)", trial: "About a trial", billing: "Billing question", class: "About classes" } as Record<string, string>)[s(x.topic)] || "Asked for a call back") + (x.students ? " for " + s(x.students) : "") + (x.details ? ": " + s(x.details).slice(0, x.source === "Missed call AI" ? 600 : 160) : "") + " · " + s(x.when), f: s(x.name) };
      case "trialns": return { r: 0.2, n: s(x.kids) || s(x.parent), s: s(x.school), p: e164(x.mobile), d: "URGENT, missed their " + s(x.when) + " " + s(x.cls) + " trial" + (s(x.day) !== clock(new Date()).ymd ? " (" + s(x.day) + ")" : "") + ". Nobody could call" + (/^sent/.test(s(x.sms)) ? "; they've had the sorry-we-missed text" : "") + ". Call " + (s(x.parent).split(" ")[0] || "the family") + " now to book another class.", f: s(x.parent) || s(x.kids) };
      case "confirm": return { n: s(x.who), s: s(x.loc), d: "Trial " + s(x.day) + " " + s(x.time) + " · " + s(x.cls), f: s(x.who), t: { id: x.id, cid: x.cid, who: x.who, cls: x.cls, loc: x.loc, when: s(x.day) + " " + s(x.time) } };
      case "call24": return { n: s(x.who), s: s(x.loc), d: "Trial " + s(x.when) + " · " + s(x.cls) + (x.tried ? " · " + s(x.tried) : ""), f: s(x.who), t: x };
      case "reply": return { n: s(x.name), p: ph(x.phone), d: "Enquired " + s(x.at) + (x.channel ? " · " + s(x.channel) : "") + " · waiting " + s(x.waited), f: s(x.name), w: parseFloat(s(x.waited)) || 0 };
      case "follow": return { n: s(x.child || x.parent), s: s(x.loc), p: ph(x.mobile), d: ({ noreport: "NO REPORT: did they come? ", cancelled: "Cancelled their trial. ", rebook: "Missed their trial. ", rebooked: "", attended: x.noRec ? "Came, no recommendation sent. " : "Came. " } as Record<string, string>)[s(x.kind)] + (x.step ? s(x.step) + " · " : "") + s(x.num || "Trial") + " " + s(x.trialDate) + " · " + s(x.cls) + (x.last ? " · last time: " + s(x.last) : ""), f: s(x.child || x.parent), a: Number(x.days) || 0, par: s(x.parent) };
      case "close": return { n: s(x.family), s: s(x.school), p: ph(x.mobile), d: "Recommendation sent " + s(x.recDate) + (kids(x.students) ? " for " + kids(x.students) : "") + (Number(x.attempts) ? " · " + x.attempts + " tries so far" : ""), v: Number(x.weekly) || 0, f: s(x.family) };
      case "newmem": return { n: kids(x.students) || s(x.parent), s: s(x.school), p: e164(x.mobile), d: s(x.stageText) + " · started " + s(x.start), f: kids(x.students).split(" & ")[0] || s(x.parent), par: s(x.parent) };
      case "absreply": case "absent": { const mem = (x.members as Row[]) || []; return { n: kids(mem) || s(x.parent), s: s(x.school), p: e164(x.mobile), d: s(x.stageText) + (mem[0] && mem[0].lastAt ? " · last class " + mem[0].lastAt : ""), a: Number(x.days) || 0, f: s(mem[0]?.name) || s(x.parent), par: s(x.parent) }; }
      case "req": return { n: s(x.from), s: s(x.school), p: s(x.mobile), d: (({ cancel: "Cancellation request", hold: "Hold request", billing: "Billing question", enquiry: "New enquiry" } as Record<string, string>)[s(x.type)] || "Request") + (x.students ? " for " + s(x.students) : "") + " · " + s(x.summary), f: s(x.from), href: x.type === "cancel" ? "#cxlist" : x.type === "hold" ? "#holdlist" : (/^https?:/.test(s(x.link)) ? s(x.link) : "#holdlist"), a: x.age || 0 };
      case "ref": return { n: s(x.by || x.student), s: s(x.loc), p: ph(x.mobile), d: "Referred " + s(x.student) + " · " + s(x.date), f: s(x.by || x.student) };
      case "hold": return { n: s(x.holder), s: s(x.loc), p: ph(x.mobile), d: "Hold for " + kids(typeof x.students === "string" ? [x.students] : x.students) + " · " + s(x.start) + " to " + s(x.end) + " · stage: " + s(x.stage), f: s(x.holder) };
      case "cx": return { n: s(x.holder), s: s(x.loc), p: ph(x.mobile), d: "Cancellation signed · " + kids(typeof x.students === "string" ? [x.students] : x.students), f: s(x.holder) };
    }
    return null;
  }).filter((c) => c && c.n) as Row[];
}

export type Parts = { ok?: boolean; error?: string; name?: string; info?: Row; groups?: Row[]; roster?: string[][]; acts?: Record<string, string[][]>; spam?: string[]; gradeCan?: boolean; promo?: Row | null; promobook?: Row | null; builtAt?: number };

/** The queues, in the hub's order. */
/** 16 Dec 2026: open callbacks; closes the ones already returned (an answered outgoing call, or a text a person sent, after the request). */
// 20 Dec 2026: GHL puts the contact's own staff member on a call the AI answered, so only a call picked up on the desk phones (phone voip) counts as answered.
// 20 Dec 2026 (Tate: "if we pick up it shouldn't need this"): a call the AI put through and someone picked up clears its card however short it was (his
// test was 19 seconds, under the 20 above). Through the "Phone call" workflow GHL gives no name and says 'completed' even if nobody picked up (and an
// unanswered caller can now leave a voicemail, so length says nothing): the workflow itself tells us, ?adminon=1&answered=1 on amaos-sync. Unanswered ones are 'no-answer' or 'voicemail'. The card is held back while it rings or they are talking.
export async function callbacksOpen() {
  await sql`update ama_os.callbacks b set status = 'done', done_at = now(), done_how = x.how from (
      select b2.id, case when exists (select 1 from ama_os.calls c join ama_os.sms_threads t on t.id = c.conv_id where right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(b2.mobile, '\\D', '', 'g'), 9)
        and c.dir = 'out' and c.at > b2.at and c.status = 'completed' and coalesce(c.duration, 0) > 0) then 'called back' -- 21 Dec 2026 (Tate): any answered call back clears it (was 20 seconds or more)
      when exists (select 1 from ama_os.calls c join ama_os.sms_threads t on t.id = c.conv_id where right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(b2.mobile, '\\D', '', 'g'), 9)
        and c.dir = 'in' and c.by_name ilike 'phone voip%' and c.at > b2.at + (case when b2.source = 'Missed call AI' then interval '0' else interval '2 minutes' end) and c.status = 'completed' and c.duration >= 20) then 'they called again and were answered'
      when b2.connect_at is not null and exists (select 1 from ama_os.calls c join ama_os.sms_threads t on t.id = c.conv_id where right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(b2.mobile, '\\D', '', 'g'), 9)
        and c.dir = 'in' and c.by_name ilike 'phone voip%' and c.at between b2.connect_at and b2.connect_at + interval '10 minutes' and c.status = 'completed' and c.duration >= 3) then 'put through to staff by the AI'
      when exists (select 1 from ama_os.sms_messages m join ama_os.sms_threads t on t.id = m.conv_id where right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(b2.mobile, '\\D', '', 'g'), 9)
        and m.dir = 'out' and not m.auto and m.at > b2.at) then 'texted' end as how
      from ama_os.callbacks b2 where b2.status = 'open') x where b.id = x.id and x.how is not null`;
  const r = await sql`select id, at, name, mobile, school, topic, students, details, source from ama_os.callbacks where status = 'open' and at > now() - interval '14 days' and (live_until is null or live_until < now())
    and not (connect_at is not null and exists (select 1 from ama_os.calls c join ama_os.sms_threads t on t.id = c.conv_id where right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(callbacks.mobile, '\\D', '', 'g'), 9)
      and c.dir = 'in' and (c.by_name ilike 'phone voip%' or coalesce(c.by_name, '') = '') and c.at > callbacks.connect_at and c.at > now() - interval '1 hour' and c.status ~ 'ringing|in-progress|initiated|queued')) order by (source = 'Missed call AI' or topic = 'urgent') desc nulls last, at`;
  const when = (d: Date) => AU({ timeZone: "Australia/Sydney", weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(",", "");
  return r.map((x) => ({ ...x, when: "asked " + when(new Date(x.at as string)) })) as Row[];
}
export async function mydayQueues(parts: Parts, mk: (x: string) => void = () => {}) {
  const S = { name: "My day", first: "my" }, noHub = async () => ({ ok: false }) as Row;
  const timing: Record<string, number> = {};
  // The three lists that wait on GHL (enquiries, after-trial follow-up, close the sale) are read from their saved copy, which is
  // refreshed in the background one at a time (never side by side) when it is over 3 minutes old. Only the very first My Day waits.
  const save = (n: string, r: Row | null) => r && r.ok !== false ? sql`insert into ama_os.cache (key, data, at) values (${"myday_" + n}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.then(() => r).catch(() => r) : Promise.resolve(r);
  const limit = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);
  const heavy = async (n: string, f: () => Promise<Row>): Promise<Row | null> => {
    const t = Date.now(); mk(n + ">");
    try {
      const old = await sql`select data, at from ama_os.cache where key = ${"myday_" + n}`, age = old.length ? Date.now() - new Date(old[0].at as string).getTime() : Infinity;
      if (age < 390000) return old[0].data as Row; // 15 Dec 2026: the background warm-up refreshes these every 4 minutes, so a copy up to 6.5 minutes old is fresh
      if (age < 3600000) {
        timing[n + "_saved"] = 1;
        if (!REFRESHING.has(n)) { REFRESHING.add(n); BG = BG.then(() => limit(f().then((r) => save(n, r)), 60000)).catch(() => null).finally(() => REFRESHING.delete(n)); const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(BG); }
        return old[0].data as Row;
      }
      return await limit(f().then((r) => save(n, r)).catch(() => null), 25000);
    } catch (_) { return null; } finally { timing[n] = Date.now() - t; mk(n + "<"); }
  };
  // 11 Dec 2026 (Tate): My Day hit the CPU limit when several staff opened it together (each load rebuilt every list). The lists are the
  // same for everyone, so they are shared: a copy under 90 seconds old is used as is; up to 15 minutes old it is used and refreshed in the background.
  const safe = async (n: string, f: () => Promise<Row>): Promise<Row | null> => { const t = Date.now(); mk(n + ">");
    try {
      const old = await sql`select data, at from ama_os.cache where key = ${"myday_" + n}`.catch(() => [] as Row[]), age = old.length ? Date.now() - new Date(old[0].at as string).getTime() : Infinity;
      if (age < 390000) return old[0].data as Row; // 15 Dec 2026: kept fresh by the background warm-up (every 4 minutes)
      if (age < 900000) {
        timing[n + "_saved"] = 1;
        if (!REFRESHING.has(n)) { REFRESHING.add(n); BG = BG.then(() => limit(f().then((r) => save(n, r)), 30000)).catch(() => null).finally(() => REFRESHING.delete(n)); const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(BG); }
        return old[0].data as Row;
      }
      return await limit(f().then((r) => save(n, r)).catch(() => null), 12000);
    } finally { timing[n] = Date.now() - t; mk(n + "<"); } };
  const rep = await heavy("reply", () => replyList()), fu = await heavy("follow", () => followupList(S, { dry: true })), ch = await heavy("close", () => chaseList(S, noHub));
  const nm = await safe("newmem", () => newMemberList(S)), ab = await safe("absent", () => absentList(S, { dry: true })), rf = await safe("ref", () => referralList());
  const rq = await safe("req", () => requestList({})), hl = await safe("hold", () => holdList()), cx = await safe("cx", () => cancelList());
  const hubG = new Map(((parts.groups ?? []) as Row[]).map((g) => [s(g.k), g]));
  const q: Row[] = [];
  const add = (k: string, title: string, href: string, items: Row[], why: string, f: (x: Row) => unknown) => {
    if (!items.length) return;
    q.push({ k, title, href, n: items.length, why, cards: cards(k, items), names: items.slice(0, 8).map((x) => { try { return s(f(x)); } catch (_) { return ""; } }).filter(Boolean) });
  };
  const items = (r: Row | null, key = "items") => ((r?.[key] ?? []) as Row[]);
  const hub = (k: string) => { const g = hubG.get(k); if (g) q.push(g); };
  { // 23 Dec 2026 (Tate): trials that didn't check in on the tablet and nobody could call (trialck.ts): first on Mady's and Bianca's My Day
    const ns = await (await import("./trialck.ts")).trialNsOpen().catch(() => [] as Row[]);
    add("trialns", "Missed their trial today: call now", "#check", ns, "Their trial didn't check in and nobody could call them. Call now to book another class, then fill in the after-trial check.", (x) => s(x.kids) + " (" + s(x.school) + ")");
  }
  add("reply", "New enquiries waiting for a reply", "#followup", items(rep), "Reply within 15 minutes. The longer they wait, the less likely they book.", (x) => x.name);
  { // 16 Dec 2026 (Tate): callbacks the AI receptionist promised. Each one clears itself once someone calls the family back (an answered
    // call in GHL) or texts them (a text sent by a person, from GHL or AMA OS) after the request.
    const cb = await callbacksOpen().catch(() => [] as Row[]);
    add("callback", "Calls to return (from the AI receptionist)", "#texts", cb, "The receptionist told them a team member would call back. Call them from GHL; it comes off this list once you've spoken (or texted them).", (x) => s(x.name) + " " + s(x.mobile) + " (" + (({ cancel: "wants to cancel", hold: "wants a hold", trial: "trial", billing: "billing", class: "classes", event: "camp or Parents' Night Out", urgent: "URGENT" } as Record<string, string>)[s(x.topic)] || "call back") + (x.details ? ": " + s(x.details).slice(0, 80) : "") + ")");
  }
  // 22 Dec 2026 (Tate, video of Bianca's My Day): "Check trial recommendations" opened the Trials follow-up list (old trials). It opens the After-trial check.
  { const g = hubG.get("recnow"); if (g) { g.href = "#check"; q.push(g); } } hub("winback");
  { const cl = await safe("confirm", () => confirmLists()); // 8 Dec 2026: online bookings to confirm + tomorrow's 24-hour calls, built by AMA OS
    if (cl && cl.ok) {
      const cf = items(cl, "confirm"), c24 = items(cl, "call24");
      add("confirm", "Online bookings to confirm (next 2 days)", "#", cf, "Tap a name to confirm the trial and do the fact finding.", (x) => s(x.who) + " (" + s(x.day) + " " + s(x.time) + ", " + s(x.loc) + ")");
      if (q.length && q[q.length - 1].k === "confirm") q[q.length - 1].trials = cf.slice(0, 40).map((x) => ({ id: x.id, cid: x.cid, who: x.who, cls: x.cls, loc: x.loc, when: s(x.day) + " " + s(x.time) }));
      add("call24", "Trials tomorrow: confirm by phone", "#", c24, "Call each family the day before. Confirm the time and invite a friend ($50 off sign up for both).", (x) => x.who);
      if (q.length && q[q.length - 1].k === "call24") q[q.length - 1].trials = c24.slice(0, 40);
    } else { hub("confirm"); hub("call24"); } }
  // 22 Dec 2026 (Mark, trial audit): nothing drops off at 21 days any more (15 families did, with no outcome). Up to 60 days; absent and
  // each card says the step it is on (day 1 call, day 3 text, day 7 call, day 14 text); trials with no report show until reported.
  add("follow", "After-trial follow-up calls", "#followup", items(fu).filter((x) => (Number(x.days) || 0) <= 60), (() => { const L = items(fu).filter((x) => (Number(x.days) || 0) <= 60), n = (f: (x: Row) => boolean) => L.filter(f).length; // 22 Dec 2026 (Mark): the leaks, counted on the card
    return "Every family who trialled gets a call. Goal: enrolled, or rebooked. Right now: " + n((x) => x.kind === "noreport") + " with no report, " + n((x) => x.kind === "rebook") + " missed and not rebooked, " + n((x) => x.kind === "cancelled") + " cancelled, " + n((x) => !!x.noRec) + " came with no recommendation sent."; })(), (x) => x.child || x.parent);
  add("close", "Close the sale calls", "#close", items(ch).filter((x) => x.group === "due" || !!x.replied).sort((a, b) => Number(!!b.replied) - Number(!!a.replied)), "Recommendation sent, not joined yet. Anyone who texted back is at the top: read their reply on the card and call them. Goal: payment set up today.", (x) => (x.replied ? "Replied: " : "") + x.family); // 26 Dec 2026 (Mark): a family who replies (YES to the day 14 text) shows even if their next call isn't due
  add("newmem", "New member calls", "#newmem", items(nm).filter((x) => x.group === "office" || x.group === "concern"), "First 90 days. A family that settles in stays for years.", (x) => ((x.students as string[]) || []).join(" & "));
  const af = items(ab), names = (x: Row) => ((x.members as Row[]) || []).map((m) => m.name).join(" & ");
  add("absreply", "Absentee replies to action", "#absent/replied", af.filter((x) => !!x.replyOpen), "They texted back. Read the reply on the card and pick an outcome. Most need no call.", names);
  add("absent", "Absentee calls", "#absent", af.filter((x) => { const dd = Number(x.days) || 0; return !x.replyOpen && (x.group === "office" || x.group === "check") && dd >= 7 && dd <= 21; }), "Goal of every call: a booked return class.", names);
  q.push({ k: "__absnew", n: af.filter((x) => !x.replyOpen && (x.group === "office" || x.group === "check") && (Number(x.days) || 0) > 21).length });
  { const ki = q.map((x) => x.k), k = ki.indexOf("absreply"); if (k > -1) { const it = q.splice(k, 1)[0], pos = Math.max(ki.indexOf("reply"), ki.indexOf("confirm")) + 1; q.splice(pos, 0, it); } }
  add("ref", "Referral thank-you calls", "#referrals", items(rf).filter((x) => x.stage === "call"), "Thank the member who referred a family, and book their reward.", (x) => x.by || x.student);
  add("req", "Hold and cancel requests to log", "#holdlist", items(rq, "open").filter((x) => /^(hold|cancel)/i.test(s(x.type))), "A family asked to hold or cancel. Log it today so nothing is missed.", (x) => x.from);
  add("hold", "Holds to action", "#holdlist", items(hl).filter((x) => x.stage !== "waiting" && x.stage !== "sign" && x.stage !== "onhold"), "Put on, restart or chase in EFC.", (x) => x.holder);
  add("cx", "Cancellations to action in EFC", "#cxlist", items(cx).filter((x) => !/test/i.test(s(x.status)) && x.signedAt && !x.efcDone), "Signed: finish them in EFC.", (x) => x.holder);
  hub("gradeurg"); hub("grade"); hub("__desk");
  return { q, timing, failed: ([["enquiries", rep], ["follow-up", fu], ["close the sale", ch], ["new members", nm], ["absentees", ab], ["referrals", rf], ["requests", rq], ["holds", hl], ["cancellations", cx]] as [string, Row | null][]).filter(([, r]) => !r || r.ok === false).map(([n]) => n) };
}

function hash(t: string) { let h = 0; for (const c of String(t || "")) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; }
function owner(k: string, c: Row, on: Record<string, number>) {
  const o = k === "req" ? (c.href === "#cxlist" ? "cancels" : c.href === "#holdlist" ? "holds" : "sales") : MYPLAN.owner[k];
  if (!o) return "";
  for (const r of MYPLAN.backup[o] || [o]) if (on[r]) return r;
  return "";
}
function callInfo(now: Date) {
  const c = clock(now), from = MYDESK.callFrom[c.dow] || 540;
  const on = Object.keys(MYDESK.classes).filter((sc) => ((MYDESK.classes[sc] || {})[c.dow] || []).some((w) => c.min >= w[0] && c.min < w[1]));
  return { can: c.min >= from, from: (from % 60 ? Math.floor(from / 60) + ":" + ("0" + from % 60).slice(-2) : String(from / 60)) + "am", inClass: on.length > 0, schools: on };
}
const join = (a: string[]) => a.length < 2 ? (a[0] || "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
function desk(role: string, q: Row[], now: Date, call: ReturnType<typeof callInfo>, parts: Parts) {
  const D = ((q.find((g) => g.k === "__desk") ?? {}) as Row).desk as { reports: Row[]; efcFix: number; holdsWeek: number } | undefined ?? { reports: [], efcFix: 0, holdsWeek: 0 };
  const cnt = (k: string) => Number((q.find((x) => x.k === k) ?? {}).n ?? 0);
  const T: Record<string, Row> = {};
  if (call.inClass) {
    const at = join(call.schools);
    T.attend = { t: "EFC attendance: check students are being logged in live", d: "Classes are on now at " + at + ". Make sure every student in class is checked in on EFC as they arrive.", href: "" };
    T.social = { t: "Social media stories for Laurie", d: "Classes are on now at " + at + ". Check the social media opt-out list first (Business menu), then film a few short stories of class (good stances, smiling students) and send them to Laurie.", href: "" };
  }
  if (D.reports?.length) T.reports = { t: "Trial reports not in yet", n: D.reports.length, d: D.reports.map((r) => r.loc + " " + r.day).join(", ") + ". Chase the instructor so these families can be followed up.", href: "#check/" + encodeURIComponent(s(D.reports[0].loc)) + "/" + s(D.reports[0].date) };
  if (parts.gradeCan && clock(now).ymd <= MYDESK.lastGrading) T.grading = { t: "Gradings: review your schools' lists", d: "Decisions and technique notes for each student, then send the texts once a list is reviewed.", href: "#grading" };
  if (D.efcFix) T.efc = { t: "To fix in EFC", n: D.efcFix, d: "Wrong belts, cancelled members still active, missing parent names or mobiles. Each fix stops the wrong family getting a message.", href: "#grading" };
  if (D.holdsWeek) T.holds = { t: "Holds paperwork: starting or ending this week", n: D.holdsWeek, d: "Check each one is set up correctly in EFC so billing pauses and restarts on the right date.", href: "#holdlist" };
  if (cnt("close")) T.close = { t: "Close-the-sale prep", n: cnt("close"), d: "Check each family's recommendation and fee in EFC so the calls are quick once calling starts.", href: "#close" };
  if (cnt("__absnew")) T.absent = { t: "Absentee last-try texts: missing over 3 weeks", n: cnt("__absnew"), d: "Text instead of calling: send the last-try text from the Absentee page, and close them if there is no reply. Families missing 7 to 21 days are in your call plan.", href: "#absent" };
  T.desk = { t: "Front desk tidy", d: "Desk, reception and uniform display tidy and ready for families.", href: "" };
  T.uniforms = { t: "Uniform orders", d: "Check stock and any outstanding uniform orders.", href: "" };
  if (parts.promo) T.promo = parts.promo;
  if (parts.promobook) T.promobook = parts.promobook;
  const order = role === "holds" ? ["promo", "promobook", "attend", "social", "holds", "efc", "reports", "grading", "close", "absent", "desk", "uniforms"]
    : ["promo", "promobook", "attend", "social", "reports", "grading", "efc", "close", "absent", "holds", "desk", "uniforms"];
  return order.filter((k) => T[k]).map((k) => ({ ...T[k], k }));
}
const OFFICE_ONLY = (me: string, roster: string[][], now: Date) => ["mady", "bianca"].includes(me) || !["mady", "bianca"].some((p) => shiftOf(roster, p, now).now);
function plan(who: string, sh: Shift, q: Row[], now: Date, parts: Parts, info: Row) {
  const roster = parts.roster ?? [], me = s(who).toLowerCase().split(" ")[0], role = MYPLAN.roles[me] || "all", R = MYPLAN.rank[role];
  let partner = ""; const onRoles: Record<string, number> = { [role]: 1 };
  if (role !== "all") for (const p of Object.keys(MYPLAN.roles)) if (p !== me && shiftOf(roster, p, now).now) { if (!partner) partner = p; onRoles[MYPLAN.roles[p]] = 1; }
  const seen: Record<string, Row> = {}, out: Row[] = [];
  for (const g of q) for (const c of (g.cards as Row[]) || []) {
    const key = g.k + "|" + (c.p || c.n);
    if (g.k === "trialns" && !OFFICE_ONLY(me, roster, now)) continue; // 23 Dec 2026: Mady's and Bianca's (anyone's when neither is on)
    if (seen[key]) { seen[key].more = (Number(seen[key].more) || 0) + 1; continue; }
    if (partner) {
      const own = owner(s(g.k), c, onRoles);
      if (own && own !== role) continue;
      if (!own && (g.k === "newmem" || g.k === "absent" || g.k === "ref")) { const sk = MYPLAN.school[s(c.s)]; if (sk ? sk !== me : (hash(s(c.p || c.n)) % 2) !== (me < partner ? 0 : 1)) continue; }
    }
    const x = { k: g.k, href: g.href, r: R[s(g.k)] || 50, key, ...c }; seen[key] = x; out.push(x);
  }
  out.sort((a, b) => (Number(a.r) - Number(b.r)) || ((Number(b.v) || 0) - (Number(a.v) || 0)) || (a.k === "reply" ? (Number(b.w) || 0) - (Number(a.w) || 0) : (Number(a.a) || 0) - (Number(b.a) || 0)));
  const call = callInfo(now), cap = sh.on ? Math.max(10, targets(sh, now).calls) : out.length;
  return { role, partner: partner ? partner.charAt(0).toUpperCase() + partner.slice(1) : "", cap, call, desk: desk(role, q, now, call, parts), total: out.length, cards: out.slice(0, 150), info };
}

/** The whole My Day answer, in the same shape as the hub's myday_ (card scripts come from the hub's MYPLAN.info). */
export async function myday(name: string, parts: Parts, mk: (x: string) => void = () => {}) {
  const who = s(parts.name) || name, info = parts.info ?? {}, now = new Date(), roster = parts.roster ?? [], acts = parts.acts ?? {};
  const sh = shiftOf(roster, who, now), { q, failed, timing } = await mydayQueues(parts, mk);
  const p = plan(who, sh, q, now, parts, info);
  const spam = parts.spam ?? []; if (spam.length) p.cards = p.cards.filter((c) => !spam.includes(s(c.key)));
  const byFirst = (nm: string) => Object.keys(acts).filter((k) => k.toLowerCase().split(" ")[0] === nm.toLowerCase().split(" ")[0]).flatMap((k) => acts[k]);
  const team = roster.slice(1).map((r) => s(r[0])).filter((nm) => nm && !/^working hours/i.test(nm)).map((nm) => ({ nm, sh: shiftOf(roster, nm, now) })).filter((x) => x.sh.on && x.sh.now)
    .map((x) => ({ name: x.nm, shift: x.sh, targets: targets(x.sh, now), done: score(byFirst(x.nm)) }));
  return { ok: true, plan: p, name: s(who).split(" ")[0], now: nowText(now), shift: sh, targets: targets(sh, now), done: score(acts[who] || []), team,
    queues: q.filter((g) => g.k !== "__desk").map((g) => { const o = { ...g }; delete o.cards; return o; }),
    rules: { perHourBefore: MYDAY.perHourBefore, perHourAfter: MYDAY.perHourAfter, reach: MYDAY.reach }, native: true, hubAt: parts.builtAt ?? 0, failed, timing };
}

/* 8 Dec 2026 (Mark): "Online bookings to confirm" and "Trials tomorrow: confirm by phone", built by AMA OS (hub mydayQueues_ /
   call24List_). Trials from AMA OS's own GHL copy (trials_live); the hub's bookings tab and its "24h confirm calls" log (plus calls
   recorded in AMA OS not yet copied across). Returns ok:false until the call log has reached AMA OS, so the hub's lists are used. */
export async function confirmLists(): Promise<Row> {
  const [tl, tb, cl, pend] = await Promise.all([sql`select data, at from ama_os.cache where key = 'trials_live'`, sql`select data from ama_os.mirror where source = 'Hub trial bookings'`,
    sql`select data from ama_os.mirror where source = '24h confirm calls'`, sql`select fields from ama_os.hub_outbox where tab = '24h confirm calls' and op = 'add' and done_at is null order by id`]);
  if (!tl.length || !cl.length || Date.now() - new Date(tl[0].at as string).getTime() > 15 * 60000) return { ok: false };
  const trials = ((tl[0].data as Row).trials as Row[]) || [], now = Date.now();
  const ids: Record<string, 1> = {}, recent: Record<string, 1> = {}, since = now - 30 * 3600000;
  tb.forEach((r) => { const d = r.data as Row, id = s(d["Event ID"]); if (!id) return; ids[id] = 1; const t = new Date(s(d["Booked at"])).getTime() || 0;
    if (t >= since && !/left a message|no answer|fact finding only/i.test(s(d["Booked by"]))) recent[id] = 1; });
  const out: Record<string, { o: string; at: string; by: string }> = {};
  cl.map((r) => r.data as Row).concat(pend.map((r) => r.fields as Row)).forEach((d) => { if (d["Event ID"]) out[s(d["Event ID"])] = { o: s(d["Outcome"]), at: s((d["When"] as Row)?.$date ?? d["When"]), by: s(d["Staff"]) }; });
  const confirm = trials.filter((x) => Number(x.t) > now && Number(x.t) < now + 2 * 864e5 && !ids[s(x.id)]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(now)), tmr = new Date(new Date(today + "T12:00:00Z").getTime() + 864e5).toISOString().slice(0, 10);
  const dayOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t));
  const call24 = trials.filter((x) => { const id = s(x.id); if (!id || x.walkin || dayOf(Number(x.t)) !== tmr) return false; if (!ids[id] || recent[id]) return false; const o = out[id]; return !o || /no answer/i.test(o.o); })
    .map((x) => { const o = out[s(x.id)]; return { id: x.id, cid: x.cid, who: x.who, cls: x.cls, loc: x.loc, when: s(x.day) + " " + s(x.time), time: x.time,
      tried: o ? "No answer " + AU({ timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(o.at)).replace(/\s/g, "").toLowerCase() + " (" + o.by.split(" ")[0] + ")" : "" }; });
  return { ok: true, confirm, call24 };
}
