// 12 Dec 2026 (Tate: "a staff homepage with info for their day, their shift and what's happening on their shift"): the top of the
// AMA OS home page for the signed-in person. Their next shifts from Matside (ama_ms.ms_shift_home: team on with them, clock-in,
// checklists, newsfeed), and for each shift what's happening at that school while they're on: the EFC classes and this week's lesson,
// gradings (ama_os.shift_gradings, from the Toolkit), and their own private lessons. Trials are added by the page from the home data
// it already has. Read only.
import { sql } from "./amaos.ts";
import { coursePages, timetable, weekOf } from "./currmine.ts";
import { SCHOOLS } from "./efc.ts";
import { clockApp, depDay } from "./clockin.ts";
import { breakOf, clockOf, liveOf, othersHere, rosterBreak, rosterOf, teamClock } from "./depshift.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm24 = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
const ALL = ["Little Dragons", "Dragons", "Ninjas"];
const schoolOf = (t: string) => SCHOOLS.find((x) => t.toLowerCase().includes(x.toLowerCase())) ?? t;

/** "Richard P.", as Matside names the team. */
const shortName = (v: string) => { const w = v.trim().split(/\s+/); return w[0] + (w[1] ? " " + w[1][0] + "." : ""); };

export async function shiftHome(me: { email?: string; name?: string }, uid: string | null, mgr = false) {
  const st = (await sql`select coalesce(phone, '') as phone, email from ama_os.staff where email = ${s(me.email)} limit 1`)[0];
  if (!st) return { ok: true, linked: false, shifts: [], week: [], posts: [] };
  const now = new Date(), from = new Date(now.getTime() - 14 * 36e5), to = new Date(now.getTime() + 8 * 864e5);
  const j = (await sql`select ama_ms.ms_shift_home(${uid}::uuid, ${s(st.phone)}, ${s(st.email)}, ${from.toISOString()}::timestamptz, ${to.toISOString()}::timestamptz) as j`)[0]?.j as
    { linked: boolean; shifts: Row[]; posts: Row[]; business?: string; break_after?: number } | undefined;
  if (!j || !j.linked) return { ok: true, linked: false, shifts: [], week: [], posts: [] };
  // 2 Jan 2027 (Tate: "change my day and that to use deputy for now"): while the tablets clock in to Deputy, clocked in or not comes from Deputy's
  // timesheets today. If Deputy can't be read, Matside's copy is shown.
  const dep = await clockApp() === "deputy", D = dep ? await depDay().catch((e) => { console.error("shift home: deputy", String(e).slice(0, 200)); return null; }) : null;
  const brkFor = (t: Row) => { const b = breakOf(t, nowS); return { on: b.on, since: b.on && b.since ? new Date(b.since * 1000).toISOString() : null, taken: b.on ? 0 : b.mins, mins: rosterBreak(rosterOf(D!, t)) }; }; // 2 Jan 2027: a break on the running shift
  const nowS = Math.floor(now.getTime() / 1000), isToday = (v: unknown) => ymd(new Date(s(v))) === ymd(now), mine = D ? await D.emp(s(me.name)).catch(() => 0) : 0, used = new Set<number>();
  if (D && mine) for (const x of j.shifts) if (isToday(x.start_at)) { const c = clockOf(D, mine, x.start_at, x.end_at, nowS); x.clock_in = c.clock_in; x.clock_out = c.clock_out; if (c.id) used.add(c.id); const lt = liveOf(D, mine); x.brk = lt && Number(lt.Id) === c.id ? brkFor(lt) : null; }
    else if (!x.clock_out) x.clock_in = null; // an old shift Matside never saw finish
  if (D) for (const x of j.shifts) if (isToday(x.start_at)) { const skip = mine ? [mine] : [], lost = mine ? [] : [shortName(s(me.name))]; // lost: on the team but not found in Deputy by name
    const sc = schoolOf(s(x.location)), here = (u: unknown) => { const k = s(D.unit(u)?.school); return !!k && schoolOf(k) === sc; };
    const team = await Promise.all(((x.team ?? []) as Row[]).map(async (p) => { const e = await D.emp(s(p.name)).catch(() => 0); if (!e) { lost.push(s(p.name)); return p; } skip.push(e);
    const c = teamClock(D, e, p.start_at, p.end_at, here, nowS); return { ...p, in: c.in, dep: true, ...(mgr && c.arrived ? { arrived: c.arrived } : {}) }; }));
    // 3 Jan 2027 (Tate): anyone else clocked in at this school now, rostered or not (from an hour before the shift). Times to managers only, as above.
    const a0 = new Date(s(x.start_at)).getTime() / 1000, b0 = new Date(s(x.end_at)).getTime() / 1000;
    if (nowS > a0 - 3600 && nowS < b0) for (const o of othersHere(D, skip, here, nowS)) { const nm = shortName(D.name(o.emp)); if (!nm || lost.includes(nm)) continue;
      team.push({ name: nm, area: s(D.unit(o.unit)?.name), in: true, dep: true, ...(o.rostered ? { start_at: o.start, end_at: o.end } : { extra: true }), ...(mgr ? { arrived: o.arrived } : {}) }); }
    x.team = team; }
  // 12 Dec 2026: a shift they're still clocked in on stays (so they can clock out), even after it ends
  const left = j.shifts.filter((x) => new Date(s(x.end_at)).getTime() > now.getTime() || (x.clock_in && !x.clock_out));
  // 15 Dec 2026 (Tate): clocked in with no shift (an extra shift from the tablet with no finish time, or unscheduled time from the phone):
  // shown on its own so they see it and can clock out from the home page
  const oc = (await sql`select ama_ms.ms_open_clock(${uid}::uuid, ${s(st.phone)}, ${s(st.email)}) as j`.catch(() => []))[0]?.j as Row | null | undefined;
  const live = D && mine ? liveOf(D, mine) : null, lu = live ? D!.unit(live.OperationalUnit) : null;
  const open = D && mine ? (live && !used.has(Number(live.Id)) ? { clock_in: new Date(Number(live.StartTime) * 1000).toISOString(), school: schoolOf(s(lu?.school)), area: s(lu?.name), photo_out: false, brk: brkFor(live) } : null)
    : oc && !left.some((x) => x.clock_in && !x.clock_out) ? { clock_in: oc.clock_in, school: schoolOf(s(oc.location)), area: s(oc.area), photo_out: !!oc.photo_out } : null;
  const today = ymd(now), first = left[0] ? ymd(new Date(s(left[0].start_at))) : "";
  // in detail: every shift still to come today, or else the next day they work
  const detail = left.filter((x) => ymd(new Date(s(x.start_at))) === (left.some((y) => ymd(new Date(s(y.start_at))) === today) ? today : first)).slice(0, 3);
  const m9 = s(st.phone).replace(/\D/g, "").slice(-9);
  const pvName = m9.length === 9 ? s((await sql`select name from ama_os.pv_instructors where active and right(regexp_replace(mobile, '\\D', '', 'g'), 9) = ${m9} limit 1`)[0]?.name) : "";
  let P: Awaited<ReturnType<typeof coursePages>> | null = null;
  const out = [];
  for (const x of detail) {
    const a = new Date(s(x.start_at)), b = new Date(s(x.end_at)), day = ymd(a), school = schoolOf(s(x.location)), area = s(x.area), notes = s(x.notes);
    const s0 = hm24(a), s1 = hm24(b);
    // classes on while they're on (EFC timetable), and the programmes they teach (as the curriculum works it out)
    let classes: { start: string; end: string; name: string; prog: string }[] = [], progs: string[] = [];
    if (SCHOOLS.includes(school)) {
      const tt = await timetable(school, day, ymd(new Date(a.getTime() + 864e5)));
      if (tt) classes = tt.filter((c) => c.day === day && c.start < s1 && c.end > s0).map((c) => ({ start: c.start, end: c.end, name: c.name, prog: c.prog }));
    }
    if (/little\s*dragon/i.test(area + " " + notes)) progs = ["Little Dragons"];
    else if (!/admin/i.test(area)) progs = classes.length ? ALL.filter((p) => classes.some((c) => c.prog === p)) : [];
    const w0 = weekOf(day), week = w0 < 1 ? 1 : ((w0 - 1) % 52) + 1;
    const L = progs.length && w0 >= 1 ? await sql`select id, programme, title from ama_os.instr_course where kind = 'lesson' and week = ${week} and programme = any(${progs})` : [];
    if (L.length && !P) P = await coursePages().catch(() => ({}));
    const lessons = L.map((l) => { const pp = ((P ?? {})[s(l.programme)] ?? {}) as Record<string, string[] | string>;
      return { id: Number(l.id), programme: s(l.programme), week, title: s(l.title), thumb: s(pp["th:w" + week]) || s(((pp["w" + week] as string[] | undefined) ?? [])[0]) }; });
    const gradings = (await sql`select ama_os.shift_gradings(${school}, ${day}::date) as g`)[0]?.g ?? [];
    const privates = pvName ? (await sql`select start_t, mins, type, student, family, status from ama_os.pv_bookings
        where inst = ${pvName} and d = ${day}::date and status in ('booked', 'paid') order by start_t`)
        .map((r) => ({ time: s(r.start_t), mins: Number(r.mins) || 45, type: s(r.type), student: s(r.student) || s(r.family), paid: s(r.status) === "paid" })) : [];
    // 15 Dec 2026 (Tate): service awards to present in a class while they're on (Toolkit bookings, public.lsa_presentations)
    const sch = (v: string) => v.toLowerCase();
    const awards = (await (await import("./lsa.ts")).lsaFrom(day).catch(() => []))
      .filter((r) => s(r.class_date).slice(0, 10) === day && sch(s(r.location || r.school)).includes(sch(school)) && s(r.class_time).slice(0, 5) >= s0 && s(r.class_time).slice(0, 5) < s1)
      .map((r) => ({ name: s(r.person_name), years: Number(r.years) || 0, time: s(r.class_time).slice(0, 5), cls: s(r.class_name), done: s(r.status) === "done" }));
    out.push({ id: x.id ?? null, photo_in: !!x.photo_in, photo_out: !!x.photo_out, phone_in: x.phone_in !== false, day, start_at: x.start_at, end_at: x.end_at, school, area, notes, confirmed: !!x.confirmed, clock_in: x.clock_in ?? null, clock_out: x.clock_out ?? null, brk: x.brk ?? null,
      team: mgr ? await arrived(x, (x.team ?? []) as Row[]) : x.team ?? [], tasks: x.tasks ?? [], classes, lessons, early: w0 < 1, gradings, privates, awards });
  }
  const week = left.filter((x) => !detail.includes(x)).slice(0, 6).map((x) => ({ start_at: x.start_at, end_at: x.end_at, school: schoolOf(s(x.location)), area: s(x.area) }));
  return { ok: true, linked: true, business: j.business ?? null, breakAfter: Number(j.break_after ?? 5), dep, shifts: out, week, posts: j.posts ?? [], open };
}

// 19 Dec 2026 (Tate: "on with you, show what time they arrived, to managers"): managers see when each person on with them clocked in
// (Matside timesheets, the first clock-in for that shift: ama_ms.ms_team_arrived, see supabase/owner/ms_team_arrived.sql).
// Matched to the team list by name and shift start. If the function isn't there yet, the list shows as before.
async function arrived(x: Row, team: Row[]) {
  if (!team.length || !x.id) return team;
  const j = (await sql`select ama_ms.ms_team_arrived(${s(x.id)}::uuid) as j`.catch((e) => { console.error("arrived", String(e)); return []; }))[0]?.j as Row[] | undefined;
  if (!Array.isArray(j)) return team;
  return team.map((p) => { if (p.dep) return p; const m = j.find((y) => s(y.name) === s(p.name) && new Date(s(y.start_at)).getTime() === new Date(s(p.start_at)).getTime());
    return m && m.arrived ? { ...p, arrived: m.arrived } : p; });
}
