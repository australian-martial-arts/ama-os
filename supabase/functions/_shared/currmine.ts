// 10 Dec 2026 (Tate): the curriculum shows each instructor this week's lesson for the programmes they're rostered on.
// Shifts come from Matside's roster (ama_ms.ms_my_shifts: matched by mobile, then email; ama_os_app can't read rs_* itself).
// Which programme: a Little Dragons area (or a Little Dragons note) is Little Dragons; a teaching area (Floor, Senior Instructor,
// Head Instructor) is the kids classes on the EFC timetable at that school while the shift is on; Admin teaches nothing.
// If EFC can't be read, all three programmes are shown. Curriculum week 1 is Mon 4 Jan 2027 (as in site/curriculum.js).
import { sql } from "./amaos.ts";
import { cached } from "./ghl.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? ""), WEEK1 = Date.UTC(2027, 0, 4);
const ALL = ["Little Dragons", "Dragons", "Ninjas"];
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm24 = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
const hm = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, "").toLowerCase();
const dayOf = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d).replace(",", "");
// 14 Dec 2026 (Mark): BJJ classes too. BJJ Kids and BJJ Family classes teach the BJJ Kids course; BJJ Teens, Adults and No-Gi the BJJ
// Adults course. Shown to Mark and Tate only until Mark approves the BJJ courses (BJJ_LIVE).
export const BJJ_LIVE = false;
const progOf = (t: string) => /bjj|jiu|jitsu|grappl/i.test(t) ? (/kid|family|junior/i.test(t) ? "BJJ Kids" : "BJJ Adults") : /little\s*dragon/i.test(t) ? "Little Dragons" : /ninja/i.test(t) ? "Ninjas" : /dragon/i.test(t) ? "Dragons" : "";
const schoolOf = (t: string) => SCHOOLS.find((x) => t.toLowerCase().includes(x.toLowerCase())) ?? "";
export const weekOf = (day: string) => { const [y, m, d] = day.split("-").map(Number); return Math.floor((Date.UTC(y, m - 1, d) - WEEK1) / (7 * 864e5)) + 1; };

/** The kids classes on the EFC timetable at one school between two dates (6 hours cached). null when EFC can't be read. */
export async function timetable(school: string, from: string, to: string) {
  return await cached("currtt_" + school + "_" + from + "_" + to, 21600, async () => {
    const loc = await efcLoc(school), r = await efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + from + "&dateTo=" + to);
    if (r.code !== 200 || !Array.isArray(r.body)) throw new Error("EFC " + r.code);
    return (r.body as Row[]).filter((x) => (x.location as Row)?.id === loc).map((x) => ({ day: s(x.date).slice(0, 10), name: s(x.name), prog: progOf(s((x.programme as Row)?.name) + " " + s(x.name)),
      start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5) })).filter((x) => x.prog);
  }).catch((e) => { console.error("curr timetable", school, String(e).slice(0, 120)); return null; });
}

type Pages = Record<string, Record<string, string[] | string>>;
/** The designed curriculum pages (JPGs in AMA's GHL media library, "<Programme> Curriculum" folders): per programme, page lists by
 *  w<week> / m<month> / s<guide> and thumbnails as th:w<week> etc. Newest copy of each page wins. Moved here from amaos-dash 10 Dec 2026. */
