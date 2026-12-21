// 21 Dec 2026 (Tate): absences Kate notes on the phone ("Leo won't be in on Tuesday") shown on Live attendance, so instructors see them.
// Kate saves each one as a callback with status 'note' (school, students, details in the parent's words). The day comes from the words.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const add = (ymd: string, n: number) => new Date(Date.parse(ymd + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** The days an absence note is about, from the words and when the call was. Nothing said: the day of the call (after 6pm: the next day). */
export function absenceDays(details: string, at: Date): string[] {
  const t = (" " + details.toLowerCase().replace(/[^a-z0-9 ]/g, " ") + " ").replace(/ (back|returning|return) (on |from )?(the )?[a-z0-9 ]{0,24}?(?= (and|but|so|then) |$)/g, " "), base = ymdOf(at), hr = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(at));
  const out = new Set<string>(), wd = new Date(base + "T12:00:00Z").getUTCDay();
  if (/ (today|tonight|this (morning|afternoon|evening)) /.test(t)) out.add(base);
  if (/ tomorrow /.test(t)) out.add(add(base, 1));
  DAYS.forEach((d, i) => { if (new RegExp(" " + d + "s? |" + " " + d.slice(0, 3) + " ").test(t)) { let n = (i - wd + 7) % 7; if (new RegExp(" next " + d).test(t) && n < 7) n += n === 0 ? 7 : 0; out.add(add(base, n)); } });
  for (const m of t.matchAll(/ (\d{1,2})(?:st|nd|rd|th)? (?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* /g)) { // 22 Dec, 22nd of December
    const y = Number(base.slice(0, 4)), mo = MON.indexOf(m[2]) + 1; let d = `${y}-${String(mo).padStart(2, "0")}-${m[1].padStart(2, "0")}`; if (d < base) d = `${y + 1}` + d.slice(4); out.add(d); }
  if (/ (this|all|the whole|for the) week /.test(t) && !out.size) for (let i = 0; i < 7; i++) out.add(add(base, i));
  if (!out.size) out.add(hr >= 18 ? add(base, 1) : base);
  return [...out].sort();
}
const firsts = (students: string) => s(students).split(/\s*(?:,|&|\band\b)\s*/i).map((x) => x.split(/\s+/)[0].toLowerCase()).filter((x) => x.length > 1);
/** The absence notes for one school and day: who, in the parent's words. */
export async function absencesFor(school: string, ymd: string): Promise<{ students: string; firsts: string[]; details: string; name: string }[]> {
  const rows = await sql`select at, school, students, details, name from ama_os.callbacks where status = 'note' and at > (${ymd}::date - 30) and at < (${ymd}::date + 1) and (coalesce(school, '') = '' or school ilike ${"%" + school + "%"})`;
  return rows.filter((r: Row) => absenceDays(s(r.details), new Date(r.at as string)).includes(ymd)).map((r: Row) => ({ students: s(r.students), firsts: firsts(s(r.students)), details: s(r.details), name: s(r.name) }));
}
/** Marks the regulars who rang to say they're away, and lists the rest (by student) for the school. */
export async function markAway(d: { school: string; classes: { usual: Row[]; people: Row[] }[]; away?: unknown }, ymd: string) {
  const list = await absencesFor(d.school, ymd).catch(() => []); if (!list.length) return d;
  const kids = list.flatMap((a) => (a.firsts.length ? a.firsts : [""]).map((f) => ({ f, a, done: false })));
  const hit = (name: unknown) => kids.filter((k) => k.f && k.f === s(name).split(/\s+/)[0].toLowerCase());
  for (const c of d.classes) for (const u of c.usual) { const h = hit(u.name); if (h.length) { u.away = h[0].a.details; h.forEach((k) => { k.done = true; }); } }
  for (const c of d.classes) for (const p of c.people) hit(p.name).forEach((k) => { k.done = true; }); // came in after all
  const cap = (x: string) => x ? x[0].toUpperCase() + x.slice(1) : "";
  d.away = kids.filter((k) => !k.done).map((k) => ({ students: cap(k.f) || k.a.students || k.a.name, details: k.a.details }));
  return d;
}
