// Wave 3 (14 Dec 2026, Mark: "a large build overnight"): more hub screens that only show information, built by AMA OS itself.
// Each one goes live on its own only after AMA OS's answer matches the hub's answer, checked side by side as Mark (w3Check, run by the
// scheduled refresh). While they differ, or if the native read fails, the hub keeps doing it. The check stores only where the answers
// differ (the path and the kind of value), never the values themselves. Anything that texts or emails stays with the hub.
import { sql } from "./amaos.ts";
import { absentList, ABSC } from "./wave1.ts";
import { promoRead } from "./promos.ts";
import { prepList, prepView } from "./prep.ts";
import { gmoney, gnums, gradePace } from "./grading.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export type Me = { name: string; first: string; hubRole: string };
const MGMT_VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"]; // hub MGMT.viewers
const CAMP_VIEW = [...MGMT_VIEW, "bianca"]; // 22 Dec 2026 (Tate: "give bianca access to school holiday camp")

// ---------- absentee videos (hub absVideoList_): the instructor-video stage of the absent list, with the script in the viewer's name
export async function absVideo(me: Me) {
  const r = await absentList({ name: me.name }, { dry: true, noReplies: true }) as unknown as { items: Row[] };
  const items = r.items.filter((x) => x.group === "instructor").sort((a, b) => (Number(b.days) || 0) - (Number(a.days) || 0) || (Number((a as { _ord?: number })._ord) - Number((b as { _ord?: number })._ord)));
  for (const x of items) {
    delete x.rank; delete x.replied; delete x.replyOpen; delete x.email;
    x.note = s(x.stageText);
    const M = x.members as Row[];
    x.script = ABSC.videoScript.replace("{parent}", x.adult ? s(M[0].first) : (s(x.parent).split(" ")[0] || "there")).replace("{instructor}", me.name.split(" ")[0]).replace("{school}", s(x.school)).replace("{student}", M.map((m) => s(m.first)).join(" and "));
  }
  return { ok: true, items };
}

// ---------- Little Dragons grading list (hub ldg_ act list); every other act (nominate, decide, send to the Toolkit...) stays with the hub
import { tab } from "./wave1.ts";
const LDG = { day: "Thu 10 Dec 2026, 3:45pm at Marrickville (all schools)", approvers: ["mark", "sarah", "hakan"], orderers: ["busra", "mark"], belts: ["Yellow", "Orange", "Going for master belt", "Other colour"] };
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** A hub date cell as the hub shows it with 'd MMM' (a date cell), or the text as it is. */
export const dMMM = (v: unknown) => { const t = s(v); if (!ISO.test(t)) return t; const d = new Date(t); return isNaN(d.getTime()) ? t : new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(d).replace(/\.$/, ""); };
export async function ldgList(me: Me) {
  const first = me.name.trim().split(" ")[0].toLowerCase(), rows = await tab("LD grading", "ID");
  return { ok: true, day: LDG.day, canApprove: LDG.approvers.includes(first), canOrder: LDG.orderers.includes(first), belts: LDG.belts,
    rows: rows.map((r) => ({ id: r["ID"] ?? "", at: dMMM(r["Nominated at"]), by: s(r["Nominated by"]), school: s(r["School"]), mid: s(r["Member ID"]), ref: s(r["Reference"]), name: s(r["Student"]), age: s(r["Age"]), current: s(r["Current belt"]), belt: s(r["Going for"]), other: s(r["Other belt"]), note: s(r["Note"]), status: s(r["Status"]), decidedBy: s(r["Decided by"]), toolkit: s(r["Toolkit status"]), ordered: dMMM(r["Belt ordered at"]), orderedBy: s(r["Belt ordered by"]) })) };
}

