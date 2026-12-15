// 15 Dec 2026 (Mark: "we need to get it across asap"): the Instructor hub (hub ihub_) built by AMA OS: today's AMA value, the instructor
// portal and courses, their next shifts (Deputy, next 14 days), their training requests and Today & coming up. Read only.
import { depQuery, meta } from "./deputy.ts";
import { tab } from "./wave1.ts";
import { upcoming } from "./upcoming.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const IHUB = {
  portal: "https://mjhwommuzctf7u6uvesa.app.clientclub.net/",
  courses: [
    { key: "ldcurr", name: "Little Dragons Curriculum: The Full Year", who: "Little Dragons instructors", live: true, pid: "98d60e5b-a75c-4e5b-93e1-92be600a2bef" },
    { key: "ldres", name: "Little Dragons Instructor Resources", who: "Little Dragons instructors", live: true, pid: "ec956f1f-1278-455e-a2b6-e85eedde7c02" },
    { key: "onboard", name: "Staff Onboarding 2026", who: "Everyone new to AMA", live: true, pid: "3328f707-f9a6-4c8f-b626-e4b780e157c9" },
    { key: "kids", name: "Kids Curriculum (6–12)", who: "Kids instructors", live: false },
    { key: "teens", name: "Teens and Adults Curriculum", who: "Teens and adults instructors", live: false },
    { key: "weapons", name: "Weapons Levels", who: "All instructors", live: false },
  ],
  values: ["Respect", "Confidence", "Kindness", "Focus", "Leadership", "Discipline", "Courage", "Perseverance", "Gratitude", "Honesty", "Teamwork"],
};
const part = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(d);
/** hub payFmt_: "EEE d MMM, h:mma" or "h:mma", am/pm lower case */
function fmt(u: number, timeOnly = false) { const d = new Date(u * 1000), wd = part(d, { weekday: "short" }), dd = part(d, { day: "numeric" }), mm = part(d, { month: "short" });
  const h = Number(part(d, { hour: "numeric", hourCycle: "h23" })), mi = part(d, { minute: "2-digit" }).padStart(2, "0"), t = (h % 12 || 12) + ":" + mi + (h < 12 ? "am" : "pm");
  return timeOnly ? t : wd + " " + dd + " " + mm + ", " + t; }
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

export async function ihub(who: { name: string; first: string; hubRole: string }, b: Row) {
  const now = new Date(), nowS = Math.floor(now.getTime() / 1000), M = await meta();
  const nm = who.name.trim().toLowerCase(), first = nm.split(/\s+/)[0];
  let me = M.people.find((x) => x.name.toLowerCase() === nm) ?? null; // hub osMe_
  if (!me) { const f = M.people.filter((x) => x.name.toLowerCase().split(/\s+/)[0] === first); if (f.length === 1) me = f[0]; }
  const y = Number(part(now, { year: "numeric" })), m = Number(part(now, { month: "numeric" })), d = Number(part(now, { day: "numeric" }));
  const doy = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
  const out: Row = { ok: true, me: me ? me.name : who.name, value: IHUB.values[doy % IHUB.values.length], portal: IHUB.portal, courses: IHUB.courses, shifts: [], up: null };
  if (me) {
    try {
      const U: Record<string, { name: string; school: string }> = {}; M.units.forEach((u) => { U[String(u.id)] = u; });
      const rows = await depQuery("Roster", { s1: { field: "Date", type: "ge", data: ymd(now) }, s2: { field: "Date", type: "le", data: ymd(new Date(now.getTime() + 14 * 864e5)) }, s3: { field: "Employee", type: "eq", data: me.id } }) as Row[];
      out.shifts = rows.filter((r) => Number(r.EndTime) > nowS && r.Published).sort((a, c) => Number(a.StartTime) - Number(c.StartTime)).slice(0, 8)
        .map((r) => { const u = U[s(r.OperationalUnit)] ?? { name: "", school: "" }; return { when: fmt(Number(r.StartTime)) + "–" + fmt(Number(r.EndTime), true), where: (u.school || "") + (u.name ? " · " + u.name : "") }; });
    } catch (_) { /* as the hub: no shifts */ }
  }
  try { const r = await tab("Training requests", "Request ID"); out.asked = r.filter((x) => s(x["Name"]).toLowerCase() === nm).map((x) => ({ p: s(x["Program"]), s: s(x["Status"]) })); } catch (_) { out.asked = []; }
  try { out.up = await upcoming({ name: who.name, first: who.first, hubRole: who.hubRole }, {}); } catch (_) { /* as the hub */ } // the saved copy (3 minutes); "coming up" is checked on its own
  return out;
}
