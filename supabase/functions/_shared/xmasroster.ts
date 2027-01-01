// 18 Dec 2026 (Mark, for Grandmaster Ridvan): the Christmas roster, Sat 19 Dec 2026 to Sun 10 Jan 2027, as a calendar.
// Every day, every school: the classes on the EFC timetable (with the students to expect), who is rostered in Deputy (the live roster:
// the check-in tablets clock in to Deputy) and in Matside, and the checks a head instructor needs: a senior instructor on for the kids
// classes, a Little Dragons teacher for Little Dragons, admin, support, nobody missing at the start or end, nobody on leave.
// Differences between Deputy, Matside and the November plan (XMAS_DAYS in the hub) are flagged. Fixes are one click: replace a shift,
// add a shift, publish, copy a shift across to Matside or Deputy. Every change is published straight away in Deputy (staff get Deputy's
// notice) and made in Matside too (Mark, 18 Dec 2026), and logged on the hub's "Shift changes" tab like any AMA OS roster change.
// Expected students: each class's average sign-ins over the 4 weeks before Christmas (EFC), times last Christmas's drop for that school
// and day (EFC sign-ins, Christmas 2025 against the 4 weeks before it, worked out 18 Dec 2026: FACTORS).
import { sql } from "./amaos.ts";
import { cached } from "./ghl.ts";
import { addShift, depAll, dep, meta, replaceShift, shiftDelete, shiftSave } from "./deputy.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", FROM = "2026-12-19", TO = "2027-01-10";
const s = (v: unknown) => String(v ?? ""), n = (v: unknown) => Number(v) || 0;
// 18 Dec 2026 (Mark: "view only for the team who has access to the OS, except for Managers and Head Instructors who can edit"):
// managers by first name; head instructors = anyone with a Head Instructor shift in Deputy over Christmas; Mark can add or take people off (cache 'xr_editors').
export const XR_MANAGERS = ["mark", "tate", "hakan", "sarah", "ridvan", "busra"];
async function editorsOver(): Promise<{ add: string[]; drop: string[] }> { const r = await sql`select data from ama_os.cache where key = 'xr_editors'`.catch(() => []); const d = (r[0]?.data ?? {}) as { add?: string[]; drop?: string[] }; return { add: d.add ?? [], drop: d.drop ?? [] }; }
export async function xrEditors() {
  const [m, ro, ov] = await Promise.all([meta(), depAll("Roster", { s1: { field: "Date", type: "ge", data: FROM }, s2: { field: "Date", type: "le", data: TO } }), editorsOver()]);
  const U = new Map(m.units.map((u) => [u.id, u])), heads = new Map<number, Set<string>>();
  for (const r of ro) { const u = U.get(n(r.OperationalUnit)); if (u && /head/i.test(u.name) && n(r.Employee)) (heads.get(n(r.Employee)) ?? heads.set(n(r.Employee), new Set()).get(n(r.Employee))!).add(u.school); }
  const out: { name: string; why: string; on: boolean }[] = [];
  for (const p of m.people) { const f = first(p.name), isM = XR_MANAGERS.includes(f), h = heads.get(p.id), add = ov.add.includes(norm(p.name)), drop = ov.drop.includes(norm(p.name));
    if (isM || add || drop) out.push({ name: p.name, why: isM ? "Manager" : add ? "Added by Mark" : "Taken off by Mark", on: !drop && (isM || add) }); void h; }
  return out.sort((a, b) => (a.why === "Manager" ? 0 : 1) - (b.why === "Manager" ? 0 : 1) || a.name.localeCompare(b.name));
}
export async function xrCanEdit(me: { first: string; name: string }) {
  if (["mark", "tate"].includes(me.first)) return true;
  const ov = await editorsOver(); if (ov.drop.includes(norm(me.name))) return false;
  if (XR_MANAGERS.includes(me.first) || ov.add.includes(norm(me.name))) return true;
  return false; // 18 Dec 2026 (Mark: "only the managers can edit"): head instructors see it view only, like everyone else
}
export const XR_OPEN = false; // false: Mark and Tate only (preview). Mark: management + head instructors once approved.
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hmU = (u: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const hm24U = (u: number) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(u * 1000));
const lab = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00Z")).replace(",", "");
const addDays = (d: string, k: number) => new Date(Date.parse(d + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);
const days = () => { const o: string[] = []; for (let d = FROM; d <= TO; d = addDays(d, 1)) o.push(d); return o; };
const mins = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : 0; };
const ampm = (t: string) => { const v = mins(t), h = Math.floor(v / 60), m = v % 60; return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
/** Sydney "yyyy-mm-dd" + "HH:MM" -> unix seconds */
function unix(d: string, t: string) {
  const g = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), Math.floor(mins(t) / 60), mins(t) % 60) / 1000;
  const off = (u: number) => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(u * 1000));
    const v = (k: string) => +(p.find((x) => x.type === k)?.value ?? 0); return Date.UTC(v("year"), v("month") - 1, v("day"), v("hour") % 24, v("minute")) / 1000 - u; };
  let u = g - off(g); u = g - off(u); return u;
}
const norm = (x: string) => x.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const first = (x: string) => norm(x).split(" ")[0] ?? "";
// Last Christmas's drop, per school and day (2026 date against the same weekday 52 weeks earlier). Other days: the school's typical drop.
const FACTORS: Record<string, { def: number; d: Record<string, number> }> = {
  Marrickville: { def: 0.68, d: { "2026-12-19": 0.86, "2026-12-20": 0.71, "2026-12-21": 0.71, "2026-12-22": 0.76, "2026-12-27": 0.57, "2026-12-29": 0.68, "2027-01-02": 0.71, "2027-01-03": 0.68, "2027-01-04": 0.58, "2027-01-05": 0.73, "2027-01-06": 0.59, "2027-01-07": 0.6, "2027-01-08": 0.63, "2027-01-09": 0.65 } },
  Concord: { def: 0.9, d: { "2026-12-22": 1, "2027-01-05": 1, "2027-01-07": 0.52, "2027-01-08": 0.66 } },
  Sydenham: { def: 0.58, d: { "2026-12-20": 0.68, "2026-12-21": 0.51, "2026-12-22": 0.75, "2026-12-27": 0.58, "2026-12-29": 0.49, "2027-01-03": 0.64, "2027-01-04": 0.59, "2027-01-05": 0.5, "2027-01-06": 0.58, "2027-01-07": 0.57 } },
  Auburn: { def: 0.71, d: { "2027-01-04": 0.74 } },
  Sylvania: { def: 0.7, d: {} },
};
const factor = (school: string, d: string) => { const f = FACTORS[school]; return f ? (f.d[d] ?? f.def) : 0.7; };
const progOf = (t: string) => /mini\s*dragon/i.test(t) ? "Mini Dragons" : /little\s*dragon/i.test(t) ? "Little Dragons" : /bjj|jiu|jitsu|grappl/i.test(t) ? "BJJ"
  : /kick/i.test(t) ? "Kickboxing" : /teen/i.test(t) ? "Teens" : /adult|black\s*belt|leader/i.test(t) ? "Adults" : /ninja/i.test(t) ? "Ninjas" : /dragon/i.test(t) ? "Dragons" : "Other";
const isLD = (p: string) => p === "Little Dragons" || p === "Mini Dragons";
// Closed at every school (the hub's XMAS_CLOSED, 17 Nov 2026): EFC still lists the usual classes on these days
const CLOSED: Record<string, string> = { "2026-12-24": "Christmas Eve", "2026-12-25": "Christmas Day", "2026-12-26": "Boxing Day", "2026-12-28": "Boxing Day holiday", "2026-12-31": "New Year's Eve", "2027-01-01": "New Year's Day" };
const isBJJ = (p: string) => p === "BJJ"; // BJJ classes have their own coaches, so they don't need AMA floor staff
const isKids = (p: string) => ["Little Dragons", "Mini Dragons", "Dragons", "Ninjas"].includes(p);
export const roleOf = (area: string) => /head/i.test(area) ? "Head instructor" : /senior/i.test(area) ? "Senior instructor" : /little|\bld\b|dragon/i.test(area) ? "Little Dragons"
  : /admin|front|desk|office|reception/i.test(area) ? "Admin" : /support|assist/i.test(area) ? "Support" : "Instructor";