// ---------- Christmas roster (hub xmasHub_). The plan's ticks are a hub setting (xmas_actions) AMA OS can't read, so this only goes
// live if the hub still shows the plan as written; the check will say if it has changed.
import { depAll } from "./deputy.ts";
const XMAS_DAYS = [{"d":"Mon 21 Dec","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–6:45pm","Senior instructor"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Phu","3:45–7:30pm","Senior instructor · closes; takes Kickboxing (Sylvania is closed)"],["Shelby","3:45–6:00pm","Support"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor · covers Gericho"],["Richard","4:30–8:30pm","Instructor · extra support"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Tue 22 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 23 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 24 Dec","closed":"Christmas Eve"},{"d":"Fri 25 Dec","closed":"Christmas Day"},{"d":"Sat 26 Dec","closed":"Boxing Day"},{"d":"Sun 27 Dec","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Bianca","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Shelby","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 28 Dec","closed":"Boxing Day holiday"},{"d":"Tue 29 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Lara","3:30–7:30pm","Floor (open to close) · admin trained, covers Bianca's shift"],["Kai","3:30–6:00pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 30 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]]]},{"d":"Thu 31 Dec","closed":"New Year's Eve"},{"d":"Fri 1 Jan","closed":"New Year's Day"},{"d":"Sat 2 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Tate","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 3 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Justyn","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 4 Jan","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–7:30pm","Senior instructor · closes; takes Kickboxing (Phu is at Sylvania)"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Shelby","3:45–6:00pm","Support"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Maxie","3:45–6:45pm","Instructor"],["Richard","3:45–7:30pm","Instructor"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Gericho","4:30–8:30pm","Senior instructor · back from leave"],["Lincoln","4:30–8:30pm","Senior instructor · so Auburn has its proper team"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Tue 5 Jan","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Lincoln","3:45–7:45pm","Senior instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 6 Jan","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Shelby","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Tate","3:45–6:45pm","Instructor · admin trained"],["Richard","3:45–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 7 Jan","s":[["Marrickville",[["Madeleine","9:00am–2:45pm","Floor (open to close) · her usual Thursday morning"],["Phu","9:30–10:30am","Instructor · morning class"],["Georgia","3:30–8:30pm","Senior instructor"],["Scarlett","3:30–8:30pm","Floor (open to close) · admin trained"],["Harrison","3:45–7:30pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:30–8:30pm","Manager"],["Lincoln","3:30–8:30pm","Senior instructor"],["Claire","3:45–6:00pm","Instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Louise","3:45–6:15pm","Instructor"]]]]},{"d":"Fri 8 Jan","s":[["Marrickville",[["Phu","7:20am–12:00pm","Senior instructor · both adult classes and BBC (class times as usual)"],["Bianca","9:15am–3:30pm","Little Dragons · runs Little Dragons; her usual Friday day shift"],["Georgia","3:30–8:30pm","Senior instructor"],["Tate","3:30–8:30pm","Floor (open to close) · admin trained"],["Jin","3:45–6:45pm","Support · back from leave"],["Ting","3:45–5:15pm","Little Dragons"]]],["Concord",[["Phu","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Beatrix","3:45–6:15pm","Instructor"]]],["Sydenham",[["Catherine (to confirm)","4:00–5:00pm","Instructor · her usual class"]]],["Auburn",[["Bianca","3:30–8:00pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor"],["Gericho","4:30–8:30pm","Senior instructor"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Sat 9 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Jin","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 10 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"],["Jin","7:45am–12:45pm","Instructor · extra on the floor"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Jin","1:15–4:15pm","Instructor · also on in the morning"]]]]}];
const XMAS_ACTIONS = [{"s": "done", "t": "Roster built for 21 Dec – 10 Jan", "n": "15 open days, leaner teams, Gericho, Jin and Bianca's leave covered"}, {"s": "done", "t": "Loaded into Deputy as unpublished shifts", "n": "Check it in Deputy, then publish"}, {"s": "done", "t": "Savings worked out from Deputy wage costs", "n": "Compared with a normal week (16–22 Nov)"}, {"s": "done", "t": "Shift swaps checked in Deputy", "n": "On at all 5 schools, manager approval on, offering shifts off"}, {"s": "done", "t": "Leave requests show in Mark and Busra's My work", "n": "Approve only if their shifts are covered"}, {"s": "done", "t": "Swap rule agreed", "n": "Staff find their own cover. Swaps approved in Deputy: Mark 21 Dec – 3 Jan, Busra 4 – 10 Jan"}, {"s": "done", "t": "Thu and Fri finish 8:30pm at Marrickville", "n": ""}, {"s": "done", "t": "Jin and Bianca leave approved in Deputy", "n": ""}, {"s": "done", "t": "Roster published in Deputy", "n": "All 146 shifts, 17 Nov. Published quietly so the team hears it from Mark's message and video"}, {"s": "done", "t": "Absence texts and calls paused over Christmas", "n": "21 Dec – 10 Jan does not count towards absence days. No win-back texts 21 Dec – 3 Jan"}, {"s": "todo", "t": "Team message and how-it-works video", "n": "Ready. Mark sends"}, {"s": "todo", "t": "Holiday timetable message to families", "n": "Later. Laurie sends once Mark approves the wording. Billing continues as normal"}, {"s": "done", "t": "Auto-reply on closed days", "n": "Texts to the AMA number on 24, 25, 26, 28, 31 Dec and 1 Jan get the approved reply"}, {"s": "todo", "t": "Closed days blocked in GHL trial calendars and EFC timetable", "n": "Includes Concord 4–6pm"}, {"s": "done", "t": "Hub reminders paused on closed days", "n": "Promotion lists and checks skip closed days"}, {"s": "todo", "t": "Keyholder on every shift", "n": "Check who opens and locks up each site"}, {"s": "todo", "t": "Gericho back on Mon 4 Jan?", "n": "Mark to confirm"}, {"s": "todo", "t": "Catherine's Friday classes", "n": "Mark to chat with her"}];
let XDEP: { t: number; v: Row } | null = null;
export async function xmasHub(me: Me) {
  const first = me.name.toLowerCase().split(" ")[0];
  let dep: Row | null = null;
  try { if (XDEP && Date.now() - XDEP.t < 600000) dep = XDEP.v; else { const r = await depAll("Roster", { s1: { field: "Date", type: "ge", data: "2026-12-21" }, s2: { field: "Date", type: "le", data: "2027-01-10" } }); dep = { total: r.length, published: r.filter((x) => x.Published).length }; XDEP = { t: Date.now(), v: dep }; } } catch (_) { /* as the hub: no Deputy numbers */ }
  const out: Row = { ok: true, days: XMAS_DAYS, actions: XMAS_ACTIONS, deputy: dep };
  if (["mark", "sarah", "hakan", "ridvan"].includes(first)) out.money = { normal3: 27532, roster: 14354, saving: 13178, likeForLike: "$8,000–8,500", weeks: [3121, 3230, 8002], normalWeek: 9177 };
  return out;
}

// ---------- Holiday camp (hub campHub_), the management view. Needs the hub to send the Camp roster and Camp roster log tabs
// (in the hub change for Tate); until then the check differs and the hub keeps doing it. Paid checks (Square) stay in the hub's timer.
import { staffList } from "./party.ts";
import { meta as depMeta } from "./deputy.ts";
const CAMP = { live: true, textsOn: false, coordinator: "Hakan", rosterAdmins: ["mark", "hakan", "tate"], staffTextsOn: false, school: "Marrickville", hours: "9:00am to 3:00pm", cap: 50, ratio: 8,
  first: "2026-12-21", last: "2027-01-27", closed: ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-31", "2027-01-01", "2027-01-26"],
  costs: { staffHourly: 35, staffHours: 7, perChildDay: 4, perDayFixed: 0, squarePct: 2.2 },
  themes: { 1: { name: "Bo Staff Day", heroes: ["Bo staff", "Dodgeball", "Floor is lava and indoor ball games"] }, 2: { name: "Nunchuck Day", heroes: ["Single and double nunchucks", "Flying side kick challenges", "Trampolines and dodgeball"] }, 3: { name: "Kama and Nerf Wars Day", heroes: ["Kamas", "Nerf wars", "Tumble track flips and tricks", "Handstands and handstand walking"] }, 4: { name: "Sword and Board Breaking Day", heroes: ["Swords", "Board breaking", "Dodgeball"] }, 5: { name: "Superhero and Nerf Wars Day", heroes: ["Superhero outfit day", "Nerf wars", "All weapons"] } } as Record<number, { name: string; heroes: string[] }>,
  runSheet: [["8:30", "Staff set up"], ["9:00", "Arrival, free play, make friends"], ["9:15", "Welcome and rules"], ["9:30", "Obstacle course / Olympics"], ["10:00", "Theme activity 1: the first of the day's headline activities (see Daily themes)"], ["10:30", "Morning tea and movie"], ["11:15", "Game"], ["12:00", "Theme activity 2: the second headline activity"], ["1:00", "Lunch and movie"], ["1:45", "Theme activity 3: the third headline activity"], ["2:15", "Game / challenge"], ["2:45", "Prepare showcase"], ["2:55", "Parent showcase / performance"], ["3:00", "Pickup"]] };
const TZ = "Australia/Sydney";
const fmtT = (v: unknown, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(s(v)));
const day10 = (v: unknown) => s(v).slice(0, 10);
const atLog = (v: unknown) => { const t = s(v); if (!ISO.test(t)) return t; const d = new Date(t); const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d); const g = (k: string) => p.find((x) => x.type === k)?.value ?? "";
  return g("day") + " " + g("month").replace(/\.$/, "") + " " + g("hour") + ":" + g("minute") + " " + g("dayPeriod").toUpperCase(); }; // hub 'd MMM h:mm a'
/** The open camp days from a date on, as yyyy-mm-dd (for a booking link with the days already picked). */
export const campOpen = (rows: Row[], from: string) => { const open = campForCallers(rows, from).open_days; return campDays().map((d) => s(d.date)).filter((d) => d >= from && open.includes(campLong(d))); };
const campLong = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z")).replace(",", "");
/** 17 Dec 2026 (Tate): what the AI receptionist can tell a parent about camp: the days left (full ones apart), each weekday's theme, and the day itself. */
export function campForCallers(rows: Row[], from: string) {
  const taken: Record<string, number> = {}; rows.filter((r) => /^paid/i.test(s(r["Status"]))).forEach((r) => s(r["Days"]).split(",").map((x) => x.trim().slice(0, 10)).filter(Boolean).forEach((d) => { taken[d] = (taken[d] || 0) + 1; }));
  const L = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z")).replace(",", "");
  const left = campDays().map((d) => s(d.date)).filter((d) => d >= from), N = ["", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays"];
  return { only_at: CAMP.school, hours: CAMP.hours, open_days: left.filter((d) => (taken[d] || 0) < CAMP.cap).map(L), full_days: left.filter((d) => (taken[d] || 0) >= CAMP.cap).map(L),
    themes: Object.entries(CAMP.themes).map(([k, t]) => N[+k] + ": " + t.name + " (" + t.heroes.join(", ").toLowerCase() + ")") };
}
function campDays() {
  const out: Row[] = [];
  for (let t = new Date(CAMP.first + "T12:00:00Z"); t <= new Date(CAMP.last + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1)) {
    const ymd = t.toISOString().slice(0, 10), wd = t.getUTCDay() || 7; if (wd > 5 || CAMP.closed.includes(ymd)) continue;
    const th = CAMP.themes[wd], wk = (() => { // Java 'w' (US weeks: Sunday start, week 1 holds 1 January), as the hub's Utilities.formatDate
      const y = t.getUTCFullYear(), w1 = (yy: number) => { const j = new Date(Date.UTC(yy, 0, 1)); return j.getTime() - j.getUTCDay() * 864e5; };
      const tt = Date.UTC(y, t.getUTCMonth(), t.getUTCDate()); if (tt >= w1(y + 1)) return "1"; return String(Math.floor((tt - w1(y)) / (7 * 864e5)) + 1); })();
    out.push({ date: ymd, label: new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(t).replace(",", ""), theme: th.name, heroes: th.heroes, week: wk });
  }
  return out;
}
// ---------- 18 Dec 2026 (Mark): camp checkouts that were not paid, and the "resend the payment link" text (the hub's campCoRemindText_, word for word)
const CO_H = { first: 3, child: 7, age: 8, days: 10 };
function coKids(c: Row) { let R: unknown[][] = []; try { R = JSON.parse(s(c["Rows"]) || "[]"); } catch { /* bad row */ }
  return R.map((r) => ({ first: s(r[CO_H.first]), child: s(r[CO_H.child]), age: s(r[CO_H.age]), days: s(r[CO_H.days]).split(",").map((x) => day10(x.trim())).filter(Boolean) })); }
function coNames(K: { child: string }[]) { const k = K.map((x) => x.child.split(/\s+/)[0]).filter(Boolean); return k.length < 2 ? (k[0] || "your child") : k.slice(0, -1).join(", ") + " and " + k[k.length - 1]; }
export function campResendText(c: Row) { const K = coKids(c), first = (K[0]?.first ?? "").trim();
  return "Hi " + first + ", you started booking AMA Holiday Camp for " + coNames(K) + " but the payment wasn't finished, so nothing is booked yet. Places are only saved once payment is made. " +
    "To book, please pay $" + s(c["Total"]) + " here: " + s(c["Link"]) + " Any questions, call us on (02) 9569 1943. AMA"; }
async function campResent(): Promise<Record<string, { at: string; by: string; result: string }[]>> { const r = await sql`select data from ama_os.cache where key = 'camp_resend'`; return (r[0]?.data ?? {}) as never; }
/** Resend the payment link to one checkout (id) or every open one (all: true). preview: the exact texts, nothing sent. */
export async function campResend(me: Me, b: Row) {
  const first = me.name.toLowerCase().split(" ")[0]; if (!CAMP_VIEW.includes(first) && !CAMP.rosterAdmins.includes(first)) throw new Error("Only management can resend camp payment links.");
  const co = (await tab("Camp checkouts", "Booking ID")).filter((c) => /^checkout/i.test(s(c["Status"])) && s(c["Link"]) && (b.all ? true : s(c["Booking ID"]) === s(b.id)));
  if (!co.length) throw new Error(b.all ? "There are no unpaid bookings with a payment link." : "That booking is paid, closed or has no payment link.");
  const texts = co.map((c) => ({ id: s(c["Booking ID"]), parent: s(c["Parent"]), mobile: s(c["Mobile"]), text: campResendText(c) }));
  if (b.preview) return { ok: true, texts };
  const { sendSms } = await import("./send.ts"), log = await campResent(), out: Row[] = [];
  for (const t of texts) { const r = await sendSms(t.mobile, t.text).catch((e) => "failed - " + String(e).slice(0, 80));
    (log[t.id] ??= []).unshift({ at: new Date().toISOString(), by: me.name, result: r }); out.push({ id: t.id, parent: t.parent, result: r }); }
  await sql`insert into ama_os.cache (key, data, at) values ('camp_resend', ${sql.json(log as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, sent: out.filter((x) => /^sent/.test(s(x.result))).length, results: out };
}

/* 22 Dec 2026 (Tate: "build it out fully into amaos"): Edit and Move days on a camp booking, done by AMA OS (hub campEdit_ / campMove_),
   for everyone who sees the camp page, Bianca included. Each change goes to the hub's Camp bookings tab by sheet row. Sends nothing. */
const campRow = async (row: number) => (await tab("Camp bookings", "Booking ID")).find((x) => x._row === row);
const stamp = () => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(new Date());
async function rowSet(row: number, f: Row, who: string) { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Camp bookings', ${String(row)}, '_row', 'set', ${sql.json(f as never)}, ${who})`; }
export async function campEdit(me: Me, b: Row): Promise<Row> {
  if (!CAMP_VIEW.includes(me.first.toLowerCase())) return { ok: false, error: "Management only." };
  const PARENT = ["Parent first", "Parent last", "Mobile", "Email"], CHILD = ["Child", "Age", "Member", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK"];
  const set = (b.set ?? {}) as Row, keys = Object.keys(set).filter((k) => PARENT.includes(k) || CHILD.includes(k)), note = s(b.note).slice(0, 500);
  if (!keys.length && !note) return { ok: false, error: "Nothing to change." };
  const val: Record<string, string> = {}; for (const k of keys) val[k] = s(set[k]).slice(0, 500);
  if ("Mobile" in val) { val.Mobile = val.Mobile.replace(/\D/g, "").replace(/^61(?=4)/, "0"); if (!/^04\d{8}$/.test(val.Mobile)) return { ok: false, error: "Please enter an Australian mobile number, like 0412 345 678 (the camp texts go to it)." }; }
  if ("Email" in val) val.Email = val.Email.toLowerCase();
  if ("Email" in val && val.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.Email)) return { ok: false, error: "That email does not look right." };
  if ("Child" in val && !val.Child) return { ok: false, error: "The child needs a name." };
  if ("Parent first" in val && !val["Parent first"]) return { ok: false, error: "The parent needs a first name." };
  if ("Age" in val && val.Age) { const n = Number(val.Age); if (!(n >= 5 && n <= 13 && Math.floor(n) === n)) return { ok: false, error: "Age must be 5 to 13." }; }
  if ("Member" in val && !["Yes", "No", "Not sure", ""].includes(val.Member)) return { ok: false, error: "Member must be Yes, No or Not sure." };
  if ("Photo OK" in val && !["Yes", "No", ""].includes(val["Photo OK"])) return { ok: false, error: "Photo OK must be Yes or No." };
  const rows = await tab("Camp bookings", "Booking ID"), row = Number(b.row), r = rows.find((x) => x._row === row); if (!r) return { ok: false, error: "Booking not found." };
  const id = s(r["Booking ID"]); if (b.id && s(b.id) !== id) return { ok: false, error: "The bookings changed: refresh and try again." };
  const changed: string[] = [], per = new Map<number, Row>();
  for (const k of keys) { const targets = PARENT.includes(k) ? rows.filter((x) => s(x["Booking ID"]) === id) : [r]; let any = false;
    for (const x of targets) { const cur = k === "Mobile" ? s(x[k]).replace(/^(?=4)/, "0") : s(x[k]); if (cur !== val[k]) { const f = per.get(x._row) ?? {}; f[k] = k === "Mobile" ? "'" + val[k] : val[k]; per.set(x._row, f); any = true; } }
    if (any) changed.push(k); }
  if (changed.length || note) { const f = per.get(row) ?? {}; f["Notes"] = (s(r["Notes"]) + " [Edited by " + me.name + " " + stamp() + (changed.length ? ": " + changed.join(", ") : "") + (note ? " - " + note : "") + "]").trim(); per.set(row, f); }
  for (const [rr, f] of per) await rowSet(rr, f, me.name);
  return { ok: true, changed };
}
export async function campMove(me: Me, b: Row): Promise<Row> {
  if (!CAMP_VIEW.includes(me.first.toLowerCase())) return { ok: false, error: "Management only." };
  const rows = await tab("Camp bookings", "Booking ID"), row = Number(b.row), r = rows.find((x) => x._row === row); if (!r) return { ok: false, error: "Booking not found." };
  const valid = new Set(campDays().map((d) => s(d.date))), days = [...new Set(((b.days ?? []) as unknown[]).map(s))].filter((d) => valid.has(d)).sort();
  const was = s(r["Days"]), count = Number(r["Day count"]) || 0;
  if (days.length !== count) return { ok: false, error: "Pick exactly " + count + " day" + (count === 1 ? "" : "s") + " (same number as booked, so the price stays the same)." };
  const taken: Record<string, number> = {}; rows.filter((x) => /^paid/i.test(s(x["Status"]))).forEach((x) => s(x["Days"]).split(",").map((y) => y.trim().slice(0, 10)).filter(Boolean).forEach((d) => { taken[d] = (taken[d] || 0) + 1; }));
  const full = days.filter((d) => !was.includes(d) && (taken[d] || 0) >= CAMP.cap); if (full.length && CAMP.live) return { ok: false, error: "Full: " + full.join(", ") };
  await rowSet(row, { "Days": days.join(", "), "Notes": (s(r["Notes"]) + " [Moved by " + me.name + " " + stamp() + ": was " + was + "]").trim() }, me.name);
  return { ok: true };
}
/* 23 Dec 2026 (Tate: "fix it", comp from AMA OS without a hub deploy): comp a held booking, a free place. Mark, Hakan and Tate only, with a
   reason. Every row of the booking becomes "paid (comp)" at $0 (old price and reason in Notes), through the hub's Camp bookings tab by sheet
   row: the children take their places and count for staff, nothing goes into revenue. Sends nothing (the hub's booked text only follows a
   Square or cash payment), so staff let the family know. Same result as the hub's campComp_ and AMA OS camp.ts campComp. */
export async function campComp(me: Me, b: Row): Promise<Row> {
  if (!["mark", "hakan", "tate"].includes(me.first.toLowerCase())) return { ok: false, error: "Only Mark, Hakan and Tate can comp a camp booking." };
  const id = s(b.id), why = s(b.reason).trim().slice(0, 200); if (!id) return { ok: false, error: "No booking." };
  if (why.length < 3) return { ok: false, error: "Say why it's comped (for example: staff child, prize, making up for a problem)." };
  const rs = (await tab("Camp bookings", "Booking ID")).filter((x) => s(x["Booking ID"]) === id && x._row > 1 && x._row < 1e9);
  if (!rs.length) return { ok: false, error: "Booking not found." };
  const bad = rs.find((x) => /^(paid|refunded|cancelled)/i.test(s(x["Status"]))); if (bad) return { ok: false, error: "That booking is already " + s(bad["Status"]) + "." };
  for (const r of rs) await rowSet(r._row, { "Status": "paid (comp)", "Paid at": { $date: new Date().toISOString() }, "Payment ref": "Comp by " + me.name, "Price per day": 0, "Total": 0,
    "Notes": (s(r["Notes"]) ? s(r["Notes"]) + " | " : "") + "Comped by " + me.name + " " + stamp() + " (was $" + (Number(r["Total"]) || 0) + "): " + why }, me.name);
  return { ok: true, children: rs.length, told: false };
}
/* 23 Dec 2026 (Tate: "add top-up button"): mark an add-a-day top-up paid (paid another way than the Square link: cash, card at the desk).
   Mark, Hakan and Tate only. Stamps 'Top-up paid at' on every row of the booking still owing and notes how, through the hub's tab. Sends nothing. */
export async function campTopup(me: Me, b: Row): Promise<Row> {
  if (!["mark", "hakan", "tate"].includes(me.first.toLowerCase())) return { ok: false, error: "Only Mark, Hakan and Tate can mark a top-up paid." };
  const id = s(b.id), how = s(b.how).trim().slice(0, 100); if (!id) return { ok: false, error: "No booking." };
  if (how.length < 2) return { ok: false, error: "Say how they paid (for example: cash, card at the desk)." };
  const rs = (await tab("Camp bookings", "Booking ID")).filter((x) => s(x["Booking ID"]) === id && x._row > 1 && x._row < 1e9 && s(x["Top-up ref"]) && !s(x["Top-up paid at"]));
  if (!rs.length) return { ok: false, error: "Nothing owing on that booking." };
  let total = 0;
  for (const r of rs) { const owe = Number(r["Top-up owing"]) || 0; total += owe;
    await rowSet(r._row, { "Top-up paid at": { $date: new Date().toISOString() }, "Notes": (s(r["Notes"]) + " [Top-up $" + owe + " paid (" + how + "), marked by " + me.name + " " + stamp() + "]").trim() }, me.name); }
  return { ok: true, paid: total };
}
/* 23 Dec 2026 (Tate): an unpaid camp checkout (no place held) booked as paid in cash, or comped (a free place), from AMA OS. Since 17 Dec
   nothing becomes a booking until Square shows it paid, so a cash or free family had no way in. This adds the checkout's children to the
   hub's Camp bookings tab (as the hub's campCoTick_ does after a Square payment) and marks the checkout booked, so no reminder text goes
   and it doesn't close after 7 days. Cash: everyone who sees the camp page; comp: Mark, Hakan and Tate. Sends nothing. */
const CAMP_H = ["Booking ID", "At", "Status", "Parent first", "Parent last", "Mobile", "Email", "Child", "Age", "Member", "Days", "Day count", "Price per day", "Total",
  "Paid at", "Payment ref", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK", "Heard about", "Notes",
  "Trial offered", "Trial booked", "Instructor notes", "Follow-up stage", "Texts", "Source"];
export async function campCoSettle(me: Me, b: Row): Promise<Row> {
  const how = s(b.how), first = me.first.toLowerCase(), id = s(b.id), why = s(b.reason).trim().slice(0, 200);
  if (how !== "cash" && how !== "comp") return { ok: false, error: "Cash or comp?" };
  if (how === "cash" && !CAMP_VIEW.includes(first)) return { ok: false, error: "Management only." };
  if (how === "comp" && !["mark", "hakan", "tate"].includes(first)) return { ok: false, error: "Only Mark, Hakan and Tate can comp a camp booking." };
  if (how === "comp" && why.length < 3) return { ok: false, error: "Say why it's comped (for example: staff child, prize, making up for a problem)." };
  const co = (await tab("Camp checkouts", "Booking ID")).find((c) => s(c["Booking ID"]) === id && c._row > 1 && c._row < 1e9);
  if (!co) return { ok: false, error: "Not found: refresh and try again." };
  if (!/^checkout/i.test(s(co["Status"]))) return { ok: false, error: "That one is already " + (s(co["Status"]) || "done") + "." };
  const rows = await tab("Camp bookings", "Booking ID", true);
  if (rows.some((r) => s(r["Booking ID"]) === id)) return { ok: false, error: "That booking is already in the bookings list." };
  let R: unknown[][] = []; try { R = JSON.parse(s(co["Rows"]) || "[]"); } catch { /* bad row */ }
  if (!R.length) return { ok: false, error: "That checkout has no children on it." };
  const taken: Record<string, number> = {}; rows.filter((x) => /^paid/i.test(s(x["Status"]))).forEach((x) => s(x["Days"]).split(",").map((y) => day10(y.trim())).filter(Boolean).forEach((d) => { taken[d] = (taken[d] || 0) + 1; }));
  const want: Record<string, number> = {}; for (const a of R) for (const d of s(a[10]).split(",").map((y) => day10(y.trim())).filter(Boolean)) want[d] = (want[d] || 0) + 1;
  const full = Object.keys(want).filter((d) => (taken[d] || 0) + want[d] > CAMP.cap); if (full.length && CAMP.live) return { ok: false, error: "Full: " + full.join(", ") + ". Change their days first." };
  const now = { $date: new Date().toISOString() }; let total = 0;
  for (const a of R) {
    const o: Row = {}; CAMP_H.forEach((h, j) => { o[h] = a[j] ?? ""; });
    total += Number(o["Total"]) || 0;
    o["Status"] = how === "comp" ? "paid (comp)" : "paid"; o["Paid at"] = now; o["Payment ref"] = how === "comp" ? "Comp by " + me.name : "Cash, taken by " + me.name;
    o["At"] = s(o["At"]) ? { $date: s(o["At"]) } : now;
    if (how === "comp") { o["Notes"] = (s(o["Notes"]) ? s(o["Notes"]) + " | " : "") + "Comped by " + me.name + " " + stamp() + " (was $" + (Number(o["Total"]) || 0) + "): " + why; o["Price per day"] = 0; o["Total"] = 0; }
    if (s(o["Mobile"])) o["Mobile"] = "'" + s(o["Mobile"]); if (s(o["Days"])) o["Days"] = "'" + s(o["Days"]); // kept as text in the sheet (a lone day became a date, a mobile lost its 0)
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Camp bookings', ${id}, 'Booking ID', 'add', ${sql.json(o as never)}, ${me.name})`;
  }
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Camp checkouts', ${String(co._row)}, '_row', 'set', ${sql.json({ Status: "booked", "Done at": now } as never)}, ${me.name})`;
  return { ok: true, children: R.length, total: how === "comp" ? 0 : total };
}
/* 23 Dec 2026 (Tate: "let me add another child"): a sibling added to an existing camp booking, same Booking ID and parent details.
   Paid by a Square link (the child takes the place now and shows as a top-up owing until Square shows it paid, as Add days does),
   cash, or comp (Mark, Hakan and Tate). Written to the hub's Camp bookings tab. Sends nothing: staff send the link or tell the family. */
export async function campAddChild(me: Me, b: Row): Promise<Row> {
  const first = me.first.toLowerCase(); if (!CAMP_VIEW.includes(first)) return { ok: false, error: "Management only." };
  const id = s(b.id), pay = s(b.pay), why = s(b.reason).trim().slice(0, 200), t = (k: string, n = 300) => s(b[k]).trim().slice(0, n);
  if (!["link", "cash", "comp"].includes(pay)) return { ok: false, error: "How are they paying?" };
  if (pay === "comp" && !["mark", "hakan", "tate"].includes(first)) return { ok: false, error: "Only Mark, Hakan and Tate can comp a camp booking." };
  if (pay === "comp" && why.length < 3) return { ok: false, error: "Say why it's comped (for example: staff child, prize, making up for a problem)." };
  const child = t("child", 80), age = Number(b.age);
  if (child.length < 2) return { ok: false, error: "Add the child's name." };
  if (!(age >= 5 && age <= 13 && Math.floor(age) === age)) return { ok: false, error: "Age must be 5 to 13." };
  const member = ["Yes", "No", "Not sure"].includes(t("member")) ? t("member") : "Not sure", photo = t("photo") === "No" ? "No" : "Yes";
  const valid = new Set(campDays().map((d) => s(d.date))), days = [...new Set(((b.days ?? []) as unknown[]).map(s))].filter((d) => valid.has(d)).sort();
  if (!days.length) return { ok: false, error: "Pick at least one day." };
  const rows = await tab("Camp bookings", "Booking ID", true), mine = rows.filter((r) => s(r["Booking ID"]) === id);
  if (!mine.length) return { ok: false, error: "Booking not found." };
  if (mine.some((r) => s(r["Child"]).trim().toLowerCase() === child.toLowerCase())) return { ok: false, error: child + " is already on this booking: use Add days." };
  if (mine.every((r) => /cancel|refund/i.test(s(r["Status"])))) return { ok: false, error: "That booking is cancelled." };
  const taken: Record<string, number> = {}; rows.filter((x) => /^paid/i.test(s(x["Status"]))).forEach((x) => s(x["Days"]).split(",").map((y) => day10(y.trim())).filter(Boolean).forEach((d) => { taken[d] = (taken[d] || 0) + 1; }));
  const full = days.filter((d) => (taken[d] || 0) >= CAMP.cap); if (full.length && CAMP.live) return { ok: false, error: "Full: " + full.join(", ") };
  const C = await import("./camp.ts"), p = C.price(days.length, new Date()), base = mine[0], now = { $date: new Date().toISOString() };
  const o: Row = { "At": now, "Status": pay === "comp" ? "paid (comp)" : "paid", "Parent first": base["Parent first"], "Parent last": base["Parent last"], "Mobile": s(base["Mobile"]) ? "'" + s(base["Mobile"]).replace(/^(?=4)/, "0") : "",
    "Email": base["Email"], "Child": child, "Age": age, "Member": member, "Days": "'" + days.join(", "), "Day count": days.length, "Price per day": pay === "comp" ? 0 : p.per, "Total": pay === "comp" ? 0 : p.total,
    "Paid at": pay === "link" ? "" : now, "Payment ref": pay === "comp" ? "Comp by " + me.name : pay === "cash" ? "Cash, taken by " + me.name : "Square link (added child)",
    "Medical": t("medical"), "Allergies": t("allergies"), "Medication": t("medication"), "Pickup people": base["Pickup people"], "Emergency contact": base["Emergency contact"], "Photo OK": photo,
    "Heard about": base["Heard about"], "Source": "Added by " + me.name,
    "Notes": "[Added to " + id + " by " + me.name + " " + stamp() + "]" + (pay === "comp" ? " Comped (was $" + p.total + "): " + why : "") };
  let link = "";
  if (pay === "link") {
    if (!C.sqReady()) return { ok: false, error: "Square isn't connected here: take cash, or ask Mark." };
    const l = await C.payLink("camp-" + id + "-child-" + child.toLowerCase().replace(/\W+/g, "") + "-" + Math.round(p.total * 100), id, p.total, s(base["Email"]), s(base["Mobile"]),
      { name: "AMA Holiday Ninja Camp - " + child + " (booking " + id + ")", description: "AMA Holiday Camp " + id + " - added child", note: "Holiday camp booking " + id + " - " + child });
    if (!l.order) return { ok: false, error: "Square didn't make a link: try again." };
    o["Top-up ref"] = l.order; o["Top-up owing"] = p.total; link = l.url;
  }
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Camp bookings', ${id}, 'Booking ID', 'add', ${sql.json(o as never)}, ${me.name})`;
  return { ok: true, child, days, total: pay === "comp" ? 0 : p.total, per: p.per, pay: link };
}
export async function campHub(me: Me, b: Row) {
  const first = me.name.toLowerCase().split(" ")[0], noMoney = ["laurie", "phu"].includes(first);
  const [rows, staffRows, appr, log, people] = await Promise.all([tab("Camp bookings", "Booking ID"), tab("Camp staff", "Emp ID"), tab("Camp roster", "Emp ID"), tab("Camp roster log", "At"), depMeta().then((m) => m.people)]);
  for (const r of rows) if (ISO.test(s(r["Days"]))) r["Days"] = s(r["Days"]).slice(0, 10); // hub campRows_: a single day the sheet turned into a date reads back as the day
  // 23 Dec 2026: an added day once joined a sheet date as "Fri Jan 08 2027 00:00:00 GMT+1100 (...)": read each part back as its day
  const syd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d);
  for (const r of rows) if (/GMT|[A-Z][a-z]{2} [A-Z][a-z]{2} \d/.test(s(r["Days"]))) r["Days"] = s(r["Days"]).split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean).map((x) => /^\d{4}-\d\d-\d\d/.test(x) ? x.slice(0, 10) : (isNaN(Date.parse(x.replace(/ \(.*\)$/, ""))) ? x : syd(new Date(Date.parse(x.replace(/ \(.*\)$/, "")))))).join(", ");
  if (!appr.length && !log.length && !b._dev) throw new Error("the Camp roster tabs haven't come from the hub yet");
  const days = campDays(), showTest = !CAMP.live || !!b.test;
  const avail: Record<string, string[]> = {}; for (const r of staffRows) (avail[day10(r["Day"])] ??= []).push(s(r["Name"]));
  const byDay: Record<string, Row[]> = {}; for (const d of days) byDay[s(d.date)] = [];
  let paid = 0, money = 0, nonMembers = 0, kids = 0;
  for (const r of rows) {
    const st = s(r["Status"]), isTest = /^TEST/i.test(st); if (/cancel/i.test(st) || /^held/i.test(st) || (isTest && !showTest)) continue; // 17 Dec 2026 (Hakan): not paid = not booked
    kids++; if (/^paid/i.test(st)) { paid++; money += Number(r["Total"]) || 0; } if (r["Member"] === "No") nonMembers++;
    for (const d of s(r["Days"]).split(",").map((x) => day10(x.trim()))) { if (!byDay[d]) continue;
      byDay[d].push({ row: r._row, id: r["Booking ID"], child: r["Child"], age: r["Age"], member: r["Member"], status: st, parent: (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(), mobile: r["Mobile"], medical: r["Medical"], allergies: r["Allergies"], medication: r["Medication"], pickup: r["Pickup people"], emergency: r["Emergency contact"], photo: r["Photo OK"], notes: r["Notes"], instructor: r["Instructor notes"], trial: dMMM(r["Trial booked"]), trialOffered: dMMM(r["Trial offered"]), stage: r["Follow-up stage"] }); }
  }
  const out = days.map((d) => { const list = byDay[s(d.date)], n = list.length, need = n ? Math.ceil(n / CAMP.ratio) : 0, have = (avail[s(d.date)] || []).length;
    return Object.assign(d, { kids: list, count: n, left: Math.max(0, CAMP.cap - n), staffNeeded: need, staffAvailable: avail[s(d.date)] || [], gap: Math.max(0, need - have), alerts: list.filter((k) => k.medical || k.allergies || k.medication).length }); });
  const res: Row = { ok: true, live: CAMP.live, textsOn: CAMP.textsOn, squareReady: true, days: out, cap: CAMP.cap, ratio: CAMP.ratio, runSheet: CAMP.runSheet, hours: CAMP.hours,
    totals: { children: kids, paid, nonMembers, places: out.reduce((a, d) => a + Number(d.count), 0), capacity: CAMP.cap * out.length } as Row };
  if (!noMoney) (res.totals as Row).money = money;
  res.coordinator = CAMP.coordinator; res.rosterAdmin = CAMP.rosterAdmins.includes(first); res.staffTextsOn = CAMP.staffTextsOn;
  res.rosterLog = log.slice(-40).reverse().map((r) => ({ at: atLog(r["At"]), by: r["By"] ?? "", change: r["Change"] ?? "", staff: r["Staff"] ?? "", day: day10(r["Day"]), other: r["Other"] ?? "", mobile: r["Mobile"] ?? "", text: r["Text"] ?? "", sent: r["Sent"] ?? "" }));
  if (!noMoney) { // campMoney_
    const C = CAMP.costs; let pd = 0, booked = 0, refunded = 0;
    for (const r of rows) { const st = s(r["Status"]), t = Number(r["Total"]) || 0; if (/^TEST/i.test(st)) continue; if (/^refunded/i.test(st)) refunded += t; else if (/^paid/i.test(st)) pd += t; if (!/cancel|refund|^held/i.test(st)) booked += t; }
    const perDay = out.map((d) => { const K = d.kids as Row[], kn = K.filter((k) => !/^TEST/i.test(s(k.status)) && !/cancel|refund/i.test(s(k.status))).length, staff = kn ? Math.max(1, Math.ceil(kn / CAMP.ratio)) : 0;
      const rev = K.reduce((a, k) => { const r = rows.find((x) => x._row === k.row); return a + (r && !/^TEST/i.test(s(r["Status"])) ? (Number(r["Price per day"]) || 0) : 0); }, 0);
      const cost = staff * C.staffHours * C.staffHourly + kn * C.perChildDay + (kn ? C.perDayFixed : 0) + rev * C.squarePct / 100;
      return { date: d.date, label: d.label, kids: kn, staff, revenue: Math.round(rev), cost: Math.round(cost), profit: Math.round(rev - cost) }; });
    const cost = perDay.reduce((a, d) => a + d.cost, 0), rev = perDay.reduce((a, d) => a + d.revenue, 0);
    res.money = { paid: Math.round(pd), booked: Math.round(booked), refunded: Math.round(refunded), revenue: rev, cost, profit: rev - cost, costs: C, perDay };
  }
  { // campStaffGrid_
    const ticks: Record<string, Record<string, number>> = {}, replied: Record<string, number> = {}, ap: Record<string, Record<string, number>> = {};
    for (const r of appr) if (s(r["Emp ID"]) !== "") (ap[s(r["Emp ID"])] ??= {})[day10(r["Day"])] = 1;
    for (const r of staffRows) { const id = s(r["Emp ID"]); replied[id] = 1; (ticks[id] ??= {})[day10(r["Day"])] = 1; }
    const staff = (await (await import("./campdep.ts")).campPool()).filter((x) => x.schools.includes(CAMP.school)) /* 24 Dec 2026: the hub rule (Staff levels), as camp.ts */.map((x) => { const t = ticks[String(x.id)] || {}, a = ap[String(x.id)] || {};
      return { id: x.id, name: x.name, days: days.map((d) => a[s(d.date)] ? 2 : t[s(d.date)] ? 1 : 0), count: Object.keys(t).length, approved: Object.keys(a).length, replied: !!replied[String(x.id)] }; })
      .sort((p, q) => q.count - p.count || p.name.localeCompare(q.name));
    res.staffGrid = { days: days.map((d) => ({ date: d.date, label: d.label })), staff };
  }
  { // campBookingList_
    const by: Record<string, Row> = {};
    for (const r of rows) { const st = s(r["Status"]); if (/^TEST/i.test(st) && !showTest) continue; const id = s(r["Booking ID"]);
      const o = by[id] ??= { id, parent: (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(), mobile: /^4\d{8}$/.test(s(r["Mobile"])) ? "0" + s(r["Mobile"]) : r["Mobile"], email: r["Email"], status: st, kids: [], total: 0, owing: 0, ref: r["Payment ref"] || "", at: ISO.test(s(r["At"])) ? dMMM(r["At"]) : "" };
      (o.kids as Row[]).push({ row: r._row, child: r["Child"], days: s(r["Days"]), count: r["Day count"], ed: Object.fromEntries(["Parent first", "Parent last", "Mobile", "Email", "Child", "Age", "Member", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK"].map((k) => [k, k === "Mobile" ? s(r[k]).replace(/^(?=4)/, "0") : s(r[k])])) }); o.total = Number(o.total) + (Number(r["Total"]) || 0);
      if (r["Top-up ref"] && !r["Top-up paid at"]) o.owing = Number(o.owing) + (Number(r["Top-up owing"]) || 0); }
    res.bookings = Object.values(by).map((o) => { if (noMoney) { delete o.total; delete o.owing; } return o; }).reverse();
  }
  { // 18 Dec 2026 (Mark): incomplete bookings (the hub's 'Camp checkouts': started, not paid) with the resend button
    const co = await tab("Camp checkouts", "Booking ID").catch(() => [] as Row[]), rs = await campResent();
    res.incomplete = co.filter((c) => /^checkout/i.test(s(c["Status"])) || /^not paid/i.test(s(c["Status"]))).map((c) => { const K = coKids(c);
      return { id: s(c["Booking ID"]), parent: s(c["Parent"]), mobile: s(c["Mobile"]), total: noMoney ? undefined : Number(c["Total"]) || 0, at: ISO.test(s(c["At"])) ? dMMM(c["At"]) : "", atIso: s(c["At"]),
        open: /^checkout/i.test(s(c["Status"])), status: /^checkout/i.test(s(c["Status"])) ? "Not paid yet" : "Closed after 7 days (link no longer booked)", kids: K.map((k) => ({ child: k.child, age: k.age, days: k.days })),
        days: [...new Set(K.flatMap((k) => k.days))].sort(), reminded: s(c["Reminded"]), resent: rs[s(c["Booking ID"])] ?? [], hasLink: !!s(c["Link"]) }; })
      .sort((x, y) => (x.open === y.open ? 0 : x.open ? -1 : 1) || s(y.atIso).localeCompare(s(x.atIso)));
  }
  { const n: Record<string, number> = {}; for (const r of rows) { const m = /^Referred by (\w+) \((.*)\)/.exec(s(r["Heard about"])); if (m) { const k = m[2] + " (" + m[1] + ")"; n[k] = (n[k] || 0) + 1; } }
    res.referrals = Object.keys(n).map((k) => ({ who: k, children: n[k] })).sort((p, q) => q.children - p.children); }
  return res;
}

// ---------- Events calendar (hub evcal_ act list). Needs the hub to send 'Events calendar', 'Community Growth Days' and 'CGD people'
// every few minutes (hub change for Tate). The month themes are a hub setting; if Mark has changed them the check will differ.
// deno-lint-ignore no-explicit-any
export const EVCAL: Record<string, any> = { tab: 'Events calendar', year: 2027, live: false, ghlOn: false, textsOn: false,
  pageBase: 'https://ama-os.train-ama.com/events/', soonDays: 60,
  headers: ['Id', 'On', 'Title', 'Kind', 'Job', 'Look', 'Schools', 'Start', 'End', 'Times', 'Ages', 'Price', 'Cap', 'Booking', 'Link', 'Blurb', 'Owners', 'Data', 'Updated by', 'Updated at'],
  editors: ['mark', 'sarah', 'hakan', 'ridvan', 'busra', 'laurie','tate'],
  schools: ['Marrickville', 'Concord', 'Sydenham', 'Auburn', 'Sylvania'],
  bookings: ['Free booking', 'Camp page', "Parents' Night Out page", 'Prep sessions', 'Grading (Toolkit)', 'Enquire', 'Info only'],
  jobs: ['Lead', 'Retention', 'Revenue', 'Brand', 'Ops'],
  kinds: { 'holiday-camp': ['Holiday camp', 'Revenue + lead', 'Fun'], registration: ['Registration Week', 'Lead', 'Grown-up'], community: ['Community', 'Brand + retention', 'Grown-up'],
    'bring-a-friend': ['Bring a Friend', 'Lead', 'Fun'], 'parents-week': ["Parents' week", 'Lead + retention', 'Grown-up'], womens: ["Women's workshop", 'Lead', 'Grown-up'],
    awareness: ['Awareness day', 'Brand', 'Grown-up'], 'belt-prep': ['Colour belt prep', 'Retention', 'Grown-up'], grading: ['Grading', 'Retention', 'Grown-up'],
    pno: ["Parents' Night Out", 'Revenue + lead', 'Fun'], workshop: ['Workshop', 'Revenue + retention', 'Grown-up'], 'bb-prep': ['Black belt prep', 'Retention', 'Grown-up'],
    'bb-grading': ['Black belt grading', 'Retention + brand', 'Grown-up'], bootcamp: ['Bootcamp', 'Lead', 'Grown-up'], challenge: ['Challenge week', 'Retention', 'Fun'],
    championships: ['Championships', 'Retention + lead', 'Grown-up'], 'theme-week': ['Theme week', 'Retention + lead', 'Fun'], buddy: ['Buddy Week', 'Lead', 'Fun'], closure: ['Closed', 'Ops', 'Grown-up'] },
  themes: [['Goal Setting', '#f4f4f1'], ['Confidence', '#f6d94a'], ['Bully Protection', '#f0a43a'], ['Responsibility', '#e9772f'], ['Flexibility', '#4aa35c'], ['Respect', '#2f8a7a'],
    ['Focus', '#3a73c4'], ['Perseverance', '#5b4fb8'], ['Leadership', '#8a4fb0'], ['Health & Nutrition', '#c23b3b'], ['Positivity', '#7a4b2a'], ['Generosity', '#1d1d1d']] };
/** Apps Script's String(date): "Mon Dec 14 2026 10:05:00 GMT+1100 (Australian Eastern Daylight Time)". */
function gasDateString(v: unknown) { const t = s(v); if (!ISO.test(t)) return t; const d = new Date(t);
  const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZoneName: "longOffset" }).formatToParts(d), g = (k: string) => p.find((x) => x.type === k)?.value ?? "";
  const off = g("timeZoneName").replace("GMT", "").replace(":", "") || "+0000", dst = off === "+1100";
  return g("weekday") + " " + g("month") + " " + g("day") + " " + g("year") + " " + g("hour").replace(/^24$/, "00") + ":" + g("minute") + ":" + g("second") + " GMT" + off + " (Australian Eastern " + (dst ? "Daylight" : "Standard") + " Time)"; }
const jsonOf = (v: unknown) => { try { const o = JSON.parse(s(v) || "{}"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
const ymdCell = (v: unknown) => s(v).replace(/^'/, "").slice(0, 10);
/** Mark's month themes (hub setting EVCAL_THEMES), as the hub showed them at the last check; the built-in list until then. */
export async function evcalThemes() { const r = (await sql`select data from ama_os.cache where key = 'evcal_themes'`.catch(() => []))[0]; return Array.isArray(r?.data) && (r.data as unknown[]).length === 12 ? r.data : EVCAL.themes; }
export async function evcalList(me: Me) {
  const first = me.name.toLowerCase().split(" ")[0];
  const [rows, evs, pps, people] = await Promise.all([tab("Events calendar", "Id"), tab("Community Growth Days", "Id"), tab("CGD people", "Id"), depMeta().then((m) => m.people)]);
  if (!rows.length) throw new Error("the Events calendar tab hasn't come from the hub yet");
  const cal: Record<string, string> = {}; for (const r of evs) { const d = jsonOf(r["Data"]) as Row; if (d.cal) cal[s(r["Id"])] = s(d.cal).split("|")[0]; }
  const counts: Record<string, number> = {}; for (const r of pps) { const c = cal[s(r["Event id"])]; if (!c || /^(cancelled|test)/i.test(s(r["Status"]))) continue; counts[c] = (counts[c] || 0) + 1; }
  const L: Record<string, Row[]> = {}; for (const r of evs) { const d = jsonOf(r["Data"]) as Row; if (d.cal) { const k = s(d.cal).split("|"); (L[k[0]] ??= []).push({ id: s(r["Id"]), school: k[1] }); } }
  const events = rows.map((r) => ({ id: s(r["Id"]), on: s(r["On"]) !== "No", title: s(r["Title"]), kind: s(r["Kind"]), job: s(r["Job"]), look: s(r["Look"]), schools: s(r["Schools"]) || "All", start: ymdCell(r["Start"]), end: ymdCell(r["End"]) || ymdCell(r["Start"]),
    times: s(r["Times"]), ages: s(r["Ages"]), price: s(r["Price"]), cap: Number(r["Cap"]) || 0, booking: s(r["Booking"]), link: s(r["Link"]), blurb: s(r["Blurb"]), owners: jsonOf(r["Owners"]), data: jsonOf(r["Data"]),
    by: s(r["Updated by"]), at: r["Updated at"] ? gasDateString(r["Updated at"]) : "" } as Row)).filter((e) => e.id).map((e) => { e.booked = counts[s(e.id)] || 0; e.lists = L[s(e.id)] || []; return e; });
  return { ok: true, can: EVCAL.editors.includes(first), seeded: 0, live: EVCAL.live, year: EVCAL.year, pageBase: EVCAL.pageBase, schools: EVCAL.schools, bookings: EVCAL.bookings, jobs: EVCAL.jobs,
    kinds: Object.keys(EVCAL.kinds).map((k) => ({ k, l: EVCAL.kinds[k][0], job: EVCAL.kinds[k][1], look: EVCAL.kinds[k][2] })), themes: await evcalThemes(), staff: people.map((p) => p.name), events };
}

// ---------- Employment packs list (hub epbList_). Needs the hub to send 'Staff documents' every few minutes (hub change for Tate).
const EPB_URL = "https://martialartsmentors.com/epb-builder?a=QdBvnCQfaMwALdqeCdyq", EPBWHO = ["mark", "sarah", "hakan", "ridvan"];
export async function epbList(me: Me) {
  if (!EPBWHO.includes(me.name.toLowerCase().split(" ")[0])) return { ok: false, error: "Not allowed." };
  const [m, rows] = await Promise.all([depMeta(), tab("Staff documents", "Saved at")]);
  const dmy = (v: unknown) => ISO.test(s(v)) ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(s(v))).replace(/\.$/, "") : s(v);
  const saved = rows.filter((r) => r["Deputy ID"]).map((r) => ({ at: dmy(r["Saved at"]), by: r["Saved by"] ?? "", name: r["Staff member"] ?? "", id: Number(r["Deputy ID"]), what: r["What"] ?? "", files: r["Files"] ?? "", link: r["Folder link"] ?? "", deputy: r["Deputy note"] ?? "" })).reverse();
  return { ok: true, url: EPB_URL, people: [...m.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, name: p.name })), saved, schools: m.schools };
}

// ---------- Parents' Night Out and Community Growth Day lists (hub evt_ acts list and event). Saving stays with the hub.
// Needs the hub to send the PNO and CGD tabs every few minutes (hub change for Tate).
const EVT = { pno: { ev: "PNO events", pp: "PNO bookings" }, cgd: { ev: "Community Growth Days", pp: "CGD people" }, rev: ["mark", "sarah", "hakan", "ridvan"] };
export async function evtRead(me: Me, b: Row) {
  const k = b.kind === "cgd" ? "cgd" : "pno", T = EVT[k], act = s(b.act || "list"), rev = EVT.rev.includes(me.name.toLowerCase().split(" ")[0]);
  const [E, P] = await Promise.all([tab(T.ev, "Id"), tab(T.pp, "Id")]);
  const evs = E.map((r) => ({ id: s(r["Id"]), date: ymdCell(r["Date"]), school: s(r["School"]), title: s(r["Title"]), data: jsonOf(r["Data"]) as Row })).filter((x) => x.id);
  const pps = (eid?: string) => P.map((r) => ({ id: s(r["Id"]), eid: s(r["Event id"]), name: s(r["Name"]), mobile: s(r["Mobile"]), type: s(r["Type"]), status: s(r["Status"]), data: jsonOf(r["Data"]) as Row, by: s(r["Updated by"]) })).filter((x) => x.id && (!eid || x.eid === eid));
  if (act === "list") {
    const all = pps(), m = await depMeta(), schools = m.units.map((u) => u.school).filter((x, i, a) => x && a.indexOf(x) === i).sort();
    const list = evs.map((e) => { const p = all.filter((x) => x.eid === e.id && x.status !== "Cancelled"); return { id: e.id, date: e.date, school: e.school, title: e.title, n: p.length, inn: p.filter((x) => x.data.inAt).length }; });
    list.sort((a, c) => a.date < c.date ? 1 : -1);
    return { ok: true, events: list, schools, rev };
  }
  const e = evs.find((x) => x.id === s(b.id)); if (!e) return { ok: false, error: "Event not found." };
  if (!rev && e.data) delete e.data.cost;
  return { ok: true, event: { id: e.id, date: e.date, school: e.school, title: e.title, data: e.data }, people: pps(e.id), rev };
}

// ---------- the registry: which kinds, how to run them natively, and the bodies to check them with
type Entry = { run: (me: Me, b: Row) => Promise<Row>; read: (b: Row) => boolean; checks: Row[]; skip?: (me: Me) => boolean; strip?: string[]; fresh?: string[]; writes?: string[]; own?: boolean; learn?: (hub: Row) => Promise<void>; norm?: (x: Row) => Row }; // norm: drop parts AMA OS is now the master of before comparing
/** learn: keeps a hub setting AMA OS can't read itself (e.g. Mark's month themes) from the hub's own answer at each check. */
/** own: the hub can't answer this kind through AMA OS at all (it is handled before the hub's AMA OS route), so there is nothing to compare: AMA OS's own version is served. */
/** fresh: tabs the hub must be sending every few minutes (not just overnight), or AMA OS's copy could miss a change made in the hub. */
export async function freshOk(tabs?: string[], kind?: string) { if (!tabs?.length) return true;
  const [r, d] = await Promise.all([sql`select source, max(at) as at from (select source, synced_at as at from ama_os.mirror where source = any(${tabs}) union all select source, at from ama_os.mirror_runs where source = any(${tabs}) and at > now() - interval '1 day') x group by source`, /* 15 Dec 2026: an empty tab counts as sent (mirror_runs) */ kind ? sql`select at from ama_os.cache where key = ${"w3dirty:" + kind}` : Promise.resolve([])]);
  const dirty = d[0]?.at ? new Date(d[0].at as string).getTime() : 0; // a change made through the hub since: wait for the hub's fresh copy
  return tabs.every((x) => { const a = r.find((y) => y.source === x)?.at, t = a ? new Date(a as string).getTime() : 0; return !!t && Date.now() - t < 35 * 60000 && t > dirty; }); } // 22 Dec 2026: 35 minutes (the hub sends its slower tabs every 15 minutes and sometimes misses one run)
/** A change to this kind went through the hub: AMA OS's copy is behind until the hub sends the tabs again. */
export async function w3Dirty(kind: string) {
  const ks = Object.entries(W3).filter(([k, e]) => e.fresh && (k === kind || e.writes?.includes(kind))).map(([k]) => k);
  for (const k of ks) await sql`insert into ama_os.cache (key, data, at) values (${"w3dirty:" + k}, '{}'::jsonb, now()) on conflict (key) do update set at = now()`; }
export const W3_WRITES = new Set(["prepadd", "preppaid", "preplink", "prepsess", "campupdate", "campcash", "campapprove", "campswap", "campmove", "camprefund", "campaddday", "campedit", "epbsave", "epbnewstaff"]);
export const W3: Record<string, Entry> = {
  absvideo: { run: (me) => absVideo(me), read: () => true, checks: [{ kind: "absvideo" }], fresh: ["Absentees"], skip: (me) => me.hubRole === "instructor" },
  camphub: { run: (me, b) => campHub(me, b), read: (b) => !b.links, checks: [{ kind: "camphub" }], fresh: ["Camp bookings", "Camp staff", "Camp roster", "Camp roster log"], writes: ["campupdate", "campcash", "campcomp", "campapprove", "campswap", "campmove", "camprefund", "campaddday", "campedit"], strip: ["ed", "incomplete"] /* 18 Dec 2026: AMA OS adds the details for Edit, and the unpaid checkouts */, skip: (me) => !CAMP_VIEW.includes(me.first.toLowerCase()) },
  evcal: { learn: async (h) => { if (Array.isArray(h.themes) && h.themes.length === 12) await sql`insert into ama_os.cache (key, data, at) values ('evcal_themes', ${sql.json(h.themes as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }, run: (me) => evcalList(me), read: (b) => !b.act || b.act === "list", checks: [{ kind: "evcal", act: "list" }], fresh: ["Events calendar", "Community Growth Days", "CGD people"], skip: (me) => !MGMT_VIEW.includes(me.first.toLowerCase()) },
  epblist: { run: (me) => epbList(me), read: () => true, checks: [{ kind: "epblist" }], fresh: ["Staff documents"], writes: ["epbsave", "epbnewstaff"] },
  pno: { run: (me, b) => evtRead(me, b), read: (b) => !b.act || b.act === "list" || b.act === "event", checks: [{ kind: "pno", act: "list" }], fresh: ["PNO events", "PNO bookings"] },
  cgd: { run: (me, b) => evtRead(me, b), read: (b) => !b.act || b.act === "list" || b.act === "event", checks: [{ kind: "cgd", act: "list" }], fresh: ["Community Growth Days", "CGD people"] },
  upcoming: { run: (me, b) => import("./upcoming.ts").then((m) => m.upcoming(me, b)), read: () => true, norm: (x) => ({ ...x, events: ((x.events as Row[]) ?? []).filter((e) => e.k !== "parties") }) /* 22 Dec 2026: AMA OS is the master of birthday parties since 19 Dec (Tate); the hub misses parties booked in AMA OS */, checks: [{ kind: "upcoming", fresh: true }], strip: ["now", "u"] /* u: the grading floor link (Toolkit full link vs the hub's short one, same page) */, fresh: ["LD grading", "Prep bookings"] }, // 15 Dec 2026: Today & coming up
  gnums: { learn: async (h) => { if (Array.isArray(h.targets)) await sql`insert into ama_os.cache (key, data, at) values ('gnums_torder', ${sql.json((h.targets as Row[]).map((x) => s(x.school)) as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }, run: (me) => gnums(me.first.toLowerCase()), read: () => true, checks: [{ kind: "gnums", fresh: true }], strip: ["at"], fresh: ["GNUMS read"] }, // 15 Dec 2026: grading numbers (needs the hub to send "GNUMS read")
  ihub: { run: (me, b) => import("./ihub.ts").then((m) => m.ihub(me, b)), read: () => true, checks: [{ kind: "ihub", fresh: true }], strip: ["now", "u", "up"] /* up: Today & coming up, checked on its own */, fresh: ["LD grading", "Prep bookings", "Training requests"] }, // 15 Dec 2026: Instructor hub
  xmashub: { run: (me) => xmasHub(me), read: () => true, checks: [{ kind: "xmashub" }], skip: (me) => !MGMT_VIEW.includes(me.first.toLowerCase()) },
  preplist: { own: true, run: () => prepList(), read: () => true, checks: [{ kind: "preplist" }], fresh: ["Prep bookings"], writes: ["prepadd", "preppaid", "preplink", "prepsess"] }, // 15 Dec 2026: prep sessions read by AMA OS
  prepview: { run: () => prepView(), read: () => true, checks: [{ kind: "prepview" }], fresh: ["Prep bookings"], writes: ["prepadd", "preppaid", "preplink", "prepsess"] },
  gmoney: { run: (me) => gmoney(me.first.toLowerCase()), read: () => true, checks: [{ kind: "gmoney", fresh: true }], strip: ["at"], fresh: ["Prep bookings"] }, // 15 Dec 2026: from the Toolkit's grading data (ama_os.grading_money)
  skills: { strip: ["row"], run: (me, b) => import("./skills.ts").then((m) => m.skillsRead(me as never, b)), read: (b) => ["mine", "queue"].includes(s(b.act || "mine")), checks: [{ kind: "skills", act: "mine" }, { kind: "skills", act: "queue" }], fresh: ["Staff skills"] }, // 23 Dec 2026
  gradelist: { run: (me) => import("./gradelist.ts").then((m) => m.gradeList(me)), read: () => true, checks: [{ kind: "gradelist" }], fresh: ["Grading EFC", "Grading review"], writes: ["gradesave", "gradefix", "gradesend"] }, // 23 Dec 2026
  gradepace: { strip: ["at"], run: (me) => gradePace(me.first.toLowerCase()), read: () => true, checks: [{ kind: "gradepace" }] },
  promo: { run: (me, b) => promoRead(me, b), read: (b) => ["list", "day", "people", "wins"].includes(s(b.act || "list")), checks: [{ kind: "promo", act: "list" }, { kind: "promo", act: "people" }], strip: ["toBook", "efcJoin"] /* the same rule both sides; the hub keeps a 30-minute copy, so it lags new bookings. efcJoin: added by AMA OS to both (20 Dec 2026) */, fresh: ["Promotions", "Promo hand-outs", "Promo attendance", "Promo joins", "Promo follow-ups"] }, // 15 Dec 2026: Promotions read by AMA OS (hub v590 sends the tabs)
  curr: { run: (me, b) => import("./hubset.ts").then((m) => m.curr(me, b)), read: (b) => !b.act || b.act === "list", checks: [{ kind: "curr", act: "list" }], fresh: ["Belt curriculum", "Hub settings"], writes: ["curr"], skip: (me) => !/^(owner|full)$/i.test(me.hubRole) && !["mark", "sarah", "hakan", "ridvan", "busra", "tate"].includes(me.first.toLowerCase()) }, // 16 Dec 2026: the belt curriculum (needs the 16 Dec hub change: Hub settings)
  ldg: { run: (me) => ldgList(me), read: (b) => !b.act || b.act === "list", checks: [{ kind: "ldg", act: "list" }], fresh: ["LD grading"] }, // only once the hub sends LD grading every few minutes (hub change for Tate)
};

// ---------- side-by-side check
const IGN = new Set(["native", "cachedAt", "_swr", "copyAge", "fresh", "timing", "at_", "_ms"]);
function kindOf(v: unknown) { return v === null || v === undefined ? "null" : Array.isArray(v) ? "array(" + v.length + ")" : typeof v === "string" ? "text(" + v.length + ")" : typeof v; }
function diff(a: unknown, b: unknown, path: string, out: string[], strip: Set<string>) {
  if (out.length >= 25) return;
  if (a === b) return;
  if (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9) return;
  if ((a === null || a === undefined || a === "") && (b === null || b === undefined || b === "")) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b)); }
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], path + "[" + i + "]", out, strip);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const A = a as Row, B = b as Row;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (IGN.has(k) || strip.has(k)) continue; diff(A[k], B[k], path + "." + k, out, strip); }
    return;
  }
  out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b) + (typeof a === typeof b && typeof a !== "object" ? " (different)" : ""));
}
export function compare(os: unknown, hub: unknown, strip: string[] = []) { const out: string[] = []; diff(os, hub, "", out, new Set(strip)); return out; }

