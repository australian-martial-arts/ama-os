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
