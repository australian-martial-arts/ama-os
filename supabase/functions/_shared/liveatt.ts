// 8 Dec 2026 (Mark): Live attendance built in AMA OS, straight from EFC (hub liveAtt_ day/search + liveAttSchool_).
// Who is signed in to each class today, and the regulars (2 of the last 4 same weekdays) not in yet. Adding a student stays in the hub for now.
import { cached } from "./ghl.ts";
import { efcCanWrite, efcGet, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { key as secretKey } from "./keys.ts";
import { schoolsToday } from "./deputy.ts";
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const schoolOf = (x: unknown) => { const t = s(x); if (/marrick/i.test(t)) return "Marrickville"; if (/concord/i.test(t)) return "Concord"; if (/syden/i.test(t)) return "Sydenham"; if (/auburn|west/i.test(t)) return "Auburn"; if (/sylvan/i.test(t)) return "Sylvania"; return ""; };
const prog = (a: { g?: string; a?: number } | undefined) => { const g = s(a?.g); if (/little\s*dragon/i.test(g)) return "Little Dragons"; if (/ninja/i.test(g)) return "Ninjas"; if (/dragon/i.test(g)) return "Dragons"; if (/teen/i.test(g)) return "Teens"; if (/adult/i.test(g)) return "Adults"; if (/family/i.test(g)) return "Family";
  const age = Number(a?.a); if (!(age > 0)) return ""; return age < 6 ? "Little Dragons" : age < 9 ? "Dragons" : age < 13 ? "Ninjas" : age < 18 ? "Teens" : "Adults"; };
type B = { status?: string; attended?: boolean; checkIn?: { status?: string; checkInTime?: string } | null; startTime?: string; bookable?: { id?: string; name?: string; startTime?: string }; member?: { id?: string; firstName?: string; lastName?: string }; grade?: { name?: string } | null };
const slim = (list: unknown) => (Array.isArray(list) ? list as B[] : []).map((x) => ({ status: x.status, attended: x.attended, checkIn: x.checkIn ? { status: x.checkIn.status } : null, startTime: x.startTime, bookable: { id: x.bookable?.id, name: x.bookable?.name, startTime: x.bookable?.startTime }, member: { id: x.member?.id, firstName: x.member?.firstName, lastName: x.member?.lastName }, grade: x.grade ? { name: x.grade.name } : null }));
async function schoolDay(school: string, ymd: string, fresh: boolean, active: Record<string, { g: string; a: number }> | null, stu: Record<string, { g: string; a: number }>) {
  const build = async () => {
    const loc = await efcLoc(school), L = "/version/1/locations/" + loc, base = new Date(ymd + "T12:00:00Z");
    const past = [1, 2, 3, 4].map((w) => new Date(base.getTime() - w * 7 * 864e5).toISOString().slice(0, 10));
    const [ses, today, ...pastLists] = await Promise.all([efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd), efcGet(school, L + "/calendar/sessions/" + ymd + "/bookings"),
      ...past.map((d) => cached("liveattp_" + school + "_" + d, 21600, async () => { const r = await efcGet(school, L + "/calendar/sessions/" + d + "/bookings"); if (r.code !== 200) throw new Error("EFC " + r.code); return slim(r.body); }).catch(() => null))]);
    const sessions = (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === ymd);
    const here = (x: B) => x.status !== "cancelled" && (x.attended || (x.checkIn && x.checkIn.status === "present"));
    const nm = (m?: B["member"]) => [m?.firstName, m?.lastName].filter(Boolean).join(" ").trim(), slot = (name: unknown, t: unknown) => s(name).trim().toLowerCase() + "|" + s(t).slice(0, 5);
    const bySid: Record<string, Row[]> = {}, inToday: Record<string, 1> = {};
    (Array.isArray(today.body) ? today.body as B[] : []).forEach((x) => { const sid = x.bookable?.id; if (!sid || x.status === "cancelled") return;
      const p = { id: x.member?.id || "", name: nm(x.member), belt: s(x.grade?.name).replace(/ Belt$/i, ""), at: s(x.checkIn?.checkInTime).slice(0, 5), present: !!here(x) };
      (bySid[sid] = bySid[sid] || []).push(p); if (p.present && p.id) inToday[p.id] = 1; });
    const reg: Record<string, Record<string, { id: string; name: string; belt: string; n: number }>> = {};
    pastLists.forEach((list) => (list as B[] | null ?? []).forEach((x) => { if (!here(x)) return; const id = x.member?.id; if (!id) return; const k = slot(x.bookable?.name, x.startTime || x.bookable?.startTime), r = reg[k] || (reg[k] = {});
      const m = r[id] || (r[id] = { id, name: nm(x.member), belt: s(x.grade?.name).replace(/ Belt$/i, ""), n: 0 }); m.n++; }));
    const awards = await (await import("./lsa.ts")).lsaByClass(school, ymd).catch(() => ({} as Record<string, never[]>)); // 14 Dec 2026: service awards to present
    const classes = sessions.map((x) => {
      const people = (bySid[s(x.id)] || []).filter((p) => p.present).sort((a, c) => s(a.name).localeCompare(s(c.name)));
      const r = reg[slot(x.name, x.startTime)] || {}, usual = Object.values(r).filter((m) => m.n >= 2 && !inToday[m.id]).sort((a, c) => c.n - a.n || a.name.localeCompare(c.name)).slice(0, 40) as Row[];
      people.concat(usual).forEach((p) => { const a = (active && active[s(p.id)]) || stu[s(p.id)]; if (a) p.prog = prog(a); });
      return { id: x.id, name: x.name, prog: s((x.programme as Row)?.name), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5), count: people.length, people, usual,
        booked: (bySid[s(x.id)] || []).map((p) => s(p.id)).filter(Boolean), lsa: awards[s(x.id)] || [] }; // 13 Dec 2026 (Tate): everyone booked (here or not yet), for double classes
    }).sort((a, c) => a.start.localeCompare(c.start) || s(a.name).localeCompare(s(c.name)));
    return { school, write: await efcCanWrite(school), total: classes.reduce((t, c) => t + c.count, 0), classes, error: ses.code !== 200 ? "EFC did not return the timetable just now." : "" };
  };
  const k = "liveatt_" + school + "_" + ymd;
  if (fresh) { const v = await build(); await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {}); return v; }
  return await cached(k, 120, build);
}
export async function liveAtt(me: { first: string; name?: string; hubRole?: string }, b: Row, tab: Tab) {
  const act = s(b.act || "day"), today = ymdOf(new Date()), ymd = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? s(b.date) : today;
  if (ymd > today) return { ok: false, error: "You can only see today or earlier." };
  const schools = (await Promise.all(SCHOOLS.map(async (x) => (await secretKey("EFC_KEY_" + x.toUpperCase())) ? x : ""))).filter(Boolean);
  if (act === "day") {
    const mine = /^(owner|full|head)$/i.test(s(me.hubRole)) ? schools : await schoolsToday(me.first).catch(() => [] as string[]); // owners and heads: every school (as the hub)
    if (!b.school) return { ok: true, date: ymd, today, schools, mine, data: [] };
    const want = s(b.school) === "All" ? schools : schools.filter((x) => x === schoolOf(b.school)); if (!want.length) return { ok: false, error: "Choose a school." };
    const live = await tab("EFC live", "Member ID"), active: Record<string, { g: string; a: number }> = {}; live.forEach((r) => { active[s(r["Member ID"])] = { g: s(r["Groups"]), a: Number(r["Age"]) }; });
    const stu: Record<string, { g: string; a: number }> = {}; for (const h of await sql`select data from ama_os.cache where key like 'efc_school_%'`) (h.data as { rows: Row[] }).rows.forEach((r) => { stu[s(r["Member ID"])] = { g: s(r["Groups"]), a: Number(r["Age"]) }; });
    const now = new Date(), hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now), at = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(now).replace(/\s/g, " ").replace(/am|pm/i, (x) => x.toUpperCase());
    return { ok: true, date: ymd, today, schools, mine, now: hhmm, at, data: await Promise.all(want.map(async (x) => { // 21 Dec 2026 (Tate): + absences Kate noted on the phone (absences.ts)
      const d = await schoolDay(x, ymd, !!b.fresh, Object.keys(active).length >= 50 ? active : null, stu); return (await import("./absences.ts")).markAway(structuredClone(d) as never, ymd); })) };
  }
  if (act === "add") return await liveAdd(me, b, ymd, tab);
  if (act === "search") {
    const school = schoolOf(b.school), q = s(b.q).trim().toLowerCase(); if (!school) return { ok: false, error: "Choose a school." }; if (q.length < 2) return { ok: true, results: [] };
    const words = q.split(/\s+/);
    const res = (await tab("EFC live", "Member ID")).filter((r) => { const n = s(r["Student"]).toLowerCase(), p = s(r["Parent"]).toLowerCase(); return words.every((w) => n.includes(w) || p.includes(w)); })
      .sort((a, c) => (s(a["School"]) === school ? 0 : 1) - (s(c["School"]) === school ? 0 : 1)).slice(0, 15)
      .map((r) => ({ id: s(r["Member ID"]), name: s(r["Student"]), parent: s(r["Parent"]), groups: (s(r["School"]) !== school ? s(r["School"]) + " member · " : "") + s(r["Groups"]), last: s(r["Last attended"]).slice(0, 10) }));
    return { ok: true, results: res };
  }
  return null; // add / miss: the hub
}

