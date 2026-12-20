// 20 Dec 2026 (Tate: "closed days are not the same at every school"): each school's days over the Christmas break, copied from the family email Mark
// approved ("Christmas break at AMA [school]", FMMXN280WN, 14 Dec). The hub's Closed dates list only has the days shared by every school.
// For the next break, add a block here (or move this to a list in AMA OS).
export const BREAK = { from: "2026-12-21", to: "2027-01-10", back: "2027-01-04" };
const dec = (...d: number[]) => d.map((x) => "2026-12-" + String(x).padStart(2, "0")), jan = (...d: number[]) => d.map((x) => "2027-01-" + String(x).padStart(2, "0"));
/** Days with classes on, 21 December to 10 January. Any other day in the break has none at that school. */
export const BREAK_OPEN: Record<string, string[]> = {
  Auburn: [...dec(21), ...jan(4, 8)],
  Concord: [...dec(22, 29), ...jan(5, 7, 8)],
  Marrickville: [...dec(21, 22, 23, 27, 29, 30), ...jan(2, 3, 4, 5, 6, 7, 8, 9, 10)],
  Sydenham: [...dec(22, 27, 29), ...jan(2, 3, 4, 5, 6, 7, 8, 9, 10)],
  Sylvania: [...dec(23), ...jan(2, 4, 6, 9)],
};
/** Closed at this school only, on top of the shared list. */
export const BREAK_EXTRA: Record<string, string[]> = { Sydenham: dec(21, 23, 30), Sylvania: dec(21, 30) };
/** Shorter days: no class starts at or after this hour. */
export const BREAK_EARLY: Record<string, { days: string[]; before: number; say: string }> = {
  Concord: { days: dec(22, 29), before: 18, say: "On Tuesday 22 December and Tuesday 29 December classes are 4pm to 6pm only, with no 6pm class" } };
export const inBreak = (d: string) => d >= BREAK.from && d <= BREAK.to;
/** Can a class at this school run then? (hour: Sydney time, 0 to 23) */
export function breakOn(school: string, d: string, hour: number): boolean {
  if (!inBreak(d) || !BREAK_OPEN[school]) return true;
  const e = BREAK_EARLY[school]; return BREAK_OPEN[school].includes(d) && !(e && e.days.includes(d) && hour >= e.before);
}
