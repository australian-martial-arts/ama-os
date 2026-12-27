// 10 Dec 2026 (Mark): one-button staff review pack for managers. Everything AMA OS and the hub record against a staff member's
// name over a chosen period: sales, trials, calls, retention, admin work, and their Deputy shifts against the roster.
// Counts only (no family contact details leave the server). Each number also shows the team total, so it reads in context.
import { dtf } from "./au.ts";
import { sql } from "./amaos.ts";
import { dep, depAll } from "./deputy.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
// Names staff go by in the sheets that differ from their AMA OS name (Mark and Tate, Dec 2026).
export const ALIAS: Record<string, string[]> = { mady: ["madeleine", "maddie", "madi"], gericho: ["geri"], jinwoo: ["jin"], dilek: ["di"] };
const names = (first: string) => [first, ...(ALIAS[first] ?? [])];

// [label, section, tab, who column, date column]
export const M: [string, string, string, string, string][] = [
  ["Enrolments credited", "sales", "Enrolments", "Recommended by", "Enrolled date"],
  ["Recommendations made", "sales", "Recommendations", "Staff member", "Date"],
  ["Trials booked", "sales", "Hub trial bookings", "Booked by", "Booked at"],
  ["Trial attendance reported", "sales", "Trial follow-up", "Reported by", "Reported at"],
  ["Trial follow-ups done", "sales", "Trial follow-up", "Followed up by", "Followed up at"],
  ["24-hour trial confirmation calls", "sales", "24h confirm calls", "Staff", "When"],
  ["Sales chase actions", "sales", "Sales chase", "Last action by", "Last action at"],
  ["Contact log entries", "calls", "Contact log", "By", "At"],
  ["Absentee follow-ups", "calls", "Absentees", "Handled by", "Received at"],
  ["Holds taken", "admin", "Holds", "Credited to", "Logged at"], // 17 Dec 2026 (Tate): the person who did the hold, not only who typed it in (holdstats.ts)
  ["Cancellations taken", "admin", "Cancellations", "Taken by", "Logged at"],
  ["Class attendance added", "admin", "Attendance added", "Added by", "Added at"],
  ["Little Dragons grading nominations", "floor", "LD grading", "Nominated by", "Nominated at"],
];
const TABS = [...new Set(M.map((m) => m[2]).concat(["Shift changes", "EFC live"]))];

