// 21 Dec 2026 (Tate: "a way for people to call and ask about when their current member kid can do a class next"):
// a member family's child, found by the caller's mobile and the child's first name (EFC live list), and the next classes for that
// child's group at their school on the EFC timetable. Used by Kate's "My trial" action.
import { sql } from "./amaos.ts";
import { cached } from "./ghl.ts";
import { efcGet, efcLoc } from "./efc.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "").trim();
const norm = (x: string) => x.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const NOT = /^(birthday parties|holds|manual payment|old leads|ndis)$/i;
export const ymdSyd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const addDays = (d: string, k: number) => new Date(Date.parse(d + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);

export type Kid = { first: string; full: string; school: string; groups: string[] };
/** The current members on this mobile whose first name matches what the caller said. */
export async function kidsNamed(mobile: string, name: string): Promise<Kid[]> {
  const d = mobile.replace(/\D/g, "").slice(-9), want = norm(name).split(" ")[0] ?? "";
  if (d.length !== 9 || !want) return [];
  const r = await sql`select data->>'Student' as st, data->>'Groups' as g, data->>'School' as sc from ama_os.mirror where source = 'EFC live' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${d} limit 8`;
  return r.map((x) => ({ full: s(x.st), first: s(x.st).split(/\s+/)[0] ?? "", school: s(x.sc), groups: s(x.g).split(",").map((g) => g.trim()).filter((g) => g && !NOT.test(g)) }))
    .filter((k) => { const f = norm(k.first); return f === want || (want.length >= 3 && (f.startsWith(want) || want.startsWith(f))); });
}

type Ses = { day: string; name: string; prog: string; start: string };
/** A school's EFC classes from today for 21 days (1 hour). */
async function sessions(school: string): Promise<Ses[] | null> {
  const from = ymdSyd(new Date()), to = addDays(from, 21);
  return await cached("voi_tt_" + school + "_" + from, 3600, async () => {
    const loc = await efcLoc(school), r = await efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + from + "&dateTo=" + to);
    if (r.code !== 200 || !Array.isArray(r.body)) throw new Error("EFC " + r.code);
    return (r.body as Row[]).filter((x) => (x.location as Row)?.id === loc).map((x) => ({ day: s(x.date).slice(0, 10), name: s(x.name), prog: s((x.programme as Row)?.name), start: s(x.startTime).slice(0, 5) }))
      .sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
  }).catch((e) => { console.log("member classes " + school + ": " + String(e).slice(0, 100)); return null; });
}
/** Clubs and extra programmes (sparring, kickboxing, X-Treme, tricking, prep, BJJ lab...): not a group's regular class. */
const EXTRA = /club|sparring|kick ?boxing|x-?treme|jxt|tricking|prep|lab\b|low impact|women/i;
/** Is this class for that group? By the class name ("Dragons & Ninjas" is for Dragons and Ninjas; "Little Dragons" is not for Dragons). */
export function forGroup(group: string, cls: string) {
  const g = norm(group), n = " " + norm(cls) + " ";
  if (!g || EXTRA.test(cls)) return false;
  const at = n.indexOf(" " + g + " "); if (at < 0) return false;
  const before = n.slice(0, at + 1);
  return !(g.split(" ").length === 1 && /(little|mini) $/.test(before));
}
/** The next classes for this child: [{ day, start, name }], from now, skipping any day/time the caller says we're shut. */
export async function nextClasses(k: Kid, open: (day: string, start: string) => boolean) {
  const all = await sessions(k.school); if (!all) return null;
  const today = ymdSyd(new Date()), now = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const mine = all.filter((x) => k.groups.some((g) => forGroup(g, x.name)) && (x.day > today || (x.day === today && x.start > now)) && open(x.day, x.start));
  return mine;
}
