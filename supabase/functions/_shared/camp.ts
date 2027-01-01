// 22 Dec 2026 (Tate: "put it all in OS, we are trying not to use AMA hub anymore"): the holiday camp, run by AMA OS on its own tables
// (migration 0166: ama_os.camp_bookings, camp_checkouts, camp_staff_avail, camp_roster, camp_roster_log). A port of the hub's camp code
// (Code.gs CAMP, campInfo_, campBook_, campCoStart_/campCoTick_, campCheckPaid_, campAfterPaid_, campRemindTick_, campHub_ and the staff
// actions), function by function, with the same wording, the same on/off flags and the same Sydney timing.
//
// EVERYTHING HERE IS BEHIND ONE SWITCH: ama_os.settings 'camp_native' = {"on": false}. While it is off:
//   - amaos-dash sends every camp screen and action to the hub exactly as before (it only asks campOn()),
//   - the 5-minute timer (refresh 'camptick') does nothing,
//   - the public function amaos-camp refuses bookings ("not live"); it only answers the camp days, from the hub's copy,
//   - nothing here texts, emails, writes to GHL or makes a Square link.
// Texts and emails also need AMA OS to own the 'camp_texts' automation and the master 'sending' switch to be on (canSend), as every
// other AMA OS flow. Each one is recorded in ama_os.flow_sends and goes once only.
//
// FLIP (in this order, on a quiet moment before 4pm Sydney):
//   1. In the hub: stop the camp timers and routes (see the report: campPaidTick trigger; campCheckPaid_ and campRemindTick_ in
//      mydayWarm; campinfo/campbook/campref/campstaff and every camp* kind in doPost; the summer camp page's hub URL).
//   2. Wait for ama_os.hub_outbox to have nothing pending for the camp tabs, and for the hub to send them once more (amaosHoldsPush).
//   3. Refresh 'campimport' (copies the hub's tabs into the tables), then 'campcompare' (cache 'campcompare' must say same: true).
//   4. update ama_os.settings set value = '{"on": true, "since": "<now ISO>"}' where key = 'camp_native';
//      and, for texts: update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Tate' where key = 'camp_texts';
//   5. site/camp/summer-2027.html (and .js): CAMP_ON_AMAOS = true, deploy, and paste into the GHL page.
// Back: set camp_native {"on": false} and camp_texts owner 'hub' (bookings made meanwhile are only in AMA OS: copy them to the hub first).
import { canSend, sql } from "./amaos.ts";
import { AU } from "./au.ts";
import { designedIf, type FamMail, fromText } from "./cxmail.ts";

type Row = Record<string, unknown>;
type HRow = Row & { _row: number };
export type Me = { name: string; first?: string; hubRole?: string };
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney", LOC = "mJHWOMMUzCTf7U6UVESA";

// ---------------------------------------------------------------- settings (hub CAMP, CAMP_CO), unchanged
export const CAMP = {
  live: true, textsOn: false, // 27 Nov 2026 (Mark): camp page takes payments
  emailOn: true, // 30 Nov 2026 (Mark): confirmation email after payment. Wording approved by Mark 30 Nov 4:09pm
  costs: { staffHourly: 35, staffHours: 7, perChildDay: 4, perDayFixed: 0, squarePct: 2.2 },
  coordinator: "Hakan", rosterAdmins: ["mark", "hakan", "tate"],
  staffTextsOn: false, // roster change texts to staff: OFF until Mark approves the wording (logged and shown meanwhile)
  school: "Marrickville", where: "AMA Marrickville, 35/142 Addison Rd, Marrickville",
  hours: "9:00am to 3:00pm", cap: 50, ratio: 8, minAge: 5, maxAge: 13,
  first: "2026-12-21", last: "2027-01-27",
  pageUrl: "https://train.australianmartialarts.com.au/holiday-camp/summer-2027", refundHours: 48, parentTextsOn: true, staffAlertOn: true, remindOn: true,
  linkTextOn: true,
  closed: ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-31", "2027-01-01", "2027-01-26"],
  price: { day: 80, threePlus: 80, fivePlus: 70, earlyBirdOff: 0, earlyBirdUntil: "2026-11-30", memberOff: 0 },
  themes: {
    1: { name: "Bo Staff Day", heroes: ["Bo staff", "Dodgeball", "Floor is lava and indoor ball games"] },
    2: { name: "Nunchuck Day", heroes: ["Single and double nunchucks", "Flying side kick challenges", "Trampolines and dodgeball"] },
    3: { name: "Kama and Nerf Wars Day", heroes: ["Kamas", "Nerf wars", "Tumble track flips and tricks", "Handstands and handstand walking"] },
    4: { name: "Sword and Board Breaking Day", heroes: ["Swords", "Board breaking", "Dodgeball"] },
    5: { name: "Superhero and Nerf Wars Day", heroes: ["Superhero outfit day", "Nerf wars", "All weapons"] },
  } as Record<number, { name: string; heroes: string[] }>,
  runSheet: [["8:30", "Staff set up"], ["9:00", "Arrival, free play, make friends"], ["9:15", "Welcome and rules"], ["9:30", "Obstacle course / Olympics"],
    ["10:00", "Theme activity 1: the first of the day's headline activities (see Daily themes)"], ["10:30", "Morning tea and movie"], ["11:15", "Game"], ["12:00", "Theme activity 2: the second headline activity"], ["1:00", "Lunch and movie"],
    ["1:45", "Theme activity 3: the third headline activity"], ["2:15", "Game / challenge"], ["2:45", "Prepare showcase"], ["2:55", "Parent showcase / performance"], ["3:00", "Pickup"]],
  headers: ["Booking ID", "At", "Status", "Parent first", "Parent last", "Mobile", "Email", "Child", "Age", "Member", "Days", "Day count", "Price per day", "Total",
    "Paid at", "Payment ref", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK", "Heard about", "Notes",
    "Trial offered", "Trial booked", "Instructor notes", "Follow-up stage", "Texts", "Source"],
};
const CAMP_CO = { remindOn: true /* 18 Dec 2026: Mark OK'd the wording */, remindAfterMin: 60, closeAfterDays: 7 };
const MGMT_VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"]; // hub MGMT.viewers
const CAMP_VIEW = [...MGMT_VIEW, "bianca"]; // hub campCanSee_ (CAMP_EXTRA)
const NOMONEY = ["laurie", "phu"]; // hub MGMT.noMoney
const firstOf = (me: Me) => s(me.first || me.name).trim().toLowerCase().split(/\s+/)[0];
const canSee = (me: Me) => CAMP_VIEW.includes(firstOf(me));
const isMgmt = (me: Me) => MGMT_VIEW.includes(firstOf(me));
const noMoney = (me: Me) => NOMONEY.includes(firstOf(me));
const rosterAdmin = (me: Me) => CAMP.rosterAdmins.includes(firstOf(me));

// ---------------------------------------------------------------- the switch
let ON: { t: number; v: boolean; since: string } | null = null;
export async function campSwitch(fresh = false) {
  if (!fresh && ON && Date.now() - ON.t < 15000) return ON;
  let v = false, since = "";
  try { const r = await sql`select value from ama_os.settings where key = 'camp_native'`; const j = JSON.parse(s(r[0]?.value) || "{}"); v = j?.on === true; since = s(j?.since); } catch { v = false; }
  ON = { t: Date.now(), v, since }; return ON;
}
/** Is AMA OS running the holiday camp (not the hub)? */
export async function campOn(fresh = false) { return (await campSwitch(fresh)).v; }

