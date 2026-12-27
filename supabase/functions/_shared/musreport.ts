// 19 Dec 2026 (Tate: "give me a report on how much music they use each class"), moved here from amaos-conn on 27 Dec 2026 when the outside
// classes joined it (Tate: "add reporting like u do for little dragon classes").
//   kind "ld":  what the Double class page played, matched to the Little and Mini Dragons classes.
//   kind "out": what the music page (/music/) played, matched to every other class ("Outside" at AMA is any class that isn't Little Dragons).
// 20 Dec 2026 (Tate: "don't count changeover, it should be in a class time"): each stretch played is matched by time to EFC's timetable for that
// day, and only the part inside a class counts. Two devices playing at once count once. Outside classes at the same time share a row: the
// report can't tell which mat the music was on.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc } from "./efc.ts";

type Row = Record<string, unknown>;
type Cls = { name: string; start: string; end: string };
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const isLd = (n: string) => /(little|mini) dragons?/i.test(n), skip = (n: string) => /grading|birthday|part(y|ies)\b|private/i.test(n);
const hm2s = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 3600 + m * 60; };
const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const hms = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const secOfDay = (d: Date) => { const [h, m, x] = hms.format(d).split(":").map(Number); return h * 3600 + m * 60 + x; };

/** Seconds covered by the stretches, each second counted once. */
export function covered(list: [number, number][]) { let sum = 0, end = -1;
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) { if (b <= end) continue; sum += b - Math.max(a, end); end = b; } return sum; }

/** Classes with the same start and end become one row: "BJJ Kids + Kick Boxing". */
export function together(cls: Cls[]) { const m = new Map<string, Cls>();
  for (const c of cls) { const k = c.start + c.end, x = m.get(k), n = c.name.trim(); if (!x) m.set(k, { ...c, name: n }); else if (!x.name.split(" + ").includes(n)) x.name += " + " + n; }
  return [...m.values()]; }

/** EFC's timetable for these days at a school. Past days are kept; today is read again after 5 minutes. A day EFC didn't answer for is left out. */
async function timetable(school: string, days: string[], today: string) {
  const out = new Map<string, Cls[]>(), key = (d: string) => "musday3:" + school + ":" + d;
  for (const r of await sql`select key, data from ama_os.cache where key = any(${days.map(key)}) and (key <> ${key(today)} or at > now() - interval '5 minutes')`) out.set(s(r.key).split(":")[2], (r.data as { c: Cls[] }).c);
  const need = days.filter((d) => !out.has(d)).sort();
  for (let i = 0; i < need.length;) { const from = need[i], lim = addDays(from, 27); let j = i; while (j + 1 < need.length && need[j + 1] <= lim) j++;
    const part = need.slice(i, j + 1), to = need[j]; i = j + 1;
    try { const loc = await efcLoc(school), r = await efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + from + "&dateTo=" + to);
      if (r.code !== 200 || !Array.isArray(r.body)) continue;
      for (const d of part) { const c = (r.body as Row[]).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === d).map((x) => ({ name: s(x.name), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5) })).filter((x) => x.start && x.end);
        out.set(d, c); await sql`insert into ama_os.cache (key, data, at) values (${key(d)}, ${sql.json({ c } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
    } catch (e) { console.log("musreport timetable " + s(e).slice(0, 200)); } }
  return out;
}

export async function musReport(b: Row) {
  const days = Math.max(1, Math.min(90, Number(b.days) || 14)), kind = b.kind === "out" ? "out" : "ld", out = kind === "out", page = out ? "music" : "double";
  const now = new Date(), today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now), nowS = secOfDay(now), from = addDays(today, -days);
  const raw = await sql`select ymd::text as ymd, school, started_at, seconds, title, artist, class_name, class_start, class_end from ama_os.music_plays
    where page = ${page} and ymd >= ${from}::date order by started_at`;
  // the outside classes show every class since the school's first song, so a day with no music at all shows too; Little Dragons show the days the tablet played
  const want = new Map<string, Set<string>>();
  if (out) for (const f of await sql`select school, min(ymd)::text as d from ama_os.music_plays where page = 'music' group by school`) { const set = new Set<string>(); for (let d = s(f.d) > from ? s(f.d) : from; d <= today; d = addDays(d, 1)) set.add(d); want.set(s(f.school), set); }
  else for (const r of raw) want.set(s(r.school), (want.get(s(r.school)) ?? new Set()).add(s(r.ymd)));
  const rows: Row[] = [], tally = new Map<string, { title: string; artist: string; plays: number; sec: number }>(); let total = 0, unread = 0;
  await Promise.all([...want].map(async ([school, set]) => { const T = await timetable(school, [...set], today);
    for (const ymd of set) { const plays = raw.filter((r) => r.ymd === ymd && r.school === school).map((p) => { const t = new Date(p.started_at as string), a = secOfDay(t); return { p, t, a, b: a + Number(p.seconds) }; });
      let cls = T.get(ymd)?.filter((c) => !skip(c.name) && isLd(c.name) !== out);
      if (!cls) { if (out) { unread++; continue; } // the Double class tablet's own class tag is used only when EFC can't be read
        const seen = new Map<string, Cls>(); for (const { p } of plays) if (p.class_start && p.class_end) seen.set(s(p.class_start) + p.class_name, { name: s(p.class_name), start: s(p.class_start), end: s(p.class_end) }); cls = [...seen.values()]; }
      const inDay: [number, number][] = [], counted = new Map<number, [number, number][]>();
      for (const c of out ? together(cls) : cls) { const a0 = hm2s(c.start), a1 = hm2s(c.end); if (ymd === today && a0 > nowS) continue;
        const hit: [number, number][] = [], titles = new Set<string>();
        plays.forEach((x, i) => { const a = Math.max(x.a, a0), z = Math.min(x.b, a1); if (z - a < 3) return; hit.push([a, z]); titles.add(s(x.p.title)); counted.set(i, [...(counted.get(i) ?? []), [a, z]]); });
        inDay.push(...hit); const len = ymd === today && nowS < a1 ? nowS - a0 : a1 - a0;
        rows.push({ ymd, school, class_name: c.name, class_start: c.start, class_end: c.end, minutes: Math.round(covered(hit) / 6) / 10, length: Math.round(len / 60), on: ymd === today && nowS < a1, plays: hit.length, songs: titles.size }); }
      for (const [i, hits] of counted) { const sec = covered(hits), p = plays[i].p, k = p.title + "|" + p.artist, x = tally.get(k) ?? { title: s(p.title), artist: s(p.artist), plays: 0, sec: 0 }; x.plays++; x.sec += sec; tally.set(k, x); }
      total += covered(inDay); } }));
  rows.sort((x, y) => s(y.ymd).localeCompare(s(x.ymd)) || s(x.school).localeCompare(s(y.school)) || s(x.class_start).localeCompare(s(y.class_start)));
  const top = [...tally.values()].sort((x, y) => y.plays - x.plays || y.sec - x.sec).slice(0, 10).map((x) => ({ title: x.title, artist: x.artist, plays: x.plays, minutes: Math.round(x.sec / 60) }));
  return { ok: true, days, kind, rows, top, total: Math.round(total / 60), unread };
}