// 18 Dec 2026 (Mark: "a way to change and assign their roles"): the role a manager sets on a shift here, by Deputy shift id. Kept in
// AMA OS (ama_os.cache 'xr_roles'). Since 20 Dec 2026 the role op also moves the Deputy shift to that school's area for the role; Matside's area is left.
export const ROLES = ["Head instructor", "Senior instructor", "Little Dragons", "Instructor", "Support", "Admin"];
async function roleMap(): Promise<Record<string, string>> { const r = await sql`select data from ama_os.cache where key = 'xr_roles'`.catch(() => []); return (r[0]?.data ?? {}) as Record<string, string>; }
const isSenior = (r: string) => r === "Head instructor" || r === "Senior instructor";

/** The November plan (hub XMAS_DAYS, 21 Dec to 10 Jan), by date and school: first names with their planned times. */
async function plan(): Promise<Record<string, Record<string, { name: string; time: string; note: string }[]>>> {
  const r = await sql`select data from ama_os.cache where key = 'xmas_plan'`.catch(() => []);
  const raw = (r[0]?.data ?? XMAS_PLAN) as { d: string; closed?: string; s?: [string, [string, string, string][]][] }[];
  const out: Record<string, Record<string, { name: string; time: string; note: string }[]>> = {};
  for (const d of days()) { const L = lab(d), p = raw.find((x) => x.d === L); if (!p || p.closed) continue;
    out[d] = {}; for (const [sc, list] of p.s ?? []) out[d][sc] = list.map(([name, time, note]) => ({ name, time, note })); }
  return out;
}

