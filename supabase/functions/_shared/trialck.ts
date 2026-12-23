// 23 Dec 2026 (Tate): "trials check in through the new class check-in, so it tells us if they attended or not, not relying on staff".
// With "Trials can check in" on (Check-in tablets > Tablet rules), every trial booked at a school today can find their name on that
// school's tablet and check in to their booked class. That marks the after-trial check Attended by itself.
// A trial still not checked in once sign-in for their class closes (Check-in closes, 15 minutes after the start) is a no-show:
//   1. Call now: an AMA OS alert to whoever can call. At Marrickville: the staff on at Marrickville. At a school with a phone: the staff
//      on at that school. At a school without a phone (or nobody on there): the Admin desk at Marrickville.
//   2. Nobody to call, nobody with alerts on, or no call and no after-trial check within the call time (15 minutes): the family gets
//      the hub's same "sorry we missed" text (automation trial_noshow_text; until it is switched on, AMA OS only records what it would
//      send), and the family goes to the top of Mady's and Bianca's My Day, with an alert to them.
// Only schools with a check-in tablet seen in the last hour are watched, so a school not using the tablets is never treated as no-shows.
// Anything that settles it ends it: they check in late, the after-trial check is filled in, a call to or from the family in GHL.
import { sql } from "./amaos.ts";
import { contactPhone, trialsToday } from "./ghl.ts";
import { stamp, writeRecord } from "./holds.ts";
import { deliver, sendSms } from "./send.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"], OFFICE = ["mady", "bianca"];
export const BOOK_URL = "train.australianmartialarts.com.au/book";
const s = (v: unknown) => String(v ?? "").trim();
const ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const hm = (ms: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms)).replace(/\s/g, "").toLowerCase();
const first = (n: string) => s(n).split(/\s+/)[0];
const joinAnd = (a: string[]) => a.length < 2 ? (a[0] ?? "") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

/** The hub's call24AbsentText_ word for word (Mark-approved; it is what the hub sends today when a trial is marked Absent on the day). */
export function missedText(parent: string, kids: string[], cls: string, school: string) {
  const p = first(parent), names = kids.map(first).filter(Boolean);
  const self = /adult|women|18\+/i.test(cls) || (names.length === 1 && names[0].toLowerCase() === p.toLowerCase()); // adult trial: "sorry we missed you"
  return "Hi " + (p || "there") + ", sorry we missed " + (self || !names.length ? "you" : joinAnd(names)) + " today. No problem at all. Would you like another time? Book here: " + BOOK_URL + " AMA " + school;
}

async function rules() {
  const r = await sql`select rules from ama_os.checkin_settings where school = '*'`.catch(() => [] as Row[]);
  const x = (r[0]?.rules ?? {}) as Row, n = (v: unknown, d: number, lo: number, hi: number) => { const k = Math.round(Number(v)); return Number.isFinite(k) && v !== "" && v != null ? Math.max(lo, Math.min(hi, k)) : d; };
  return { on: !!x.trialIn, closeAfter: n(x.closeAfter, 15, 0, 120), callMins: n(x.trialCallMins, 15, 5, 60),
    phones: Array.isArray(x.trialPhones) ? (x.trialPhones as unknown[]).map(String) : ["Marrickville"] };
}

/** Write the after-trial check (Hub "Trial follow-up" tab, through the outbox), as the After-trial check screen does. */
async function checkRow(ev: string, school: string, x: { kids: string; parent: string; cid: string; cls: string; t: number }, att: "Attended" | "Absent", note: string, by: string) {
  const have = await sql`select data from ama_os.trial_followups where id = ${ev}`, v = (have[0]?.data ?? null) as Row | null;
  if (v) {
    const was = s(v["Attended"]);
    if (was && !(was === "Absent" && att === "Attended" && /AMA OS: not checked in/.test(s(v["Notes"])))) return "already " + was; // a person's report always wins
    await writeRecord("Trial follow-up", "trial_followups", ev, { Attended: att, Notes: (s(v["Notes"]) ? s(v["Notes"]) + " | " : "") + note, "Reported by": by, "Reported at": stamp() }, by, "set", "Event ID");
    return "set";
  }
  await writeRecord("Trial follow-up", "trial_followups", ev, { "Event ID": ev, "Trial date": ymd(x.t), "Trial time": hm(x.t).replace(/(am|pm)$/, " $1"), Location: school, Child: x.kids, Class: x.cls,
    Parent: x.parent, Mobile: x.cid ? await contactPhone(x.cid) : "", "Contact ID": x.cid, Attended: att, "Recommendation sent": "", Notes: note, "Reported by": by, "Reported at": stamp() }, by, "add", "Event ID");
  return "added";
}

