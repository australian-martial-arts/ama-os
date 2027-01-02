// 2 Jan 2027 (Tate: "change my day and that to use deputy for now"): who is clocked in on the shift card, from Deputy's timesheets instead of Matside's
// (Matside's copy can be late, or miss one while an older shift is still open there). Pure matching, no reads: see shifthome.ts and clockin.ts (depDay).
type Row = Record<string, unknown>;
export type DepDay = { ro: Row[]; ts: Row[] };
const n = (v: unknown) => Number(v) || 0, sec = (v: unknown) => Math.floor(new Date(String(v)).getTime() / 1000);
const iso = (t: number) => new Date(t * 1000).toISOString();
/** The person's timesheets for one shift, earliest first. A timesheet Deputy ties to a rostered shift counts only for that shift; any other by its times. */
export function sheetsFor(d: DepDay, emp: number, start_at: unknown, end_at: unknown, now: number): Row[] {
  const a = sec(start_at), b = sec(end_at);
  return d.ts.filter((t) => { if (n(t.Employee) !== emp || t.Discarded || !n(t.StartTime)) return false;
    const r = d.ro.find((x) => n(x.Id) === n(t.Roster) || n(x.MatchedByTimesheet) === n(t.Id));
    if (r && n(r.Id)) return n(r.StartTime) < b && n(r.EndTime) > a;
    return n(t.StartTime) < b && (t.IsInProgress ? now : n(t.EndTime)) > a - 3600; }).sort((x, y) => n(x.StartTime) - n(y.StartTime));
}
/** Clock-in and clock-out for a shift (the latest timesheet), as the card shows them. */
export function clockOf(d: DepDay, emp: number, start_at: unknown, end_at: unknown, now: number) {
  const L = sheetsFor(d, emp, start_at, end_at, now), t = L.find((x) => x.IsInProgress) ?? L[L.length - 1];
  return { clock_in: t ? iso(n(t.StartTime)) : null, clock_out: t && !t.IsInProgress ? iso(n(t.EndTime)) : null, arrived: L[0] ? iso(n(L[0].StartTime)) : null, id: t ? n(t.Id) : 0 };
}
/** The timesheet they have running now, if any. */
export const liveOf = (d: DepDay, emp: number) => d.ts.find((t) => n(t.Employee) === emp && t.IsInProgress && !t.Discarded) ?? null;
// 2 Jan 2027 (Tate: "for people with a break in their shift, go on break now"): breaks on a Deputy timesheet. Deputy keeps them in MealbreakSlots
// ({"unix": "OUT", "unix": "IN"}, or "start-end" text in some accounts) and in Slots (type B; intState 0 not started, 1 running, 2 finished, 3 length only, 4 length finished;
// strBreakType R = a paid rest break).
export type Brk = { on: boolean; since: number; mins: number; paid: boolean };
export function breakOf(t: Row, now: number): Brk {
  const o: Brk = { on: false, since: 0, mins: 0, paid: false }; let fromSlots = false;
  // ended = Deputy says the break is over (its clock can be a little ahead of ours); otherwise a finish still to come means it is running
  const add = (a: number, b: number, ended = false) => { if (a > now + 60) return; if (!b || (!ended && b > now + 60)) { o.on = true; o.since = Math.max(o.since, a); o.mins += Math.max(0, now - a) / 60; } else o.mins += Math.max(0, b - a) / 60; };
  for (const x of (Array.isArray(t.Slots) ? t.Slots : []) as Row[]) {
    if (x.blnEmptySlot === true || !(String(x.strType ?? x.type ?? "").toUpperCase() === "B" || /break/i.test(String(x.strTypeName ?? x.typeName ?? x.strType ?? "")))) continue;
    const m = (x.mixedActivity ?? {}) as Row, st = m.intState == null ? -1 : n(m.intState), a = n(x.intUnixStart) || n(x.intStart), b = n(x.intUnixEnd) || n(x.intEnd);
    if (st === 0 || st === 3) continue; // planned, not taken
    if (String(m.strBreakType ?? "").toUpperCase() === "R") { o.paid = true; if (st === 1) { o.on = true; o.since = a; } continue; }
    if (st === 4) { o.mins += Math.max(0, n(x.intEnd) - n(x.intStart)) / 60; fromSlots = true; } else if (a > 1e9) { add(a, st === 1 ? 0 : b, st === 2); fromSlots = true; }
  }
  if (!fromSlots && !o.paid) { let mb: unknown = t.MealbreakSlots; if (typeof mb === "string" && mb.trim().startsWith("{")) { try { mb = JSON.parse(mb); } catch { /* left as text */ } }
    if (typeof mb === "string") for (const p of mb.split(/[,;]/)) { const m = /^\s*(\d{9,11})\s*-\s*(\d{9,11})?\s*$/.exec(p); if (m) add(n(m[1]), n(m[2])); }
    else if (mb && typeof mb === "object") { let out = 0; for (const [k, v] of Object.entries(mb as Row).sort((a, b) => n(a[0]) - n(b[0]))) { if (/out/i.test(String(v))) { if (!out) out = n(k); } else if (out) { add(out, n(k), true); out = 0; } } if (out) add(out, 0); } }
  o.mins = Math.round(o.mins); return o;
}
/** The unpaid break rostered in a shift, in minutes. */
export const rosterBreak = (r: Row | null | undefined) => r && n(r.TotalTime) > 0 ? Math.max(0, Math.round(((n(r.EndTime) - n(r.StartTime)) / 3600 - n(r.TotalTime)) * 60)) : 0;
/** The rostered shift a timesheet is for. */
export const rosterOf = (d: DepDay, t: Row) => d.ro.find((x) => n(x.MatchedByTimesheet) === n(t.Id) || (n(t.Roster) > 0 && n(x.Id) === n(t.Roster)))
  ?? d.ro.find((x) => n(x.Employee) === n(t.Employee) && n(x.StartTime) <= n(t.StartTime) + 3 * 3600 && n(x.EndTime) >= n(t.StartTime));