/* 8 Dec 2026 (Mark): "add a student who forgot to sign in", done by AMA OS (was the hub's liveAtt_ add). Same steps as the hub:
   the member's home school (members visiting from another school are booked through their own school's EFC, or EFC answers 404);
   an existing booking for this class is just checked in; otherwise book the class and check in through the class's school.
   Logged on the hub's "Attendance added" tab (outbox). Never throws after EFC has been written, so the hub never repeats it. */
export async function liveAdd(me: { first: string; name?: string }, b: Row, ymd: string, tab: Tab) { // 8 Dec 2026: also used by the check-in tablets (b.reason)
  const school = schoolOf(b.school), sid = s(b.session), mid = s(b.memberId), who = s(me.name || me.first);
  if (!school || !sid || !/^[0-9a-f-]{36}$/i.test(mid)) return { ok: false, error: "Choose the class and the student." };
  let home = "";
  const live = (await tab("EFC live", "Member ID")).find((r) => s(r["Member ID"]) === mid); if (live) home = schoolOf(live["School"]);
  if (!home) for (const h of await sql`select key, data from ama_os.cache where key like 'efc_school_%'`) if ((h.data as { rows: Row[] }).rows.some((r) => s(r["Member ID"]) === mid)) { home = s(h.key).replace("efc_school_", ""); break; }
  home = home || school;
  if (!(await efcCanWrite(home)) || !(await efcCanWrite(school))) return { ok: false, error: "AMA OS can't write to EFC for " + (await efcCanWrite(home) ? school : home) + " yet. Add it in EFC for now." };
  const clear = () => sql`delete from ama_os.cache where key = ${"liveatt_" + school + "_" + ymd}`.catch(() => {});
  const log = (bid: string, res: string) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Attendance added', ${bid || "-"}, 'Booking ID', 'add',
    ${sql.json({ "Added at": { $date: new Date().toISOString() }, "Added by": who, "School": home, "Student": s(b.student), "Member ID": mid, "Class": s(b.className), "Class date": { $day: ymd }, "Class time": s(b.time), "Session ID": sid, "Reason": s(b.reason) || "Forgot to sign in (live attendance)", "Result": res } as never)}, ${who})`.catch((e) => console.log("liveatt log: " + e));
  try {
    const hL = "/version/1/locations/" + await efcLoc(home), cL = "/version/1/locations/" + await efcLoc(school);
    const bk = await efcGet(home, hL + "/members/" + encodeURIComponent(mid) + "/bookings?startDate=" + ymd + "&endDate=" + ymd);
    const x = (Array.isArray(bk.body) ? bk.body as (B & { id?: string })[] : []).find((y) => y.status !== "cancelled" && y.bookable?.id === sid);
    if (x) {
      if (x.attended || x.checkIn?.status === "present") return { ok: true, result: "Already signed in" };
      const ck = await efcWrite(school, "post", cL + "/calendar/bookings/" + encodeURIComponent(s(x.id)) + "/checkin?date=" + ymd), ok = ck.code >= 200 && ck.code < 300;
      const res = ok ? "Checked in on existing booking" : "EFC did not mark present (" + ck.code + ")"; await log(s(x.id), res); await clear();
      return { ok, result: ok ? res : "", error: ok ? "" : res };
    }
    const nb = await efcWrite(home, "post", hL + "/calendar/sessions/" + encodeURIComponent(sid) + "/" + ymd + "/bookings", { memberId: mid });
    const bid = s(nb.body?.id);
    if (!(nb.code >= 200 && nb.code < 300 && bid)) { const res = "EFC refused (" + nb.code + " " + s(nb.body?.detail || nb.body?.title || nb.text).slice(0, 160) + ")"; await log("", res); return { ok: false, error: res }; }
    const ck = await efcWrite(school, "post", cL + "/calendar/bookings/" + encodeURIComponent(bid) + "/checkin?date=" + ymd), ok = ck.code >= 200 && ck.code < 300;
    const res = ok ? "Added and marked present" : "Booked, but EFC did not mark present (" + ck.code + " " + ck.text.slice(0, 120) + ")"; await log(bid, res); await clear();
    return { ok, result: ok ? res : "", error: ok ? "" : res };
  } catch (e) { return { ok: false, error: "Something went wrong talking to EFC: " + String((e as Error).message ?? e).slice(0, 120) + ". Check EFC before trying again." }; }
}