/** A trial checked in on a tablet (on time or late). */
export async function trialArrived(a: { ev: string; school: string; kid: string; cid: string; parent: string; cls: string; t: number; by: string }) {
  const all = (await trialsToday(a.school)).filter((x) => x.ev === a.ev), kids = all.map((x) => x.name).join(" & ") || a.kid;
  const late = await sql`update ama_os.trial_noshow set stage = 'came', how = ${"checked in on the tablet at " + hm(Date.now())}, at = now() where ev_id = ${a.ev} and stage in ('alerted', 'texted') returning stage, alerted_to`;
  const r = await checkRow(a.ev, a.school, { kids, parent: a.parent, cid: a.cid, cls: a.cls, t: a.t }, "Attended", "Checked in on the tablet (" + a.kid + ")", a.by);
  if (late.length) { const P = await import("./push.ts"); const to = [...new Set([...((late[0].alerted_to as string[]) ?? []), ...OFFICE])];
    await P.notify(to, { title: "Trial arrived: no call needed", body: a.kid + " has just checked in at " + a.school + " for " + a.cls + ".", url: "/#check", tag: "trialns-" + a.ev }).catch(() => null); }
  return r;
}

/** Has the trial been settled some other way since `since`: a check-in, the after-trial check, or a call either way in GHL? */
async function settled(ev: string, cid: string, since: Date | null) {
  const ck = await sql`select 1 from ama_os.checkin_signins where member_id like ${"promo:p_" + ev + "_%"} and removed_at is null limit 1`;
  if (ck.length) return "checked in on the tablet";
  const fu = await sql`select data->>'Attended' as a from ama_os.trial_followups where id = ${ev}`;
  if (s(fu[0]?.a)) return "after-trial check: " + s(fu[0]?.a);
  if (cid && since) { const c = await sql`select dir from ama_os.calls where contact_id = ${cid} and at > ${since} and status = 'completed' and coalesce(duration, 0) > 0 limit 1`.catch(() => [] as Row[]);
    if (c.length) return c[0].dir === "in" ? "the family called" : "called"; }
  return "";
}