// ---------------------------------------------------------------- dates (Sydney, as the hub's Utilities.formatDate)
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hourOf = (d: Date) => Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(d)) % 24;
const dMMM = (d: Date) => AU({ timeZone: TZ, day: "numeric", month: "short" }).format(d).replace(/\.$/, ""); // hub 'd MMM'
const dMMMhm = (d: Date) => { const p = AU({ timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d), g = (k: string) => p.find((x) => x.type === k)?.value ?? "";
  return g("day") + " " + g("month").replace(/\.$/, "") + " " + g("hour") + ":" + g("minute") + " " + g("dayPeriod").toUpperCase(); }; // hub 'd MMM h:mm a'
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const isoDMMM = (v: unknown) => { const t = s(v); if (!ISO.test(t)) return t; const d = new Date(t); return isNaN(d.getTime()) ? t : dMMM(d); }; // hub campCell2_
/** A camp day cell: a Sheets date read back as the Sydney day, else the text's first 10 characters (hub campCell_). */
const dayCell = (v: unknown) => { const t = s(v).replace(/^'/, ""); if (ISO.test(t)) { const d = new Date(t); if (!isNaN(d.getTime())) return ymdOf(d); } return t.slice(0, 10); };
const daysText = (v: unknown) => s(v).replace(/^'/, "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => ISO.test(x) ? dayCell(x) : x).join(", ");

export type CampDay = { date: string; label: string; theme: string; heroes: string[]; week: string };
/** Every open camp day (hub campDays_). */
export function campDays(): CampDay[] {
  const out: CampDay[] = [];
  for (let t = new Date(CAMP.first + "T12:00:00Z"); t <= new Date(CAMP.last + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1)) {
    const ymd = t.toISOString().slice(0, 10), wd = t.getUTCDay() || 7; if (wd > 5 || CAMP.closed.includes(ymd)) continue;
    const th = CAMP.themes[wd], wk = (() => { // Java 'w' (US weeks: Sunday start, week 1 holds 1 January), as the hub's Utilities.formatDate
      const y = t.getUTCFullYear(), w1 = (yy: number) => { const j = new Date(Date.UTC(yy, 0, 1)); return j.getTime() - j.getUTCDay() * 864e5; };
      const tt = Date.UTC(y, t.getUTCMonth(), t.getUTCDate()); if (tt >= w1(y + 1)) return "1"; return String(Math.floor((tt - w1(y)) / (7 * 864e5)) + 1); })();
    out.push({ date: ymd, label: new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(t).replace(",", ""), theme: th.name, heroes: th.heroes, week: wk });
  }
  return out;
}
const labels = (days: unknown) => { const m = new Map(campDays().map((d) => [d.date, d.label])); return s(days).split(/\s*,\s*/).filter(Boolean).map((d) => m.get(d) ?? d); }; // hub campLabels_
const splitDays = (v: unknown) => s(v).split(",").map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------- the table <-> the hub's column names
const COLS: [string, string, "t" | "n" | "i" | "ts"][] = [
  ["Booking ID", "booking_id", "t"], ["At", "at", "ts"], ["Status", "status", "t"], ["Parent first", "parent_first", "t"], ["Parent last", "parent_last", "t"],
  ["Mobile", "mobile", "t"], ["Email", "email", "t"], ["Child", "child", "t"], ["Age", "age", "i"], ["Member", "member", "t"], ["Days", "days", "t"],
  ["Day count", "day_count", "i"], ["Price per day", "price_per_day", "n"], ["Total", "total", "n"], ["Paid at", "paid_at", "ts"], ["Payment ref", "payment_ref", "t"],
  ["Medical", "medical", "t"], ["Allergies", "allergies", "t"], ["Medication", "medication", "t"], ["Pickup people", "pickup_people", "t"],
  ["Emergency contact", "emergency_contact", "t"], ["Photo OK", "photo_ok", "t"], ["Heard about", "heard_about", "t"], ["Notes", "notes", "t"],
  ["Trial offered", "trial_offered", "t"], ["Trial booked", "trial_booked", "t"], ["Instructor notes", "instructor_notes", "t"], ["Follow-up stage", "follow_up_stage", "t"],
  ["Texts", "texts", "t"], ["Source", "source", "t"], ["Top-up ref", "topup_ref", "t"], ["Top-up paid at", "topup_paid_at", "ts"], ["Top-up owing", "topup_owing", "n"],
];
const COL = new Map(COLS.map((c) => [c[0], c]));
const unstamp = (v: unknown) => v && typeof v === "object" && !(v instanceof Date) ? ((v as Row).$date ?? (v as Row).$day ?? "") : v;
function dbVal(h: string, t: string, v0: unknown): unknown {
  const v = unstamp(v0);
  if (t === "ts") { if (v === "" || v == null) return null; const d = v instanceof Date ? v : new Date(s(v)); return isNaN(d.getTime()) ? null : d; }
  if (t === "n" || t === "i") { if (v === "" || v == null) return null; const n = Number(s(v).replace(/[$,\s]/g, "")); return isFinite(n) ? (t === "i" ? Math.round(n) : n) : null; }
  let x = v instanceof Date ? v.toISOString() : s(v); if (x.startsWith("'")) x = x.slice(1); // "'0412..." kept a mobile as text in Sheets
  return h === "Days" ? daysText(x) : x;
}
/** Hub column names -> table columns (unknown names are ignored). */
function dbFields(f: Row): Row { const o: Row = {}; for (const [k, v] of Object.entries(f)) { const c = COL.get(k); if (c) o[c[1]] = dbVal(k, c[2], v); } return o; }
/** A table row in the hub's column names, as the screens and the hub's copy have it (_row = the row number the screen uses). */
function asHub(r: Row): HRow {
  const o = { _row: Number(r.row_no) || 0 } as HRow;
  for (const [h, c, t] of COLS) { const v = r[c]; o[h] = v == null ? "" : t === "ts" ? new Date(v as string).toISOString() : t === "n" || t === "i" ? Number(v) : s(v); }
  return o;
}
/** The camp bookings from AMA OS's table, in the hub's column names (row order, as the hub's sheet). */
export async function nativeRows(): Promise<HRow[]> { return (await sql`select * from ama_os.camp_bookings order by row_no`).map(asHub); }
/** The camp bookings wherever they live right now: AMA OS's table once the switch is on, else the hub's copy. For readers
 *  outside this file (voice receptionist, camp check-in, the 7:30am staff text). */
export async function bookingRows(): Promise<HRow[]> {
  if (await campOn()) return await nativeRows();
  const { tab } = await import("./wave1.ts"); return await tab("Camp bookings", "Booking ID");
}
async function setRows(where: { row?: number; id?: string }, f: Row, by: string) {
  const set = dbFields(f); if (!Object.keys(set).length) return 0;
  set.updated_at = new Date(); set.updated_by = by;
  const r = where.row ? await sql`update ama_os.camp_bookings set ${sql(set as never)} where row_no = ${where.row} returning row_no`
    : await sql`update ama_os.camp_bookings set ${sql(set as never)} where booking_id = ${s(where.id)} returning row_no`;
  return r.length;
}
async function addRow(f: Row, by: string, extra: Row = {}) {
  const v: Row = { ...dbFields(f), ...extra, updated_by: by }; if (!s(v.booking_id)) throw new Error("no Booking ID");
  for (const [, c, t] of COLS) if (t === "t" && v[c] == null) v[c] = "";
  const r = await sql`insert into ama_os.camp_bookings ${sql(v as never)} returning row_no`; return Number(r[0].row_no);
}
/** The hub's outbox changes (add / set / append, by Booking ID or by sheet row), done straight on AMA OS's table.
 *  For eventck.ts (camp at the door) once the switch is on, so it keeps working unchanged. */
export async function campApply(id: string, keyCol: string, op: string, f0: Row, by: string) {
  const f: Row = Object.fromEntries(Object.entries(f0).map(([k, v]) => [k, unstamp(v)]));
  if (op === "add") { await addRow({ ...f, "Booking ID": s(f["Booking ID"]) || id }, by); return; }
  const where = keyCol === "_row" ? { row: Number(id) } : { id };
  if (op === "append") {
    const rs = where.row ? await sql`select * from ama_os.camp_bookings where row_no = ${where.row}` : await sql`select * from ama_os.camp_bookings where booking_id = ${s(where.id)}`;
    for (const r of rs) { const h = asHub(r), g: Row = {}; for (const [k, v] of Object.entries(f)) g[k] = s(h[k]) + s(v); await setRows({ row: h._row }, g, by); }
    return;
  }
  if (op === "set") await setRows(where, f, by);
}

// ---------------------------------------------------------------- small shared rules (hub campTaken_, campPrice_, campUrgency_)
function taken(rows: Row[]) {
  const t: Record<string, number> = {};
  for (const r of rows) { if (!/^paid/i.test(s(r["Status"]))) continue; for (const d of splitDays(r["Days"])) t[d] = (t[d] || 0) + 1; } // 17 Dec 2026 (Hakan): only paid bookings take a place
  return t;
}
export function price(nDays: number, bookedOn?: Date) {
  const P = CAMP.price; let per = nDays >= 5 ? P.fivePlus : nDays >= 3 ? P.threePlus : P.day;
  if (P.earlyBirdOff && ymdOf(bookedOn || new Date()) <= P.earlyBirdUntil) per -= P.earlyBirdOff;
  return { per, total: per * nDays };
}
const urgency = (n: number) => n >= 15 ? "Only a few spots left" : n >= 9 ? "Filling up" : "Book now";
const shareUrl = (id: string) => CAMP.pageUrl + "?ref=" + encodeURIComponent(id);
const kidsOf = (names: string[]) => { const k = names.map((x) => s(x).trim().split(/\s+/)[0]).filter(Boolean); return k.length < 2 ? (k[0] || "your child") : k.slice(0, -1).join(", ") + " and " + k[k.length - 1]; }; // hub campCoKids_

async function lease(name: string, secs: number) {
  const r = await sql`insert into ama_os.cache (key, data, at) values (${"camplock:" + name}, '{}'::jsonb, now())
    on conflict (key) do update set at = now() where ama_os.cache.at < now() - ${secs} * interval '1 second' returning key`;
  return r.length > 0;
}
const unlease = (name: string) => sql`delete from ama_os.cache where key = ${"camplock:" + name}`.catch(() => {});

// ---------------------------------------------------------------- sending (once only, and only while AMA OS owns camp texts)
async function campSend(key: string, kind: string, channel: "sms" | "email" | "staff", to: string, subject: string, body: string, run: () => Promise<string>): Promise<string> {
  const have = await sql`select status from ama_os.flow_sends where key = ${key}`;
  if (have.length && /^(sent|queued)$/.test(s(have[0].status))) return "already sent";
  const live = await canSend("camp_texts");
  let status = "would send", result = "AMA OS does not own camp texts yet (automation camp_texts, or sending is off)";
  if (live) { try { result = await run(); } catch (e) { result = "failed - " + String((e as Error)?.message ?? e).slice(0, 200); }
    status = /^sent/.test(result) ? "sent" : /^not sent/.test(result) ? "skipped" : "failed"; }
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, subject, body, status, result)
    values (${key}, 'camp', ${key.split(":")[2] ?? ""}, ${kind}, ${channel}, ${to}, ${subject}, ${body}, ${status}, ${result})
    on conflict (key) do update set status = excluded.status, result = excluded.result, body = excluded.body, tries = ama_os.flow_sends.tries + 1, at = now()`;
  return live ? result : "would send";
}
async function sms(key: string, kind: string, mobile: unknown, text: string) {
  const { sendSms, e164, smsClean } = await import("./send.ts"), to = e164(mobile); if (!to) return "not sent - no mobile";
  return await campSend(key, kind, "sms", to, "", smsClean(text), () => sendSms(to, text));
}
/** The coordinator's alert: an AMA OS alert on their phone, a text if they have none set up (the hub's staff texts go the same way). */
async function alertStaff(key: string, first: string, title: string, text: string) {
  return await campSend(key, "staff", "staff", first, title, text, async () => {
    const { notify } = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts");
    const p = await notify([first], { title, body: text, url: "/#camp", tag: key }).catch(() => ({ sent: [] as string[] }));
    if (p.sent.length) return "sent (AMA OS alert)";
    const m = await staffMobile(first); if (!m) return "not sent - no AMA OS alerts and no mobile for " + first;
    const t = await sendSms(m, text); return /^sent/.test(t) ? "sent (text)" : t;
  });
}

// ---------------------------------------------------------------- the texts and email, word for word (hub campConfirmText_ ...)
export function confirmText(rs: Row[]) {
  const r0 = rs[0], first = s(r0["Parent first"]).trim();
  const lines = rs.map((r) => s(r["Child"]).trim() + ": " + labels(r["Days"]).join(", ")).join("\n");
  const trial = rs.filter((r) => r["Member"] === "No" || /free trial/i.test(s(r["Trial offered"]))).map((r) => s(r["Child"]).trim().split(" ")[0]);
  return "Hi " + first + "! 🎉 You're all booked for AMA Summer Holiday Camp.\n" + lines + "\n\n" +
    "Drop-off from 9am, pick-up at 3pm (come at 2:55 to catch the show!) at AMA Marrickville, Studio 35/142 Addison Rd.\n" +
    "Pack lunch, snacks and a water bottle (no nuts please). Fridays are superhero dress-up day 🦸\n\n" +
    (trial.length ? "New to AMA? We'll give you a call to book " + trial.join(" and ") + " a free trial class before camp, so they can meet the instructors first.\n\n" : "") +
    "Camp is even better with a mate! Want to bring a friend? Send them this link to save their spot: " + shareUrl(s(r0["Booking ID"])) + "\n\nAny questions, just reply or call (02) 9569 1943. See you soon! AMA";
}
export function remindText(first: string, kids: string[], d: CampDay) {
  const fri = new Date(d.date + "T12:00:00Z").getUTCDay() === 5;
  return "Hi " + first + "! ☀️ See " + kids.join(" and ") + " at Summer Camp tomorrow: " + d.label + ", " + d.theme + "!\n" +
    "Drop-off from 9am at AMA Marrickville, pick-up at 3pm after the show. Pack lunch, snacks and a water bottle" + (fri ? ", and a superhero costume!" : ".") + "\n" +
    "Need to change days? Just reply or call (02) 9569 1943. AMA";
}
export function staffText(rs: Row[]) {
  const r0 = rs[0], tot = rs.reduce((a, r) => a + (Number(r["Total"]) || 0), 0);
  return "New camp booking 🎉 " + (s(r0["Parent first"]) + " " + s(r0["Parent last"])).trim() + " (" + s(r0["Mobile"]) + ")\n" +
    rs.map((r) => "• " + s(r["Child"]) + (r["Age"] ? ", " + s(r["Age"]) : "") + (r["Member"] === "No" ? ", new to AMA" : ", member") + ": " + labels(r["Days"]).join(", ") +
      (r["Medical"] || r["Allergies"] || r["Medication"] ? "\n  ⚠️ " + [r["Medical"], r["Allergies"] && "Allergies: " + s(r["Allergies"]), r["Medication"] && "Medication: " + s(r["Medication"])].filter(Boolean).map(s).join(" · ") : "") +
      (/free trial/i.test(s(r["Trial offered"])) ? "\n  Wants a free trial before camp: please call to book it." : "")).join("\n") +
    "\n$" + tot + " paid. Full list in the hub: Classes & events > Holiday camp.";
}
export function emailText(rs: Row[]) {
  const r0 = rs[0], first = s(r0["Parent first"]).trim(), tot = rs.reduce((a, r) => a + (Number(r["Total"]) || 0), 0);
  const trial = rs.filter((r) => r["Member"] === "No" || /free trial/i.test(s(r["Trial offered"]))).map((r) => s(r["Child"]).trim().split(" ")[0]);
  const L = ["Hi " + first + ",", "", "You're all booked for AMA Summer Holiday Ninja Camp! Here are your details.", "", "Booking: " + s(r0["Booking ID"])];
  for (const r of rs) L.push(s(r["Child"]).trim() + ": " + labels(r["Days"]).join(", "));
  L.push("Total paid: $" + tot, "", "Where: AMA Marrickville, Studio 35/142 Addison Rd, Marrickville", "When: drop-off from 9am, pick-up at 3pm (come at 2:55pm to catch the show!)",
    "What to bring: lunch, snacks and a water bottle (no nuts please), and comfortable clothes. Fridays are superhero dress-up day.", "");
  if (trial.length) L.push("New to AMA? We'll give you a call to book " + trial.join(" and ") + " a free trial class before camp, so they can meet the instructors first.", "");
  L.push("Camp is even better with a mate! Send a friend this link to save their spot: " + shareUrl(s(r0["Booking ID"])), "", "Need to change a day or have a question? Just reply to this email or call us on (02) 9569 1943.", "", "See you at camp!", "The AMA team");
  return { subject: "You're booked for AMA Summer Holiday Camp", text: L.join("\n") };
}
/** 2 Jan 2027 (Tate): the same email in AMA's family look, used while the setting eventmail_design is 'on' (the hub has its own copy: famMail_). */
export function emailMail(m: { subject: string; text: string }): FamMail {
  return { subject: m.subject, label: "Summer Holiday Ninja Camp", title: "You're booked for camp", school: "Marrickville", blocks: fromText(m.text, "Open", /save their spot|^New to AMA/) };
}
/** The unpaid checkout reminder (hub campCoRemindText_; the same words as AMA OS's resend button). */
export function coRemindText(c: Row) {
  const R = (Array.isArray(c.rows) ? c.rows : []) as unknown[][], H = CAMP.headers, first = s((R[0] || [])[H.indexOf("Parent first")]).trim();
  return "Hi " + first + ", you started booking AMA Holiday Camp for " + kidsOf(R.map((r) => s(r[H.indexOf("Child")]))) + " but the payment wasn't finished, so nothing is booked yet. Places are only saved once payment is made. " +
    "To book, please pay $" + s(c.total) + " here: " + s(c.link) + " Any questions, call us on (02) 9569 1943. AMA";
}
export function linkText(first: string) { return "Hi" + (first ? " " + first : "") + ", here is the link to book AMA Holiday Ninja Camp in Marrickville (9am to 3pm, ages 5 to 13): " + CAMP.pageUrl + "?utm_source=admin-text" + "\n$80 a day, or $70 a day when you book 5 or more days. Any questions, call us on (02) 9569 1943. AMA"; }
function rosterText(on: boolean, first: string, d: { label: string; theme: string }) {
  return on ? "Hi " + first + ", you are confirmed for AMA holiday camp on " + d.label + " (" + d.theme + "), 8:30am to 3pm at Marrickville. This day is now locked in. Any problems, message " + CAMP.coordinator + ". Thanks! - AMA"
    : "Hi " + first + ", roster change: you are no longer needed at holiday camp on " + d.label + ". Sorry for the change, and thanks for being available. - AMA";
}

/** After a booking is paid (Square, or cash): the confirmation text, the alert to the coordinator, the confirmation email (hub campAfterPaid_). */
async function afterPaid(id: string) {
  const rs = (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub); if (!rs.length) return;
  if (rs.some((r) => /confirm sent/i.test(s(r["Texts"])))) return;
  const sent: string[] = [];
  if (CAMP.parentTextsOn && /^sent/.test(await sms("camp:confirm:" + id, "confirm", rs[0]["Mobile"], confirmText(rs)))) sent.push("confirm sent");
  if (CAMP.staffAlertOn && /^sent/.test(await alertStaff("camp:staff:" + id, CAMP.coordinator.toLowerCase(), "New camp booking", (await import("./send.ts")).smsClean(staffText(rs))))) sent.push("staff alerted");
  if (CAMP.emailOn) { try { if (await email(id, rs)) sent.push("email sent"); } catch (e) { console.log("camp email " + String(e).slice(0, 160)); } }
  if (sent.length) { const add = " [" + dMMM(new Date()) + " " + sent.join(", ") + "]";
    await sql`update ama_os.camp_bookings set texts = texts || ${add}, updated_at = now() where booking_id = ${id}`; }
}
async function email(id: string, rs: HRow[]) { // hub campEmail_: through GHL, on the contact with the family's mobile
  const to = s(rs[0]["Email"]).trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return false;
  const m = emailText(rs), html = m.text.split("\n").map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>')).join("<br>");
  const r = await campSend("camp:email:" + id, "email", "email", to, m.subject, m.text, async () => {
    const S = await import("./send.ts"), cid = await S.contactByPhone(rs[0]["Mobile"]); if (!cid) return "not sent - no GHL contact for that mobile";
    return await S.sendEmailHtml(cid, to, m.subject, (await designedIf("eventmail_design", () => emailMail(m))).html ?? html, m.text);
  });
  return /^sent/.test(r);
}

// ---------------------------------------------------------------- Square (hub sq_, sqLocation_, the payment links and the paid check)
const SQ = { base: "https://connect.squareup.com/v2", version: "2025-10-16" };
export const sqReady = () => !!Deno.env.get("SQUARE_TOKEN");
async function sq(path: string, payload?: unknown): Promise<Row> {
  const t = Deno.env.get("SQUARE_TOKEN"); if (!t) throw new Error("SQUARE_TOKEN is not set");
  const r = await fetch(SQ.base + path, { method: payload === undefined ? "GET" : "POST", signal: AbortSignal.timeout(20000),
    headers: { Authorization: "Bearer " + t, "Square-Version": SQ.version, Accept: "application/json", ...(payload === undefined ? {} : { "content-type": "application/json" }) },
    body: payload === undefined ? undefined : JSON.stringify(payload) });
  const j = await r.json().catch(() => ({})) as Row;
  if (r.status >= 300) throw new Error("Square " + r.status + ": " + JSON.stringify(j.errors || j).slice(0, 300));
  return j;
}
async function sqLocation(): Promise<string> { // the active Marrickville location, kept in ama_os.cache
  const have = await sql`select data from ama_os.cache where key = 'square_location'`; if (s((have[0]?.data as Row)?.id)) return s((have[0].data as Row).id);
  const locs = ((await sq("/locations")).locations as Row[] ?? []).filter((l) => l.status === "ACTIVE");
  const pick = locs.find((l) => /marrickville/i.test(s(l.name))) || locs[0]; if (!pick) throw new Error("No active Square location");
  await sql`insert into ama_os.cache (key, data, at) values ('square_location', ${sql.json({ id: s(pick.id), name: s(pick.name) } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return s(pick.id);
}
/** A Square checkout link (Online Checkout, quick pay) for one booking, exactly as the hub makes them. */
export async function payLink(idem: string, id: string, amount: number, email: string, mobile: string, o: { name?: string; description?: string; note?: string; redirect?: string } = {}) {
  const m9 = s(mobile).replace(/\D/g, "").slice(-9);
  const body: Row = { idempotency_key: idem, description: o.description ?? "AMA Holiday Camp " + id, payment_note: o.note ?? "Holiday camp booking " + id,
    quick_pay: { name: o.name ?? "AMA Holiday Ninja Camp (booking " + id + ")", price_money: { amount: Math.round(amount * 100), currency: "AUD" }, location_id: await sqLocation() },
    checkout_options: { redirect_url: o.redirect ?? CAMP.pageUrl + "?paid=" + encodeURIComponent(id), ask_for_shipping_address: false }, pre_populated_data: {} };
  if (email) (body.pre_populated_data as Row).buyer_email = email;
  if (m9.length === 9 && m9[0] === "4") (body.pre_populated_data as Row).buyer_phone_number = "+61" + m9;
  const link = ((await sq("/online-checkout/payment-links", body)).payment_link ?? {}) as Row;
  return { url: s(link.url), order: s(link.order_id) };
}
/** Square orders that are paid (state COMPLETED, or tendered with nothing still due). */
export async function paidOrders(ids: string[]) {
  const paid = new Set<string>(), u = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < u.length; i += 100) for (const o of ((await sq("/orders/batch-retrieve", { location_id: await sqLocation(), order_ids: u.slice(i, i + 100) })).orders as Row[] ?? [])) {
    const due = o.net_amount_due_money ? Number((o.net_amount_due_money as Row).amount) : null;
    if (o.state === "COMPLETED" || ((o.tenders as unknown[] | undefined)?.length && due === 0)) paid.add(s(o.id)); }
  return paid;
}

/** Paid checkouts become bookings; one reminder after an hour; closed after 7 days (hub campCoTick_). */
async function coTick() {
  const open = await sql`select * from ama_os.camp_checkouts where status ilike 'checkout%' order by at`; if (!open.length) return 0;
  const paid = await paidOrders(open.map((c) => s(c.order_id))), now = new Date(); let n = 0;
  for (const c of open) {
    const id = s(c.booking_id);
    if (paid.has(s(c.order_id))) {
      const have = await sql`select 1 from ama_os.camp_bookings where booking_id = ${id} limit 1`;
      if (!have.length) {
        const tk = taken(await nativeRows());
        for (const arr of (Array.isArray(c.rows) ? c.rows : []) as unknown[][]) {
          const o: Row = {}; CAMP.headers.forEach((h, j) => { o[h] = arr[j]; });
          o["Status"] = "paid"; o["Paid at"] = now; o["Payment ref"] = s(c.order_id); o["At"] = o["At"] ? new Date(s(o["At"])) : now;
          const over = splitDays(o["Days"]).filter((d) => (tk[d] || 0) >= CAMP.cap);
          if (over.length) o["Notes"] = "[Paid when " + over.join(", ") + " was already full: check numbers] " + s(o["Notes"]);
          await addRow(o, "Square");
        }
      }
      await sql`update ama_os.camp_checkouts set status = 'booked', done_at = now(), updated_at = now() where booking_id = ${id}`; n++;
      try { await afterPaid(id); } catch (e) { console.log("camp afterPaid " + id + " " + String(e).slice(0, 160)); }
      continue;
    }
    const age = c.at ? now.getTime() - new Date(c.at as string).getTime() : 0;
    if (age > CAMP_CO.closeAfterDays * 864e5) { await sql`update ama_os.camp_checkouts set status = 'not paid - closed', done_at = now(), updated_at = now() where booking_id = ${id}`; continue; }
    if (CAMP_CO.remindOn && !s(c.reminded) && age > CAMP_CO.remindAfterMin * 60000) {
      const paidOther = await sql`select 1 from ama_os.camp_checkouts where mobile = ${s(c.mobile)} and status = 'booked' and at > ${c.at as string} - interval '1 day' limit 1`;
      if (paidOther.length) { await sql`update ama_os.camp_checkouts set reminded = 'not sent: paid another checkout', updated_at = now() where booking_id = ${id}`; continue; }
      const r = await sms("camp:coremind:" + id, "checkout-remind", c.mobile, coRemindText(c));
      if (r === "would send") continue; // AMA OS doesn't own camp texts yet: try again once it does
      await sql`update ama_os.camp_checkouts set reminded = ${dMMMhm(now) + (/^sent|^already/.test(r) ? " sent" : " not sent")}, updated_at = now() where booking_id = ${id}`;
    }
  }
  return n;
}
/** Square shows it paid: held bookings -> paid, and add-a-day top-ups -> 'Top-up paid at' (hub campCheckPaid_). */
async function checkPaid() {
  if (!sqReady() || !(await campOn())) return 0;
  if (!(await lease("paid", 120))) return 0; // one at a time
  let n = 0;
  try {
    try { n += await coTick(); } catch (e) { console.log("camp checkouts " + String(e).slice(0, 200)); }
    const held = await sql`select row_no, booking_id, payment_ref from ama_os.camp_bookings where status ilike 'held%' and payment_ref <> ''`;
    if (held.length) {
      const paid = await paidOrders(held.map((r) => s(r.payment_ref))), done = new Set<string>();
      for (const r of held) if (paid.has(s(r.payment_ref))) { await sql`update ama_os.camp_bookings set status = 'paid', paid_at = now(), updated_at = now(), updated_by = 'Square' where row_no = ${r.row_no}`; n++; done.add(s(r.booking_id)); }
      for (const id of done) { try { await afterPaid(id); } catch (e) { console.log("camp afterPaid " + String(e).slice(0, 160)); } }
    }
    try {
      const tops = await sql`select row_no, topup_ref from ama_os.camp_bookings where topup_ref <> '' and topup_paid_at is null`;
      if (tops.length) { const tp = await paidOrders(tops.map((r) => s(r.topup_ref)));
        for (const r of tops) if (tp.has(s(r.topup_ref))) { await sql`update ama_os.camp_bookings set topup_paid_at = now(), updated_at = now(), updated_by = 'Square' where row_no = ${r.row_no}`; n++; } }
    } catch (e) { console.log("camp topup check " + String(e).slice(0, 160)); }
  } finally { await unlease("paid"); }
  return n;
}
/** The paid check when a page opens (as the hub's campInfo_ and campHub_ do), at most once a minute. */
async function checkPaidSoon() { try { if (await campOn() && await lease("paidsoon", 60)) await checkPaid(); } catch (e) { console.log("camp paid check " + String(e).slice(0, 160)); } }

/** The day-before reminder: once a day, after 4pm Sydney, to every family with a paid booking tomorrow (hub campRemindTick_). */
async function remindTick() {
  if (!CAMP.remindOn) return { skipped: "off" };
  const now = new Date(); if (hourOf(now) < 16) return { skipped: "before 4pm" };
  const sw = await campSwitch(); // the day of the flip, after 4pm: the hub has already sent today's reminders
  if (sw.since) { const t = new Date(sw.since); if (!isNaN(t.getTime()) && ymdOf(t) === ymdOf(now) && hourOf(t) >= 16) return { skipped: "the hub sent today's (flip day)" }; }
  if (!(await canSend("camp_texts"))) return { skipped: "AMA OS doesn't own camp texts yet" };
  const k = "camp_remind_" + ymdOf(now).replace(/-/g, "");
  const got = await sql`insert into ama_os.cache (key, data, at) values (${k}, '{}'::jsonb, now()) on conflict (key) do nothing returning key`; if (!got.length) return { skipped: "already today" };
  const ymd = ymdOf(new Date(now.getTime() + 864e5)), d = campDays().find((x) => x.date === ymd); if (!d) return { skipped: "no camp tomorrow" };
  const { e164 } = await import("./send.ts"), fam = new Map<string, { first: string; kids: string[] }>();
  for (const r of await nativeRows()) { if (!/^paid/i.test(s(r["Status"])) || !s(r["Days"]).includes(ymd)) continue; const m = e164(r["Mobile"]); if (!m) continue;
    const f = fam.get(m) ?? { first: s(r["Parent first"]).trim(), kids: [] }; f.kids.push(s(r["Child"]).trim().split(" ")[0]); fam.set(m, f); }
  const out: string[] = [];
  for (const [m, f] of fam) { try { out.push(await sms("camp:remind:" + ymd + ":" + m, "remind", m, remindText(f.first, f.kids, d))); } catch (e) { console.log("camp remind " + String(e).slice(0, 120)); } }
  await sql`update ama_os.cache set data = ${sql.json({ day: ymd, families: fam.size, sent: out.filter((x) => /^sent/.test(x)).length } as never)} where key = ${k}`;
  return { day: ymd, families: fam.size, sent: out.filter((x) => /^sent/.test(x)).length };
}

/** The 5-minute timer (refresh 'camptick'). Does nothing while the switch is off. */
export async function campTick() {
  if (!(await campOn(true))) return { ok: true, off: true };
  const out: Row = { ok: true };
  try { out.paid = await checkPaid(); } catch (e) { out.paidErr = String((e as Error).message ?? e).slice(0, 200); }
  try { out.remind = await remindTick(); } catch (e) { out.remindErr = String((e as Error).message ?? e).slice(0, 200); }
  return out;
}

// ---------------------------------------------------------------- public: the booking page (hub campInfo_, campRef_, campBook_)
export async function campInfo() {
  const on = await campOn(); if (on) await checkPaidSoon();
  const tk = taken(await bookingRows()); // 27 Nov 2026 (Mark): Ticketek style. The page only sees how busy a day is, never numbers
  const days = campDays().map((d) => { const t = tk[d.date] || 0; return { ...d, full: t >= CAMP.cap, urgency: t >= CAMP.cap ? "Full" : urgency(t) }; });
  const P = CAMP.price, eb = ymdOf(new Date()) <= P.earlyBirdUntil;
  return { ok: true, live: CAMP.live, days, hours: CAMP.hours, where: CAMP.where, ages: CAMP.minAge + " to " + CAMP.maxAge,
    price: { day: P.day, threePlus: P.threePlus, fivePlus: P.fivePlus, earlyBird: eb ? P.earlyBirdOff : 0, earlyBirdUntil: P.earlyBirdUntil },
    runSheet: CAMP.runSheet, refundHours: CAMP.refundHours };
}
/** A friend's link: who invited them (first names) and their days, paid bookings only (hub campRef_). */
export async function campRef(ref0: unknown) {
  const ref = s(ref0).toUpperCase().replace(/[^A-Z0-9]/g, ""); if (!/^HC\d{4}[A-Z2-9]{5}$/.test(ref)) return { ok: false };
  const kids: string[] = [], days = new Set<string>();
  for (const r of await bookingRows()) { if (s(r["Booking ID"]) !== ref) continue; const st = s(r["Status"]); if (!(/^paid/i.test(st) || (!CAMP.live && /^TEST/i.test(st)))) continue;
    const n = s(r["Child"]).trim().split(/\s+/)[0]; if (n && !kids.includes(n)) kids.push(n); for (const d of splitDays(r["Days"])) days.add(d); }
  return kids.length ? { ok: true, kids: kids.slice(0, 4), days: [...days].sort() } : { ok: false };
}
function src(b: Row) { // hub campSrc_
  const u = (b.utm ?? {}) as Row, keys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src", "gclid", "fbclid", "referrer"];
  const parts = keys.filter((k) => u[k]).map((k) => k + "=" + s(u[k]).replace(/[<>|]/g, "").slice(0, 60));
  return "Camp page" + (parts.length ? " | " + parts.join(", ") : "");
}
/** The family's GHL contact with the same tracking and consent fields as the old registration form (hub campGhl_). */
async function ghlContact(first: string, last: string, mobile: string, email: string, b: Row) {
  const { ghlPost, e164 } = await import("./send.ts"), u = (b.utm ?? {}) as Row, cf: Row[] = [], put = (id: string, v: unknown) => { if (v) cf.push({ id, field_value: s(v).slice(0, 200) }); };
  put("moKJKbk1FJKAuJAfwghM", u.utm_source); put("FBiZd4E6FUFaCzKY5ucy", u.utm_medium); put("WhcWyM6wUmMwIe0s2hFe", u.utm_campaign); put("DpBXLGVE1QXISeIAWkuT", u.utm_term); put("qVLXWkxiHSxuM6BVWKlT", u.gclid);
  cf.push({ id: "vNV52sCafezzChPAoQhi", field_value: b.marketing === false ? "No thank you" : "Yes - Please keep me updated about AMA programs and events via SMS and email" });
  cf.push({ id: "eZFgyHNPh2U5Us0PBoNq", field_value: b.photos ? "Yes - happy for photos of these students to be shared" : "No thank you" });
  const r = await ghlPost("/contacts/upsert", { locationId: LOC, firstName: first, lastName: last, email: email || undefined, phone: e164(mobile) || undefined,
    tags: ["holiday camp", "summer camp 2027"].concat(CAMP.live ? [] : ["camp test"]), source: "Summer camp page" + (u.utm_source ? " (" + s(u.utm_source).slice(0, 40) + ")" : ""), customFields: cf });
  if (!r.ok) console.log("camp ghl " + r.status + " " + r.text.slice(0, 200));
  return r.ok;
}
/** An open checkout from the last 2 hours for the same mobile, children, days and total: the same booking, sent again. */
export async function sameCheckout(mobile: string, total: number, out: unknown[][]) {
  const ci = CAMP.headers.indexOf("Child"), di = CAMP.headers.indexOf("Days");
  const sig = (rs: unknown[][]) => rs.map((r) => s(r[ci]).toLowerCase() + "@" + s(r[di])).sort().join("|"), want = sig(out);
  const open = await sql`select booking_id, link, rows from ama_os.camp_checkouts where mobile = ${mobile} and total = ${total} and status ilike 'checkout%' and link <> '' and at > now() - interval '2 hours' order by at desc limit 5`;
  const m = open.find((c) => sig((Array.isArray(c.rows) ? c.rows : []) as unknown[][]) === want);
  return m ? { id: s(m.booking_id), link: s(m.link) } : null;
}
async function newId() {
  const AB = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", md = ymdOf(new Date()).slice(5).replace("-", "");
  for (let i = 0; i < 20; i++) {
    const id = "HC" + md + [...crypto.getRandomValues(new Uint8Array(5))].map((x) => AB[x % 32]).join("");
    const have = await sql`select 1 from ama_os.camp_bookings where booking_id = ${id} union all select 1 from ama_os.camp_checkouts where booking_id = ${id}`;
    if (!have.length) return id;
  }
  throw new Error("no booking id");
}
/** Public: a booking. One row per child. Live: a checkout + Square link; the booking itself is made once Square has the payment. */
export async function campBook(b: Row) {
  if (!(await campOn())) return { ok: false, notLive: true, error: "Online booking isn't open here yet. Please call us on (02) 9569 1943." };
  const cl = (x: unknown, n = 200) => s(x).replace(/[<>]/g, "").trim().slice(0, n);
  const first = cl(b.first, 60), last = cl(b.last, 60), mobile = cl(b.mobile, 20), email = cl(b.email, 120).toLowerCase();
  if (!first || !last) return { ok: false, error: "Please add your first and last name." };
  const mob = mobile.replace(/\D/g, "").replace(/^61(?=4)/, "0");
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Please enter an Australian mobile number, like 0412 345 678." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Please add a valid email." };
  const valid = new Map(campDays().map((d) => [d.date, d]));
  const kids = ((Array.isArray(b.kids) ? b.kids : []) as Row[]).slice(0, 6).map((k) => ({ name: cl(k.name, 80), age: Number(k.age) || "" as number | "", member: /^y/i.test(s(k.member)) ? "Yes" : /^n/i.test(s(k.member)) ? "No" : "Not sure",
    days: ((Array.isArray(k.days) ? k.days : []) as unknown[]).map(s).filter((d) => valid.has(d)).sort(), medical: cl(k.medical, 400), allergies: cl(k.allergies, 300), medication: cl(k.medication, 300), stay: cl(k.stay, 120), trial: !!k.trial }))
    .filter((k) => k.name);
  if (!kids.length) return { ok: false, error: "Please add at least one child." };
  const badAge = kids.find((k) => !(typeof k.age === "number" && k.age >= CAMP.minAge && k.age <= CAMP.maxAge && Math.floor(k.age) === k.age));
  if (badAge) return { ok: false, error: "Camp is for ages " + CAMP.minAge + " to " + CAMP.maxAge + ". Please check " + badAge.name + "'s age, or call us on (02) 9569 1943." };
  const bad = kids.filter((k) => !k.days.length); if (bad.length) return { ok: false, error: "Please pick at least one day for " + bad[0].name + "." };
  const rows = await nativeRows(), tk = taken(rows), need: Record<string, number> = {};
  for (const k of kids) for (const d of k.days) need[d] = (need[d] || 0) + 1;
  const full = Object.keys(need).filter((d) => (tk[d] || 0) + need[d] > CAMP.cap);
  if (full.length && CAMP.live) return { ok: false, full, error: "Sorry, " + full.map((d) => valid.get(d)!.label).join(", ") + (full.length > 1 ? " are" : " is") + " now full. Please choose another day." };
  const id = await newId(), now = new Date();
  const ref = s(b.ref).replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12); let refBy = ""; // friend referral (no discount)
  if (ref) { const rr = rows.find((r) => s(r["Booking ID"]) === ref); if (rr) refBy = ref + " (" + (s(rr["Parent first"]) + " " + s(rr["Parent last"])).trim() + ")"; }
  const out: unknown[][] = []; let total = 0;
  for (const k of kids) {
    const p = price(k.days.length, now); total += p.total;
    const o: Row = { "Booking ID": id, "At": now.toISOString(), "Status": CAMP.live ? "held - waiting for payment" : "TEST (payment not connected)", "Parent first": first, "Parent last": last,
      "Mobile": mobile, "Email": email, "Child": k.name, "Age": k.age, "Member": k.member, "Days": k.days.join(", "), "Day count": k.days.length,
      "Price per day": p.per, "Total": p.total, "Medical": k.medical, "Allergies": k.allergies, "Medication": k.medication, "Pickup people": cl(b.pickup, 300),
      "Emergency contact": cl(b.emergency, 200), "Photo OK": b.photos ? "Yes" : "No", "Heard about": refBy ? "Referred by " + refBy : cl(b.heard, 120),
      "Notes": (b.marketing === false ? "[No marketing] " : "") + (k.stay ? "[Staying for class: " + k.stay + "] " : "") + cl(b.notes, 400), "Trial offered": k.trial ? "Asked for a free trial before camp" : "", "Source": src(b) };
    out.push(CAMP.headers.map((h) => o[h] == null ? "" : o[h]));
  }
  if (CAMP.live) { // 17 Dec 2026 (Hakan, Mark): no booking without payment. A checkout until Square has it (coTick)
    if (!sqReady() || !(total > 0)) return { ok: false, error: "Sorry, we couldn't open the payment page, so nothing has been booked. Please try again, or call us on (02) 9569 1943." };
    // 22 Dec 2026 (back-button review): Back from Square then "Book and pay" again opens the same checkout, not a second one to pay
    const again = await sameCheckout(mobile, total, out);
    if (again) return { ok: true, id: again.id, total, live: true, share: shareUrl(again.id), pay: again.link, message: "", again: true };
    let link = { url: "", order: "" };
    try { link = await payLink("camp-" + id, id, total, email, mobile); } catch (e) { console.log("camp checkout " + String(e).slice(0, 200)); }
    if (!link.url || !link.order) return { ok: false, error: "Sorry, we couldn't open the payment page, so nothing has been booked. Please try again, or call us on (02) 9569 1943." };
    await sql`insert into ama_os.camp_checkouts (booking_id, at, status, parent, mobile, total, order_id, link, rows) values (${id}, ${now}, 'checkout', ${(first + " " + last).trim()}, ${mobile}, ${total}, ${link.order}, ${link.url}, ${sql.json(out as never)})`;
    try { await ghlContact(first, last, mobile, email, b); } catch (e) { console.log("camp ghl " + String(e).slice(0, 160)); }
    return { ok: true, id, total, live: true, share: shareUrl(id), pay: link.url, message: "" };
  }
  for (const arr of out) { const o: Row = {}; CAMP.headers.forEach((h, j) => { o[h] = arr[j]; }); await addRow(o, "Camp page"); }
  try { if (/@australianmartialarts\.com\.au$/i.test(email)) await ghlContact(first, last, mobile, email, b); } catch (e) { console.log("camp ghl " + String(e).slice(0, 160)); }
  return { ok: true, id, total, live: false, share: shareUrl(id), pay: "", message: "Test booking saved. Payment is not connected yet, so no money was taken and nothing was sent." };
}

// ---------------------------------------------------------------- staff: the camp screen (hub campHub_), the same shape as wave3.campHub
async function resentLog(): Promise<Record<string, { at: string; by: string; result: string }[]>> { const r = await sql`select data from ama_os.cache where key = 'camp_resend'`; return (r[0]?.data ?? {}) as never; }
function coKids(rows: unknown) { const R = (Array.isArray(rows) ? rows : []) as unknown[][], H = CAMP.headers;
  return R.map((r) => ({ first: s(r[H.indexOf("Parent first")]), child: s(r[H.indexOf("Child")]), age: s(r[H.indexOf("Age")]), days: s(r[H.indexOf("Days")]).split(",").map((x) => dayCell(x.trim())).filter(Boolean) })); }
export async function campHub(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  await checkPaidSoon();
  const first = firstOf(me), nm = noMoney(me), { staffList } = await import("./party.ts");
  const [rows, staffRows, appr, logRows, co, rs] = await Promise.all([nativeRows(),
    sql`select emp_id, name, to_char(ymd, 'YYYY-MM-DD') as ymd from ama_os.camp_staff_avail order by updated_at, emp_id, ymd`,
    sql`select emp_id, to_char(ymd, 'YYYY-MM-DD') as ymd from ama_os.camp_roster`,
    sql`select * from ama_os.camp_roster_log order by at desc, id desc limit 40`,
    sql`select * from ama_os.camp_checkouts order by at`, resentLog()]);
  const days = campDays(), showTest = !CAMP.live || !!b.test;
  const avail: Record<string, string[]> = {}; for (const r of staffRows) (avail[s(r.ymd)] ??= []).push(s(r.name));
  const byDay: Record<string, Row[]> = {}; for (const d of days) byDay[d.date] = [];
  let paid = 0, money = 0, nonMembers = 0, kids = 0;
  for (const r of rows) {
    const st = s(r["Status"]), isTest = /^TEST/i.test(st); if (/cancel/i.test(st) || /^held/i.test(st) || (isTest && !showTest)) continue; // 17 Dec 2026 (Hakan): not paid = not booked
    kids++; if (/^paid/i.test(st)) { paid++; money += Number(r["Total"]) || 0; } if (r["Member"] === "No") nonMembers++;
    for (const d of splitDays(r["Days"])) { if (!byDay[d]) continue;
      byDay[d].push({ row: r._row, id: r["Booking ID"], child: r["Child"], age: r["Age"], member: r["Member"], status: st, parent: (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(), mobile: r["Mobile"], medical: r["Medical"], allergies: r["Allergies"], medication: r["Medication"], pickup: r["Pickup people"], emergency: r["Emergency contact"], photo: r["Photo OK"], notes: r["Notes"], instructor: r["Instructor notes"], trial: isoDMMM(r["Trial booked"]), trialOffered: isoDMMM(r["Trial offered"]), stage: r["Follow-up stage"] }); }
  }
  const out = days.map((d) => { const list = byDay[d.date], n = list.length, need = n ? Math.ceil(n / CAMP.ratio) : 0, have = (avail[d.date] || []).length;
    return { ...d, kids: list, count: n, left: Math.max(0, CAMP.cap - n), staffNeeded: need, staffAvailable: avail[d.date] || [], gap: Math.max(0, need - have), alerts: list.filter((k) => k.medical || k.allergies || k.medication).length }; });
  const res: Row = { ok: true, live: CAMP.live, textsOn: CAMP.textsOn, squareReady: sqReady(), days: out, cap: CAMP.cap, ratio: CAMP.ratio, runSheet: CAMP.runSheet, hours: CAMP.hours,
    totals: { children: kids, paid, nonMembers, places: out.reduce((a, d) => a + d.count, 0), capacity: CAMP.cap * out.length } as Row };
  if (!nm) (res.totals as Row).money = money;
  res.coordinator = CAMP.coordinator; res.rosterAdmin = CAMP.rosterAdmins.includes(first); res.staffTextsOn = CAMP.staffTextsOn;
  res.rosterLog = logRows.map((r) => ({ at: dMMMhm(new Date(r.at as string)), by: s(r.by_name), change: s(r.change), staff: s(r.staff), day: dayCell(r.ymd), other: s(r.other), mobile: s(r.mobile), text: s(r.text), sent: s(r.sent) }));
  if (!nm) { // campMoney_
    const C = CAMP.costs; let pd = 0, booked = 0, refunded = 0;
    for (const r of rows) { const st = s(r["Status"]), t = Number(r["Total"]) || 0; if (/^TEST/i.test(st)) continue; if (/^refunded/i.test(st)) refunded += t; else if (/^paid/i.test(st)) pd += t; if (!/cancel|refund|^held/i.test(st)) booked += t; }
    const perDay = out.map((d) => { const K = d.kids, kn = K.filter((k) => !/^TEST/i.test(s(k.status)) && !/cancel|refund/i.test(s(k.status))).length, staff = kn ? Math.max(1, Math.ceil(kn / CAMP.ratio)) : 0;
      const rev = K.reduce((a, k) => { const r = rows.find((x) => x._row === k.row); return a + (r && !/^TEST/i.test(s(r["Status"])) ? (Number(r["Price per day"]) || 0) : 0); }, 0);
      const cost = staff * C.staffHours * C.staffHourly + kn * C.perChildDay + (kn ? C.perDayFixed : 0) + rev * C.squarePct / 100;
      return { date: d.date, label: d.label, kids: kn, staff, revenue: Math.round(rev), cost: Math.round(cost), profit: Math.round(rev - cost) }; });
    const cost = perDay.reduce((a, d) => a + d.cost, 0), rev = perDay.reduce((a, d) => a + d.revenue, 0);
    res.money = { paid: Math.round(pd), booked: Math.round(booked), refunded: Math.round(refunded), revenue: rev, cost, profit: rev - cost, costs: C, perDay };
  }
  { // campStaffGrid_
    const ticks: Record<string, Record<string, number>> = {}, replied: Record<string, number> = {}, ap: Record<string, Record<string, number>> = {};
    for (const r of appr) (ap[s(r.emp_id)] ??= {})[s(r.ymd)] = 1;
    for (const r of staffRows) { const id = s(r.emp_id); replied[id] = 1; (ticks[id] ??= {})[s(r.ymd)] = 1; }
    const staff = (await (await import("./campdep.ts")).campPool()) /* 23 Dec 2026: the hub's partyStaff_ rule (Staff levels), plus the party team */.filter((x) => x.schools.includes(CAMP.school)).map((x) => { const t = ticks[String(x.id)] || {}, a = ap[String(x.id)] || {};
      return { id: x.id, name: x.name, days: days.map((d) => a[d.date] ? 2 : t[d.date] ? 1 : 0), count: Object.keys(t).length, approved: Object.keys(a).length, replied: !!replied[String(x.id)] }; })
      .sort((p, q) => q.count - p.count || p.name.localeCompare(q.name));
    res.staffGrid = { days: days.map((d) => ({ date: d.date, label: d.label })), staff };
  }
  { // campBookingList_ (+ the details for Edit, as AMA OS's screen has them)
    const by: Record<string, Row> = {};
    for (const r of rows) { const st = s(r["Status"]); if (/^TEST/i.test(st) && !showTest) continue; const id = s(r["Booking ID"]);
      const o = by[id] ??= { id, parent: (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(), mobile: r["Mobile"], email: r["Email"], status: st, kids: [], total: 0, owing: 0, ref: r["Payment ref"] || "", at: ISO.test(s(r["At"])) ? isoDMMM(r["At"]) : "" };
      (o.kids as Row[]).push({ row: r._row, child: r["Child"], days: s(r["Days"]), count: r["Day count"], ed: Object.fromEntries(["Parent first", "Parent last", "Mobile", "Email", "Child", "Age", "Member", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK"].map((k) => [k, k === "Mobile" ? s(r[k]).replace(/^(?=4)/, "0") : s(r[k])])) });
      o.total = Number(o.total) + (Number(r["Total"]) || 0);
      if (r["Top-up ref"] && !r["Top-up paid at"]) o.owing = Number(o.owing) + (Number(r["Top-up owing"]) || 0); }
    res.bookings = Object.values(by).map((o) => { if (nm) { delete o.total; delete o.owing; } return o; }).reverse();
  }
  { // 18 Dec 2026 (Mark): incomplete bookings (started, not paid) with the resend button
    res.incomplete = co.filter((c) => /^checkout/i.test(s(c.status)) || /^not paid/i.test(s(c.status))).map((c) => { const K = coKids(c.rows), atIso = c.at ? new Date(c.at as string).toISOString() : "";
      return { id: s(c.booking_id), parent: s(c.parent), mobile: s(c.mobile), total: nm ? undefined : Number(c.total) || 0, at: atIso ? isoDMMM(atIso) : "", atIso,
        open: /^checkout/i.test(s(c.status)), status: /^checkout/i.test(s(c.status)) ? "Not paid yet" : "Closed after 7 days (link no longer booked)", kids: K.map((k) => ({ child: k.child, age: k.age, days: k.days })),
        days: [...new Set(K.flatMap((k) => k.days))].sort(), reminded: s(c.reminded), resent: rs[s(c.booking_id)] ?? [], hasLink: !!s(c.link) }; })
      .sort((x, y) => (x.open === y.open ? 0 : x.open ? -1 : 1) || s(y.atIso).localeCompare(s(x.atIso)));
  }
  { const n: Record<string, number> = {}; for (const r of rows) { const m = /^Referred by (\w+) \((.*)\)/.exec(s(r["Heard about"])); if (m) { const k = m[2] + " (" + m[1] + ")"; n[k] = (n[k] || 0) + 1; } }
    res.referrals = Object.keys(n).map((k) => ({ who: k, children: n[k] })).sort((p, q) => q.children - p.children); }
  res.native = true;
  return res;
}

// ---------------------------------------------------------------- staff actions (hub campUpdate_, campEdit_, campMove_, campCash_, campAddDay_, campRefund_ ...)
const rowOf = async (row: number) => { const r = await sql`select * from ama_os.camp_bookings where row_no = ${row}`; return r.length ? asHub(r[0]) : null; };
export async function campUpdate(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const allowed = ["Status", "Instructor notes", "Trial offered", "Trial booked", "Follow-up stage", "Notes"], r = await rowOf(Number(b.row));
  if (!r) return { ok: false, error: "Booking not found." };
  const f: Row = {}; for (const k of Object.keys((b.set ?? {}) as Row)) if (allowed.includes(k)) f[k] = s(((b.set ?? {}) as Row)[k]).slice(0, 1000);
  await setRows({ row: r._row }, f, me.name);
  return { ok: true };
}
export async function campEdit(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const PARENT = ["Parent first", "Parent last", "Mobile", "Email"], CHILD = ["Child", "Age", "Member", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK"];
  const set = (b.set ?? {}) as Row, keys = Object.keys(set).filter((k) => PARENT.includes(k) || CHILD.includes(k)), note = s(b.note).trim().slice(0, 500);
  if (!keys.length && !note) return { ok: false, error: "Nothing to change." };
  const val: Record<string, string> = {}; for (const k of keys) val[k] = s(set[k]).trim().slice(0, 500);
  if ("Mobile" in val) { val.Mobile = val.Mobile.replace(/\D/g, "").replace(/^61(?=4)/, "0"); if (!/^04\d{8}$/.test(val.Mobile)) return { ok: false, error: "Please enter an Australian mobile number, like 0412 345 678 (the camp texts go to it)." }; }
  if ("Email" in val) val.Email = val.Email.toLowerCase();
  if ("Email" in val && val.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.Email)) return { ok: false, error: "That email does not look right." };
  if ("Child" in val && !val.Child) return { ok: false, error: "The child needs a name." };
  if ("Parent first" in val && !val["Parent first"]) return { ok: false, error: "The parent needs a first name." };
  if ("Age" in val && val.Age) { const n = Number(val.Age); if (!(n >= CAMP.minAge && n <= CAMP.maxAge && Math.floor(n) === n)) return { ok: false, error: "Age must be " + CAMP.minAge + " to " + CAMP.maxAge + "." }; }
  if ("Member" in val && !["Yes", "No", "Not sure", ""].includes(val.Member)) return { ok: false, error: "Member must be Yes, No or Not sure." };
  if ("Photo OK" in val && !["Yes", "No", ""].includes(val["Photo OK"])) return { ok: false, error: "Photo OK must be Yes or No." };
  const r = await rowOf(Number(b.row)); if (!r) return { ok: false, error: "Booking not found." };
  const id = s(r["Booking ID"]); if (b.id && s(b.id) !== id) return { ok: false, error: "The bookings changed: refresh and try again." };
  const fam = (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub), changed: string[] = [], per = new Map<number, Row>();
  for (const k of keys) { const targets = PARENT.includes(k) ? fam : [r]; let any = false;
    for (const x of targets) { const cur = k === "Mobile" ? s(x[k]).replace(/^(?=4)/, "0") : s(x[k]); if (cur !== val[k]) { const f = per.get(x._row) ?? {}; f[k] = val[k]; per.set(x._row, f); any = true; } }
    if (any) changed.push(k); }
  if (changed.length || note) { const f = per.get(r._row) ?? {}; f["Notes"] = (s(r["Notes"]) + " [Edited by " + me.name + " " + dMMM(new Date()) + (changed.length ? ": " + changed.join(", ") : "") + (note ? " - " + note : "") + "]").trim(); per.set(r._row, f); }
  for (const [rr, f] of per) await setRows({ row: rr }, f, me.name);
  return { ok: true, changed };
}
export async function campMove(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const r = await rowOf(Number(b.row)); if (!r) return { ok: false, error: "Booking not found." };
  const valid = new Set(campDays().map((d) => d.date)), days = [...new Set(((Array.isArray(b.days) ? b.days : []) as unknown[]).map(s))].filter((d) => valid.has(d)).sort();
  const was = s(r["Days"]), count = Number(r["Day count"]) || 0;
  if (days.length !== count) return { ok: false, error: "Pick exactly " + count + " day" + (count === 1 ? "" : "s") + " (same number as booked, so the price stays the same)." };
  const tk = taken(await nativeRows()), full = days.filter((d) => !was.includes(d) && (tk[d] || 0) >= CAMP.cap);
  if (full.length && CAMP.live) return { ok: false, error: "Full: " + full.join(", ") };
  await setRows({ row: r._row }, { "Days": days.join(", "), "Notes": (s(r["Notes"]) + " [Moved by " + me.name + " " + dMMM(new Date()) + ": was " + was + "]").trim() }, me.name);
  return { ok: true };
}
/** 27 Nov 2026 (Hakan): cash for walk-ins. Marks the booking paid and sends the usual confirmation. */
export async function campCash(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const id = s(b.id); if (!id) return { ok: false, error: "No booking." };
  let n = 0, bad = "";
  for (const r of (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub)) {
    const st = s(r["Status"]); if (/^(paid|refunded|cancelled)/i.test(st)) { bad = st; continue; }
    await setRows({ row: r._row }, { "Status": "paid", "Paid at": new Date(), "Payment ref": "Cash, taken by " + me.name }, me.name); n++; }
  if (!n) return { ok: false, error: bad ? "That booking is already " + bad + "." : "Booking not found." };
  try { await afterPaid(id); } catch (e) { console.log("camp afterPaid " + String(e).slice(0, 160)); }
  return { ok: true, children: n };
}
/** 23 Dec 2026 (Tate): comp a held booking (free place): Mark, Hakan and Tate only, with a reason. It is a paid booking at $0, so the children
 *  take their places and count for staffing, and nothing is added to revenue; the old price and the reason go in Notes. Same as the hub's campComp_. */
export async function campComp(me: Me, b: Row) {
  if (!["mark", "hakan", "tate"].includes(s(me.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Only Mark, Hakan and Tate can comp a camp booking." };
  const id = s(b.id), why = s(b.reason).trim().slice(0, 200); if (!id) return { ok: false, error: "No booking." };
  if (why.length < 3) return { ok: false, error: "Say why it's comped (for example: staff child, prize, making up for a problem)." };
  let n = 0, bad = "";
  for (const r of (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub)) {
    const st = s(r["Status"]); if (/^(paid|refunded|cancelled)/i.test(st)) { bad = st; continue; }
    await setRows({ row: r._row }, { "Status": "paid (comp)", "Paid at": new Date(), "Payment ref": "Comp by " + me.name, "Price per day": 0, "Total": 0,
      "Notes": (s(r["Notes"]) ? s(r["Notes"]) + " | " : "") + "Comped by " + me.name + " (was $" + (Number(r["Total"]) || 0) + "): " + why }, me.name); n++; }
  if (!n) return { ok: false, error: bad ? "That booking is already " + bad + "." : "Booking not found." };
  try { await afterPaid(id); } catch (e) { console.log("camp afterPaid " + String(e).slice(0, 160)); }
  return { ok: true, children: n };
}
/** 2 Dec 2026 (Tate): add camp days to a child, re-price the whole booking, and a payment link for the difference (hub campAddDay_). */
export async function campAddDay(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const id = s(b.id).trim(), child = s(b.child).trim();
  let add = (Array.isArray(b.days) && b.days.length ? b.days : (b.day ? [b.day] : [])) as unknown[];
  let ad = add.map((d) => s(d).trim()).filter(Boolean);
  if (!id) return { ok: false, error: "Need the booking." };
  const valid = new Map(campDays().map((d) => [d.date, d]));
  const all = (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub);
  const r = all.find((x) => !child || s(x["Child"]).trim().toLowerCase() === child.toLowerCase()); if (!r) return { ok: false, error: "Booking not found." };
  const days = splitDays(r["Days"]), paidNow = /^paid/i.test(s(r["Status"]));
  const exOwe = (r["Top-up ref"] && !r["Top-up paid at"]) ? (Number(r["Top-up owing"]) || 0) : 0;
  if (!ad.length) return { ok: true, preview: true, child: s(r["Child"]), paid: paidNow, owing: exOwe, booked: days.map((d) => ({ date: d, label: valid.get(d)?.label || d })), count: days.length, per: Number(r["Price per day"]) || 0, total: Number(r["Total"]) || 0 };
  ad = ad.filter((x, k, a) => a.indexOf(x) === k); add = ad;
  const bad = ad.filter((d) => !valid.has(d)); if (bad.length) return { ok: false, error: "Not a camp day: " + bad.join(", ") };
  const already = ad.filter((d) => days.includes(d)); if (already.length) return { ok: false, error: "Already booked for " + already.map((d) => valid.get(d)?.label || d).join(", ") + "." };
  if (CAMP.live) { const tk = taken(await nativeRows()), full = ad.filter((d) => (tk[d] || 0) >= CAMP.cap);
    if (full.length) return { ok: false, error: full.map((d) => valid.get(d)?.label || d).join(", ") + (full.length > 1 ? " are" : " is") + " full." }; }
  const newDays = days.concat(ad).sort(), bookedOn = r["At"] ? new Date(s(r["At"])) : new Date(), p = price(newDays.length, bookedOn), oldTotal = Number(r["Total"]) || 0;
  await setRows({ row: r._row }, { "Days": newDays.join(", "), "Day count": newDays.length, "Price per day": p.per, "Total": p.total }, me.name);
  const addedLabels = ad.map((d) => valid.get(d)?.label || d).join(", ");
  if (paidNow) {
    const owing = Math.max(0, (p.total - oldTotal) + exOwe);
    if (owing <= 0) return { ok: true, added: ad, label: addedLabels, total: p.total, per: p.per, paid: true, owing: 0, message: "Added " + addedLabels + ". Booking is now $" + p.total + " at $" + p.per + "/day — already covered, nothing more to collect." };
    let topup = "";
    if (sqReady()) { try { const l = await payLink("camp-" + id + "-topup-" + Math.round(owing * 100), id, owing, s(r["Email"]), s(r["Mobile"]), { name: "AMA Holiday Ninja Camp - extra day (booking " + id + ")", description: "AMA Holiday Camp " + id + " - extra day", note: "Holiday camp extra day " + id });
      if (l.order) await sql`update ama_os.camp_bookings set topup_ref = ${l.order}, topup_paid_at = null, topup_owing = ${owing}, updated_at = now(), updated_by = ${me.name} where row_no = ${r._row}`; topup = l.url; }
      catch (e) { console.log("camp topup link " + String(e).slice(0, 160)); } }
    const msg = topup ? "Added " + addedLabels + ". Booking is now $" + p.total + " at $" + p.per + "/day. Send the link below for the $" + owing + " owing."
      : "Added " + addedLabels + ". Booking is now $" + p.total + ", so $" + owing + " is owing (Square not connected — collect at the desk).";
    return { ok: true, added: ad, label: addedLabels, total: p.total, per: p.per, paid: true, owing, pay: topup, message: msg };
  }
  const bookingTotal = all.reduce((a, x) => a + (x._row === r._row ? p.total : (Number(x["Total"]) || 0)), 0);
  let link = "";
  if (sqReady() && bookingTotal > 0) { try { const l = await payLink("camp-" + id + "-" + Math.round(bookingTotal * 100), id, bookingTotal, s(r["Email"]), s(r["Mobile"]));
    await sql`update ama_os.camp_bookings set payment_ref = ${l.order}, updated_at = now() where booking_id = ${id}`; link = l.url; } catch (e) { console.log("camp pay link " + String(e).slice(0, 160)); } }
  return { ok: true, added: ad, label: addedLabels, total: bookingTotal, per: p.per, paid: false, pay: link, message: "Added " + addedLabels + ". Booking is now $" + bookingTotal + " (this child $" + p.total + " at $" + p.per + "/day)." };
}
/** Refund TRACKING only (hub campRefund_): the money is refunded by Hakan in Square; this only records the steps. */
export async function campRefund(me: Me, b: Row) {
  if (!isMgmt(me) || noMoney(me)) return { ok: false, error: "Only management with money access can do refunds." };
  const step = s(b.step), id = s(b.id); if (!id) return { ok: false, error: "No booking." };
  const label = step === "done" ? "refunded" : step === "request" ? "cancelled - refund due" : ""; if (!label) return { ok: false, error: "Unknown step." };
  let n = 0;
  for (const r of (await sql`select * from ama_os.camp_bookings where booking_id = ${id} order by row_no`).map(asHub)) {
    await setRows({ row: r._row }, { "Status": label, "Notes": (s(r["Notes"]) + " [" + label + " by " + me.name + " " + dMMM(new Date()) + (b.reason ? ": " + s(b.reason).slice(0, 200) : "") + "]").trim() }, me.name); n++; }
  return n ? { ok: true, status: label } : { ok: false, error: "Booking not found." };
}
/** The Square key is a Supabase secret in AMA OS (SQUARE_TOKEN); it isn't pasted in from a screen (hub campSquareSet_). */
export async function campSquare(me: Me) {
  if (!isMgmt(me) || noMoney(me)) return { ok: false, error: "Only management with money access can connect Square." };
  return { ok: false, error: "In AMA OS, Square is connected with its own key (a Supabase secret). Ask Tate to change it." };
}
/** Send a family the booking link by text (hub campLink_). preview: the text, nothing sent. */
export async function campLink(me: Me, b: Row) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const first = s(b.first).replace(/[^A-Za-z' -]/g, "").trim().slice(0, 30), text = linkText(first);
  if (b.preview) return { ok: true, text, link: CAMP.pageUrl, on: CAMP.linkTextOn };
  if (!CAMP.linkTextOn) return { ok: false, error: "The booking link text is waiting for Mark to approve the wording. Copy the link and send it yourself for now.", text, link: CAMP.pageUrl };
  const S = await import("./send.ts"), to = S.e164(b.mobile); if (!to) return { ok: false, error: "Type a mobile number." };
  if (!(await canSend("camp_texts"))) return { ok: false, error: "AMA OS isn't sending camp texts yet. Copy the link and send it yourself.", text, link: CAMP.pageUrl };
  let cid = await S.contactByPhone(to);
  if (!cid) { try { const up = await S.ghlPost("/contacts/upsert", { locationId: LOC, firstName: first || undefined, phone: to, tags: ["holiday camp link"], source: "AMA OS - holiday camp link" }); cid = s((up.json.contact as Row)?.id); } catch { /* below */ } }
  if (!cid) return { ok: false, error: "Could not add that mobile in GHL. Copy the link and send it yourself." };
  const r = await campSend("camp:link:" + to + ":" + Date.now(), "link", "sms", to, "", S.smsClean(text), () => S.sendSms(to, text));
  return /^sent/.test(r) ? { ok: true, sent: true } : { ok: false, error: "The text did not send. Copy the link and send it yourself." };
}
/** The camp texts exactly as families and staff get them (hub campTexts_). */
export async function campTexts(me: Me) {
  if (!canSee(me)) return { ok: false, error: "Management only." };
  const { smsClean } = await import("./send.ts");
  const ex = [{ "Booking ID": "HC1127EXAMPLE", "Parent first": "Sarah", "Parent last": "Smith", Mobile: "0400 000 000", Child: "Leo Smith", Age: 7, Member: "No", Days: "2027-01-04, 2027-01-05, 2027-01-08", Medical: "", Allergies: "Peanuts", Medication: "", "Trial offered": "Asked for a free trial before camp", Total: 240 }];
  const d = campDays().find((x) => new Date(x.date + "T12:00:00Z").getUTCDay() === 5)!;
  return { ok: true, on: { parent: CAMP.parentTextsOn, staff: CAMP.staffAlertOn, remind: CAMP.remindOn, email: CAMP.emailOn, checkoutRemind: CAMP_CO.remindOn, owned: await canSend("camp_texts") }, email: emailText(ex),
    confirm: smsClean(confirmText(ex)), remind: smsClean(remindText("Sarah", ["Leo"], d)), staff: smsClean(staffText(ex)),
    checkoutRemind: smsClean(coRemindText({ total: 240, link: "https://square.link/u/EXAMPLE", rows: [CAMP.headers.map((h) => h === "Parent first" ? "Sarah" : h === "Child" ? "Leo Smith" : "")] })), link: smsClean(linkText("Sarah")) };
}
/** Resend the payment link to one unpaid checkout or all of them (AMA OS's resend button, now on AMA OS's own checkouts). */
export async function campResend(me: Me, b: Row) {
  if (!canSee(me) && !rosterAdmin(me)) return { ok: false, error: "Only management can resend camp payment links." };
  const co = (await sql`select * from ama_os.camp_checkouts where status ilike 'checkout%' and link <> '' order by at`).filter((c) => b.all ? true : s(c.booking_id) === s(b.id));
  if (!co.length) return { ok: false, error: b.all ? "There are no unpaid bookings with a payment link." : "That booking is paid, closed or has no payment link." };
  const texts = co.map((c) => ({ id: s(c.booking_id), parent: s(c.parent), mobile: s(c.mobile), text: coRemindText(c) }));
  if (b.preview) return { ok: true, texts };
  const { sendSms } = await import("./send.ts"), log = await resentLog(), out: Row[] = [];
  for (const t of texts) { const r = await sendSms(t.mobile, t.text).catch((e) => "failed - " + String(e).slice(0, 80)); // a staff member's own send, as AMA OS's resend button already does today
    (log[t.id] ??= []).unshift({ at: new Date().toISOString(), by: me.name, result: r }); out.push({ id: t.id, parent: t.parent, result: r }); }
  await sql`insert into ama_os.cache (key, data, at) values ('camp_resend', ${sql.json(log as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, sent: out.filter((x) => /^sent/.test(s(x.result))).length, results: out };
}

// ---------------------------------------------------------------- roster (hub campApprove_, campSwap_, campRosterNotify_) and staff availability (campStaff_)
async function staffById(emp: number): Promise<{ id: number; name: string } | null> {
  const { meta } = await import("./deputy.ts"), p = (await meta().catch(() => ({ people: [] as { id: number; name: string }[] }))).people.find((x) => x.id === emp);
  if (p) return p;
  const q = (await (await import("./campdep.ts")).campPool()).find((x) => x.id === emp); return q ? { id: q.id, name: q.name } : null; // 23 Dec 2026: same pool as the staff grid
}
async function rosterNotify(me: Me, st: { id: number; name: string }, day: string, change: string, other: string) {
  const d = campDays().find((x) => x.date === day) || { label: day, theme: "" }, first = st.name.split(" ")[0], by = s(me.name || CAMP.coordinator).split(" ")[0];
  const on = change === "added" || change === "swapped on", text = rosterText(on, first, d);
  const { staffMobile, sendSms } = await import("./send.ts"), mob = await staffMobile(st.name).catch(() => ""); let sent = "not sent (texts off)";
  if (CAMP.staffTextsOn && mob && await canSend("camp_texts")) { try { sent = /^sent/.test(await sendSms(mob, text)) ? "sent" : "failed"; } catch { sent = "failed"; } }
  await sql`insert into ama_os.camp_roster_log (by_name, change, staff, ymd, other, mobile, text, sent) values (${by}, ${change}, ${st.name}, ${day}, ${other}, ${mob}, ${text}, ${sent})`.catch(() => {});
}
export async function campApprove(me: Me, b: Row, quiet = false): Promise<Row> {
  if (!rosterAdmin(me)) return { ok: false, error: "Only " + CAMP.rosterAdmins.map((x) => x[0].toUpperCase() + x.slice(1)).join(" and ") + " can change the camp roster." };
  const emp = Number(b.emp), day = s(b.day), on = !!b.on; if (!emp || !campDays().some((d) => d.date === day)) return { ok: false, error: "Pick a staff member and a camp day." };
  const st = await staffById(emp); if (!st) return { ok: false, error: "Staff member not found." };
  await sql.begin(async (q) => {
    await q`delete from ama_os.camp_roster where emp_id = ${emp} and ymd = ${day}`;
    if (on) { await q`insert into ama_os.camp_roster (emp_id, name, ymd, approved_by, at) values (${emp}, ${st.name}, ${day}, ${me.name}, now())`;
      await q`insert into ama_os.camp_staff_avail (emp_id, name, ymd, available, updated_at) values (${emp}, ${st.name}, ${day}, 'Yes', now()) on conflict (emp_id, ymd) do nothing`; } // approving also marks them available that day
  });
  if (!quiet) await rosterNotify(me, st, day, on ? "added" : "removed", "");
  return { ok: true };
}
export async function campSwap(me: Me, b: Row): Promise<Row> {
  if (!rosterAdmin(me)) return campApprove(me, b);
  const out = Number(b.out), inn = Number(b["in"]), day = s(b.day);
  if (!out || !inn || out === inn) return { ok: false, error: "Pick who is coming off and who is going on." };
  const a = await staffById(out), c = await staffById(inn); if (!a || !c) return { ok: false, error: "Staff member not found." };
  let r = await campApprove(me, { emp: out, day, on: false }, true); if (!r.ok) return r;
  r = await campApprove(me, { emp: inn, day, on: true }, true); if (!r.ok) return r;
  await rosterNotify(me, a, day, "swapped off", c.name); await rosterNotify(me, c, day, "swapped on", a.name);
  return { ok: true };
}
async function availFor(st: { id: number; name: string }, b: Row): Promise<Row> {
  const days = campDays(), locked = new Set((await sql`select to_char(ymd, 'YYYY-MM-DD') as d from ama_os.camp_roster where emp_id = ${st.id}`).map((r) => s(r.d)));
  if (b.save) {
    const want = new Set(((Array.isArray(b.yes) ? b.yes : []) as unknown[]).map(s)); for (const d of locked) want.add(d); // approved days are locked in (Mark, 9 Nov)
    await sql.begin(async (q) => { await q`delete from ama_os.camp_staff_avail where emp_id = ${st.id}`;
      for (const d of days) if (want.has(d.date)) await q`insert into ama_os.camp_staff_avail (emp_id, name, ymd, available, updated_at) values (${st.id}, ${st.name}, ${d.date}, 'Yes', now())`; });
    return { ok: true, saved: want.size };
  }
  const mine = new Set((await sql`select to_char(ymd, 'YYYY-MM-DD') as d from ama_os.camp_staff_avail where emp_id = ${st.id}`).map((r) => s(r.d)));
  return { ok: true, name: st.name, coordinator: CAMP.coordinator, days: days.map((d) => ({ date: d.date, label: d.label, theme: d.theme, yes: mine.has(d.date) || locked.has(d.date), locked: locked.has(d.date) })) };
}
/** Signed in (Instructor Hub, My availability: camps): the person signed in, matched to Deputy by name. */
export async function campStaffMine(name: string, b: Row) {
  const { meta } = await import("./deputy.ts"), people = (await meta()).people, n = s(name).trim().toLowerCase(), f = n.split(" ")[0];
  const one = people.filter((x) => x.name.toLowerCase().split(" ")[0] === f), me = people.find((x) => x.name.toLowerCase() === n) || (one.length === 1 ? one[0] : undefined);
  if (!me) return { ok: false, error: "Your name does not match a Deputy staff name. Ask Busra to check it." };
  return availFor(me, b);
}
/** Public with a personal link (AMA OS's staff links, ama_os.party_staff_tokens). */
export async function campStaffPublic(b: Row) {
  const t = s(b.t).replace(/[^a-f0-9]/g, ""), r = t ? await sql`select emp_id from ama_os.party_staff_tokens where token = ${t}` : [];
  const st = r.length ? await staffById(Number(r[0].emp_id)) : null; if (!st) return { ok: false, error: "This link is not active. Ask Busra for a new one." };
  return availFor(st, b);
}

// ---------------------------------------------------------------- amaos-dash: every camp kind, once the switch is on
export const CAMP_KINDS = ["camphub", "campupdate", "campedit", "campmove", "campcash", "campcomp", "campaddday", "camprefund", "campapprove", "campswap", "camplink", "camptexts", "campresend", "campsquare"];
export async function campKind(kind: string, me: Me, b: Row): Promise<Row> {
  switch (kind) {
    case "camphub": return await campHub(me, b);
    case "campupdate": return await campUpdate(me, b);
    case "campedit": return await campEdit(me, b);
    case "campmove": return await campMove(me, b);
    case "campcash": return await campCash(me, b);
    case "campcomp": return await campComp(me, b);
    case "campaddday": return await campAddDay(me, b);
    case "camprefund": return await campRefund(me, b);
    case "campapprove": return await campApprove(me, b);
    case "campswap": return await campSwap(me, b);
    case "camplink": return await campLink(me, b);
    case "camptexts": return await campTexts(me);
    case "campresend": return await campResend(me, b);
    case "campsquare": return await campSquare(me);
  }
  return { ok: false, error: "Not available in AMA OS yet." };
}

// ---------------------------------------------------------------- the copy from the hub (refresh 'campimport') and the check (refresh 'campcompare')
/** Copies the hub's camp tabs (ama_os.mirror, with AMA OS's changes still waiting in the outbox) into the tables. Writes only AMA OS's
 *  tables. While the switch is off it REPLACES the copy (safe to run any number of times). Once it is on it refuses, unless force:
 *  then it only ADDS bookings (by Booking ID + child) and checkouts (by Booking ID) that AMA OS doesn't have, so nothing made in AMA OS is lost. */
export async function campImport(force = false) {
  const on = await campOn(true); if (on && !force) return { ok: false, error: "The camp is run by AMA OS now: a full copy from the hub would overwrite it. Use campimport:force to add only what's missing." };
  const { tab } = await import("./wave1.ts");
  const [bk, co, st, ro, lg, pend] = await Promise.all([tab("Camp bookings", "Booking ID"), tab("Camp checkouts", "Booking ID").catch(() => [] as HRow[]), tab("Camp staff", "Emp ID").catch(() => [] as HRow[]),
    tab("Camp roster", "Emp ID").catch(() => [] as HRow[]), tab("Camp roster log", "At").catch(() => [] as HRow[]),
    sql`select count(*)::int as n, count(*) filter (where op = 'add')::int as adds from ama_os.hub_outbox where tab like 'Camp %' and done_at is null`]);
  const bkRows = bk.filter((r) => s(r["Booking ID"]).trim());
  const coVal = (c: Row) => { let rows: unknown = []; try { rows = JSON.parse(s(c["Rows"]) || "[]"); } catch { rows = []; }
    const at = dbVal("At", "ts", c["At"]), done = dbVal("At", "ts", c["Done at"]);
    return { booking_id: s(c["Booking ID"]), at: at ?? new Date(), status: s(c["Status"]) || "checkout", parent: s(c["Parent"]), mobile: s(c["Mobile"]).replace(/^'/, ""), total: dbVal("Total", "n", c["Total"]),
      order_id: s(c["Order id"]), link: s(c["Link"]), rows, reminded: s(c["Reminded"]), done_at: done, hub_row: c._row || null }; };
  const n = { bookings: 0, checkouts: 0, staff: 0, roster: 0, log: 0, skipped: 0 };
  await sql.begin(async (q) => {
    if (!on) { await q`delete from ama_os.camp_bookings where hub_row is not null`; await q`delete from ama_os.camp_checkouts`; await q`delete from ama_os.camp_staff_avail`; await q`delete from ama_os.camp_roster`; await q`delete from ama_os.camp_roster_log`; }
    const have = new Set(on ? (await q`select booking_id, lower(trim(child)) as c from ama_os.camp_bookings`).map((r) => s(r.booking_id) + "|" + s(r.c)) : []);
    const haveCo = new Set(on ? (await q`select booking_id from ama_os.camp_checkouts`).map((r) => s(r.booking_id)) : []);
    for (const r of bkRows) {
      if (on && have.has(s(r["Booking ID"]).trim() + "|" + s(r["Child"]).trim().toLowerCase())) { n.skipped++; continue; }
      const v: Row = { ...dbFields(r), updated_by: "hub copy" }; for (const [, c, t] of COLS) if (t === "t" && v[c] == null) v[c] = "";
      v.booking_id = s(r["Booking ID"]).trim();
      if (r._row > 0 && !(on && (await q`select 1 from ama_os.camp_bookings where row_no = ${r._row} or hub_row = ${r._row}`).length)) { v.row_no = r._row; v.hub_row = r._row; }
      await q`insert into ama_os.camp_bookings ${q(v as never)}`; n.bookings++;
    }
    for (const c of co) { if (!s(c["Booking ID"])) continue; if (on && haveCo.has(s(c["Booking ID"]))) { n.skipped++; continue; }
      const v = coVal(c);
      await q`insert into ama_os.camp_checkouts (booking_id, at, status, parent, mobile, total, order_id, link, rows, reminded, done_at, hub_row)
        values (${v.booking_id}, ${v.at as Date}, ${v.status}, ${v.parent}, ${v.mobile}, ${v.total as number | null}, ${v.order_id}, ${v.link}, ${q.json(v.rows as never)}, ${v.reminded}, ${v.done_at as Date | null}, ${(v.hub_row as number | null) ?? null})
        on conflict (booking_id) do nothing`; n.checkouts++; }
    if (!on) {
      for (const r of st) { const id = Number(r["Emp ID"]), d = dayCell(r["Day"]); if (!id || !/^\d{4}-\d\d-\d\d$/.test(d)) continue;
        await q`insert into ama_os.camp_staff_avail (emp_id, name, ymd, available, updated_at) values (${id}, ${s(r["Name"])}, ${d}, ${s(r["Available"]) || "Yes"}, ${(dbVal("At", "ts", r["Updated at"]) as Date | null) ?? new Date()}) on conflict (emp_id, ymd) do nothing`; n.staff++; }
      for (const r of ro) { const id = Number(r["Emp ID"]), d = dayCell(r["Day"]); if (!id || !/^\d{4}-\d\d-\d\d$/.test(d)) continue;
        await q`insert into ama_os.camp_roster (emp_id, name, ymd, approved_by, at) values (${id}, ${s(r["Name"])}, ${d}, ${s(r["Approved by"])}, ${(dbVal("At", "ts", r["At"]) as Date | null) ?? new Date()}) on conflict (emp_id, ymd) do nothing`; n.roster++; }
      for (const r of lg) { await q`insert into ama_os.camp_roster_log (at, by_name, change, staff, ymd, other, mobile, text, sent, hub_row) values (${(dbVal("At", "ts", r["At"]) as Date | null) ?? new Date()}, ${s(r["By"])}, ${s(r["Change"])}, ${s(r["Staff"])}, ${dayCell(r["Day"])}, ${s(r["Other"])}, ${s(r["Mobile"])}, ${s(r["Text"])}, ${s(r["Sent"])}, ${r._row || null}) on conflict (hub_row) do nothing`; n.log++; }
    }
  });
  // new AMA OS rows never take a hub row number
  await sql`select setval('ama_os.camp_bookings_row_seq', greatest(100000, (select coalesce(max(row_no), 0) + 1 from ama_os.camp_bookings)), false)`;
  const p = pend[0] as Row;
  return { ok: true, mode: on ? "added missing (switch on)" : "replaced (switch off)", ...n, outboxPending: Number(p?.n) || 0, outboxAdds: Number(p?.adds) || 0,
    note: Number(p?.adds) ? "Some camp bookings added at the door are still waiting for the hub: run the import again once the hub has copied them." : "" };
}
/** Read-only: the staff screen built from AMA OS's tables and from the hub's copy (wave3), side by side. Saved in ama_os.cache 'campcompare'. */
export async function campCompare() {
  const me = { name: "Mark Loughran", first: "mark", hubRole: "owner" }, W = await import("./wave3.ts");
  let nat: Row, hub: Row;
  try { [nat, hub] = await Promise.all([campHub(me, {}) as Promise<Row>, W.campHub(me, { _dev: true }) as Promise<Row>]); }
  catch (e) { const out = { ok: false, error: String((e as Error)?.stack ?? e).slice(0, 600), at: new Date().toISOString() }; await sql`insert into ama_os.cache (key, data, at) values ('campcompare', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return out; }
  const sum = (x: Row) => { const D = (x.days ?? []) as Row[], B = (x.bookings ?? []) as Row[];
    return { children: (x.totals as Row)?.children, paid: (x.totals as Row)?.paid, money: (x.totals as Row)?.money, places: (x.totals as Row)?.places, bookings: B.length, bookingChildren: B.reduce((a, b) => a + ((b.kids as unknown[]) ?? []).length, 0),
      paidTotal: (x.money as Row)?.paid, perDay: Object.fromEntries(D.map((d) => [s(d.date), Number(d.count) || 0])), incomplete: ((x.incomplete ?? []) as unknown[]).length, rosterLog: ((x.rosterLog ?? []) as unknown[]).length,
      staffApproved: (((x.staffGrid as Row)?.staff ?? []) as Row[]).reduce((a, p) => a + (Number(p.approved) || 0), 0) }; };
  const norm = (v: unknown): unknown => Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Row).map(([k, x]) => [k, norm(x)])) : v == null ? "" : s(v);
  const a = sum(nat), b = sum(hub), diffs = W.compare(norm(nat), norm(hub), ["native", "squareReady", "savedCopy", "savedAge"]);
  const dayDiff = Object.keys({ ...a.perDay, ...b.perDay }).filter((d) => (a.perDay as Record<string, number>)[d] !== (b.perDay as Record<string, number>)[d]).map((d) => d + ": os " + ((a.perDay as Record<string, number>)[d] ?? 0) + ", hub " + ((b.perDay as Record<string, number>)[d] ?? 0));
  const out = { ok: true, same: !diffs.length, at: new Date().toISOString(), os: { ...a, perDay: undefined }, hub: { ...b, perDay: undefined }, dayDiff, diffs: diffs.slice(0, 25), switchOn: await campOn(true) };
  await sql`insert into ama_os.cache (key, data, at) values ('campcompare', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}