/** Runs every check as Mark (the hub as Mark at the same moment). A kind goes live once a check matches; a later mismatch takes it off again. */
export async function w3Check(hubAs: (b: Row) => Promise<Row>, me: Me, only?: string, dev = false) { // dev: a trial run that ignores freshness and doesn't change what is live
  const log: string[] = [];
  for (const [kind, e] of Object.entries(W3)) {
    if (only && only !== kind) continue;
    if (e.own) { log.push(kind + ": AMA OS's own (the hub can't answer it through AMA OS)"); continue; }
    if (kind === "camphub" && await import("./camp.ts").then((C) => C.campOn()).catch(() => false)) { log.push("camphub: AMA OS runs the camp (camp_native on), the hub isn't asked"); continue; } // 22 Dec 2026: asking the hub's camp page would run the hub's own Square check
    let same = true; const diffs: string[] = [];
    if (!dev && !(await freshOk(e.fresh))) { same = false; diffs.push("waiting: the hub doesn't send " + (e.fresh ?? []).join(", ") + " every few minutes yet"); }
    else for (const b of e.checks) {
      try {
        let [os, hub] = await Promise.all([e.run(me, dev ? { ...b, _dev: true } : b), hubAs(b)]);
        if (!hub || (hub as Row).ok === false) { same = false; diffs.push("hub answered " + s((hub as Row)?.error).slice(0, 80)); continue; }
        if (e.learn) { await e.learn(hub as Row); os = await e.run(me, dev ? { ...b, _dev: true } : b); }
        if (e.norm) { os = e.norm(os as Row); hub = e.norm(hub as Row); }
        const d = compare(os, hub, e.strip); if (d.length) { same = false; diffs.push(...d.map((x) => JSON.stringify(b).slice(0, 60) + " " + x)); }
      } catch (err) { same = false; diffs.push("native failed: " + String((err as Error).message ?? err).slice(0, 160)); }
    }
    if (dev) { log.push(kind + " (trial): " + (same ? "same" : diffs.slice(0, 12).join(" ; "))); continue; }
    await sql`insert into ama_os.cache (key, data, at) values (${"w3chk:" + kind}, ${sql.json({ same, diffs: diffs.slice(0, 25), at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    log.push(kind + ": " + (same ? "same" : diffs.length + " differences"));
  }
  OK = null;
  return log;
}
let OK: { t: number; m: Record<string, boolean> } | null = null;
/** Is this kind live natively (its last check matched)? Cached for a minute per function instance. */
export async function w3Ok(kind: string) {
  if (!W3[kind]) return false;
  if (!OK || Date.now() - OK.t > 60000) { const r = await sql`select key, data from ama_os.cache where key like 'w3chk:%'`; const m: Record<string, boolean> = {}; for (const x of r) m[s(x.key).slice(6)] = (x.data as Row).same === true; OK = { t: Date.now(), m }; }
  return !!OK.m[kind];
}