/** Every 5 minutes (scheduled refresh). Returns a line for each step taken. */
export async function trialNsTick(now = Date.now()) {
  const R = await rules(); if (!R.on) return [];
  const out: string[] = [], P = await import("./push.ts"), C = await import("./clockin.ts");
  for (const school of SCHOOLS) {
    const tab = await sql`select 1 from ama_os.checkin_devices where school = ${school} and revoked_at is null and last_seen > now() - interval '1 hour' limit 1`;
    if (!tab.length) continue; // no tablet in use there: attendance can't be told from check-ins
    const byEv = new Map<string, Awaited<ReturnType<typeof trialsToday>>>();
    for (const x of await trialsToday(school)) { const l = byEv.get(x.ev) ?? []; l.push(x); byEv.set(x.ev, l); }
    for (const [ev, list] of byEv) {
      const x = list[0], closes = x.t + R.closeAfter * 60000;
      if (now < closes || now > x.t + 4 * 3600e3) continue;
      const kids = list.map((k) => k.name), info = { kids: kids.join(" & "), parent: x.parent, cid: x.cid, cls: x.cls, t: x.t };
      const row = (await sql`select * from ama_os.trial_noshow where ev_id = ${ev}`)[0] as Row | undefined;
      if (row && !["alerted"].includes(s(row.stage))) continue; // texted, came or sorted: nothing more to do here (My Day takes it from texted)
      const done = await settled(ev, x.cid, row ? row.alerted_at as Date : null);
      if (done) { if (row) await sql`update ama_os.trial_noshow set stage = 'sorted', how = ${done}, at = now() where ev_id = ${ev}`; continue; }
      const mobile = x.cid ? await contactPhone(x.cid).catch(() => "") : "";
      if (!row) { // 1. call now
        let to = school === "Marrickville" || R.phones.includes(school) ? await C.staffOnNow(school).catch(() => [] as string[]) : [];
        if (!to.length && school !== "Marrickville") to = await C.adminsOnNow().catch(() => [] as string[]);
        const r = to.length ? await P.notify(to, { title: "Trial not here: call now", url: "/#check", tag: "trialns-" + ev,
          body: info.kids + " (" + x.cls + ", " + hm(x.t) + ") hasn't checked in at " + school + ". Call " + (x.parent || "the family") + (mobile ? " on " + mobile : "") + ", then fill in the after-trial check. Not called within " + R.callMins + " minutes: AMA OS texts them and passes it to Mady and Bianca." }).catch(() => null) : null;
        const told = r?.sent ?? [];
        await sql`insert into ama_os.trial_noshow (ev_id, ymd, school, cid, parent, kids, mobile, cls, start_at, stage, alerted_to, alerted_at)
          values (${ev}, ${ymd(x.t)}, ${school}, ${x.cid}, ${x.parent}, ${info.kids}, ${mobile}, ${x.cls}, ${new Date(x.t)}, 'alerted', ${told}, ${told.length ? new Date(now) : new Date(now - R.callMins * 60000)}) on conflict (ev_id) do nothing`;
        out.push(school + " " + info.kids + ": " + (told.length ? "call alert to " + told.join(", ") : "nobody to call"));
        if (told.length) continue;
      } else if (now < new Date(row.alerted_at as string).getTime() + R.callMins * 60000) continue;
      // 2. nobody called in time: the text, then Mady and Bianca
      const body = missedText(x.parent, kids, x.cls, school);
      const res = mobile ? await deliver("trialns|" + ev, { flow: "trialns", record: ev, kind: "absent", channel: "sms", to: mobile, body }, () => sendSms(mobile, body)) : "not sent - no mobile";
      if (/^sent/.test(res)) await checkRow(ev, school, info, "Absent", "AMA OS: not checked in on the tablet, not reached by phone; missed-trial text sent " + hm(now), "AMA OS").catch(() => "");
      await sql`update ama_os.trial_noshow set stage = 'texted', texted_at = now(), sms_result = ${res}, at = now() where ev_id = ${ev}`;
      await P.notify(OFFICE, { title: "Missed trial: call " + first(x.parent || info.kids), url: "/#myday", tag: "trialns-" + ev,
        body: info.kids + " didn't come to their " + hm(x.t) + " trial at " + school + " and nobody could call. " + (/^sent/.test(res) ? "They've had the sorry-we-missed text. " : "") + "It's at the top of My Day." }).catch(() => null);
      out.push(school + " " + info.kids + ": " + res + ", to Mady and Bianca");
    }
  }
  return out;
}

/** My Day: missed trials nobody could call, for Mady and Bianca, until a call or the after-trial check settles them (up to 2 days). */
export async function trialNsOpen() {
  const L = await sql`select * from ama_os.trial_noshow where stage = 'texted' and ymd >= (now() at time zone ${TZ})::date - 2 order by start_at`;
  const out: Row[] = [];
  for (const r of L) {
    const done = await settled(s(r.ev_id), s(r.cid), r.texted_at as Date);
    if (done) { await sql`update ama_os.trial_noshow set stage = 'sorted', how = ${done}, at = now() where ev_id = ${r.ev_id}`; continue; }
    out.push({ ev: r.ev_id, kids: r.kids, parent: r.parent, mobile: r.mobile, school: r.school, cls: r.cls, when: hm(new Date(r.start_at as string).getTime()), day: ymd(new Date(r.start_at as string).getTime()), sms: r.sms_result });
  }
  return out;
}
export const OFFICE_FIRST = OFFICE;