/** 3 Jan 2027 (Tate: "shouldn't show clocked in for their Sydenham shift if they're clocked in for Marrickville"): someone on the card's team, counting only
 *  timesheets at the card's school and for that shift. */
export function teamClock(d: DepDay, emp: number, start_at: unknown, end_at: unknown, here: (unit: unknown) => boolean, now: number) {
  const c = clockOf({ ro: d.ro, ts: d.ts.filter((t) => here(t.OperationalUnit)) }, emp, start_at, end_at, now);
  return { in: !!c.clock_in && !c.clock_out, arrived: c.arrived };
}
// 3 Jan 2027 (Tate: "people on unrostered clock in, it should show"): everyone clocked in at a school now who isn't already on the card's team. With a
// Deputy shift at this school (added on the day, or not overlapping mine) they come with its times; with none, or one at another school, rostered is false.
export type Here = { emp: number; unit: unknown; start: string; end: string | null; arrived: string; rostered: boolean };
export function othersHere(d: DepDay, skip: number[], here: (unit: unknown) => boolean, now: number): Here[] {
  const seen = new Set(skip), out: Here[] = [];
  for (const t of [...d.ts].sort((a, b) => n(a.StartTime) - n(b.StartTime))) { const e = n(t.Employee);
    if (!e || seen.has(e) || !t.IsInProgress || t.Discarded || !n(t.StartTime) || n(t.StartTime) > now + 60 || !here(t.OperationalUnit)) continue;
    seen.add(e); const r = rosterOf(d, t), ok = !!r && here(r.OperationalUnit), at = iso(n(t.StartTime));
    out.push({ emp: e, unit: t.OperationalUnit, start: ok ? iso(n(r!.StartTime)) : at, end: ok ? iso(n(r!.EndTime)) : null, arrived: at, rostered: ok }); }
  return out;
}