/** EFC classes per school for the whole period (1 hour). */
async function classes(school: string) {
  return await cached("xr_tt_" + school + "_" + FROM, 3600, async () => {
    const loc = await efcLoc(school), r = await efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + FROM + "&dateTo=" + TO);
    if (r.code !== 200 || !Array.isArray(r.body)) throw new Error("EFC " + r.code);
    return (r.body as Row[]).filter((x) => (x.location as Row)?.id === loc).map((x) => ({ day: s(x.date).slice(0, 10), name: s(x.name).trim(),
      prog: progOf(s((x.programme as Row)?.name) + " " + s(x.name)), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5) }))
      .sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
  }).catch((e) => { console.error("xr classes", school, String(e).slice(0, 100)); return null; });
}
/** Each class's normal sign-ins (average over the 4 weeks before 19 Dec), keyed weekday|name|start (24 hours). */
async function normals(school: string) {
  return await cached("xr_norm_" + school + "_" + FROM, 86400, async () => {
    const loc = await efcLoc(school), list: string[] = []; for (let k = 28; k >= 1; k--) list.push(addDays(FROM, -k));
    const tally: Record<string, number[]> = {};
    for (let i = 0; i < list.length; i += 7) {
      const got = await Promise.all(list.slice(i, i + 7).map((d) => efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions/" + d + "/bookings").then((r) => ({ d, r }))));
      for (const { d, r } of got) {
        if (r.code !== 200 || !Array.isArray(r.body)) continue;
        const c: Record<string, number> = {};
        for (const x of r.body as Row[]) { const bk = (x.bookable ?? {}) as Row, here = x.status !== "cancelled" && (x.attended || (x.checkIn as Row)?.status === "present");
          if (!here) continue; const k = new Date(d + "T00:00:00Z").getUTCDay() + "|" + norm(s(bk.name)) + "|" + s(bk.startTime ?? x.startTime).slice(0, 5); c[k] = (c[k] || 0) + 1; }
        for (const [k, v] of Object.entries(c)) (tally[k] ??= []).push(v);
      }
    }
    const out: Record<string, number> = {}; for (const [k, v] of Object.entries(tally)) out[k] = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    return out;
  }).catch((e) => { console.error("xr normals", school, String(e).slice(0, 100)); return {} as Record<string, number>; });
}

type MsMeta = { people: { id: number; name: string }[]; units: { id: number; name: string; school: string }[] };
const msJ = async (q: Promise<Row[]>) => (await q)[0]?.j as unknown;
async function msMeta() { return await msJ(sql`select ama_ms.ms_meta() as j`) as MsMeta; }
const sameSchool = (a: string, b: string) => norm(a).includes(norm(b)) || norm(b).includes(norm(a));

type Shift = { set?: boolean; src: "deputy" | "matside"; id: number; emp: number; name: string; school: string; area: string; role: string; unit: number; start: number; end: number; s: string; e: string; pub: boolean; twin?: number; leave?: boolean };
type Flag = { k?: string; lvl: "bad" | "warn" | "info"; t: string; fix?: Row; ok?: { by: string; all: boolean } };
// 18 Dec 2026 (Mark: "does not need an admin. is there a way to approve without?"): a manager can OK a warning for that day, or for
// every day at that school. Kept in AMA OS (ama_os.cache 'xr_ok'): "date|school|kind" or "*|school|kind" -> who OK'd it.
// 18 Dec 2026 (Mark: "a 'is available if needed' at the bottom of that day"): who a manager has marked available if needed, or not
// available, for a day ("date|emp") or the whole period ("*|emp"). Kept in AMA OS (ama_os.cache 'xr_avail'): { v: "yes" | "no", by }.
async function availMap(): Promise<Record<string, { v: string; by: string }>> { const r = await sql`select data from ama_os.cache where key = 'xr_avail'`.catch(() => []); return (r[0]?.data ?? {}) as Record<string, { v: string; by: string }>; }
async function okMap(): Promise<Record<string, string>> { const r = await sql`select data from ama_os.cache where key = 'xr_ok'`.catch(() => []); return (r[0]?.data ?? {}) as Record<string, string>; }

/** Everything for the calendar. */
export async function xrView() {
  const DAYS = days(), [m, mm, pl, ro, lv, RM, OK, UA, AV, TY, RC] = await Promise.all([meta(), msMeta(), plan(),
    depAll("Roster", { s1: { field: "Date", type: "ge", data: FROM }, s2: { field: "Date", type: "le", data: TO } }),
    depAll("Leave", { s1: { field: "DateEnd", type: "ge", data: FROM } }).catch(() => [] as Row[]), roleMap(), okMap(),
    // 18 Dec 2026 (Mark: "can i also see who is available"): times people have marked themselves unavailable in Deputy
    depAll("EmployeeAvailability", { s1: { field: "EndTime", type: "ge", data: unix(FROM, "00:00") } }).catch((e) => { console.error("xr unavailability", String(e).slice(0, 120)); return null; }), availMap(),
    sql`select deputy_id, types from ama_os.staff_types`.catch(() => [] as Row[]), sql`select value from ama_os.settings where key = 'replacements'`.catch(() => [] as Row[])]);
  const types = new Map((TY as Row[]).map((t) => [n(t.deputy_id), (t.types ?? []) as string[]]));
  // 18 Dec 2026 (Mark: "this has been offered already - can i see the results?"): offers made in Deputy (here or in Replacements), with who
  // declined or is still waiting (asked of Deputy for shifts still open, up to 15), and who took it
  const rids = ro.map((r) => n(r.Id)), offRows = rids.length ? await sql`select * from ama_os.replacements where roster_id = any(${rids}) order by id`.catch(() => [] as Row[]) : [];
  const roNow = new Map(ro.map((r) => [n(r.Id), r])), offers = new Map<number, Row[]>();
  const live = [...new Set(offRows.filter((x) => !x.cancelled_at && !x.taken_by && String(x.result).startsWith("Offered")).map((x) => n(x.roster_id)))].slice(0, 15);
  const inv: Record<number, Record<string, string>> = {};
  await Promise.all(live.map(async (rid) => { try { const R = await import("./deputy.ts"), j = await R.depV2("shifts/" + rid + "/open:invitations", null, "GET"), dd = (Array.isArray(j.data) ? j.data : []) as Row[];
    inv[rid] = Object.fromEntries(dd.map((x) => [String((x.employee as Row)?.id ?? 0), String(x.status ?? "AWAITING") === "DECLINED" ? "declined" : "waiting"])); } catch (_) { /* unknown */ } }));
  for (const x of offRows) { const rid = n(x.roster_id), r = roNow.get(rid), emp = n(r?.Employee), to = (x.offered_to ?? []) as number[];
    const taken = x.taken_by ? s(x.taken_by) : (!x.cancelled_at && r && !r.Open && emp && to.includes(emp) ? m.names[String(emp)] ?? "Someone" : "");
    if (taken && !x.taken_by) await sql`update ama_os.replacements set taken_by = ${taken} where id = ${x.id}`.catch(() => {});
    offers.set(rid, (offers.get(rid) ?? []).concat([{ id: n(x.id), at: x.at, by: s(x.by_name), result: s(x.result), cancelled: !!x.cancelled_at, taken,
      seen: to.map((id, i) => ({ id, name: ((x.names ?? []) as string[])[i] || m.names[String(id)] || String(id), st: taken ? (emp === id ? "accepted" : "") : x.cancelled_at ? "" : inv[rid]?.[String(id)] ?? "waiting" })) }])); }
  let rc: { on?: boolean; msg?: string } = {}; try { rc = JSON.parse(s((RC as Row[])[0]?.value) || "{}"); } catch (_) { /* default */ }
  const U = new Map(m.units.map((u) => [u.id, u])), MU = new Map(mm.units.map((u) => [u.id, u])), MP = new Map(mm.people.map((p) => [p.id, p.name]));
  const msByName = new Map(mm.people.map((p) => [norm(p.name), p.id]));
  const [tts, nms, msDays] = await Promise.all([Promise.all(SCHOOLS.map(classes)), Promise.all(SCHOOLS.map(normals)),
    Promise.all(DAYS.map((d) => msJ(sql`select ama_ms.ms_today(${d}::date) as j`).then((j) => ((j as Row)?.ro ?? []) as Row[]).catch(() => [] as Row[])))]);
  // approved leave per person per day (and leave asked for, not yet approved)
  const onLeave: Record<string, Set<number>> = {}, askLeave: Record<string, Set<number>> = {};
  for (const l of lv) { if (n(l.Status) === 0) { const a = s(l.DateStart || l.Start).slice(0, 10), b = s(l.DateEnd || l.End).slice(0, 10); for (const d of DAYS) if (d >= a && d <= b) (askLeave[d] ??= new Set()).add(n(l.Employee)); } if (n(l.Status) !== 1) continue; const a = s(l.DateStart || l.Start).slice(0, 10), b = s(l.DateEnd || l.End).slice(0, 10);
    for (const d of DAYS) if (d >= a && d <= b) (onLeave[d] ??= new Set()).add(n(l.Employee)); }
  const dep: Shift[] = ro.map((r) => { const u = U.get(n(r.OperationalUnit)); const st = n(r.StartTime), en = n(r.EndTime);
    return { src: "deputy", id: n(r.Id), emp: n(r.Employee), name: m.names[s(r.Employee)] || "Open shift", school: u?.school ?? "?", area: u?.name ?? "", role: roleOf(u?.name ?? ""), unit: n(r.OperationalUnit),
      start: st, end: en, s: hm24U(st), e: hm24U(en), pub: !!r.Published } as Shift; });
  const out = DAYS.map((d, di) => {
    const dsh = dep.filter((x) => ymd(new Date(x.start * 1000)) === d);
    const msh: Shift[] = msDays[di].map((r) => { const u = MU.get(n(r.OperationalUnit)); const st = n(r.StartTime), en = n(r.EndTime);
      return { src: "matside", id: n(r.Id), emp: n(r.Employee), name: MP.get(n(r.Employee)) ?? (n(r.Employee) ? "?" : "Open shift"), school: u?.school ?? "?", area: u?.name ?? "", role: roleOf(u?.name ?? ""), unit: n(r.OperationalUnit), start: st, end: en, s: hm24U(st), e: hm24U(en), pub: true } as Shift; });
    // pair Deputy and Matside shifts: same person (full name, else first name), same school, start and finish within 15 minutes
    const used = new Set<number>();
    for (const x of dsh) { const t = msh.find((y) => !used.has(y.id) && sameSchool(y.school, x.school) && Math.abs(y.start - x.start) <= 900 && Math.abs(y.end - x.end) <= 900 && (norm(y.name) === norm(x.name) || first(y.name) === first(x.name) || (!x.emp && (!y.emp || y.name === "?"))));
      if (t) { used.add(t.id); x.twin = t.id; if (x.role === "Instructor" && t.role !== "Instructor") { x.role = t.role; x.area = x.area + " / " + t.area; } } x.leave = onLeave[d]?.has(x.emp) ?? false; if (RM[String(x.id)]) { x.set = true; x.role = RM[String(x.id)]; } }
    const schools: Row[] = [];
    if (CLOSED[d]) { const left = SCHOOLS.map((sc, si) => ({ school: sc, n: (tts[si] ?? []).filter((c) => c.day === d).length, sh: dsh.filter((x) => sameSchool(x.school, sc)).length + msh.filter((y) => sameSchool(y.school, sc)).length })).filter((x) => x.n || x.sh);
      return { date: d, label: lab(d), schools, closed: true, reason: CLOSED[d], efcLeft: left, avail: [] }; }
    for (let si = 0; si < SCHOOLS.length; si++) {
      const sc = SCHOOLS[si], tt = tts[si], cl = (tt ?? []).filter((c) => c.day === d), wd = new Date(d + "T00:00:00Z").getUTCDay(), f = factor(sc, d);
      const cls = cl.map((c) => { const base = nms[si][wd + "|" + norm(c.name) + "|" + c.start]; return { ...c, normal: base ?? null, exp: base == null ? null : Math.round(base * f) }; });
      const sh = dsh.filter((x) => sameSchool(x.school, sc)).sort((a, b) => a.start - b.start), ms = msh.filter((y) => sameSchool(y.school, sc) && !used.has(y.id));
      const pp = pl[d]?.[Object.keys(pl[d] ?? {}).find((k) => sameSchool(k, sc)) ?? ""] ?? null;
      if (!cls.length && !sh.length && !ms.length && !pp) continue;
      if (pl[d] && !pp && !sh.length && !ms.length) { schools.push({ school: sc, closedHere: true, classes: [], shifts: [], msOnly: [], plan: null, factor: f, expected: 0, checks: { senior: null, ld: null, admin: null, support: 0, staff: 0 },
        flags: cls.length ? [{ lvl: "info", t: "Closed this day in the Christmas plan, but EFC still shows " + cls.length + " classes. Cancel them in EFC so nobody books." }] : [] }); continue; }
      const on = (a: number, b: number, pred: (x: Shift) => boolean) => sh.filter((x) => x.emp && pred(x) && x.start < b && x.end > a);
      const flags: Flag[] = [], fixAdd = (area: string, a: string, b: string) => ({ op: "add", date: d, school: sc, area, start: a, end: b });
      const teach = (x: Shift) => x.role !== "Admin";
      if (cls.length && !sh.length) flags.push({ k: "nobody", lvl: "bad", t: "Classes on but nobody is rostered in Deputy", fix: fixAdd("Senior instructor", cls[0].start, cls[cls.length - 1].end) });
      let senior = cls.length ? true : null, ld: boolean | null = null, admin: boolean | null = null; const busy: string[] = [];
      const noSen: typeof cls = [], noLd: typeof cls = [], noOne: typeof cls = [];
      for (const c of cls) {
        const a = unix(d, c.start), b = unix(d, c.end), staff = on(a, b, teach);
        if (isBJJ(c.prog)) continue;
        if (isKids(c.prog) && !on(a, b, (x) => isSenior(x.role)).length) { senior = false; noSen.push(c); }
        if (isLD(c.prog)) { const ok = on(a, b, (x) => x.role === "Little Dragons").length > 0; ld = (ld ?? true) && ok; if (!ok) noLd.push(c); }
        if (!staff.length) noOne.push(c);
        if (c.exp != null && staff.length && c.exp / staff.length > 15) busy.push(ampm(c.start) + " " + c.name + " (about " + c.exp + " students, " + staff.length + " on)");
      }
      const list = (L: typeof cls) => L.map((c) => ampm(c.start) + " " + c.name).join(", "), span = (L: typeof cls): [string, string] => [L[0].start, L.reduce((m, c) => c.end > m ? c.end : m, L[0].end)];
      if (sh.length && noOne.length) flags.push({ k: "floor", lvl: "bad", t: "Nobody on the floor for " + list(noOne), fix: fixAdd("Instructor", ...span(noOne)) });
      if (sh.length && noSen.length) flags.push({ k: "senior", lvl: "bad", t: "No senior instructor on for " + list(noSen), fix: fixAdd("Senior instructor", ...span(noSen)) });
      if (sh.length && noLd.length) flags.push({ k: "ld", lvl: "warn", t: "No Little Dragons teacher rostered for " + list(noLd) + " (Matside's Little Dragons area)", fix: fixAdd("Little Dragons", ...span(noLd)) });
      const core = cls.filter((c) => !isBJJ(c.prog));
      if (core.length) { const cls = core, a = unix(d, cls[0].start) - 15 * 60, b = unix(d, cls[cls.length - 1].end); admin = on(a, b, (x) => x.role === "Admin").length > 0;
        if (!admin && sh.length) flags.push({ k: "admin", lvl: "warn", t: "No admin shift rostered (front desk)", fix: fixAdd("Admin", cls[0].start, cls[cls.length - 1].end) });
        const firstOn = sh.filter((x) => x.emp).map((x) => x.start).sort((p, q) => p - q)[0], lastOff = sh.filter((x) => x.emp).map((x) => x.end).sort((p, q) => q - p)[0];
        if (firstOn && firstOn > unix(d, cls[0].start)) flags.push({ k: "first", lvl: "bad", t: "First class " + ampm(cls[0].start) + " but the first shift starts " + hmU(firstOn), fix: fixAdd("Instructor", cls[0].start, hm24U(firstOn)) });
        if (lastOff && lastOff < unix(d, cls[cls.length - 1].end)) flags.push({ k: "last", lvl: "bad", t: "Last class ends " + ampm(cls[cls.length - 1].end) + " but the last shift finishes " + hmU(lastOff), fix: fixAdd("Instructor", hm24U(lastOff), cls[cls.length - 1].end) });
      }
      if (busy.length) flags.push({ k: "busy", lvl: "warn", t: "Busy classes: " + busy.join("; ") });
      if (!cls.length && sh.length && tt) flags.push({ k: "noclass", lvl: "warn", t: "Shifts rostered but no classes on the EFC timetable" });
      if (!tt) flags.push({ lvl: "info", t: "Couldn't read the EFC timetable for " + sc + " just now" });
      for (const x of sh) {
        if (!x.emp) flags.push({ k: `open:${x.id}`, lvl: "bad", t: "Open shift " + hmU(x.start) + "–" + hmU(x.end) + " (" + x.area + ") has nobody on it", fix: { op: "replace", rid: x.id } });
        if (x.leave) flags.push({ k: `leave:${x.id}`, lvl: "bad", t: x.name + " is rostered but on approved leave", fix: { op: "replace", rid: x.id } });
        if (!x.pub && x.emp) flags.push({ k: `pub:${x.id}`, lvl: "warn", t: x.name + "'s shift " + hmU(x.start) + "–" + hmU(x.end) + " isn't published in Deputy", fix: { op: "publish", rid: x.id } });
        if (!x.twin && x.emp) flags.push({ k: `ms:${x.id}`, lvl: "warn", t: x.name + " " + hmU(x.start) + "–" + hmU(x.end) + " is in Deputy but not in Matside", fix: { op: "tomatside", rid: x.id } });
      }
      for (const y of ms) flags.push({ k: `dep:${y.id}`, lvl: "warn", t: y.name + " " + hmU(y.start) + "–" + hmU(y.end) + " is in Matside but not in Deputy", fix: { op: "todeputy", msid: y.id, date: d } });
      if (pp) { const live = new Set(sh.map((x) => first(x.name))), pln = new Set(pp.map((p) => first(p.name)));
        const gone = [...pln].filter((x) => x && !live.has(x)), added = [...live].filter((x) => x && x !== "open" && !pln.has(x));
        if (gone.length || added.length) flags.push({ lvl: "info", t: "Different from the November plan:" + (gone.length ? " not rostered now: " + gone.map(cap).join(", ") + "." : "") + (added.length ? " added since: " + added.map(cap).join(", ") + "." : "") }); }
      for (const f of flags) { if (!f.k) continue; const one = OK[d + "|" + sc + "|" + f.k], all = OK["*|" + sc + "|" + f.k.split(":")[0]];
        if (one || all) f.ok = { by: one || all, all: !one }; }
      const okd = (k: string) => flags.some((f) => f.k === k && f.ok);
      if (admin === false && okd("admin")) admin = "na" as unknown as boolean; if (senior === false && okd("senior")) senior = "na" as unknown as boolean; if (ld === false && okd("ld")) ld = "na" as unknown as boolean;
      const expTot = cls.reduce((a, c) => a + (c.exp ?? 0), 0);
      schools.push({ school: sc, classes: cls.map((c) => ({ name: c.name, prog: c.prog, start: c.start, end: c.end, normal: c.normal, exp: c.exp })), factor: f,
        shifts: sh.map((x) => ({ offers: offers.get(x.id) ?? [], id: x.id, emp: x.emp, name: x.name, area: x.area, role: x.role, set: !!x.set, s: x.s, e: x.e, pub: x.pub, matside: !!x.twin, leave: !!x.leave })),
        msOnly: ms.map((y) => ({ id: y.id, name: y.name, area: y.area, role: y.role, s: y.s, e: y.e })), plan: pp,
        checks: { senior, ld, admin, support: sh.filter((x) => x.emp && (x.role === "Support" || x.role === "Instructor")).length, staff: new Set(sh.filter((x) => x.emp).map((x) => x.emp)).size }, expected: expTot, flags });
    }
    // who's available this day: not working, not on leave, not marked unavailable in Deputy (times shown if part of the day)
    const working = new Map<number, string[]>(); for (const x of dsh) if (x.emp) working.set(x.emp, (working.get(x.emp) ?? []).concat([x.school + " " + hmU(x.start) + "–" + hmU(x.end)]));
    // Deputy availability: Type 0 = one-off unavailable, 1 = recurring unavailable (2 = its weekly copies); 6 = recurring available (7 = its weekly copies)
    const d0 = unix(d, "00:00"), d1 = d0 + 86400, ua = new Map<number, string>(), da = new Map<number, string>();
    for (const a of UA ?? []) { const st = n(a.StartTime), en = n(a.EndTime), ty = n(a.Type); if (!(st < d1 && en > d0)) continue;
      const M = ty === 0 || ty === 1 || ty === 2 ? ua : ty === 6 || ty === 7 ? da : null; if (!M) continue;
      const all = st <= d0 + 60 && en >= d1 - 60, e = n(a.Employee); if (M.get(e) === "all day") continue; M.set(e, all ? "all day" : (M.has(e) ? M.get(e) + ", " : "") + hmU(Math.max(st, d0)) + "–" + hmU(Math.min(en, d1))); }
    const avail = m.people.map((p) => { const o = AV[d + "|" + p.id] ?? AV["*|" + p.id], ty = (types.get(p.id) ?? []).map((t) => ({ ld: "Little Dragons", outside: "Outside", admin: "Admin" } as Record<string, string>)[t] ?? t);
      const dA = da.get(p.id), un = ua.get(p.id);
      const st = onLeave[d]?.has(p.id) ? "leave" : working.has(p.id) ? "working" : o?.v === "no" ? "no" : un === "all day" ? "unavailable" : o?.v === "yes" || dA ? "ifneeded" : askLeave[d]?.has(p.id) ? "asked" : "free";
      const by = o?.v === "yes" ? o.by + (AV[d + "|" + p.id] ? "" : ", whole period") : "";
      const note = st === "leave" ? "On approved leave" : st === "working" ? working.get(p.id)!.join(", ") : st === "no" ? "Not available (" + o!.by + (AV[d + "|" + p.id] ? "" : ", whole period") + ")"
        : st === "unavailable" ? "Unavailable all day (Deputy)"
        : (st === "ifneeded" ? "Available if needed (" + [by, dA ? "Deputy" + (dA === "all day" ? "" : ": " + dA) : ""].filter(Boolean).join("; ") + ")" : st === "asked" ? "Has asked for leave (not approved yet)" : "") + (un && (st === "free" || st === "ifneeded") ? " Unavailable " + un + " (Deputy)" : "");
      return { id: p.id, name: p.name, st, note: note.trim(), types: ty, set: o ? (AV[d + "|" + p.id] ? "day" : "all") : "", deputy: dA ? "available" : un ? "unavailable" : "" }; });
    return { date: d, label: lab(d), schools, closed: !schools.length, avail };
  });
  return { ok: true, from: FROM, to: TO, open: XR_OPEN, days: out, roles: ROLES, offerOn: !!rc.on, offerMsg: s(rc.msg).trim() || "Hi, can you cover a {area} shift at {school} on {when}? First in, first served: tap Accept in the Deputy app to take it.", availRead: UA !== null, uaStats: (() => { const ids = new Set(m.people.map((p) => p.id)), o: Record<string, Record<string, unknown>> = {};
    for (const t of [...new Set((UA ?? []).map((x) => String(x.Type)))]) { const L = (UA ?? []).filter((x) => String(x.Type) === t), E = new Set(L.map((x) => n(x.Employee))), d0 = unix(FROM, "00:00"), d1 = unix(TO, "23:59");
      const inR = L.filter((x) => n(x.StartTime) < d1 && n(x.EndTime) > d0), wd: Record<string, number> = {}; inR.forEach((x) => { const k = new Date(n(x.StartTime) * 1000 + 11 * 3600e3).getUTCDay(); wd[k] = (wd[k] || 0) + 1; });
      const hm: Record<string, number> = {}; inR.forEach((x) => { const k = hmU(n(x.StartTime)) + "/" + Math.round((n(x.EndTime) - n(x.StartTime)) / 3600) + "h"; hm[k] = (hm[k] || 0) + 1; });
      const kw: Record<string, number> = {}; L.forEach((x) => { const c = JSON.stringify(x).toLowerCase(); for (const w of ["unavail", "avail", "prefer", "not available", "can work", "comment"]) if (c.includes(w)) kw[w] = (kw[w] || 0) + 1; });
      const fk: Record<string, string> = {}; for (const k of Object.keys(L[0] ?? {})) { const v = (L[0] as Record<string, unknown>)[k]; if (typeof v === "number" || typeof v === "boolean") fk[k] = [...new Set(L.map((x) => String((x as Record<string, unknown>)[k])))].slice(0, 4).join("|"); }
      const xs: Record<string, number> = {}; inR.forEach((x) => { const dd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date((n(x.StartTime) + 3600) * 1000)), dy = out.find((q) => q.date === dd), a = dy?.avail.find((q) => q.id === n(x.Employee)); const k = (a?.st ?? (dy ? "notlisted" : "noday")) + (dy?.closed ? "-closed" : ""); xs[k] = (xs[k] || 0) + 1; });
      const cw: Record<string, number> = {}; L.forEach((x) => { const c = String((x as Record<string, unknown>).Comment ?? "").toLowerCase(); if (!c) return; cw.any = (cw.any || 0) + 1; for (const w of ["unavail", "not avail", "available", "can work", "can't", "cannot", "uni", "school", "study", "work", "off", "busy"]) if (c.includes(w)) cw[w] = (cw[w] || 0) + 1; });
      o[t] = { recs: L.length, cw: JSON.stringify(cw), xs: JSON.stringify(xs), hm: JSON.stringify(hm).slice(0, 400), kw: JSON.stringify(kw), fk: JSON.stringify(fk).slice(0, 600), emps: E.size, known: [...E].filter((e) => ids.has(e)).length, inRange: inR.length, allDay: inR.filter((x) => n(x.EndTime) - n(x.StartTime) >= 86340).length, wd: JSON.stringify(wd) }; }
    return o; })(), uaSample: Object.fromEntries([...new Set((UA ?? []).map((x) => String(x.Type)))].map((t) => [t, (UA ?? []).filter((x) => String(x.Type) === t).slice(0, 3).map((x) => ({ keys: Object.keys(x).join(","), st: new Date(n(x.StartTime) * 1000).toISOString().slice(0, 16), hrs: Math.round((n(x.EndTime) - n(x.StartTime)) / 360) / 10, sched: x.Schedule ? JSON.stringify(x.Schedule).slice(0, 160) : "", rec: s(x.Recurring ?? x.IsRecurring ?? ""), creator: n(x.Creator) === n(x.Employee) ? "self" : "other" }))])), uaTypes: (UA ?? []).reduce((o: Record<string, number>, x) => { const k = String(x.Type ?? "?"); o[k] = (o[k] || 0) + 1; return o; }, {}),
    people: m.people.map((p) => ({ id: p.id, name: p.name })), units: m.units.map((u) => ({ id: u.id, school: u.school, name: u.name, role: roleOf(u.name) })),
    leave: Object.fromEntries(Object.entries(onLeave).map(([d, v]) => [d, [...v]])), at: new Date().toISOString() };
}
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

type Queue = (tab: string, keyCol: string, id: string, fields: Record<string, unknown>) => Promise<void>;
const queue: (by: string) => Queue = (by) => async (tab, kc, id, f) => {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${by})`; };
/** The Matside person and area for a Deputy person and area (by name, then first name; by school and role). */
async function msFor(depName: string, school: string, area: string) {
  const mm = await msMeta();
  const p = mm.people.find((x) => norm(x.name) === norm(depName)) ?? mm.people.find((x) => first(x.name) === first(depName));
  const us = mm.units.filter((u) => sameSchool(u.school, school)), r = roleOf(area);
  const u = us.find((x) => roleOf(x.name) === r && x.name !== "General") ?? us.find((x) => x.name === "General") ?? us[0];
  return { emp: p?.id ?? 0, unit: u?.id ?? 0, pname: p?.name ?? "" };
}
/** Deputy roster shift (raw). */
async function depShift(rid: number) { const r = await dep("resource/Roster/" + rid) as Row; if (!r || !r.Id) throw new Error("Shift " + rid + " not found in Deputy"); return r; }

/** Replace, add, publish, copy across. Deputy first (published), then Matside. */
export async function xrAct(by: string, b: Row) {
  const op = s(b.op), m = await meta(), U = new Map(m.units.map((u) => [u.id, u])), reason = (s(b.reason).trim() || "Christmas roster (AMA OS)").slice(0, 300);
  const q = queue(by), note = (t: string) => t + " (by " + by + ", Christmas roster)";
  if (op === "myavail") { // a staff member says they're available if needed, or can't work, on a day (or the whole period)
    const me = m.people.find((p) => norm(p.name) === norm(by)) ?? m.people.find((p) => first(p.name) === first(by)); if (!me) return { ok: false, error: "We couldn't find you in Deputy. Ask Mark." };
    b = { ...b, emp: me.id }; }
  if (op === "avail" || op === "myavail") { // mark someone available if needed / not available, for a day or the whole period ("" clears)
    const emp = n(b.emp), v = s(b.v), d = s(b.date); if (!m.names[String(emp)]) return { ok: false, error: "That person isn't in Deputy." };
    if (!["yes", "no", ""].includes(v)) return { ok: false, error: "Pick available or not." };
    const cur = await availMap(), key = (b.all ? "*" : d) + "|" + emp;
    if (!v) { delete cur[d + "|" + emp]; if (b.all) delete cur["*|" + emp]; } else cur[key] = { v, by: by.split(" ")[0] + " " + new Date().toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short" }) };
    await sql`insert into ama_os.cache (key, data, at) values ('xr_avail', ${sql.json(cur as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { ok: true, msg: (m.names[String(emp)] ?? "They") + (v === "yes" ? " marked available if needed" : v === "no" ? " marked not available" : " back to normal") + (b.all ? " for the whole Christmas period." : " for this day.") };
  }
  if (op === "move") { // 18 Dec 2026 (Mark: "drag and drop staff to move them to another location"): same person, same times, another school
    const rid = n(b.rid), before = await depShift(rid), unit = n(b.unit), u = U.get(unit), d = ymd(new Date(n(before.StartTime) * 1000));
    if (!u) return { ok: false, error: "Pick the school and area." }; const from = U.get(n(before.OperationalUnit));
    if (from && from.id === unit) return { ok: false, error: "That's where the shift already is." };
    const x = await shiftSave({ name: by }, { id: rid, start: d + "T" + hm24U(n(before.StartTime)), end: d + "T" + hm24U(n(before.EndTime)), unit, emp: n(before.Employee), reason: note(reason || "Moved to " + u.school) }, q);
    if (!x.ok) return x;
    return { ok: true, msg: (m.names[s(before.Employee)] || "The shift") + " moved to " + u.school + " (" + u.name + "), published in Deputy. Matside can't move shifts from AMA OS yet, so move it there by hand." };
  }
  if (op === "remove") { // 18 Dec 2026 (Mark: "how do i remove a shift?"): removed in Deputy (the person gets Deputy's notice); Matside has no remove yet
    const rid = n(b.rid), r = await depShift(rid), who = m.names[s(r.Employee)] || "Open shift";
    if (!s(b.reason).trim()) return { ok: false, error: "Add a reason for removing the shift." };
    const x = await shiftDelete({ name: by }, { id: rid, reason: note(s(b.reason).trim()) }, q);
    return x.ok ? { ok: true, msg: who + "'s shift is removed in Deputy. If it's in Matside too, remove it there by hand (it will show here as “in Matside but not in Deputy” until then)." } : x;
  }
  if (op === "offercancel") { const R = await import("./replace.ts"); return await R.replCancel({ name: by }, { id: n(b.id) }); }
  if (op === "offer" || op === "offernew") { // 18 Dec 2026 (Mark): offer a shift in Deputy to the people picked (Replacements' offer: first to accept gets it)
    const R = await import("./replace.ts"); let rid = n(b.rid);
    if (op === "offernew") { const unit = n(b.unit), d = s(b.date), st = unix(d, s(b.start)), en = unix(d, s(b.end)), u = U.get(unit);
      if (!u) return { ok: false, error: "Pick the school and area." }; if (!(d >= FROM && d <= TO)) return { ok: false, error: "That day is outside the Christmas roster." };
      if (!(en > st)) return { ok: false, error: "The finish time must be after the start time." };
      rid = await addShift(by, 0, unit, st, en, note(reason || "Open shift offered"), q); if (!rid) return { ok: false, error: "Deputy didn't make the open shift." };
      if (ROLES.includes(s(b.role))) { const cur = await roleMap(); cur[String(rid)] = s(b.role); await sql`insert into ama_os.cache (key, data, at) values ('xr_roles', ${sql.json(cur as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; } }
    const r = await R.replOffer({ name: by }, { roster: rid, ids: b.ids, skipped: [], type: "christmas", reason });
    return r.ok ? { ...r, msg: (op === "offernew" ? "Open shift made in Deputy. " : "") + (r as { msg?: string }).msg + " Once someone takes it, use “Add to Matside” here." } : r;
  }
  if (op === "times") { // 18 Dec 2026 (Mark: "how do i adjust shift times here?"): new start and finish, published in Deputy; Matside follows
    const rid = n(b.rid), before = await depShift(rid), d = ymd(new Date(n(before.StartTime) * 1000)), a = s(b.start), z = s(b.end);
    if (!/^\d{2}:\d{2}$/.test(a) || !/^\d{2}:\d{2}$/.test(z)) return { ok: false, error: "Set the start and finish times." };
    const st = unix(d, a), en = unix(d, z); if (!(en > st)) return { ok: false, error: "The finish time must be after the start time." };
    const r = await shiftSave({ name: by }, { id: rid, start: d + "T" + a, end: d + "T" + z, unit: n(before.OperationalUnit), emp: n(before.Employee), reason: note(reason) }, queue(by));
    if (!r.ok) return r;
    let msg = ""; try {
      const j = await msJ(sql`select ama_ms.ms_today(${d}::date) as j`) as Row, mm = await msMeta(), MU = new Map(mm.units.map((u) => [u.id, u])), unit = U.get(n(before.OperationalUnit)), was = m.names[s(before.Employee)] ?? "";
      const y = ((j?.ro ?? []) as Row[]).find((x) => sameSchool(MU.get(n(x.OperationalUnit))?.school ?? "", unit?.school ?? "") && Math.abs(n(x.StartTime) - n(before.StartTime)) <= 900 && Math.abs(n(x.EndTime) - n(before.EndTime)) <= 900 && first(mm.people.find((p) => p.id === n(x.Employee))?.name ?? "") === first(was));
      if (!y) msg = " It isn't in Matside, so nothing to change there.";
      else if (Math.abs(n(y.StartTime) - st) < 60 && en > n(y.EndTime)) { const x = await msJ(sql`select ama_ms.ms_extend(${n(y.Id)}, ${Math.round((en - n(y.EndTime)) / 60)}) as j`) as Row; msg = x?.ok ? " Matside updated too." : " Matside didn't update: change it there by hand."; }
      else if (Math.abs(n(y.StartTime) - st) < 60 && Math.abs(n(y.EndTime) - en) < 60) msg = " Matside already matches.";
      else msg = " Matside can only be lengthened from AMA OS, so change this one in Matside by hand.";
    } catch (e) { msg = " Matside didn't update (" + String((e as Error).message ?? e).slice(0, 60) + ")."; }
    return { ok: true, msg: "Shift now " + ampm(a) + "–" + ampm(z) + ", published in Deputy." + msg };
  }
  if (op === "okflag") { // OK a warning without fixing it (this day, or every day at this school)
    const k = s(b.k).slice(0, 60), sc = s(b.school), d = s(b.date); if (!k || !SCHOOLS.includes(sc)) return { ok: false, error: "Missing details." };
    const key = (b.all ? "*" : d) + "|" + sc + "|" + (b.all ? k.split(":")[0] : k), cur = await okMap();
    if (b.undo) { delete cur[d + "|" + sc + "|" + k]; delete cur["*|" + sc + "|" + k.split(":")[0]]; } else cur[key] = by.split(" ")[0] + " " + new Date().toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short" });
    await sql`insert into ama_os.cache (key, data, at) values ('xr_ok', ${sql.json(cur as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    await sql`insert into ama_os.audit (actor, role, action, detail) values (${by}, 'staff', 'christmas roster ok', ${sql.json({ key, undo: !!b.undo } as never)})`.catch(() => {});
    return { ok: true, msg: b.undo ? "Warning back on." : "OK'd" + (b.all ? " for every day at " + sc + "." : " for this day.") };
  }
  if (op === "role") { // set the role on one shift, or on all of this person's Christmas shifts
    const role = s(b.role), rid = n(b.rid); if (!ROLES.includes(role) && role !== "") return { ok: false, error: "Pick a role." };
    const ids = [rid];
    if (b.all) { const r = await depShift(rid), all = await depAll("Roster", { s1: { field: "Date", type: "ge", data: FROM }, s2: { field: "Date", type: "le", data: TO } });
      for (const x of all) if (n(x.Employee) === n(r.Employee) && n(x.Id) !== rid) ids.push(n(x.Id)); }
    const cur = await roleMap(); for (const id of ids) { if (role) cur[String(id)] = role; else delete cur[String(id)]; }
    await sql`insert into ama_os.cache (key, data, at) values ('xr_roles', ${sql.json(cur as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    // 20 Dec 2026 (Tate: "if i change their role it updates deputy"): move each shift to that school's Deputy area for the role (same person and times)
    let moved = 0; const none = new Set<string>(), bad: string[] = [];
    if (role) for (const id of ids) { try {
      const r = await depShift(id), cu = U.get(n(r.OperationalUnit)); if (!cu) continue; if (roleOf(cu.name) === role && !(role === "Instructor" && !/instructor/i.test(cu.name))) continue;
      const at = m.units.filter((u) => sameSchool(u.school, cu.school) && roleOf(u.name) === role), tu = role === "Instructor" ? (at.find((u) => /instructor/i.test(u.name)) ?? null) : (at[0] ?? null);
      if (!tu) { none.add(cu.school); continue; } if (tu.id === cu.id) continue;
      const d = ymd(new Date(n(r.StartTime) * 1000)), x = await shiftSave({ name: by }, { id, start: d + "T" + hm24U(n(r.StartTime)), end: d + "T" + hm24U(n(r.EndTime)), unit: tu.id, emp: n(r.Employee), reason: note("Role changed to " + role) }, q);
      if (x.ok) moved++; else bad.push(String(x.error ?? "Deputy didn't take it"));
    } catch (e) { bad.push(String((e as Error).message ?? e).slice(0, 80)); } }
    await sql`insert into ama_os.audit (actor, role, action, detail) values (${by}, 'staff', 'christmas roster role', ${sql.json({ ids, role, moved } as never)})`.catch(() => {});
    const dm = !role ? "" : (moved ? " Deputy updated: " + (moved > 1 ? moved + " shifts" : "the shift") + " moved to the " + role + " area." : "")
      + (none.size ? " Deputy has no " + role + " area at " + [...none].join(", ") + ", so Deputy wasn't changed there." : "") + (bad.length ? " Deputy didn't update " + bad.length + ": " + bad[0] + "." : "")
      + (!moved && !none.size && !bad.length ? " Deputy already had it in that area." : "");
    return { ok: true, msg: (role ? role : "Role from Deputy") + (ids.length > 1 ? " set on all " + ids.length + " of their Christmas shifts." : " set on this shift.") + dm };
  }
  if (op === "replace") {
    const rid = n(b.rid), emp = n(b.emp); if (!rid || !emp) return { ok: false, error: "Pick who takes the shift." };
    const before = await depShift(rid), unit = U.get(n(before.OperationalUnit));
    const r = await replaceShift(by, rid, emp, reason, q);
    if (!r.ok) return { ok: false, error: "Deputy didn't confirm the change. Check the shift in Deputy." };
    // Matside: the same shift (same school, start and finish), moved to the same person
    let msg = ""; try {
      const d = ymd(new Date(n(before.StartTime) * 1000)), j = await msJ(sql`select ama_ms.ms_today(${d}::date) as j`) as Row, mm = await msMeta(), MU = new Map(mm.units.map((u) => [u.id, u]));
      const was = m.names[s(before.Employee)] ?? "", tgt = await msFor(m.names[String(emp)] ?? "", unit?.school ?? "", unit?.name ?? "");
      const ms = ((j?.ro ?? []) as Row[]).find((y) => sameSchool(MU.get(n(y.OperationalUnit))?.school ?? "", unit?.school ?? "") && Math.abs(n(y.StartTime) - n(before.StartTime)) <= 900 && Math.abs(n(y.EndTime) - n(before.EndTime)) <= 900
        && (!was || first(mm.people.find((p) => p.id === n(y.Employee))?.name ?? "") === first(was)));
      if (!tgt.emp) msg = " Matside: " + (m.names[String(emp)] ?? "they") + " isn't set up in Matside, so change it there by hand.";
      else if (ms) { const x = await msJ(sql`select ama_ms.ms_reassign(${n(ms.Id)}, ${tgt.emp}) as j`) as Row; msg = x?.ok ? " Matside updated too." : " Matside didn't update: change it there by hand."; }
      else { const id = n(await msJ(sql`select ama_ms.ms_add_shift(${tgt.emp}, ${tgt.unit}, ${n(before.StartTime)}, ${n(before.EndTime)}, ${note(reason)}) as j`)); msg = id ? " Added in Matside (it wasn't there)." : " Matside didn't take it: add it there by hand."; }
    } catch (e) { msg = " Matside didn't update (" + String((e as Error).message ?? e).slice(0, 80) + "): change it there by hand."; }
    return { ok: true, msg: (m.names[String(emp)] ?? "They") + " now has the shift, published in Deputy (they get Deputy's notice)." + msg };
  }
  if (op === "add") {
    const emp = n(b.emp), unit = n(b.unit), d = s(b.date), st = unix(d, s(b.start)), en = unix(d, s(b.end)), u = U.get(unit);
    if (!emp || !u) return { ok: false, error: "Pick the person, school and area." };
    if (!(d >= FROM && d <= TO)) return { ok: false, error: "That day is outside the Christmas roster." };
    if (!(en > st)) return { ok: false, error: "The finish time must be after the start time." };
    if (en - st > 12 * 3600) return { ok: false, error: "That shift is over 12 hours. Check the times." };
    const id = await addShift(by, emp, unit, st, en, note(reason), q);
    if (!id) return { ok: false, error: "Deputy didn't make the shift. Try again, or add it in Deputy." };
    if (ROLES.includes(s(b.role))) { const cur = await roleMap(); cur[String(id)] = s(b.role); await sql`insert into ama_os.cache (key, data, at) values ('xr_roles', ${sql.json(cur as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
    let msg = ""; try { const t = await msFor(m.names[String(emp)] ?? "", u.school, u.name);
      if (!t.emp || !t.unit) msg = " Matside: couldn't match " + (t.emp ? "the area" : "the person") + ", so add it there by hand.";
      else { const x = n(await msJ(sql`select ama_ms.ms_add_shift(${t.emp}, ${t.unit}, ${st}, ${en}, ${note(reason)}) as j`)); msg = x ? " Added in Matside too." : " Matside didn't take it: add it there by hand."; } }
    catch (e) { msg = " Matside didn't take it (" + String((e as Error).message ?? e).slice(0, 80) + "): add it there by hand."; }
    return { ok: true, msg: "Shift added for " + (m.names[String(emp)] ?? "them") + ", published in Deputy." + msg };
  }
  if (op === "publish") {
    const rid = n(b.rid), r = await depShift(rid);
    await dep("supervise/roster", { method: "POST", body: JSON.stringify({ intRosterId: rid, intStartTimestamp: n(r.StartTime), intEndTimestamp: n(r.EndTime), intRosterEmployee: n(r.Employee), intOpunitId: n(r.OperationalUnit),
      intMealbreakMinute: Math.max(0, Math.round(((n(r.EndTime) - n(r.StartTime)) / 3600 - n(r.TotalTime)) * 60)), strComment: s(r.Comment), blnPublish: 1, blnForceOverwrite: 1 }) });
    return { ok: true, msg: "Published in Deputy." };
  }
  if (op === "tomatside") {
    const r = await depShift(n(b.rid)), u = U.get(n(r.OperationalUnit)), t = await msFor(m.names[s(r.Employee)] ?? "", u?.school ?? "", u?.name ?? "");
    if (!t.emp || !t.unit) return { ok: false, error: "Couldn't match " + (t.emp ? "the area" : (m.names[s(r.Employee)] ?? "the person")) + " in Matside. Add it there by hand." };
    const id = n(await msJ(sql`select ama_ms.ms_add_shift(${t.emp}, ${t.unit}, ${n(r.StartTime)}, ${n(r.EndTime)}, ${note("Copied from Deputy")}) as j`));
    return id ? { ok: true, msg: "Added to Matside." } : { ok: false, error: "Matside didn't take it." };
  }
  if (op === "todeputy") {
    const d = s(b.date), j = await msJ(sql`select ama_ms.ms_today(${d}::date) as j`) as Row, mm = await msMeta(), y = ((j?.ro ?? []) as Row[]).find((x) => n(x.Id) === n(b.msid));
    if (!y) return { ok: false, error: "That Matside shift isn't there any more." };
    const mu = mm.units.find((u) => u.id === n(y.OperationalUnit)), pname = mm.people.find((p) => p.id === n(y.Employee))?.name ?? "";
    const emp = m.people.find((p) => norm(p.name) === norm(pname)) ?? m.people.find((p) => first(p.name) === first(pname));
    const unit = m.units.filter((u) => sameSchool(u.school, mu?.school ?? "")).find((u) => roleOf(u.name) === roleOf(mu?.name ?? "")) ?? m.units.find((u) => sameSchool(u.school, mu?.school ?? ""));
    if (!emp || !unit) return { ok: false, error: "Couldn't match " + (emp ? "the area" : pname || "the person") + " in Deputy. Add it there by hand." };
    const id = await addShift(by, emp.id, unit.id, n(y.StartTime), n(y.EndTime), note("Copied from Matside"), q);
    return id ? { ok: true, msg: "Added to Deputy and published." } : { ok: false, error: "Deputy didn't make the shift." };
  }
  return { ok: false, error: "Unknown action." };
}

// The November plan as written in the hub (XMAS_DAYS, 17 Nov 2026), copied 18 Dec 2026. A newer copy in ama_os.cache 'xmas_plan' wins.
const XMAS_PLAN: unknown = [{"d":"Mon 21 Dec","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–6:45pm","Senior instructor"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Phu","3:45–7:30pm","Senior instructor · closes; takes Kickboxing (Sylvania is closed)"],["Shelby","3:45–6:00pm","Support"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor · covers Gericho"],["Richard","4:30–8:30pm","Instructor · extra support"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Tue 22 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 23 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 24 Dec","closed":"Christmas Eve"},{"d":"Fri 25 Dec","closed":"Christmas Day"},{"d":"Sat 26 Dec","closed":"Boxing Day"},{"d":"Sun 27 Dec","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Bianca","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Shelby","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 28 Dec","closed":"Boxing Day holiday"},{"d":"Tue 29 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Lara","3:30–7:30pm","Floor (open to close) · admin trained, covers Bianca's shift"],["Kai","3:30–6:00pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 30 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]]]},{"d":"Thu 31 Dec","closed":"New Year's Eve"},{"d":"Fri 1 Jan","closed":"New Year's Day"},{"d":"Sat 2 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Tate","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 3 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Justyn","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 4 Jan","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–7:30pm","Senior instructor · closes; takes Kickboxing (Phu is at Sylvania)"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Shelby","3:45–6:00pm","Support"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Maxie","3:45–6:45pm","Instructor"],["Richard","3:45–7:30pm","Instructor"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Gericho","4:30–8:30pm","Senior instructor · back from leave"],["Lincoln","4:30–8:30pm","Senior instructor · so Auburn has its proper team"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Tue 5 Jan","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Lincoln","3:45–7:45pm","Senior instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 6 Jan","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Shelby","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Tate","3:45–6:45pm","Instructor · admin trained"],["Richard","3:45–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 7 Jan","s":[["Marrickville",[["Madeleine","9:00am–2:45pm","Floor (open to close) · her usual Thursday morning"],["Phu","9:30–10:30am","Instructor · morning class"],["Georgia","3:30–8:30pm","Senior instructor"],["Scarlett","3:30–8:30pm","Floor (open to close) · admin trained"],["Harrison","3:45–7:30pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:30–8:30pm","Manager"],["Lincoln","3:30–8:30pm","Senior instructor"],["Claire","3:45–6:00pm","Instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Louise","3:45–6:15pm","Instructor"]]]]},{"d":"Fri 8 Jan","s":[["Marrickville",[["Phu","7:20am–12:00pm","Senior instructor · both adult classes and BBC (class times as usual)"],["Bianca","9:15am–3:30pm","Little Dragons · runs Little Dragons; her usual Friday day shift"],["Georgia","3:30–8:30pm","Senior instructor"],["Tate","3:30–8:30pm","Floor (open to close) · admin trained"],["Jin","3:45–6:45pm","Support · back from leave"],["Ting","3:45–5:15pm","Little Dragons"]]],["Concord",[["Phu","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Beatrix","3:45–6:15pm","Instructor"]]],["Sydenham",[["Catherine (to confirm)","4:00–5:00pm","Instructor · her usual class"]]],["Auburn",[["Bianca","3:30–8:00pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor"],["Gericho","4:30–8:30pm","Senior instructor"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Sat 9 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Jin","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 10 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"],["Jin","7:45am–12:45pm","Instructor · extra on the floor"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Jin","1:15–4:15pm","Instructor · also on in the morning"]]]]}];

/** 1 Jan 2027 (Tate: "have it update from Deputy, if someone gets a replacement or whatever"): Deputy is the roster; Matside follows it.
 *  Every 10 minutes, for shifts still to come in the Christmas period: a Deputy shift whose Matside twin (same school, start and finish
 *  within 15 minutes) has someone else is given to the Deputy person in Matside (a replacement); a Deputy shift with nothing in Matside
 *  is added there. Matside shifts with no Deputy shift are left (Matside has no remove) and stay flagged on the roster. Logged in the audit. */
export const XR_SYNC_ON = false; // 1 Jan 2027: off. Matside's own Deputy import (rs-deputy-quick, every 5 minutes) already keeps Matside in step; one owner
export async function xrSync() {
  if (!XR_SYNC_ON) return { ok: true, skipped: "off: Matside's own Deputy import does this" };
  const now = Math.floor(Date.now() / 1000), today = ymd(new Date());
  if (today > TO) return { ok: true, skipped: "after the Christmas period" };
  const from = today > FROM ? today : FROM;
  const [m, mm, ro] = await Promise.all([meta(), msMeta(), depAll("Roster", { s1: { field: "Date", type: "ge", data: from }, s2: { field: "Date", type: "le", data: TO } })]);
  const U = new Map(m.units.map((u) => [u.id, u])), MU = new Map(mm.units.map((u) => [u.id, u]));
  const changes: string[] = [];
  for (let d = from; d <= TO; d = addDays(d, 1)) {
    const dsh = ro.filter((r) => n(r.Employee) && n(r.StartTime) > now && ymd(new Date(n(r.StartTime) * 1000)) === d);
    if (!dsh.length) continue;
    const msh = ((await msJ(sql`select ama_ms.ms_today(${d}::date) as j`).catch(() => null) as Row | null)?.ro ?? []) as Row[];
    const msName = (r: Row) => mm.people.find((p) => p.id === n(r.Employee))?.name ?? "";
    const same = (r: Row, y: Row) => sameSchool(MU.get(n(y.OperationalUnit))?.school ?? "?", U.get(n(r.OperationalUnit))?.school ?? "") && Math.abs(n(y.StartTime) - n(r.StartTime)) <= 900 && Math.abs(n(y.EndTime) - n(r.EndTime)) <= 900;
    const used = new Set<number>(), left: Row[] = [];
    for (const r of dsh) { const nm = m.names[s(r.Employee)] ?? "";
      const t = msh.find((y) => !used.has(n(y.Id)) && same(r, y) && (norm(msName(y)) === norm(nm) || first(msName(y)) === first(nm)));
      if (t) used.add(n(t.Id)); else left.push(r); }
    for (const r of left) {
      const u = U.get(n(r.OperationalUnit)), nm = m.names[s(r.Employee)] ?? "", tgt = await msFor(nm, u?.school ?? "", u?.name ?? "");
      if (!tgt.emp || !tgt.unit) { changes.push(d + " " + (u?.school ?? "") + ": " + nm + " isn't in Matside, not copied"); continue; }
      const y = msh.find((x) => !used.has(n(x.Id)) && same(r, x));
      const when = hmU(n(r.StartTime)) + "–" + hmU(n(r.EndTime));
      try {
        if (y) { used.add(n(y.Id)); const x = await msJ(sql`select ama_ms.ms_reassign(${n(y.Id)}, ${tgt.emp}) as j`) as Row;
          changes.push(d + " " + (u?.school ?? "") + " " + when + ": " + (msName(y) || "open") + " → " + nm + (x?.ok ? "" : " (Matside refused)")); }
        else { const id = n(await msJ(sql`select ama_ms.ms_add_shift(${tgt.emp}, ${tgt.unit}, ${n(r.StartTime)}, ${n(r.EndTime)}, ${"Copied from Deputy (Christmas roster sync)"}) as j`));
          changes.push(d + " " + (u?.school ?? "") + " " + when + ": " + nm + " added" + (id ? "" : " (Matside refused)")); }
      } catch (e) { changes.push(d + " " + nm + ": " + String((e as Error).message ?? e).slice(0, 80)); }
    }
  }
  if (changes.length) await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (Christmas roster sync)', 'xmas roster sync', ${sql.json({ changes } as never)})`.catch(() => {});
  return { ok: true, changes: changes.length };
}