/** 'YYYY-MM-DD' (Sydney) from the hub's date cells, which are ISO strings or d/m/yyyy. */
export function ymd(v: unknown): string {
  const t = s(v).trim(); let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m && !/T/.test(t)) return m[0];
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  const d = new Date(t); return isNaN(d.getTime()) ? "" : dtf("en-CA", { timeZone: "Australia/Sydney" }).format(d);
}
export const firstOf = (v: unknown) => s(v).trim().split(/[\s,/(]+/)[0].toLowerCase();

export async function staffList() {
  const r = await sql`select name, email, role from ama_os.staff where active order by name`;
  return r.map((x) => ({ name: s(x.name), email: s(x.email), role: s(x.role) }));
}

export async function staffReview(email: string, from: string, to: string, runBy: { name: string; role: string }) {
  const st = await sql`select name, role from ama_os.staff where email = ${email} and active`;
  if (!st.length) return { ok: false, error: "That staff member wasn't found." };
  const name = s(st[0].name), first = name.split(" ")[0].toLowerCase(), alias = names(first);
  const canon = (v: unknown) => { const f = firstOf(v); for (const [k, a] of Object.entries(ALIAS)) if (a.includes(f)) return k; return f; };
  const meRx = new RegExp("\\b(" + alias.join("|") + ")\\b", "i"), isMe = (v: unknown) => meRx.test(s(v)); // shared credit ("Mady / Bianca") counts for both
  const inRange = (d: string) => !!d && d >= from && d <= to;

  const rows = await sql`select source, data from ama_os.mirror where source = any(${TABS})`;
  const by: Record<string, Row[]> = {}; rows.forEach((r) => { (by[s(r.source)] ??= []).push(r.data as Row); });
  await (await import("./holdstats.ts")).creditRows(by["Holds"]);

  // Counts for this person and the team, plus a month-by-month line for them.
  const metrics = M.map(([label, section, tab, who, date]) => {
    const R = (by[tab] ?? []).filter((r) => r[who] && inRange(ymd(r[date])));
    const mine = R.filter((r) => isMe(r[who])), people = new Set(R.map((r) => canon(r[who])));
    const months: Record<string, number> = {}; mine.forEach((r) => { const k = ymd(r[date]).slice(0, 7); months[k] = (months[k] ?? 0) + 1; });
    const counts: Record<string, number> = {}; R.forEach((r) => { const k = canon(r[who]); counts[k] = (counts[k] ?? 0) + 1; });
    const rank = Object.values(counts).filter((n) => n > mine.length).length + 1;
    const firstSeen = (by[tab] ?? []).map((r) => ymd(r[date])).filter(Boolean).sort()[0] ?? "";
    return { label, section, n: mine.length, team: R.length, people: people.size, rank, months, since: firstSeen };
  }).filter((m) => m.team > 0);

  // Outcomes behind the numbers.
  const tally = (tab: string, who: string, date: string, f: (r: Row) => string) => {
    const o: Record<string, number> = {}; (by[tab] ?? []).filter((r) => isMe(r[who]) && inRange(ymd(r[date]))).forEach((r) => { const k = f(r) || "Not recorded"; o[k] = (o[k] ?? 0) + 1; }); return o;
  };
  const outcomes = {
    trialsReported: tally("Trial follow-up", "Reported by", "Reported at", (r) => s(r["Attended"])),
    followUps: tally("Trial follow-up", "Followed up by", "Followed up at", (r) => r["Recommendation sent"] ? "Recommendation sent" : "No recommendation"),
    chase: tally("Sales chase", "Recommended by", "Recommended at", (r) => s(r["Outcome"]).replace(/\s*[—-].*$/, "") || (r["Closed at"] ? "Closed" : "Still open")),
    chaseNoAttempt: (by["Sales chase"] ?? []).filter((r) => isMe(r["Recommended by"]) && inRange(ymd(r["Recommended at"])) && !Number(r["Attempts"] || 0) && !r["Closed at"]).length,
    calls: tally("Contact log", "By", "At", (r) => s(r["Type"])),
    absentees: tally("Absentees", "Handled by", "Received at", (r) => s(r["Outcome"]).slice(0, 40)),
    enrolSchools: tally("Enrolments", "Recommended by", "Enrolled date", (r) => s(r["School"] || r["Location"])),
    shiftAlerts: tally("Shift changes", "Person", "At", (r) => s(r["Action"])),
  };

  // Deputy: rostered shifts in the period against their clock-ins (5-minute grace, as AMA's pay rule).
  let deputy: Record<string, unknown> | null = null;
  try {
    const E = (await dep("resource/Employee")) as Row[];
    const emp = E.filter((e) => e.Active !== false && alias.includes(firstOf(e.DisplayName)));
    if (emp.length) {
      const a = Math.floor(new Date(from + "T00:00:00+11:00").getTime() / 1000), z = Math.min(Math.floor(new Date(to + "T23:59:59+11:00").getTime() / 1000), Math.floor(Date.now() / 1000));
      const q = { s1: { field: "Employee", type: "in", data: emp.map((e) => e.Id) }, s2: { field: "StartTime", type: "ge", data: a }, s3: { field: "StartTime", type: "le", data: z } };
      const [ts0, ro, U0, C0] = await Promise.all([depAll("Timesheet", q), depAll("Roster", q), dep("resource/OperationalUnit"), dep("resource/Company")]) as Row[][];
      const ts = ts0.filter((t) => !t.Discarded), byId: Record<string, Row> = {}; ts.forEach((t) => { byId[s(t.Id)] = t; });
      const co: Record<string, string> = {}; C0.forEach((c) => { co[s(c.Id)] = s(c.CompanyName).replace(/^Australian Martial Arts Academy\s*/, "") || s(c.CompanyName); });
      const school: Record<string, string> = {}; U0.forEach((u) => { school[s(u.Id)] = co[s(u.Company)] ?? ""; });
      const firstClock = ts.length ? Math.min(...ts.map((t) => Number(t.StartTime))) : 0;
      const shifts = ro.filter((r) => firstClock && Number(r.StartTime) >= firstClock - 86400).sort((x, y) => Number(x.StartTime) - Number(y.StartTime)).map((r) => {
        const t = r.MatchedByTimesheet ? byId[s(r.MatchedByTimesheet)] : null;
        return { at: Number(r.StartTime), school: school[s(r.OperationalUnit)] ?? "", late: t ? Math.round((Number(t.StartTime) - Number(r.StartTime)) / 60) : null,
          early: t && t.EndTime && r.EndTime ? Math.round((Number(r.EndTime) - Number(t.EndTime)) / 60) : null };
      });
      deputy = { id: Number(emp[0].Id), dname: s(emp[0].DisplayName), since: firstClock, hours: Math.round(ts.reduce((n, t) => n + (Number(t.TotalTime) || 0), 0) * 10) / 10, shifts,
        onTime: shifts.filter((x) => x.late !== null && x.late <= 5).length, late: shifts.filter((x) => x.late !== null && x.late > 5).length,
        noClock: shifts.filter((x) => x.late === null).length, leftEarly: shifts.filter((x) => (x.early ?? 0) > 10).length, unrostered: ts.filter((t) => !t.Roster).length };
    }
  } catch (e) { deputy = { error: "Deputy couldn't be read just now (" + String(e).slice(0, 80) + ")." }; }

  // 10 Dec 2026 (Mark): are the students they enrolled still training? Each enrolment in the period (at least 2 weeks old) against
  // cancellations and holds for that family since, and the student's last class in EFC (AMA OS's EFC copy plus the EFC live tab).
  const key = (x: unknown) => s(x).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim(), m9 = (x: unknown) => s(x).replace(/\D/g, "").slice(-9);
  const att: Record<string, string> = {}; const put = (k: string, d: string) => { if (k && d && (!att[k] || d > att[k])) att[k] = d; };
  for (const h of await sql`select data from ama_os.cache where key like 'efc_school_%'`) ((h.data as { rows?: Row[] }).rows ?? []).forEach((r) => put(key(r["Student"]), ymd(r["Last attended"])));
  (by["EFC live"] ?? []).forEach((r) => put(key(r["Student"]), ymd(r["Last attended"])));
  const today = ymd(new Date().toISOString()), back = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10); };
  const cx = (by["Cancellations"] ?? []).filter((r) => !/^duplicate|withdrawn|saved/i.test(s(r["Status"]))).map((r) => ({ m: m9(r["Mobile"]), d: ymd(r["Logged at"]) })).filter((r) => r.m && r.d);
  const ho = (by["Holds"] ?? []).filter((r) => !/declin|duplicate/i.test(s(r["Status"])) && !s(r["Resumed at"])).map((r) => ({ m: m9(r["Mobile"]), a: ymd(r["Freeze starts"]), z: ymd(r["Freeze ends"]) })).filter((r) => r.m && r.a && r.a <= today && r.z >= today);
  const stay: Record<string, Record<string, number>> = {};
  (by["Enrolments"] ?? []).forEach((r) => {
    const d = ymd(r["Enrolled date"]); if (!d || !inRange(d) || d > back(today, 14) || !r["Recommended by"] || !s(r["Package"])) return; // joining-form enrolments at least 2 weeks old
    const who = isMe(r["Recommended by"]) ? "me" : "team", mob = m9(r["Mobile"]), la = att[key(r["Student name"])] ?? "";
    const st = cx.some((c) => c.m === mob && c.d >= d) ? "Cancelled" : ho.some((h) => h.m === mob) ? "On hold" : la && la >= back(today, 21) ? "Still training" : la ? "Not seen for 3+ weeks" : "No longer enrolled in EFC";
    for (const k of who === "me" ? ["me", "team"] : ["team"]) { (stay[k] ??= {})[st] = (stay[k][st] ?? 0) + 1; }
  });
  const pct = (o: Record<string, number> = {}) => { const n = Object.values(o).reduce((a, b) => a + b, 0); return n ? Math.round(100 * (o["Still training"] ?? 0) / n) : null; };
  const retention = { mine: stay.me ?? {}, team: stay.team ?? {}, minePct: pct(stay.me), teamPct: pct(stay.team) };

  // Prompts for the conversation, worked out from the numbers. Points to check, not conclusions.
  const strengths: string[] = [], check: string[] = [];
  [...metrics].filter((m) => m.n >= 10 && m.people > 1 && m.rank === 1).sort((x, y) => y.n / y.team - x.n / x.team).slice(0, 4).forEach((m) => { strengths.push(m.label + ": " + m.n + ", the most of anyone in the team (" + Math.round(100 * m.n / m.team) + "% of the team total)."); });
  if (outcomes.chaseNoAttempt) check.push(outcomes.chaseNoAttempt + " recommended families still open with no follow-up attempt logged.");
  const vm = (outcomes.calls["Called - left a voicemail"] ?? 0) + (outcomes.calls["Called - no answer"] ?? 0), spoke = outcomes.calls["Called - spoke to them"] ?? 0;
  if (vm > spoke && vm >= 10) check.push("More calls end in voicemail or no answer (" + vm + ") than conversations (" + spoke + "). Is there a better time to reach families?");
  if (deputy && !deputy.error) {
    const big = (deputy.shifts as { late: number | null }[]).filter((x) => (x.late ?? 0) >= 15).length;
    if (big) check.push(big + " clock-on" + (big === 1 ? "" : "s") + " 15 minutes or more after the rostered start. Check whether the roster was changed before treating them as lateness.");
    if (deputy.noClock) check.push(deputy.noClock + " rostered shift" + (deputy.noClock === 1 ? "" : "s") + " with no clock-in.");
    if (deputy.leftEarly) check.push(deputy.leftEarly + " clock-off" + (deputy.leftEarly === 1 ? "" : "s") + " more than 10 minutes before the rostered finish.");
  }
  if (retention.minePct !== null && retention.teamPct !== null && Object.values(retention.mine).reduce((x, y) => x + y, 0) >= 5) { if (retention.minePct >= retention.teamPct + 5) strengths.push(retention.minePct + "% of the students they enrolled are still training, above the team's " + retention.teamPct + "%."); else if (retention.minePct <= retention.teamPct - 5) check.push("Only " + retention.minePct + "% of the students they enrolled are still training (team: " + retention.teamPct + "%). Worth looking at the fit of the families they sign up."); }
  const away = (outcomes.shiftAlerts["Clocked on away from school"] ?? 0) + (outcomes.shiftAlerts["Clocked off away from school"] ?? 0);
  if (away >= 3) check.push(away + " clock-ons or clock-offs away from the school.");

  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${runBy.name}, '', ${runBy.role}, 'staff review', ${sql.json({ of: name, from, to } as never)})`.catch(() => {});
  return { ok: true, name, role: s(st[0].role), from, to, metrics, outcomes, deputy, retention, strengths, check, built: new Date().toISOString() };
}

// ---------------- One-on-one review form (10 Dec 2026, Mark) ----------------
// Saved in AMA OS in full, and written to the person's hub staff profile ("Staff records") through the outbox:
// one record they can see (type One-on-one, or Review for quarterly and annual), plus a private manager-only Note if there are private notes.
export const OOO_KINDS = ["Monthly one-on-one", "Quarterly check-in", "Annual review", "Career conversation", "Other chat"];
export const OOO_RATE = ["Reliability and punctuality", "Quality of work", "Communication", "Teamwork and culture", "Following AMA systems"];
const clip = (v: unknown, n: number) => s(v).trim().slice(0, n);
const isDay = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(v));
const dayNice = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

export async function oneOnOneList(email: string) {
  const r = await sql`select id, kind, held_on::text as held_on, form, by_name, created_at, private from ama_os.staff_one_on_ones where staff_email = ${email} order by held_on desc, created_at desc limit 50`;
  return { ok: true, list: r };
}

export async function oneOnOneSave(me: { name: string }, b: Record<string, unknown>) {
  const email = s(b.email), st = await sql`select name from ama_os.staff where email = ${email} and active`;
  if (!st.length) return { ok: false, error: "That staff member wasn't found." };
  const kind = OOO_KINDS.includes(s(b.kind)) ? s(b.kind) : "", held = isDay(b.held) ? s(b.held) : "";
  if (!kind) return { ok: false, error: "Pick the type of meeting." };
  if (!held) return { ok: false, error: "Add the meeting date." };
  const f = (b.form ?? {}) as Record<string, unknown>;
  const form = {
    wins: clip(f.wins, 3000), theirView: clip(f.theirView, 3000), well: clip(f.well, 3000), work: clip(f.work, 3000), kpi: clip(f.kpi, 500), next: isDay(f.next) ? s(f.next) : "",
    ratings: OOO_RATE.map((k, i) => { const r = ((f.ratings ?? []) as Record<string, unknown>[])[i] ?? {}; const n = Number(r.n); return { k, n: n >= 1 && n <= 5 ? n : 0, why: clip(r.why, 600) }; }),
    actions: ((f.actions ?? []) as Record<string, unknown>[]).map((a) => ({ what: clip(a.what, 400), who: ["Them", "Manager", "Both"].includes(s(a.who)) ? s(a.who) : "Them", due: isDay(a.due) ? s(a.due) : "" })).filter((a) => a.what).slice(0, 8),
  };
  if (!form.wins && !form.theirView && !form.well && !form.work && !form.actions.length) return { ok: false, error: "Add a few notes before saving." };
  const priv = clip(b.private, 4000), pack = (b.pack && typeof b.pack === "object") ? b.pack : null;
  const name = s(st[0].name), dep = Number(b.deputyId) || null, dname = clip(b.deputyName, 120) || name;
  const id = "SR" + Date.now().toString(36).toUpperCase();
  const lines: string[] = [];
  const add = (h: string, v: string) => { if (v) lines.push(h + ":\n" + v); };
  add("Wins to recognise", form.wins); add("How they feel it's going", form.theirView); add("Going well", form.well); add("To work on", form.work);
  const rated = form.ratings.filter((r) => r.n);
  if (rated.length) lines.push("Ratings (out of 5):\n" + rated.map((r) => "- " + r.k + ": " + r.n + (r.why ? " (" + r.why + ")" : "")).join("\n"));
  add("Focus for the next period", form.kpi);
  if (form.next) lines.push("Next meeting: " + dayNice(form.next));
  const actions = form.actions.map((a) => "- " + a.what + " (" + a.who + (a.due ? ", by " + dayNice(a.due) : "") + ")").join("\n");
  const dues = form.actions.map((a) => a.due).filter(Boolean).sort();
  await sql`insert into ama_os.staff_one_on_ones (id, staff_email, staff_name, deputy_id, kind, held_on, form, private, pack, by_name)
    values (${id}, ${email}, ${name}, ${dep}, ${kind}, ${held}, ${sql.json(form as never)}, ${priv}, ${pack ? sql.json(pack as never) : null}, ${me.name})`;
  let profile = false;
  if (dep) {
    const type = /quarterly|annual/i.test(kind) ? "Review" : "One-on-one";
    const at = { $date: new Date(held + "T12:00:00+11:00").toISOString() };
    const main: Record<string, unknown> = { "At": at, "Staff id": dep, "Staff": dname, "Type": type, "Title": kind + ", " + dayNice(held), "Detail": lines.join("\n\n").slice(0, 5000), "Actions": actions.slice(0, 2000), "By": me.name, "Status": "Open" };
    if (dues[0] || form.next) main["Due"] = { $day: dues[0] || form.next };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Staff records', ${id}, 'Id', 'add', ${sql.json(main as never)}, ${me.name})`;
    if (priv) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Staff records', ${id + "P"}, 'Id', 'add', ${sql.json({ "At": at, "Staff id": dep, "Staff": dname, "Type": "Note", "Title": "Private notes: " + kind + ", " + dayNice(held), "Detail": priv, "By": me.name, "Status": "Closed" } as never)}, ${me.name})`;
    profile = true;
  }
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', '', 'one-on-one saved', ${sql.json({ of: name, kind, held } as never)})`.catch(() => {});
  return { ok: true, id, profile };
}