export async function coursePages(): Promise<Pages> {
  const c = await sql`select data from ama_os.cache where key = 'ghl_media'`, fs = ((c[0]?.data as { files?: Record<string, unknown>[] })?.files ?? []);
  const PFX: Record<string, string> = { ld: "Little Dragons", dg: "Dragons", nj: "Ninjas" }, best: Record<string, { at: string; url: string }> = {};
  for (const f of fs) {
    const n = String(f.name), m = /^(ld|dg|nj)\d*-(?:th-)?(?:(w|m|s)(\d+)-p(\d+)(b?)|lesson_(w|m|s)(\d+)|module_(\d+)|course_cover)\.jpe?g$/i.exec(n) || /^(lesson)_(w|m|s)(\d+)\.jpe?g$/i.exec(n) || /^()(module)_(\d+)\.jpe?g$/i.exec(n) || /^()(course)_cover\.jpe?g$/i.exec(n);
    if (!m || !f.url) continue;
    let prog = "", key = "";
    if (m[1] === "lesson" || m[1] === "") { const par = fs.find((x) => x.id === f.parent); prog = /little/i.test(String(par?.name)) ? "Little Dragons" : "";
      key = m[2] === "module" ? "th|module|" + Number(m[3]) : m[2] === "course" ? "th|cover|0" : "th|" + m[2].toLowerCase() + "|" + Number(m[3]); }
    else { prog = PFX[m[1].toLowerCase()]; key = m[2] ? "pg|" + m[2].toLowerCase() + "|" + Number(m[3]) + "|" + Number(m[4]) + (m[5] ? "b" : "") : m[6] ? "th|" + m[6].toLowerCase() + "|" + Number(m[7]) : m[8] ? "th|module|" + Number(m[8]) : "th|cover|0"; }
    if (!prog) continue; const k = prog + "|" + key, at = String(f.at);
    if (!best[k] || at > best[k].at) best[k] = { at, url: String(f.url) };
  }
  const out: Record<string, Record<string, string[] | string>> = {};
  for (const k of Object.keys(best).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))) {
    const [prog, t2, kind, num, page] = k.split("|"); const o = out[prog] = out[prog] || {};
    if (t2 === "pg") { const kk = kind + num; ((o[kk] = (o[kk] as string[]) || []) as string[]).push(best[k].url); } else o["th:" + kind + num] = best[k].url;
    void page;
  }
  return out;
}
/** The images for one curriculum item, the same pick as site/curriculum.js (imgsFor / thumbFor). */
async function imagesOf(P: Pages, x: Row) {
  const pp = (P[s(x.programme)] ?? {}) as Record<string, string[] | string>, list = (k: string) => (pp[k] as string[] | undefined) ?? [], kind = s(x.kind), w = Number(x.week) || 0, m = Number(x.month) || 0;
  let gi = 0; if (kind === "guide") { const g = await sql`select id from ama_os.instr_course where programme = ${s(x.programme)} and kind = 'guide' order by ord`; gi = g.findIndex((y) => Number(y.id) === Number(x.id)) + 1; }
  let pages: string[] = [];
  if (kind === "lesson") pages = list("w" + w);
  else if (kind === "guide") pages = list("s" + gi);
  else if (kind === "month") { const mm = list("m" + m); pages = s(x.programme) === "Ninjas" && mm.length >= 3 ? mm.slice(0, -1) : mm; }
  else if (kind === "sheet") { const ww = list("w" + w), mm = list("m" + m); pages = w ? (ww.length >= 5 ? [ww[4]] : []) : (mm.length >= 3 ? [mm[mm.length - 1]] : []); }
  const thumb = kind === "lesson" ? s(pp["th:w" + w]) || pages[0] || "" : kind === "month" ? s(pp["th:m" + m] || pp["th:module" + m]) || pages[0] || "" : kind === "guide" ? s(pp["th:s" + gi]) || pages[0] || "" : pages[0] || "";
  return { pages, thumb };
}
export async function myCurriculum(me: { email?: string; name?: string }, uid: string | null = null) {
  const st = await sql`select phone, email from ama_os.staff where email = ${s(me.email)} limit 1`;
  if (!st.length) return { ok: true, linked: false, shifts: [] };
  const now = new Date(), from = ymd(now), to = ymd(new Date(now.getTime() + 7 * 864e5));
  const rows = await sql`select start_at, end_at, area, location, notes from ama_ms.ms_my_shifts(${uid}::uuid, ${s(st[0].phone)}, ${s(st[0].email)},
    (${from}::date)::timestamp at time zone ${TZ}, (${to}::date)::timestamp at time zone ${TZ})`;
  const tts: Record<string, Promise<Awaited<ReturnType<typeof timetable>>>> = {};
  const shifts = [];
  for (const r of rows) {
    const a = new Date(r.start_at as string), b = new Date(r.end_at as string), day = ymd(a), area = s(r.area), notes = s(r.notes), school = schoolOf(s(r.location)) || s(r.location);
    if (b.getTime() < now.getTime()) continue; // already finished
    let progs: string[] = [], classes: string[] = [], guess = false;
    if (/little\s*dragon/i.test(area) || /little\s*dragon/i.test(notes)) progs = ["Little Dragons"];
    else if (/admin/i.test(area)) progs = [];
    else {
      const tt = await (tts[school] = tts[school] || (SCHOOLS.includes(school) ? timetable(school, from, to) : Promise.resolve(null)));
      if (!tt) { progs = ALL.slice(); guess = true; }
      else {
        const s0 = hm24(a), s1 = hm24(b), on = tt.filter((c) => c.day === day && c.start < s1 && c.end > s0);
        const bjjOk = BJJ_LIVE || /^(mark|tate)\b/i.test(s(me.name));
        progs = [...ALL, ...(bjjOk ? ["BJJ Kids", "BJJ Adults"] : [])].filter((p) => on.some((c) => c.prog === p)); classes = on.filter((c) => bjjOk || !/^BJJ /.test(c.prog)).map((c) => c.start + " " + c.name);
      }
    }
    const w = weekOf(day);
    shifts.push({ day, label: dayOf(a), when: hm(a) + "–" + hm(b), school, area, progs, classes, guess, week: w < 1 ? 1 : ((w - 1) % 52) + 1, early: w < 1 });
  }
  // each shift's lessons (id and title), so a caller without the curriculum index (Matside) can show them
  const need = [...new Set(shifts.flatMap((x) => x.progs.map((p) => p + "|" + x.week)))];
  const L = need.length ? await sql`select id, programme, week, title from ama_os.instr_course where kind = 'lesson' and (programme || '|' || week) = any(${need})` : [];
  const P = need.length ? await coursePages().catch(() => ({} as Pages)) : {} as Pages; // each lesson's cover picture
  const thumbOf = (P: Pages, prog: string, w: number) => { const pp = (P[prog] ?? {}) as Record<string, string[] | string>; return s(pp["th:w" + w]) || s(((pp["w" + w] as string[] | undefined) ?? [])[0]); };
  return { ok: true, linked: true, shifts: shifts.map((x) => ({ ...x, lessons: x.progs.map((p) => L.find((l) => l.programme === p && Number(l.week) === x.week)).filter(Boolean)
    .map((l) => ({ id: Number(l!.id), programme: s(l!.programme), week: Number(l!.week), title: s(l!.title), thumb: thumbOf(P, s(l!.programme), Number(l!.week)) })) })) };
}

