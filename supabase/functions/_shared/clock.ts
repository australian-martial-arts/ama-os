// 27 Dec 2026 (Tate): the Deputy autopilot, the 30-minute shift reminder and the lateness heads-up, done by AMA OS (hub dpaTick_, geoTick_, payPreTick_, lateHu*).
// The end-of-shift check (hub payEosTick_) is at the bottom, with its own switch (shift_end). Same rules and
// words as the hub, approved by Mark 16, 23, 26 and 29 Nov 2026:
//  5 min after a shift starts with nobody clocked on: one text (1 = here and forgot, 2 = running late, 3 = not working)
//  20 min in with no clock-on and no reply: the manager on duty, Mark, Hakan and Sarah are told
//  clocked on more than 5 min late: asked for the reason; still on 20 min after the finish: asked when they finished
//  clocked on or off away from the school, or with no rostered shift: on Staff updates; 8pm: one text to Busra if anything needs checking
// A text alone never clocks anyone on; starts are only set back when they clocked on within 15 min; a finish is never set later than rostered.
// Everything is off until its automation (deputy_autopilot; shift_reminder; late_huddle) moves here, which stops the hub at the same moment.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { dep, depAll, meta } from "./deputy.ts";
import { deliver, e164, owns, sendSms, staffMobile, staffTell } from "./send.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
export type Shift = { Id: number; Employee: number; StartTime: number; EndTime: number; OperationalUnit: number; TotalTime?: number; MatchedByTimesheet?: number; Published?: boolean };
export type Sheet = { Id: number; Employee: number; StartTime: number; EndTime: number; IsInProgress?: boolean; Discarded?: boolean; IsLeave?: boolean; Roster?: number; OperationalUnit?: number };
type P = { mob?: string; sent?: number; seen?: number; rid?: number; nomob?: 1; mgr?: number; res?: string; wait?: number; fAt?: number; done?: 1; reply?: string; late?: number; ts?: number };
export type State = { day: string; p: Record<string, P>; dg: number; geo: Record<string, 1> };
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney", err = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 120);
const DPA = { late: 5, back: 15, mgr: 20, out: 20, why: 5, replyHours: 6, digest: 20, from: 6, until: 22 };
export const SKIP = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie"], CC = ["mark", "hakan", "sarah"];
/** The manager on duty by school and day, Mon = 1 (hub EOS.mgr). */
export const MGR: Record<string, Record<number, string>> = { Marrickville: { 1: "mark", 2: "mark", 3: "mark", 4: "hakan", 5: "mark", 6: "hakan", 7: "mark" }, Sydenham: { 1: "busra", 2: "phu", 3: "mark", 4: "phu", 7: "mark" },
  Concord: { 2: "gericho", 4: "gericho", 5: "phu" }, Auburn: { 1: "gericho", 5: "gericho" }, Sylvania: { 1: "phu", 3: "phu", 6: "phu" } };
const GEO = { maxM: 300, poor: 1000, from: 6, until: 23, at: { Marrickville: [-33.90245, 151.16048], Sydenham: [-33.91642, 151.16623], Concord: [-33.86624, 151.10788], Auburn: [-33.853, 151.03385], Sylvania: [-34.01805, 151.10339] } as Record<string, number[]> };

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hour = (d: Date) => Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d));
const hma = (u: number) => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const t = (u: number) => hma(u).replace(":00", "");
const day = (u: number) => AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(u * 1000)).replace(",", "");
const span = (r: Shift) => day(r.StartTime) + ", " + hma(r.StartTime) + " to " + hma(r.EndTime);
const cap = (n: unknown) => { const f = s(n).split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };
const low1 = (n: string) => n.toLowerCase().split(" ")[0];
/** A Sydney wall-clock time as unix seconds. */
export function sydney(d: string, h: number, m: number) {
  const g = Date.parse(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(g)).map((x) => [x.type, x.value]));
  return (g - (Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - g)) / 1000;
}
type O = { first: string; name: string; school: string; when: string; end: string; mgrFirst: string; reply?: string; at?: string; endSet?: string };
export function dpaText(k: string, o: O): string {
  return ({
    in: `Hi ${o.first}, your ${o.when} shift at AMA ${o.school} has started and you are not clocked on in Deputy. Reply 1 if you are here and forgot, 2 if you are running late, or 3 if you are not working this shift.`,
    in1: `Thanks ${o.first}, you are clocked on from ${o.when}. Please remember to clock on in Deputy next time.`,
    in1w: `Thanks ${o.first}. Please clock on in the Deputy app now (it checks you are at ${o.school}). As soon as you do, your start will be set back to ${o.when}.`,
    mgrCheck: `${o.name} replied that they are at ${o.school} for the ${o.when} shift but has not clocked on in Deputy. Please check they are there.`,
    in2: "Thanks, noted. Please clock on in Deputy as soon as you arrive.",
    in3: `Thanks ${o.first}, you have been taken off this shift and ${o.mgrFirst} has been told.`,
    inX: "Thanks, we have passed this on.",
    mgrNoShow: `${o.name} has not clocked on for the ${o.when} shift at ${o.school} and has not replied to our text. You may need cover.`,
    mgrOff: `${o.name} is not working the ${o.when} shift at ${o.school} today${o.reply ? ` ("${o.reply}")` : ""}. They have been taken off the roster.`,
    out: `Hi ${o.first}, you are still clocked on in Deputy for your shift that finished at ${o.end}. Reply 1 to clock off at ${o.end}, or reply with the time you finished (for example 5:45).`,
    out1: `Thanks, you are clocked off at ${o.endSet}.`,
    why: `Hi ${o.first}, you clocked on at ${o.at} for your ${o.when} shift at AMA ${o.school}. Please reply with the reason you were late. It is kept on your record.`,
    why1: "Thanks, noted.",
  } as Record<string, string>)[k] ?? "";
}
/** Hub updType_: which heading an update goes under. */
export function updType(x: string) {
  return /may need cover/i.test(x) ? "Needs cover" : /taken off the roster|not working the/i.test(x) ? "Off the roster" : /location check/i.test(x) ? "Clocked on away" : /without a rostered shift/i.test(x) ? "Not rostered"
    : /only clocked on at/i.test(x) ? "Late" : /replied that they are at/i.test(x) ? "Check they are there" : /^Deputy today/i.test(x) ? "End of day" : "Update";
}

