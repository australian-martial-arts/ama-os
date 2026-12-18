// 18 Dec 2026: read-only. Class attendance (counts only) per school per day from EFC: last Christmas (19 Dec 2025 - 10 Jan 2026),
// the four normal weeks before it, and the four normal weeks before this Christmas. For the Christmas roster's expected numbers.
import { efcGet, efcLoc, SCHOOLS } from "../supabase/functions/_shared/efc.ts";
type Row = Record<string, unknown>;
const day = (y: number, m: number, d: number, add = 0) => new Date(Date.UTC(y, m - 1, d) + add * 864e5).toISOString().slice(0, 10);
const here = (x: Row) => x.status !== "cancelled" && (x.attended || (x.checkIn as Row)?.status === "present");
const span = (y: number, m: number, d: number, n: number) => Array.from({ length: n }, (_, i) => day(y, m, d, i));
const sets: Record<string, string[]> = { xmas25: span(2025, 12, 19, 23), pre25: span(2025, 11, 21, 28), pre26: span(2026, 11, 20, 28), xmas24: span(2024, 12, 19, 23), pre24: span(2024, 11, 21, 28) };
for (const sc of SCHOOLS) {
  let loc = ""; try { loc = await efcLoc(sc); } catch (e) { console.log("SCHOOL " + sc + " no EFC " + String(e).slice(0, 60)); continue; }
  const out: Record<string, string> = {};
  for (const [k, days] of Object.entries(sets)) {
    const per: string[] = []; let tot = 0, fails = 0;
    for (const d of days) {
      const r = await efcGet(sc, "/version/1/locations/" + loc + "/calendar/sessions/" + d + "/bookings");
      if (r.code !== 200 || !Array.isArray(r.body)) { fails++; per.push(d.slice(5) + ":x"); continue; }
      const n = (r.body as Row[]).filter(here).length; tot += n; per.push(d.slice(5) + ":" + n);
    }
    out[k] = "total " + tot + (fails ? " fails " + fails : "") + " | " + per.join(" ");
  }
  for (const [k, v] of Object.entries(out)) console.log("ATT " + sc + " " + k + " " + v);
}
Deno.exit(0);