/** 10 Dec 2026 (Tate): Matside (its own sign-in): this week's lessons for their shifts, and one lesson's text. Same preview rule as AMA OS. */
export async function matsideCurriculum(uid: string, body: Record<string, unknown>, allowed: (st: { email: string; name: string }) => Promise<boolean>) {
  const em = s((await sql`select ama_ms.ms_staff_of(${uid}::uuid) as e`)[0]?.e);
  const st = em ? await sql`select email, name from ama_os.staff where email = ${em} and active` : [];
  if (!st.length) return { ok: false, error: "AMA OS couldn't match your Matside account to AMA staff (by mobile or email)." };
  const me = { email: s(st[0].email), name: s(st[0].name) };
  if (!(await allowed(me))) return { ok: false, off: true, error: "The curriculum isn't switched on for you yet." };
  if (body.op === "get") {
    const r = await sql`select id, programme, kind, month, week, title, body from ama_os.instr_course where id = ${Number(body.id) || 0}`;
    if (!r.length) return { ok: false, error: "Not found." };
    await sql`insert into ama_os.instr_course_views (email, name, item) values (${me.email}, ${me.name + " (Matside)"}, ${r[0].id})`.catch(() => {});
    const im = await imagesOf(await coursePages().catch(() => ({} as Pages)), r[0]); // the designed pages, in order (the text is the same lesson)
    return { ok: true, item: { ...r[0], pages: im.pages, thumb: im.thumb } };
  }
  return await myCurriculum(me, uid);
}
