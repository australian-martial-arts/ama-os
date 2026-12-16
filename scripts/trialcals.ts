// 16 Dec 2026 (Mark: the GHL AI offered a Saturday 8 or 8:30am Dragons class at Marrickville). Read-only: what EFC's real timetable
// has on Marrickville Saturdays (kids classes), to compare with the Saturday times the GHL trial calendars offer.
import { timetable } from "../supabase/functions/_shared/currmine.ts";
for (const [a, b] of [["2026-12-19", "2026-12-19"], ["2027-01-02", "2027-01-02"], ["2027-01-30", "2027-02-06"], ["2026-12-12", "2026-12-12"]]) {
  const t = await timetable("Marrickville", a, b);
  console.log("TT " + a + " " + (t === null ? "EFC could not be read" : JSON.stringify(t.filter((x) => new Date(x.day + "T00:00:00Z").getUTCDay() === 6).map((x) => x.day + " " + x.start + "-" + x.end + " " + x.name))));
}
Deno.exit(0);