/** What the rules do to the outside world, so a preview and the tests can run the same rules and change nothing. */
export type Io = {
  text(key: string, kind: string, mob: string, body: string): Promise<unknown>;
  tell(key: string, kind: string, first: string, body: string): Promise<boolean>;
  log(action: string, person: string, school: string, shift: string, change: string, reason: string, rid: unknown, result: string): Promise<unknown>;
  upd(body: string, texted: string): Promise<unknown>;
  mobile(emp: number): Promise<string>;
  dep(path: string, body: Row): Promise<unknown>;
  sheet(r: Shift): Promise<Sheet | null>;
};
export type Ctx = { now: number; dow: number; since: number; names: Record<string, string>; school: Record<string, string>; ro: Shift[]; ts: Sheet[]; io: Io };
const about = (r: Shift, c: Ctx) => { const name = c.names[r.Employee] ?? "", school = c.school[r.OperationalUnit] || "AMA", mgr = MGR[school]?.[c.dow] ?? "";
  return { name, school, mgr, o: { first: cap(name), name, school, when: t(r.StartTime), end: t(r.EndTime), mgrFirst: mgr ? cap(mgr) : "the manager" } as O }; };

/** Possible no-show: the only one told at once, to the manager on duty and Mark, Hakan and Sarah. Everything else is on Staff updates. */
async function noShow(c: Ctx, r: Shift, body: string, mgr: string, me: string) {
  const got: string[] = [];
  for (const p of [...new Set([mgr, ...CC])]) if (p && p !== me && await c.io.tell("dpa:mgr" + r.Id + ":" + p, "cover", cap(p), body)) got.push(cap(p));
  await c.io.upd(body, got.join(", ")); return got;
}
async function lateUpd(c: Ctx, o: O, x: Sheet, r: Shift) {
  await c.io.upd(`${o.name} said they forgot to clock on for the ${o.when} shift at AMA ${o.school}, but only clocked on at ${t(x.StartTime)} (${Math.round((x.StartTime - r.StartTime) / 60)} min after the start). Their start time was not changed.`, "");
}
/** Hub dpaRun_: every published shift today against the clock-ons. */
export async function dpaRun(st: State, c: Ctx) {
  const { now, io } = c;
  for (const r of c.ro) {
    const { name, school, mgr, o } = about(r, c), me = low1(name); if (!name || SKIP.includes(me) || r.StartTime > now) continue;
    const x = c.ts.find((y) => y.StartTime <= now && ((!!r.MatchedByTimesheet && y.Id === r.MatchedByTimesheet) || (y.Employee === r.Employee && y.StartTime < r.EndTime + 3600 && (y.IsInProgress ? now : y.EndTime) > r.StartTime - 3 * 3600))) ?? null;
    const shift = span(r), kIn = "in" + r.Id, kWhy = "why" + r.Id, kOut = "out" + r.Id, log = (a: string, ch: string, why: string, res: string) => io.log(a, name, school, shift, ch, why, r.Id, res);
    const mine = r.StartTime >= c.since; // shifts that started before AMA OS took over were the hub's
    if (mine && !x && !st.p[kIn] && now >= r.StartTime + DPA.late * 60 && now < r.EndTime) {
      const mob = await io.mobile(r.Employee);
      if (mob) { st.p[kIn] = { mob, sent: now, seen: now, rid: r.Id }; await io.text("dpa:" + kIn, "in", mob, dpaText("in", o)); await log("Clock-on check", `Not clocked on ${DPA.late} min after the start`, "", "Text sent"); }
      else { st.p[kIn] = { sent: now, nomob: 1 }; await log("Clock-on check", "Not clocked on, no mobile in Deputy", "", "Needs checking"); }
    }
    const pi = st.p[kIn];
    if (pi && !pi.done && !pi.mgr && !x && now >= r.StartTime + DPA.mgr * 60 && now - (pi.sent ?? 0) >= (DPA.mgr - DPA.late) * 60 && now < r.EndTime) {
      pi.mgr = now; const got = await noShow(c, r, dpaText("mgrNoShow", o), mgr, me);
      await log("No-show alert", `Not clocked on and no reply after ${DPA.mgr} min`, got.length ? "Told " + got.join(", ") : "Nobody could be told", "Needs checking");
    }
    if (pi?.res === "forgot" && pi.wait) {
      const f = pi.fAt ?? now;
      if (x) { pi.wait = 0;
        if (x.StartTime - f <= 1800 && x.StartTime <= r.StartTime + DPA.back * 60) {
          let ok = true; if (x.StartTime > r.StartTime) try { await io.dep("resource/Timesheet/" + x.Id, { StartTime: r.StartTime, SupervisorComment: `Forgot to clock on. Clocked on in Deputy at ${t(x.StartTime)}, start set back to the rostered start by AMA OS.` }); } catch (_) { ok = false; }
          if (ok && pi.mob) await io.text("dpa:in1" + r.Id, "in1", pi.mob, dpaText("in1", o));
          await log("Forgot to clock on", `Clocked on in Deputy at ${t(x.StartTime)}` + (ok ? ", start set back to " + o.when : ". Could not set the start back in Deputy"), pi.reply ?? "", ok ? "Fixed" : "Needs checking");
        } else { await log("Forgot to clock on", `Said they were here but only clocked on at ${t(x.StartTime)}. Start not changed`, pi.reply ?? "", "Needs checking"); await lateUpd(c, o, x, r); }
      } else if (now - f >= 1800) { pi.wait = 0; await io.upd(dpaText("mgrCheck", o), ""); await log("Forgot to clock on", "Said they were here but did not clock on in Deputy within 30 min", pi.reply ?? "", "Needs checking"); }
    }
    if (mine && x && !st.p[kWhy] && x.StartTime > r.StartTime + DPA.why * 60 && x.StartTime < r.EndTime && now - x.StartTime < 3 * 3600 && pi?.res !== "forgot") {
      const late = Math.round((x.StartTime - r.StartTime) / 60), ch = `${late} min late (clocked on ${t(x.StartTime)})`;
      if (pi?.res === "late") { st.p[kWhy] = { done: 1 }; await log("Late clock-on", ch, pi.reply ?? "", "Reason given"); }
      else { const mob = await io.mobile(r.Employee); st.p[kWhy] = { mob, sent: now, seen: now, rid: r.Id, late };
        if (mob) await io.text("dpa:" + kWhy, "why", mob, dpaText("why", { ...o, at: t(x.StartTime) })); await log("Late clock-on", ch, "", mob ? "Reason asked" : "No mobile"); }
    }
    if (x?.IsInProgress && !st.p[kOut] && r.EndTime + DPA.out * 60 >= c.since && now >= r.EndTime + DPA.out * 60 && now - r.EndTime < 6 * 3600
      && !c.ro.some((y) => y.Employee === r.Employee && y.Id !== r.Id && y.StartTime >= r.EndTime - 60 && y.StartTime <= r.EndTime + 3600)) {
      const mob = await io.mobile(r.Employee); st.p[kOut] = { mob, sent: now, seen: now, rid: r.Id, ts: x.Id };
      if (mob) await io.text("dpa:" + kOut, "out", mob, dpaText("out", o)); await log("Clock-off check", `Still clocked on ${DPA.out} min after the finish`, "", mob ? "Text sent" : "Needs checking");
    }
  }
}
/** The finish time in a reply ("1", "done", "5:45", "545", "9.30pm"), as unix seconds; 0 = none given. Hub rules, but "545" is read as 5:45 (the hub read 54 and gave up). */
export function finishAt(txt: string, r: Shift, now: number): number {
  if (/^\s*1\s*$/.test(txt) || /^(done|yes|yep|ok|okay|finished|correct|y|1)[.! ]*(thanks|thank you|ty)?[.! ]*$/i.test(txt.toLowerCase())) return r.EndTime;
  const m = /(\d{1,2})(?:[:.](\d{2})|(\d{2}))?(?!\d)\s*(am|pm)?/i.exec(txt.replace(/^\s*1\s+(?=\d)/, "")); if (!m) return 0;
  const h = +m[1], mi = +(m[2] || m[3] || 0), ap = (m[4] ?? "").toLowerCase(), d = ymd(new Date(r.StartTime * 1000)); let best = 0;
  for (const hh of ap === "pm" ? [h % 12 + 12] : ap === "am" ? [h % 12] : [h, h + 12]) if (hh < 24 && h <= 12 && mi < 60) { const u = sydney(d, hh, mi); if (u > r.StartTime && u <= now + 300 && (!best || Math.abs(u - r.EndTime) < Math.abs(best - r.EndTime))) best = u; }
  return best;
}
/** Hub dpaReply_: a staff member's reply to one of the texts above. */
export async function dpaReply(k: string, x: P, body: string, c: Ctx) {
  const txt = body.trim(), low = txt.toLowerCase(), kind = k.startsWith("out") ? "out" : k.startsWith("why") ? "why" : "in", { io } = c;
  const r = c.ro.find((y) => y.Id === x.rid); if (!r) { x.done = 1; return; }
  const { name, school, o } = about(r, c); o.reply = txt.slice(0, 120); x.reply = txt.slice(0, 200);
  const say = (kd: string, o2: O = o) => io.text("dpa:" + kd + ":" + k, kd, x.mob ?? "", dpaText(kd, o2)), log = (a: string, ch: string, res: string) => io.log(a, name, school, span(r), ch, txt, r.Id, res);
  x.done = 1;
  if (kind === "why") { await log("Late reason", (x.late || "?") + " min late", "Reason given"); return void await say("why1"); }
  if (kind === "out") {
    const said = finishAt(txt, r, c.now); if (!said) { await log("Forgot to clock off", "Reply did not give a finish time", "Needs checking"); return void await say("inX"); }
    x.res = "out"; const end = Math.min(said, r.EndTime), past = said > r.EndTime + 300, tn = await io.sheet(r);
    if (tn?.IsInProgress) try {
      await io.dep("supervise/timesheet/end", { intTimesheetId: tn.Id, intMealbreakMinute: Math.max(0, Math.round(((r.EndTime - r.StartTime) / 3600 - (Number(r.TotalTime) || 0)) * 60)) });
      await io.dep("resource/Timesheet/" + tn.Id, { EndTime: end, SupervisorComment: `Forgot to clock off. Clocked off by AMA OS at ${t(end)} (staff replied "${txt.slice(0, 60)}").` });
    } catch (e) { await log("Forgot to clock off", "Could not clock off in Deputy: " + err(e), "Needs checking"); return void await say("inX"); }
    await log("Forgot to clock off", (tn && !tn.IsInProgress ? "Already clocked off" : `Clocked off at ${t(end)} by AMA OS`) + (past ? `. Said they finished at ${t(said)}, ${Math.round((said - r.EndTime) / 60)} min past the rostered finish, so it was set to the rostered finish` : ""), past ? "Needs checking" : "Fixed");
    return void await say("out1", { ...o, endSet: t(end) });
  }
  const c1 = /^\s*1\b/.test(txt) || (!/^\s*[23]\b/.test(txt) && /(forgot|i'?m here|im here|^here|already|at work|arrived|clocked)/i.test(low));
  const c3 = /^\s*3\b/.test(txt) || (!/^\s*[12]\b/.test(txt) && /(not working|not coming|sick|unwell|can'?t (make|come|work)|cant (make|come|work)|day off|not in today|swapped|swap)/i.test(low));
  const c2 = /^\s*2\b/.test(txt) || (!c1 && !c3 && /(late|on my way|omw|running|traffic|min|soon|coming|nearly|almost)/i.test(low));
  if (c1) {
    x.res = "forgot"; x.fAt = c.now; const tn = await io.sheet(r);
    if (!tn) { x.wait = 1; await log("Forgot to clock on", "Asked to clock on in the Deputy app", "Waiting"); return void await say("in1w"); }
    if (tn.StartTime > r.StartTime + DPA.back * 60) { await log("Forgot to clock on", `Said they forgot but clocked on at ${t(tn.StartTime)}. Start not changed`, "Needs checking"); return void await lateUpd(c, o, tn, r); }
    if (tn.StartTime > r.StartTime) try { await io.dep("resource/Timesheet/" + tn.Id, { StartTime: r.StartTime, SupervisorComment: `Forgot to clock on. Start set back to the rostered start by AMA OS (staff replied "${txt.slice(0, 60)}").` }); }
    catch (e) { await log("Forgot to clock on", "Could not set the start back in Deputy: " + err(e), "Needs checking"); return void await say("inX"); }
    await log("Forgot to clock on", `Clocked on in Deputy at ${t(tn.StartTime)}, start set back to ${o.when}`, "Fixed"); await say("in1");
  } else if (c3) {
    x.res = "off"; const tn = await io.sheet(r);
    if (tn) { await log("Not working (texted)", "Replied 3 but is clocked on", "Needs checking"); return void await say("inX"); }
    try { await io.dep("supervise/roster/discard", { intRosterArray: [r.Id] }); } // the hub said "taken off" even when Deputy refused; now the manager is asked to check instead
    catch (e) { await log("Not working (texted)", "Could not remove from the roster: " + err(e), "Needs checking"); await io.upd(`${o.name} is not working the ${o.when} shift at ${school} today ("${o.reply}"). They could not be taken off the roster in Deputy, please do it there.`, ""); return void await say("inX"); }
    await io.upd(dpaText("mgrOff", o), ""); await log("Not working (texted)", "Taken off the roster", "Removed from Deputy"); await say("in3");
  } else if (c2) { x.res = "late"; await log("Running late", "Replied running late", "Noted"); await say("in2"); }
  else { await log("Reply to clock-on check", "Could not tell what they meant", "Needs checking"); await say("inX"); }
}
const km = (a: number[], b: number[]) => { const q = Math.PI / 180, dA = (b[0] - a[0]) * q, dO = (b[1] - a[1]) * q, h = Math.sin(dA / 2) ** 2 + Math.cos(a[0] * q) * Math.cos(b[0] * q) * Math.sin(dO / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
/** Hub geoTick_: clocked on or off away from the school, or without a rostered shift. */
export async function geoRun(st: State, c: Ctx, geos: Row[]) {
  for (const g of geos) {
    if ((g.Orm && g.Orm !== "DeputecTimesheet") || !["TimesheetStart", "TimesheetEnd"].includes(s(g.Action))) continue;
    const x = c.ts.find((y) => y.Id === Number(g.RecId)), on = g.Action === "TimesheetStart", k = g.RecId + (on ? "S" : "E"); if (!x || st.geo[k]) continue;
    const school = c.school[x.OperationalUnit ?? 0] ?? "", at = GEO.at[school]; if (!at) continue; st.geo[k] = 1;
    const u = on ? x.StartTime : (x.EndTime || c.now), name = c.names[x.Employee] ?? "Staff " + x.Employee; if (/^mark\b/i.test(name) || u < c.since) continue;
    const d = km(at, [Number(g.Latitude), Number(g.Longitude)]), acc = Number(g.Accuracy) || 0, away = d * 1000 - Math.min(acc, 150) > GEO.maxM; if (acc <= GEO.poor && !away) continue;
    const what = on ? "clocked on" : "clocked off", dk = d < 10 ? d.toFixed(1) : String(Math.round(d));
    await c.io.log(away ? (on ? "Clocked on away from school" : "Clocked off away from school") : "Location not confirmed", name, school, day(x.StartTime) + " " + hma(x.StartTime), away ? `${dk} km from ${school}` : `GPS out by ${Math.round(acc)} m`, "", x.Roster || "", "Needs checking");
    await c.io.upd(`Deputy location check: ${name} ${what} for AMA ${school} at ${t(u)} ` + (away ? `about ${dk} km from the school.` : `but their phone could not confirm where they were (GPS out by about ${(acc / 1000).toFixed(1)} km).`) + ` Please check with ${cap(name)}.`, "");
  }
  for (const x of c.ts) {
    const k = "U" + x.Id; if (x.Roster || st.geo[k] || c.now - x.StartTime < 600) continue; st.geo[k] = 1;
    const school = c.school[x.OperationalUnit ?? 0] || "AMA", name = c.names[x.Employee] ?? "Staff " + x.Employee; if (/^mark\b/i.test(name) || x.StartTime < c.since) continue;
    await c.io.log("Unrostered clock-on", name, school, day(x.StartTime) + " " + hma(x.StartTime), "Clocked on with no rostered shift", "", "", "Needs checking");
    await c.io.upd(`Deputy check: ${name} clocked on for AMA ${school} at ${t(x.StartTime)} without a rostered shift. Please check with ${cap(name)}.`, "");
  }
}
export function digestText(rows: Row[]): string {
  const need = rows.filter((r) => s(r["Result"]) === "Needs checking"), fixed = rows.filter((r) => /^(Fixed|Removed from Deputy|Noted|Reason given)$/.test(s(r["Result"]))).length;
  return need.length ? `Deputy today: ${need.length} to check: ` + need.slice(0, 5).map((r) => `${cap(r["Person"])} (${s(r["School"])}, ${s(r["Action"]).toLowerCase()})`).join("; ") + (need.length > 5 ? " and more" : "") + `. ${fixed} sorted automatically. Details in AMA OS: Payroll & Rostering, Log.` : "";
}

// ---------- Live
const range = (d: string) => ({ s1: { field: "Date", type: "ge", data: d }, s2: { field: "Date", type: "le", data: d } });
const good = (x: Sheet) => !x.Discarded && !x.IsLeave;
const MOB = new Map<number, string>();
async function mobileOf(emp: number) {
  if (MOB.has(emp)) return MOB.get(emp)!;
  let m = ""; try { const e = await dep("resource/Employee/" + emp) as Row; if (e?.Contact) { const c = await dep("resource/Contact/" + e.Contact) as Row; m = e164(c.Mobile || c.Phone1); } } catch (e) { console.log("dpa mobile " + err(e)); }
  if (!/^\+61\d{9}$/.test(m)) m = ""; if (m) MOB.set(emp, m); return m;
}
async function outbox(tabName: string, id: string, key: string, f: Row) { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tabName}, ${id}, ${key}, 'add', ${sql.json(f as never)}, 'AMA OS')`; }
export async function addUpdate(body: string, texted: string) {
  if ((await sql`select 1 from ama_os.hub_outbox where tab = 'Staff updates' and op = 'add' and fields->>'Text' = ${body} and created_at > now() - interval '30 minutes'`).length) return;
  const school = Object.keys(GEO.at).find((x) => body.includes(x)) ?? "", who = body.match(/^(?:Deputy (?:location )?check:\s*)?([A-Z][A-Za-z'\-]+(?: [A-Z][A-Za-z'\-]+){0,2}?) (?:has|is|replied|said|clocked)\b/)?.[1] ?? "", type = updType(body);
  await outbox("Staff updates", "U" + Date.now().toString(36).toUpperCase() + crypto.randomUUID().slice(0, 3).toUpperCase(), "Id", { At: { $date: new Date().toISOString() }, Type: type, School: school, Person: who, Text: body, Urgent: type === "Needs cover" ? "Yes" : "", Texted: texted });
}
const live: Io = {
  text: (key, kind, mob, body) => mob ? deliver(key, { flow: "clock", record: key, kind, channel: "sms", to: mob, body }, () => sendSms(mob, body)) : Promise.resolve(""),
  tell: (key, kind, first, body) => staffTell(key, "clock", key, kind, first, body, "", { title: "May need cover", now: true, tag: "staff-cover" }),
  log: (Action, Person, School, Shift_, Change, Reason, rid, Result) => outbox("Shift changes", s(rid), "Deputy roster id", { At: { $date: new Date().toISOString() }, By: "AMA OS", Action, Person, School, Shift: Shift_, Change, Reason, Result }),
  upd: addUpdate, mobile: mobileOf, dep: (p, b) => dep(p, { method: "POST", body: JSON.stringify(b) }),
  sheet: async (r) => (await depAll("Timesheet", { s0: { field: "Employee", type: "eq", data: r.Employee }, ...range(ymd(new Date(r.StartTime * 1000))) }) as unknown as Sheet[]).filter((x) => good(x) && x.StartTime < r.EndTime + 3600)[0] ?? null,
};
/** The first message from this mobile after a time (hub cxInbound_). */
export async function inbound(mob: string, after: number): Promise<{ at: number; body: string } | null> {
  const { contactByPhone } = await import("./send.ts"), { ghl, GHL_LOCATION } = await import("./ghl.ts"), cid = await contactByPhone(mob); if (!cid) return null; let best: { at: number; body: string } | null = null;
  for (const cv of (((await ghl("/conversations/search", { locationId: GHL_LOCATION, contactId: cid })).conversations as Row[]) ?? []).slice(0, 2)) {
    const m = (await ghl("/conversations/" + cv.id + "/messages", { limit: 50 })).messages as Row | Row[];
    for (const x of (Array.isArray(m) ? m : (m?.messages as Row[])) ?? []) { const u = Math.floor(Date.parse(s(x.dateAdded)) / 1000); if (x.direction === "inbound" && s(x.body) && u > after && (!best || u < best.at)) best = { at: u, body: s(x.body) }; }
  }
  return best;
}
async function context(d: string, now: number, since: number, io: Io): Promise<Ctx> {
  const [m, ro, ts] = await Promise.all([meta(), depAll("Roster", range(d)), depAll("Timesheet", range(d))]);
  const wd = new Date(d + "T12:00:00Z").getUTCDay() || 7;
  return { now, since, dow: wd, names: m.names, school: m.school, io, ro: (ro as unknown as Shift[]).filter((r) => r.Employee && r.Published), ts: (ts as unknown as Sheet[]).filter(good) };
}
/** Every 5 minutes. Nothing at all until AMA OS owns it. */
export async function clockTick() {
  if (!(await owns("clock"))) return { off: true };
  // one run at a time: two together would log and change Deputy twice (the texts are once per key either way)
  if (!(await sql`insert into ama_os.cache (key, data, at) values ('dpa_run', '{}'::jsonb, now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '4 minutes' returning 1`).length) return { busy: true };
  const d = new Date(), h = hour(d), today = ymd(d), now = Math.floor(d.getTime() / 1000); if (h < DPA.from) return { off: true };
  const moved = (await sql`select moved_at from ama_os.automations where key = 'deputy_autopilot'`)[0]?.moved_at, since = moved ? Math.floor(new Date(moved as string).getTime() / 1000) : now;
  let st = (await sql`select data from ama_os.cache where key = 'dpa'`)[0]?.data as State | undefined; if (st?.day !== today) st = { day: today, p: {}, dg: 0, geo: {} };
  const save = () => sql`insert into ama_os.cache (key, data, at) values ('dpa', ${sql.json(st as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  try {
    const c = await context(today, now, since, live), by = new Map<string, string>();
    for (const [k, x] of Object.entries(st.p)) if (x.mob && !x.done && now - (x.sent ?? 0) < DPA.replyHours * 3600 && (!by.has(x.mob) || (st.p[by.get(x.mob)!].sent ?? 0) < (x.sent ?? 0))) by.set(x.mob, k);
    for (const [mob, k] of by) { const x = st.p[k]; try { const rep = await inbound(mob, (x.seen ?? now) + 1); if (rep) { x.seen = rep.at; await dpaReply(k, x, rep.body, c); await save(); } } catch (e) { console.log("dpa reply " + err(e)); } }
    if (h < DPA.until) await dpaRun(st, c);
    if (h < GEO.until && c.ts.length) try { await geoRun(st, c, await dep("resource/Geo/QUERY", { method: "POST", body: JSON.stringify({ search: { s1: { field: "RecId", type: "in", data: c.ts.map((x) => x.Id) } }, max: 500 }) }) as Row[] ?? []); } catch (e) { console.log("geo " + err(e)); }
    if (h >= DPA.digest && !st.dg) { st.dg = now; const rows = (await tab("Shift changes", "Deputy roster id", true)).filter((r) => { const u = Date.parse(s((r["At"] as Row)?.$date ?? r["At"])); return u && ymd(new Date(u)) === today; }), body = digestText(rows);
      if (body) { const mob = await staffMobile("Busra"); if (mob) await live.text("dpa:digest:" + today, "digest", mob, body); await addUpdate(body, "Busra"); } }
  } finally { await save(); }
  return { ok: true, open: Object.keys(st.p).length };
}
/** What the rules would have done on a day: nothing is sent, saved or changed (hub dpaSimulate). Replies can't be replayed. */
export async function clockPreview(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { ok: false, error: "Pick a day." };
  const out: string[] = []; let at = 0; const say = (x: string) => { out.push(hma(at) + " " + x); };
  const io: Io = { text: (_k, _n, _m, b) => Promise.resolve(say("TEXT " + b)), tell: (_k, _n, f, b) => { say("ALERT " + f + ": " + b); return Promise.resolve(true); }, log: (a, p, sc, _s, ch) => Promise.resolve(say(`LOG ${a} | ${p} | ${sc} | ${ch}`)), upd: (b) => Promise.resolve(say("UPDATE " + b)),
    mobile: () => Promise.resolve("preview"), dep: () => Promise.resolve(null), sheet: () => Promise.resolve(null) };
  const c = await context(d, 0, 0, io), all = c.ts, st: State = { day: d, p: {}, dg: 0, geo: {} }, a = sydney(d, 6, 0), z = Math.min(Date.now() / 1000, a + 16 * 3600);
  for (at = a; at <= z; at += 300) { c.now = at; c.ts = all.filter((x) => x.StartTime <= at).map((x) => !x.IsInProgress && x.EndTime > at ? { ...x, IsInProgress: true } : x); await dpaRun(st, c); }
  return { ok: true, day: d, shifts: c.ro.length, texts: out.filter((x) => / TEXT /.test(x)).length, lines: out };
}

// ---------- 30 minutes before a shift (hub payPreTick_, wording approved by Mark 4 Nov 2026)
export const preText = (first: string, when: string, school: string) => `Hi ${first}, reminder: your ${when} shift at AMA${school ? " " + school : ""} starts in 30 minutes. Please clock on in the Deputy app when you arrive.`;
export async function preTick() {
  if (!(await owns("preshift"))) return { off: true };
  const d = new Date(), h = hour(d), now = Math.floor(d.getTime() / 1000); if (h < DPA.from || h >= DPA.until) return { off: true };
  const m = await meta(), ro = (await depAll("Roster", range(ymd(d))) as unknown as Shift[]).filter((r) => r.Employee && r.Published && r.StartTime - now <= 1800 && r.StartTime - now > 1200); let n = 0; // 10 minutes wide so a late run still catches it; once per shift by its key
  for (const r of ro) { const name = m.names[r.Employee] ?? ""; if (!name || SKIP.includes(low1(name)) || (await sql`select 1 from ama_os.flow_sends where key = ${"pre:" + r.Id} and status <> 'failed'`).length) continue;
    const mob = await mobileOf(r.Employee); if (!mob) continue; const body = preText(cap(name), t(r.StartTime), m.school[r.OperationalUnit] ?? "");
    const x = await deliver("pre:" + r.Id, { flow: "preshift", record: "pre:" + r.Id, kind: "remind30", channel: "sms", to: mob, body }, () => sendSms(mob, body));
    if (/^sent/.test(x)) { n++; await live.log("Pre-shift reminder", name, m.school[r.OperationalUnit] ?? "", day(r.StartTime) + ", " + hma(r.StartTime), "Text sent", "", r.Id, "Sent"); } }
  return { ok: true, n };
}

// ---------- Lateness heads-up (hub lateHu*, wording approved by Mark 26 Nov 2026)
const LATE = { min: 3, gap: 14 };
export type Late = { late30: number; ts: number[] };
/** Late clock-ons over the last 30 days: more than 5 minutes after the rostered start, by Deputy's own link or the nearest clock-on within 4 hours (hub staffRel_). */
export function lateFrom(ro: Shift[], ts: Sheet[], names: Record<string, string>, now: number): Record<string, Late> {
  const out: Record<string, Late> = {}, id = new Map(ts.map((x) => [x.Id, x]));
  for (const r of ro) { if (!r.Employee || !r.Published || r.EndTime >= now || r.StartTime < now - 30 * 86400 || SKIP.includes(low1(names[r.Employee] ?? ""))) continue;
    const at = (r.MatchedByTimesheet && id.get(r.MatchedByTimesheet)?.StartTime) || ts.filter((x) => x.Employee === r.Employee && Math.abs(x.StartTime - r.StartTime) < 4 * 3600).map((x) => x.StartTime).sort((a, b) => a - b)[0];
    if (at && at - r.StartTime > 300) { const o = out[r.Employee] ??= { late30: 0, ts: [] }; o.late30++; o.ts.push(r.StartTime); } }
  return out;
}
export function lateText(first: string, l: Late, mgr: string) {
  return `Hi ${first}, it's AMA. Just a quick heads-up: Deputy shows you've clocked on late ${l.ts.length} times in the last 30 days (${[...l.ts].sort((a, b) => a - b).map(day).join(", ")}). Being on the floor early sets the tone for the whole class, so please aim to arrive 10 minutes before your shift. If something's making that hard, have a chat with ${mgr || "us"}. We're here to help.`;
}
/** Once a day from 10am, only when the heads-up is switched on; at most 10 people, and nobody twice in 14 days. */
export async function lateTick(o: { preview?: boolean } = {}) {
  if (!o.preview && !(await owns("latehu"))) return { off: true };
  const d = new Date(), today = ymd(d), now = Math.floor(d.getTime() / 1000);
  if (!o.preview && (hour(d) < 10 || hour(d) >= 18 || (await sql`select 1 from ama_os.cache where key = 'latehu' and data->>'day' = ${today}`).length)) return { done: true };
  const span30 = { s1: { field: "Date", type: "ge", data: ymd(new Date(d.getTime() - 31 * 864e5)) }, s2: { field: "Date", type: "le", data: today } };
  const [m, ro, ts, prof, recs] = await Promise.all([meta(), depAll("Roster", span30, 8000), depAll("Timesheet", span30, 8000), tab("Staff profiles", "Deputy id"), tab("Staff records", "Id", true)]);
  const L = lateFrom(ro as unknown as Shift[], (ts as unknown as Sheet[]).filter((x) => !x.Discarded && x.Employee), m.names, now), out: string[] = [];
  for (const [id, l] of Object.entries(L)) { if (l.late30 < LATE.min || !m.names[id] || out.length >= 10) continue;
    if (recs.some((r) => s(r["Staff id"]) === id && /^Lateness heads-up text sent/.test(s(r["Title"])) && now - Date.parse(s((r["At"] as Row)?.$date ?? r["At"])) / 1000 < LATE.gap * 86400)) continue;
    if ((await sql`select 1 from ama_os.flow_sends where key like ${"latehu:" + id + ":%"} and status = 'sent' and at > now() - interval '14 days'`).length) continue;
    const mgr = s(prof.find((r) => s(r["Deputy id"]) === id)?.["Manager"]), body = lateText(cap(m.names[id]), l, mgr ? cap(mgr) : ""); if (o.preview) { out.push(body); continue; }
    const mob = await mobileOf(Number(id)); if (!mob) continue;
    const x = await deliver("latehu:" + id + ":" + today, { flow: "latehu", record: "staff:" + id, kind: "headsup", channel: "sms", to: mob, body }, () => sendSms(mob, body)); if (!/^sent/.test(x)) continue; out.push(m.names[id]);
    await outbox("Staff records", "SR" + Date.now().toString(36).toUpperCase() + id, "Id", { At: { $date: new Date().toISOString() }, "Staff id": Number(id), Staff: m.names[id], Type: "Note", Title: "Lateness heads-up text sent (automatic)", Detail: body, Actions: "", Due: "", By: "AMA OS", Status: "Closed" }); }
  if (!o.preview) await sql`insert into ama_os.cache (key, data, at) values ('latehu', ${sql.json({ day: today } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, n: out.length, list: out };
}

// ---------- End-of-shift check to the manager on duty (hub payEosTick_, payEosReply_). Same words. Mark confirms it in AMA OS; the others by text.
const EOS = { after: 15, push: ["mark"], replyHours: 8 };
type E = { sentAt: number; mgr: string; mob?: string; push?: true; seen?: number; done?: 1; ids: number[] };
export type EosState = { day: string; s: Record<string, E> };
/** The message for one school, or "" while a shift is still running or nobody is on duty (hub payEosTick_, words unchanged). */
export function eosText(school: string, c: Ctx): { mgr: string; txt: string; ids: number[] } | null {
  const list = c.ro.filter((r) => c.school[r.OperationalUnit] === school).sort((a, b) => a.StartTime - b.StartTime), mgr = MGR[school]?.[c.dow];
  if (!list.length || !mgr || c.now < Math.max(...list.map((r) => r.EndTime)) + EOS.after * 60) return null;
  const used = new Set<number>(), lines: string[] = [], absent: string[] = [];
  for (const r of list) {
    const x = c.ts.find((y) => (!!r.MatchedByTimesheet && y.Id === r.MatchedByTimesheet) || (y.Employee === r.Employee && y.StartTime < r.EndTime && (y.IsInProgress ? c.now : y.EndTime) > r.StartTime)), nm = cap(c.names[r.Employee]), rt = t(r.StartTime) + "\u2013" + t(r.EndTime);
    if (x) { used.add(x.Id); lines.push(`${nm} ${rt}, ` + (x.IsInProgress ? `still clocked on since ${hma(x.StartTime)}` : `clocked ${hma(x.StartTime)}\u2013${hma(x.EndTime)}`)); }
    else { lines.push(`${nm} ${rt}, NOT clocked on`); absent.push(nm); }
  }
  for (const x of c.ts) if (!used.has(x.Id) && c.school[x.OperationalUnit ?? 0] === school) lines.push(`${cap(c.names[x.Employee])} worked ${hma(x.StartTime)}\u2013${x.IsInProgress ? "now" : hma(x.EndTime)} (not rostered)`);
  const ex = absent[0] ? absent[0] + " not in" : cap(c.names[list[0].Employee]) + " left 5:30";
  return { mgr, ids: list.map((r) => r.Id), txt: `AMA ${school}, ${day(list[0].StartTime)}: ${lines.join(". ")}. Reply OK if correct, or tell us what happened, e.g. "${ex}".` };
}
/** The manager's answer: OK, "Tom not in" (taken off the roster if nobody clocked on), or a note for Busra to check. Returns what to say back. */
export async function eosAnswer(schools: string[], st: EosState, body: string, c: Pick<Ctx, "names" | "ro" | "io">): Promise<string> {
  const txt = s(body), low = txt.toLowerCase(), mgr = cap(st.s[schools[0]].mgr); for (const k of schools) st.s[k].done = 1;
  if (/^(ok|okay|k|yes|yep|y|all good|good|correct|confirmed|all correct|thanks|\u{1F44D})[.! ]*$/iu.test(txt)) { for (const k of schools) await c.io.log("End-of-shift confirmed", "", k, "", "All correct", `${mgr}: ${txt}`, "", "Confirmed"); return "Thanks, confirmed."; }
  const notIn = /(not in|didn'?t (come|show|turn up|work)|no[- ]?show|absent|sick|away|not working|off today|didn'?t make it|cancel)/i.test(low), done: string[] = [], notes: string[] = [];
  for (const k of schools) for (const id of st.s[k].ids) {
    const r = c.ro.find((x) => x.Id === id), nm = r ? cap(c.names[r.Employee]) : ""; if (!r || !nm || !new RegExp("\\b" + nm.toLowerCase().replace(/[^a-z'-]/g, "") + "\\b").test(low)) continue; // whole names only: the hub also matched "Tim" inside "sometimes"
    if (notIn && !r.MatchedByTimesheet && !(await c.io.sheet(r))) {
      try { await c.io.dep("supervise/roster/discard", { intRosterArray: [r.Id] }); done.push(nm + " not in"); await c.io.log("No-show (manager)", c.names[r.Employee], k, span(r), "Shift removed: not in", `${mgr}: ${txt}`, r.Id, "Removed from Deputy"); } catch (_) { notes.push(nm); }
    } else notes.push(nm);
  }
  if (notes.length || !done.length) await c.io.log("Manager note", notes.join(", "), schools.join("/"), "", "For Busra to check", `${mgr}: ${txt.slice(0, 280)}`, "", "Needs checking"); // in Busra's 8pm summary, as with the hub's autopilot
  return done.length ? `Thanks, updated: ${done.join(", ")}.${notes.length ? " Busra will check the rest." : ""}` : "Thanks, Busra will check this.";
}
const eosKeep = (st: EosState) => sql`insert into ama_os.cache (key, data, at) values ('eos_state', ${sql.json(st as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
const eosIo: Io = { ...live, log: async (a, p, sc, sh, ch, why, rid, res) => await live.log(a, p, sc, sh, ch, why, s(rid) || "EOS" + crypto.randomUUID().slice(0, 8), res) };
/** Every 5 minutes. Nothing at all until AMA OS owns it. */
export async function eosTick(o: { preview?: boolean } = {}) {
  const d = new Date(), now = Math.floor(d.getTime() / 1000), today = ymd(d);
  if (!o.preview && !(await owns("shiftend"))) return { off: true };
  if (!o.preview && !(await sql`insert into ama_os.cache (key, data, at) values ('eos_run', '{}'::jsonb, now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '4 minutes' returning 1`).length) return { busy: true };
  const moved = (await sql`select moved_at from ama_os.automations where key = 'shift_end'`)[0]?.moved_at, since = moved ? new Date(moved as string).getTime() / 1000 : now;
  let st = (await sql`select data from ama_os.cache where key = 'eos_state'`)[0]?.data as EosState | undefined; if (st?.day !== today) st = { day: today, s: {} };
  const c = await context(today, now, since, eosIo), out: string[] = [];
  for (const school of [...new Set(c.ro.map((r) => c.school[r.OperationalUnit]).filter(Boolean))]) {
    if (st.s[school]) continue; const m = eosText(school, c); if (!m) continue;
    if (o.preview) { out.push(cap(m.mgr) + ": " + m.txt); continue; }
    if (Math.max(...c.ro.filter((r) => m.ids.includes(r.Id)).map((r) => r.EndTime)) + EOS.after * 60 < since) { st.s[school] = { sentAt: now, mgr: m.mgr, ids: [], done: 1 }; continue; } // the hub had already sent this one
    const e: E = { sentAt: now, seen: now, mgr: m.mgr, ids: m.ids }, plain = m.txt.replace(/ Reply OK if correct.*$/, ""), key = `eos:${today}:${school}`; let sent = "";
    if (EOS.push.includes(m.mgr)) {
      const { notify } = await import("./push.ts"), p = await notify([m.mgr], { title: "End of shift: " + school, body: plain + " Tap to confirm or say what happened.", url: "/#/eos", tag: "eos-" + school }).catch(() => ({ sent: [] as string[] }));
      if (p.sent.length) { e.push = true; sent = "AMA OS alert"; const k = "eos_" + m.mgr, cur = ((await sql`select data from ama_os.cache where key = ${k}`)[0]?.data as { items?: Row[] } | undefined)?.items ?? [];
        await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ items: [...cur.filter((x) => x.school !== school), { school, text: plain.slice(0, 1500), at: d.toISOString() }] } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
    }
    if (!sent) { const mob = await staffMobile(m.mgr); if (mob) { const r = await deliver(key, { flow: "shiftend", record: key, kind: "eos", channel: "sms", to: mob, body: m.txt }, () => sendSms(mob, m.txt)); if (/^(sent|already)/.test(r)) { e.mob = mob; sent = "Sent"; } else continue; } } // a failed text is tried again on the next run
    st.s[school] = e; await eosKeep(st); out.push(school + ": " + (sent || "no mobile for " + m.mgr));
    await eosIo.log("End-of-shift check", cap(m.mgr), school, day(now), plain.slice(0, 450), "", "", sent || "No mobile");
  }
  if (o.preview) return { ok: true, day: today, shifts: c.ro.length, lines: out };
  const by = new Map<string, string[]>(); for (const [k, x] of Object.entries(st.s)) if (x.mob && !x.done && now - x.sentAt < EOS.replyHours * 3600) by.set(x.mob, [...(by.get(x.mob) ?? []), k]);
  for (const [mob, ks] of by) try {
    const rep = await inbound(mob, Math.max(...ks.map((k) => st!.s[k].seen ?? now)) + 1); if (!rep) continue; for (const k of ks) st.s[k].seen = rep.at;
    const say = await eosAnswer(ks, st, rep.body, c); await eosKeep(st); await live.text(`eos:ack:${today}:${ks.join("+")}`, "ack", mob, say);
  } catch (e) { console.log("eos reply " + err(e)); }
  await eosKeep(st); return { ok: true, sent: out };
}
/** Mark's answer from the AMA OS screen (hub amaosEosReply_). */
export async function eosFromScreen(me: { name: string }, b: Row): Promise<Row> {
  const txt = s(b.text).slice(0, 500); if (!txt) return { ok: false, error: "Tap OK or say what happened." };
  const d = new Date(), st = (await sql`select data from ama_os.cache where key = 'eos_state'`)[0]?.data as EosState | undefined, me1 = low1(me.name);
  const ks = Object.entries(st?.s ?? {}).filter(([k, x]) => x.push && !x.done && x.mgr === me1 && (!b.school || b.school === k)).map(([k]) => k);
  if (!st || !ks.length) return { ok: false, error: "Nothing waiting for you to confirm." };
  const say = await eosAnswer(ks, st, txt, await context(st.day, Math.floor(d.getTime() / 1000), 0, eosIo)); await eosKeep(st); return { ok: true, schools: ks, say };
}
