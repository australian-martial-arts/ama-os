// 9 Dec 2026 (Tate): staff clock in and out of Deputy on the check-in tablet.
// A staff member types their name on the tablet; if Deputy has them rostered today (or they are clocked in), a button shows at the
// top. They enter their own AMA OS PIN (the hub mobile + PIN sign-in, checked by the hub with its lockouts, the same check as the
// AMA OS sign-in page), and AMA OS starts or ends their Deputy timesheet with the project's DEPUTY_TOKEN.
// On for every active staff member (9 Dec 2026, Tate); with the check-in rule clockAll off, only Mark and Tate see the button.
import { sql } from "./amaos.ts";
import { hex, pinHash, pinRemember, same } from "./pinstore.ts";
import { AU } from "./au.ts";
import { addShift, dep, depQuery, extraTime, meta as depMeta, replaceShift } from "./deputy.ts";
import { cached, cachedNow } from "./ghl.ts";
import { type Brk, breakOf, rosterBreak } from "./depshift.ts";

// 9 Dec 2026 (Tate): which app the tablets clock staff in to: Deputy (as before) or Matside (AMA's own rostering app, the rs_* tables in this
// project, reached only through the ama_ms.ms_* functions, set up by an owner: supabase/owner/0051_matside_clock_owner.sql). The "clockApp" check-in rule, set in AMA OS (Check-in tablets) by Mark or Tate.
// Everything else here is the same for both: Matside's answers come back in Deputy's shape (ids as numbers).
export type App = "deputy" | "matside";
let APPC: { at: number; v: App } | null = null;
export async function clockApp(): Promise<App> {
  if (APPC && Date.now() - APPC.at < 15000) return APPC.v;
  const r = await sql`select rules->>'clockApp' as a from ama_os.checkin_settings where school = '*'`.catch(() => []);
  const v: App = s(r[0]?.a) === "matside" ? "matside" : "deputy"; APPC = { at: Date.now(), v }; return v;
}
export const appName = (a: App) => a === "matside" ? "Matside" : "Deputy";
/** Messages name the app in use. */
function say<T>(r: T, a: App): T { return a === "deputy" ? r : JSON.parse(JSON.stringify(r).replace(/Deputy/g, "Matside")) as T; }
type Unit = { id: number; name: string; school: string };
type Meta = { names: Record<string, string>; units: Unit[]; people: { id: number; name: string }[] };
const msJ = async (q: Promise<Record<string, unknown>[]>) => (await q)[0]?.j as unknown;
async function msMeta(): Promise<Meta> {
  const j = await msJ(sql`select ama_ms.ms_meta() as j`) as { people: { id: number; name: string }[]; units: Unit[] };
  const people = (j.people ?? []).map((p) => ({ id: Number(p.id), name: s(p.name) })), names: Record<string, string> = {};
  people.forEach((p) => { names[String(p.id)] = p.name; });
  return { people, names, units: (j.units ?? []).map((u) => ({ id: Number(u.id), name: s(u.name), school: s(u.school) })) };
}
type TS = Record<string, unknown> | null;
/** Start a timesheet (to a rostered shift when given). */
async function startTs(emp: number, unit: number, rid: number, at = 0, note = ""): Promise<TS> {
  if (await clockApp() === "matside") return await msJ(sql`select ama_ms.ms_start(${emp}, ${unit}, ${rid || 0}, ${at || 0}, ${note}) as j`) as TS;
  return await dep("supervise/timesheet/start", { method: "POST", body: JSON.stringify({ intEmployeeId: emp, intOpunitId: unit, ...(rid ? { intRosterId: rid } : {}) }) }) as TS;
}
/** This person's timesheets in progress. */
async function openTs(emp: number): Promise<Record<string, unknown>[]> {
  if (await clockApp() === "matside") return (await msJ(sql`select ama_ms.ms_open(${emp}) as j`) ?? []) as Record<string, unknown>[];
  return (await depQuery("Timesheet", { s1: { field: "Employee", type: "eq", data: emp }, s2: { field: "IsInProgress", type: "eq", data: true } })).filter((t) => !t.Discarded);
}
/** End a timesheet now. */
async function endTs(id: number, brk = 0): Promise<TS> {
  if (await clockApp() === "matside") return await msJ(sql`select ama_ms.ms_end(${id}, 0, '') as j`) as TS;
  return await dep("supervise/timesheet/end", { method: "POST", body: JSON.stringify({ intTimesheetId: id, intMealbreakMinute: brk }) }) as TS;
}

// 9 Dec 2026: the app's people and areas kept in AMA OS's cache for 10 minutes, so a fresh copy of the function doesn't wait on it
let MC: { at: number; app: App; v: Meta } | null = null;
async function meta(): Promise<Meta> { const a = await clockApp(); if (MC && MC.app === a && Date.now() - MC.at < (a === "matside" ? 60000 : 300000)) return MC.v;
  const v = a === "matside" ? await msMeta() : await cached("clk_meta", 600, () => depMeta()) as Meta; MC = { at: Date.now(), app: a, v }; return v; }

const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "");
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm = (u: number) => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const nk = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const HUB_EXEC = "https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec";

const TESTERS = ["mark", "tate"]; // until Mark turns on clockAll in AMA OS (Check-in tablets)
type Staff = { key: string; name: string; phone: string };
type Shift = { roster: number; start: number; end: number; unit: number; school: string; area: string };
export type Cover = { rid: number; name: string; when: string; area: string; note?: string; mine?: boolean };
export type Clock = { noPin?: boolean; note?: string; cover?: Cover[]; key: string; emp: number; name: string; can: "in" | "out"; when: string; school: string; since?: string; here: boolean; rostered: boolean; away?: string; late?: boolean; over?: number; rEnd?: string };
const GRACE = 10 * 60; // clocking out more than 10 minutes after the rostered finish asks why
const overOf = (live: { rEnd: number }) => live.rEnd && Date.now() / 1000 > live.rEnd + GRACE ? Math.round((Date.now() / 1000 - live.rEnd) / 60) : 0;

/** Active staff whose name matches what was typed (every word starts a word of their name; the first word 3+ letters). */
async function staffMatches(q: string, all: boolean): Promise<Staff[]> {
  const words = nk(q).split(" ").filter(Boolean); if (!words.length || words[0].length < 3) return [];
  const rows = await sql`select email, name, phone from ama_os.staff where active and coalesce(phone, '') <> ''`;
  // AMA OS mostly keeps first names ("Tate"), so the first word must start their first name; more words count only if AMA OS has a surname
  return rows.filter((r) => all || TESTERS.includes(nk(r.name).split(" ")[0])).filter((r) => { const n = nk(r.name).split(" ");
    return n[0].startsWith(words[0]) && (n.length < 2 || words.slice(1).every((w) => n.slice(1).some((x) => x.startsWith(w)))); })
    .slice(0, 3).map((r) => ({ key: s(r.email), name: s(r.name), phone: s(r.phone) }));
}

const NICK: Record<string, string> = { mady: "madeleine", maddy: "madeleine", geri: "gericho", jinwoo: "jin" }; // confirmed by Tate, 9 Dec 2026
/** The Deputy employee for a staff member: the same full name, else the only one with that first name and last-name start. */
export async function employeeOf(name: string) {
  const m = await meta(), n = nk(name), [f, ...rest] = n.split(" "), l = rest.join(" ");
  let e = m.people.find((x) => nk(x.name) === n);
  if (!e) { const c = m.people.filter((x) => { const p = nk(x.name).split(" "); return p[0] === f && (!l || !p[1] || p.slice(1).join(" ").startsWith(l[0])); }); if (c.length === 1) e = c[0]; }
  // 9 Dec 2026 (Tate): hub nicknames vs Deputy names (Geri / Gericho, Jinwoo / Jin, Mady / Madeleine): one name starting the other, or a known nickname, if only one fits
  if (!e) { const f2 = NICK[f] ?? f, c = m.people.filter((x) => { const p0 = nk(x.name).split(" ")[0]; return p0.length >= 3 && f2.length >= 3 && (p0.startsWith(f2) || f2.startsWith(p0)); }); if (c.length === 1) e = c[0]; }
  return e ? { id: e.id, m } : null;
}

let DAY: { at: number; day: string; app: App; ro: Record<string, unknown>[]; ts: Record<string, unknown>[] } | null = null;
async function today(fresh = false) { // today's roster and open timesheets (90 seconds, so typing a name doesn't call Deputy each time)
  const a = await clockApp(), d0 = ymd(new Date()), d = a === "matside" ? "ms_" + d0 : d0; // Matside's copy is kept apart from Deputy's
  if (!fresh && DAY && DAY.day === d && DAY.app === a && Date.now() - DAY.at < (a === "matside" ? 5000 : 60000)) return DAY;
  // 9 Dec 2026 (Tate: who is working should be instant): Matside lives in this database and answers in ~20 ms, so it is always read live
  if (a === "matside") { const j = await msJ(sql`select ama_ms.ms_today(${d0}::date) as j`) as { ro: Record<string, unknown>[]; ts: Record<string, unknown>[] };
    DAY = { at: Date.now(), day: d, app: a, ro: j.ro ?? [], ts: j.ts ?? [] }; return DAY; }
  const load = async () => { if ((a as App) === "matside") { const j = await msJ(sql`select ama_ms.ms_today(${d0}::date) as j`) as { ro: Record<string, unknown>[]; ts: Record<string, unknown>[] }; return { ro: j.ro ?? [], ts: j.ts ?? [] }; }
    const [ro, ts] = await Promise.all([depQuery("Roster", { s1: { field: "Date", type: "eq", data: d0 } }), depQuery("Timesheet", { s1: { field: "Date", type: "eq", data: d0 } })]);
    return { ro: ro ?? [], ts: (ts ?? []).filter((t) => !t.Discarded) }; };
  const save = async () => { const v = await load();
    await sql`insert into ama_os.cache (key, data, at) values (${"clk_day_" + d}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
    DAY = { at: Date.now(), day: d, app: a, ...v }; return DAY; };
  if (fresh) return await save();
  // 9 Dec 2026 (Tate: too slow): showing the buttons uses the shared copy up to 10 minutes old and refreshes it in the background once it
  // is over a minute old (the 5-minute timer keeps it warm). Clocking in or out always reads Deputy fresh, so a stale copy never acts.
  const hit = await sql`select data, extract(epoch from now() - at) as age from ama_os.cache where key = ${"clk_day_" + d}`.catch(() => []);
  if (hit.length && Number(hit[0].age) < 600) { const v = hit[0].data as { ro: Record<string, unknown>[]; ts: Record<string, unknown>[] };
    DAY = { at: Date.now() - Number(hit[0].age) * 1000, day: d, app: a, ro: v.ro ?? [], ts: v.ts ?? [] };
    if (Number(hit[0].age) > 60) later(save());
    return DAY; }
  return await save();
}
/** After clocking in or out: the next read of today's roster goes to Deputy. */
/** Deputy's answer to timesheet/start is the new timesheet: use it when it is one, for this person and running. */
const isTs = (t: Record<string, unknown> | null, emp: number) => !!t && Number(t.Id) > 0 && Number(t.Employee) === emp && Number(t.StartTime) > 0 && !t.Discarded;
async function forget() { DAY = null; await sql`delete from ama_os.cache where key like 'clk_day_%'`.catch(() => {}); }
function bg(p: Promise<unknown>) { const q = p.catch((e) => console.error("bg", String(e)));
  try { (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(q); } catch (_) { /* runs anyway */ } }
let BUSY: Promise<unknown> | null = null;
function later(p: Promise<unknown>) { if (BUSY) return; BUSY = p.catch((e) => console.error("clock day", String(e))).finally(() => { BUSY = null; });
  try { (globalThis as unknown as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(BUSY); } catch (_) { /* runs anyway */ } }
/** 9 Dec 2026: the 5-minute timer keeps today's roster and Deputy's people fresh, so a tablet never waits on Deputy to show a button. */
export async function clockWarm() { await meta(); await today(true); }

/** 2 Jan 2027 (Tate): today's Deputy roster and timesheets for the shift card, and who is who; null while the tablets clock in to Matside. */
export async function depDay() {
  if (await clockApp() !== "deputy") return null;
  const d = await today(), m = await meta(), U = new Map(m.units.map((u) => [u.id, u]));
  return { ro: d.ro, ts: d.ts, emp: async (name: string) => (await employeeOf(name))?.id ?? 0, unit: (id: unknown) => U.get(Number(id)), name: (id: number) => m.names[String(id)] ?? "" };
}
/** What this staff member can do now: clock out (a timesheet in progress) or clock in (a shift today that hasn't finished). */
async function stateOf(st: Staff, school: string, fresh = false) {
  const e = await employeeOf(st.name); if (!e) return { error: "AMA OS couldn't find " + st.name + " in Deputy." };
  return await stateOfEmp(e.id, school, fresh);
}
async function stateOfEmp(emp: number, school: string, fresh = false) {
  const e = { id: emp, m: await meta() };
  const d = await today(fresh), now = Date.now() / 1000, U = new Map(e.m.units.map((u) => [u.id, u]));
  const live = d.ts.find((t) => Number(t.Employee) === e.id && t.IsInProgress);
  const here = (sc: string) => !!sc && !!school && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  if (live) { const u = U.get(Number(live.OperationalUnit)), ls = Number(live.StartTime);
    // 9 Dec 2026: the shift they clocked in for (linked to the timesheet, else their shift today around that time), for "over the rostered finish"
    const r = d.ro.find((x) => Number(x.MatchedByTimesheet) === Number(live.Id)) ?? d.ro.find((x) => Number(x.Employee) === e.id && Number(x.StartTime) <= ls + 3 * 3600 && Number(x.EndTime) >= ls);
    return { emp: e.id, live: { id: Number(live.Id), start: ls, unit: Number(live.OperationalUnit), school: u?.school ?? "", area: u?.name ?? "",
      rid: r ? Number(r.Id) : 0, rEnd: r ? Number(r.EndTime) : 0, brk: breakOf(live, Math.floor(now)), rBrk: rosterBreak(r) }, here: here(u?.school ?? "") }; }
  const shifts: Shift[] = d.ro.filter((r) => Number(r.Employee) === e.id && Number(r.EndTime) > now && !r.MatchedByTimesheet).map((r) => { const u = U.get(Number(r.OperationalUnit));
    return { roster: Number(r.Id), start: Number(r.StartTime), end: Number(r.EndTime), unit: Number(r.OperationalUnit), school: u?.school ?? "", area: u?.name ?? "" }; })
    .sort((a, b) => a.start - b.start);
  // 10 Dec 2026 (Tate): a tablet only clocks people in to shifts at its own school. A shift at another school today counts as not
  // rostered here (a manager can still clock them in to this school), and the tablet says where they are rostered instead.
  const mine = school ? shifts.filter((x) => here(x.school)) : shifts, away = school ? shifts.find((x) => !here(x.school)) ?? null : null;
  return { emp: e.id, shift: mine[0] ?? null, here: !!mine[0], away: away ? away.school + " " + hm(away.start) + "–" + hm(away.end) : "" };
}

/** 9 Dec 2026: does what was typed match a staff name? (AMA OS only, no Deputy) The tablet then asks for the clock buttons separately. */
export async function staffNameHit(q: string, all: boolean) { return (await staffMatches(q, all)).length > 0 || (all && (await deputyOnly(q)).length > 0); }

/** 15 Dec 2026 (Tate: "Lara isn't showing up", she is staff): people in Deputy (or Matside) with no AMA OS staff record. They have no AMA OS
 *  PIN, so their button is for a manager to clock them in or out with the manager's own PIN. */
async function deputyOnly(q: string): Promise<{ id: number; name: string }[]> {
  const words = nk(q).split(" ").filter(Boolean); if (!words.length || words[0].length < 3) return [];
  const m = await meta(), hits = m.people.filter((x) => { const n = nk(x.name).split(" "); return words.every((w) => n.some((y) => y.startsWith(w))); });
  if (!hits.length) return [];
  const rows = await sql`select name from ama_os.staff where active`;
  const known = new Set<number>(); for (const r of rows) { const e = await employeeOf(s(r.name)).catch(() => null); if (e) known.add(e.id); }
  return hits.filter((x) => !known.has(x.id)).slice(0, 3).map((x) => ({ id: x.id, name: x.name }));
}

/** For the tablet's name search: the staff button(s) to show at the top (only for someone rostered today or clocked in). */
export async function clockButtons(q: string, school: string, all: boolean): Promise<Clock[]> {
  const out: Clock[] = [];
  const sts = await staffMatches(q, all); if (sts.length) await Promise.all([meta(), today()]);
  for (const st of sts) {
    try {
      const x = await stateOf(st, school);
      if ("error" in x) continue;
      if ("live" in x && x.live) out.push({ key: st.key, emp: x.emp, name: st.name, can: "out", when: "", since: hm(x.live.start), school: x.live.school, here: x.here, rostered: true, over: overOf(x.live), rEnd: x.live.rEnd ? hm(x.live.rEnd) : "" });
      else if ("shift" in x && x.shift) out.push({ cover: await coverable(school, x.emp), note: await swapNote(x.emp, x.shift.roster), key: st.key, emp: x.emp, name: st.name, can: "in", when: hm(x.shift.start) + "–" + hm(x.shift.end), school: x.shift.school + (x.shift.area && x.shift.area !== "General" ? " " + x.shift.area : ""), here: x.here, rostered: true, late: x.shift.start < Date.now() / 1000 });
      else out.push({ key: st.key, emp: (x as { emp: number }).emp, name: st.name, can: "in", when: "", school: "", here: false, rostered: false, away: (x as { away?: string }).away ?? "", cover: await coverable(school, (x as { emp: number }).emp) }); // 9 Dec 2026: no shift today: only a manager can clock them in
    } catch (e) { console.error("clock", String(e)); }
  }
  if (all) for (const p of await deputyOnly(q).catch(() => [])) { // 15 Dec 2026: no AMA OS account, a manager clocks them
    try { const x = await stateOfEmp(p.id, school);
      if ("live" in x && x.live) out.push({ key: "", noPin: true, emp: p.id, name: p.name, can: "out", when: "", since: hm(x.live.start), school: x.live.school, here: x.here, rostered: true, over: 0, rEnd: x.live.rEnd ? hm(x.live.rEnd) : "" });
      else if ("shift" in x && x.shift) out.push({ key: "", noPin: true, emp: p.id, name: p.name, can: "in", when: hm(x.shift.start) + "–" + hm(x.shift.end), school: x.shift.school, here: true, rostered: true, late: Date.now() / 1000 > x.shift.start + 5 * 60 });
      else out.push({ key: "", noPin: true, emp: p.id, name: p.name, can: "in", when: "", school: "", here: false, rostered: false, away: (x as { away?: string }).away ?? "" });
    } catch (e) { console.error("clock", String(e)); } }
  return out;
}

/** 9 Dec 2026: shifts at this school today that someone could take over: not started by anyone yet (no timesheet), not finished,
 *  and the rostered person isn't clocked in. Open shifts too. */
async function coverable(school: string, me: number): Promise<Cover[]> {
  const m = await meta(), d = await today(), now = Date.now() / 1000, U = new Map(m.units.map((u) => [u.id, u]));
  const inNow = new Set(d.ts.filter((t) => t.IsInProgress).map((t) => Number(t.Employee)));
  // 9 Dec 2026 (Tate: shift swaps): a Matside request on the shift that names this person (a swap with them, a giveaway, an offer)
  const ask = (r: Record<string, unknown>) => { const q = r.Req as { kind: string; from: number; to: number; side: string; oStart: number; oEnd: number } | null | undefined;
    if (!q) return null; const who = (m.names[String(q.from)] ?? "They").split(" ")[0];
    if (q.kind === "swap" && q.side === "a" && q.to === me) return { mine: true, note: "Swap you agreed: you take this, " + who + " takes your " + hm(q.oStart) + "–" + hm(q.oEnd) + " shift" };
    if (q.kind === "giveaway" && (!q.to || q.to === me) && q.from !== me) return { mine: !!q.to, note: who + " is giving this shift away" };
    if (q.kind === "offer" && q.to === me) return { mine: true, note: "Offered to you" };
    return null; };
  return d.ro.filter((r) => { const u = U.get(Number(r.OperationalUnit)); return u && sameSchool(u.school, school) && !r.MatchedByTimesheet && Number(r.EndTime) > now && Number(r.Employee) !== me && !inNow.has(Number(r.Employee)); })
    .map((r) => ({ r, a: ask(r) })).sort((x, y) => (x.a ? (x.a.mine ? 0 : 1) : 2) - (y.a ? (y.a.mine ? 0 : 1) : 2) || Number(x.r.StartTime) - Number(y.r.StartTime)).slice(0, 12)
    .map(({ r, a }) => ({ rid: Number(r.Id), name: r.Employee ? m.names[String(r.Employee)] ?? "Employee " + r.Employee : "Open shift", when: hm(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), area: U.get(Number(r.OperationalUnit))?.name ?? "", ...(a ?? {}) }));
}
/** 9 Dec 2026: a Matside request waiting on this person's own shift (shown on their button). */
async function swapNote(me: number, rid: number) {
  const m = await meta(), r = (await today()).ro.find((x) => Number(x.Id) === rid), q = r?.Req as { kind: string; from: number; to: number; status: string } | null | undefined;
  if (!q || q.from !== me) return "";
  const to = q.to ? (m.names[String(q.to)] ?? "someone").split(" ")[0] : "";
  return q.kind === "swap" ? "Swap with " + to + (q.status === "awaiting_manager" ? " waiting for a manager" : " waiting for " + to) : q.kind === "giveaway" ? "You offered this shift" + (to ? " to " + to : "") : "";
}
/** Take over a shift (replacing someone) and clock in to it. */
async function coverAndStart(school: string, emp: number, rid: number, by: string, who: string) {
  if (!(await coverable(school, emp)).some((c) => c.rid === rid)) { DAY = null; if (!(await coverable(school, emp)).some((c) => c.rid === rid)) return { ok: false, error: "That shift can't be taken over now (someone may have clocked in to it). Search your name again." }; }
  const r = await clockApp() === "matside" ? await msJ(sql`select ama_ms.ms_reassign(${rid}, ${emp}) as j`) as { ok: boolean; was: string; start: number; end: number; unit: number; kind?: string; swapTo?: string; oStart?: number; oEnd?: number }
    : await replaceShift(by, rid, emp, who + " replacing, on the check-in tablet" + (by !== who ? " (" + by + ")" : ""), async (tab, kc, id, f) => {
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${by})`; });
  if (!r.ok) return { ok: false, error: "Deputy didn't move the shift to you. Ask a manager." };
  const started = await startTs(emp, Number(r.unit), rid, 0, "Replacing " + (r.was || "an open shift") + " (check-in tablet)");
  await forget();
  const t = isTs(started, emp) ? started! : (await openTs(emp))[0];
  return t ? { ok: true, msg: "Clocked in at " + hm(Number(t.StartTime) || Date.now() / 1000) + ", covering " + (r.was || "an open shift") + " (" + hm(r.start) + "–" + hm(r.end) + "). The shift is now yours in Deputy." + ((r as { kind?: string }).kind === "swap" && (r as { swapTo?: string }).swapTo ? " Swap done: " + (r as { swapTo?: string }).swapTo + " now has the " + hm(Number((r as { oStart?: number }).oStart)) + "–" + hm(Number((r as { oEnd?: number }).oEnd)) + " shift." : ""), roster: rid, was: r.was }
    : { ok: false, error: "The shift is yours in Deputy, but the clock-in didn't go through. Clock in on the Deputy app." };
}

// 9 Dec 2026 (Tate: keep the PIN in Supabase): a PIN the hub has confirmed is remembered as a salted PBKDF2 hash (keyed with the
// HUB_SECRET server secret, so the table alone can't be guessed against) in ama_os.staff_pins. A matching PIN skips the hub's wait and is
// re-checked with the hub in the background (forgotten if the hub says no); anything else goes to the hub as before.
const PIN_DAYS = 30;
async function pinOk(phone: string, pin: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await sql`select salt, hash, iters from ama_os.staff_pins where phone = ${phone} and verified_at > now() - make_interval(days => ${PIN_DAYS})`;
    if (r.length && same(await pinHash(pin, s(r[0].salt), Number(r[0].iters)), s(r[0].hash))) {
      bg(pinHub(phone, pin).then(async (p) => { if (p.ok) await sql`update ama_os.staff_pins set verified_at = now() where phone = ${phone}`;
        else if (p.error && !/too long/i.test(p.error)) await sql`delete from ama_os.staff_pins where phone = ${phone}`; }));
      return { ok: true };
    }
  } catch (e) { console.error("pin check", String(e)); }
  const p = await pinHub(phone, pin);
  if (p.ok) await pinRemember(phone, pin);
  return p;
}

/** The hub checks the mobile and PIN (with its own lockouts), as on the AMA OS sign-in page. */
async function pinHub(phone: string, pin: string): Promise<{ ok: boolean; error?: string }> {
  const secret = Deno.env.get("HUB_SECRET") ?? ""; if (!secret) return { ok: false, error: "The PIN check isn't set up yet (HUB_SECRET)." };
  const r = await fetch(Deno.env.get("HUB_URL") || HUB_EXEC, { method: "POST", headers: { "content-type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ kind: "login", mobile: phone, pin, secret }) }).catch(() => null);
  if (!r) return { ok: false, error: "The PIN check took too long. Try again." };
  const j = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null;
  return j && j.ok ? { ok: true } : { ok: false, error: (j && j.error) || "That PIN isn't right." };
}

/** Clock in or out: the person's own AMA OS PIN, then Deputy. */
export async function clock(dev: { id: string; school: string; name: string }, b: Record<string, unknown>, all: boolean) { return say(await clock0(dev, b, all), await clockApp()); }
async function clock0(dev: { id: string; school: string; name: string }, b: Record<string, unknown>, all: boolean) {
  const lk = "clock_pinfail_" + dev.id, [f, r] = await Promise.all([sql`select data from ama_os.cache where key = ${lk} and at > now() - interval '10 minutes'`,
    sql`select email, name, phone from ama_os.staff where email = ${s(b.staff)} and active and coalesce(phone, '') <> ''`]);
  if (f.length && Number((f[0].data as { n?: number }).n ?? 0) >= 6) return { ok: false, error: "Too many wrong PINs on this tablet. Wait 10 minutes." };
  if (!r.length || !(all || TESTERS.includes(nk(r[0].name).split(" ")[0]))) return { ok: false, error: "Clocking in on the tablet isn't on for you yet." };
  const st: Staff = { key: s(r[0].email), name: s(r[0].name), phone: s(r[0].phone) };
  const pin = s(b.pin).replace(/\D/g, ""); if (pin.length < 4) return { ok: false, pinError: "Enter your AMA OS PIN." };
  // 9 Dec 2026 (Tate: too slow): Deputy is read while the hub checks the PIN; nothing is changed until the PIN is right
  const sp = stateOf(st, dev.school, true).catch((e) => ({ error: "Deputy didn't answer (" + String(e).slice(0, 80) + "). Try again." }));
  const p = await pinOk(st.phone, pin);
  if (!p.ok) {
    await sql`insert into ama_os.cache (key, data, at) values (${lk}, ${sql.json({ n: 1 } as never)}, now()) on conflict (key) do update set data = jsonb_build_object('n', case when ama_os.cache.at > now() - interval '10 minutes' then coalesce((ama_os.cache.data->>'n')::int, 0) + 1 else 1 end), at = now()`;
    return { ok: false, pinError: p.error };
  }
  await sql`delete from ama_os.cache where key = ${lk}`;
  const first = st.name.split(" ")[0];
  // 9 Dec 2026 (Tate: still too slow, "make it way faster"): once the PIN is right and the tablets' copy of today's roster (at most
  // 10 minutes old) says plainly what to do (a plain clock-in to a rostered shift, or a plain clock-out), the tablet is answered at once and
  // Deputy is done in the background, re-checked fresh first. The tablet asks for the outcome (clockres) and shows it if Deputy said no.
  if (!Number(b.replace) && !s(b.why)) {
    const w = await stateOf(st, dev.school, false).catch(() => null), now = Date.now() / 1000;
    const plain = w && !("error" in w) && (s(b.op) === "out" ? !!w.live && !overOf(w.live) : !w.live && !!w.shift && w.shift.start - now < 3 * 3600);
    if (plain && w && !("error" in w)) {
      const ticket = hex(crypto.getRandomValues(new Uint8Array(12))), key = "clk_res_" + dev.id + "_" + ticket;
      bg(clockRun(st, dev, b, sp).catch((e) => ({ ok: false, error: "Deputy didn't answer (" + String(e).slice(0, 80) + "). Try again or use the Deputy app." }))
        .then((r) => sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`));
      return s(b.op) === "out" ? { ok: true, ticket, msg: "Clocked out at " + hm(now) + ". See you next time, " + first + "." }
        : { ok: true, ticket, msg: "Clocked in at " + hm(now) + " for your " + hm(w.shift!.start) + "–" + hm(w.shift!.end) + " shift" + (w.shift!.school ? " at " + w.shift!.school : "") + ". Have a great shift, " + first + "!" };
    }
  }
  return await clockRun(st, dev, b, sp);
}
/** The tablet asks how a quick clock-in/out went in Deputy. */
export async function clockRes(dev: { id: string }, ticket: string) { return say(await clockRes0(dev, ticket), await clockApp()); }
async function clockRes0(dev: { id: string }, ticket: string) {
  const t = s(ticket).replace(/[^0-9a-f]/g, ""); if (!t) return { ok: false, error: "No ticket." };
  const r = await sql`select data from ama_os.cache where key = ${"clk_res_" + dev.id + "_" + t}`;
  return r.length ? { ok: true, done: true, result: r[0].data } : { ok: true, done: false };
}
type StateX = Awaited<ReturnType<typeof stateOf>>;
async function clockRun(st: Staff, dev: { id: string; school: string; name: string }, b: Record<string, unknown>, sp: Promise<StateX | { error: string }>) {
  const x = await sp; if ("error" in x) return { ok: false, error: String(x.error) };
  const first = st.name.split(" ")[0], audit = (action: string, detail: Record<string, unknown>) =>
    sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${st.name}, ${st.key}, 'staff', ${action}, ${sql.json({ school: dev.school, device: dev.id, tablet: dev.name, ...detail } as never)})`.catch(() => {});
  const mine = () => openTs(x.emp);
  if (s(b.op) === "out") {
    if (!x.live) return { ok: false, error: "You aren't clocked in on Deputy." };
    if (s(b.why) === "extended") return { ok: false, error: "A manager needs to confirm extended hours. Tap \u201cI\u2019m a manager\u201d and have them enter their PIN." };
    const r = await clockOut(x.emp, x.live, s(b.why), null, st.name);
    await audit("clocked out on check-in tablet", { timesheet: x.live.id, why: s(b.why) || "", ok: r.ok });
    return r.ok ? { ok: true, msg: r.msg + " See you next time, " + first + "." } : r;
  }
  if (x.live) return { ok: true, msg: "You're already clocked in (since " + hm(x.live.start) + ")." };
  if (Number(b.replace)) { const r = await coverAndStart(dev.school, (x as { emp: number }).emp, Number(b.replace), st.name, st.name); await audit("replaced someone on check-in tablet", { roster: Number(b.replace), was: (r as { was?: string }).was ?? "", ok: r.ok });
    return r.ok ? { ok: true, msg: r.msg + " Have a great shift, " + first + "!" } : r; }
  if (!x.shift) return { ok: false, error: "Deputy doesn't have a shift for you at " + (dev.school || "this school") + " today" + ((x as { away?: string }).away ? " (you're rostered at " + (x as { away?: string }).away + ")" : "") + ". If you're replacing someone, pick who; otherwise a manager can clock you in here." };
  const sh = x.shift; // the same call as the Toolkit's deputy_clock_in (links the timesheet to the rostered shift)
  const started = await startTs(x.emp, sh.unit, sh.roster);
  await forget(); const t = isTs(started, x.emp) ? started! : (await mine())[0]; // Deputy answers with the new timesheet; ask again only if it didn't
  await audit("clocked in on check-in tablet", { roster: sh.roster, timesheet: t ? Number(t.Id) : null, ok: !!t });
  return t ? { ok: true, msg: "Clocked in at " + hm(Number(t.StartTime) || Date.now() / 1000) + " for your " + hm(sh.start) + "–" + hm(sh.end) + " shift" + (sh.school ? " at " + sh.school : "") + ". Have a great shift, " + first + "!" }
    : { ok: false, error: "Deputy didn't confirm it. Clock in on the Deputy app." };
}

/** 9 Dec 2026: who to tell that someone has arrived: everyone clocked in at this school, and whoever is on an Admin shift now
 *  (rostered now or clocked in to an Admin area anywhere). First names, as AMA OS alerts are sent by first name. */
export async function staffOnNow(school: string) {
  const m = await meta(), d = await today(), now = Date.now() / 1000, U = new Map(m.units.map((u) => [u.id, u]));
  const here = (sc: string) => !!sc && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  const ids = new Set<number>();
  for (const t of d.ts) { if (!t.IsInProgress) continue; const u = U.get(Number(t.OperationalUnit)); if (u && (here(u.school) || /admin/i.test(u.name))) ids.add(Number(t.Employee)); }
  for (const r of d.ro) { const u = U.get(Number(r.OperationalUnit)); if (u && /admin/i.test(u.name) && Number(r.StartTime) <= now && Number(r.EndTime) >= now && r.Employee) ids.add(Number(r.Employee)); }
  return [...ids].map((id) => nk(m.names[String(id)] ?? "").split(" ")[0]).filter(Boolean);
}

/** 23 Dec 2026 (Tate): who is on the Admin desk right now (an Admin shift in progress, or rostered to Admin now). First names, like staffOnNow. */
export async function adminsOnNow() {
  const m = await meta(), d = await today(), now = Date.now() / 1000, U = new Map(m.units.map((u) => [u.id, u]));
  const ids = new Set<number>();
  for (const t of d.ts) { if (!t.IsInProgress) continue; const u = U.get(Number(t.OperationalUnit)); if (u && /admin/i.test(u.name)) ids.add(Number(t.Employee)); }
  for (const r of d.ro) { const u = U.get(Number(r.OperationalUnit)); if (u && /admin/i.test(u.name) && Number(r.StartTime) <= now && Number(r.EndTime) >= now && r.Employee) ids.add(Number(r.Employee)); }
  return [...ids].map((id) => nk(m.names[String(id)] ?? "").split(" ")[0]).filter(Boolean);
}

/** 13 Dec 2026 (Tate): Little Dragons teachers rostered at this school between two times today (for the double class alert): a shift at
 *  this school that overlaps the classes, held by someone tagged Little Dragons in Replacements (or with "little dragon" in the shift note).
 *  First names, like staffOnNow. */
export async function ldRostered(school: string, from: number, to: number) {
  const m = await meta(), d = await today(), U = new Map(m.units.map((u) => [u.id, u]));
  const tagged = new Set((await sql`select deputy_id from ama_os.staff_types where 'ld' = any(types)`).map((r) => Number(r.deputy_id)));
  const here = (sc: string) => !!sc && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  const ids = new Set<number>();
  for (const r of d.ro) { const u = U.get(Number(r.OperationalUnit)), e = Number(r.Employee); if (!e || !u || !here(u.school)) continue;
    if (Number(r.StartTime) > to || Number(r.EndTime) < from) continue;
    if (tagged.has(e) || /little dragon/i.test(s(r.Comment))) ids.add(e); }
  return [...ids].map((id) => nk(m.names[String(id)] ?? "").split(" ")[0]).filter(Boolean);
}

// ---------------- 9 Dec 2026 (Tate): managers clock other staff in and out on the tablet ----------------
// In the tablet's Staff menu (shared staff PIN) a manager sees who is rostered at this school today (and can find anyone else in Deputy),
// taps a person, picks their own name and enters their own AMA OS PIN. Managers: Admin or Management data permission, the
// "Clock staff in on the tablets" permission, or the pay approvers. A manager can clock someone in without a rostered shift
// (to this school's staff area) and can start the timesheet at the rostered start ("they forgot to clock in").
const BOSSES = ["mark", "sarah", "hakan", "ridvan", "busra"];
const sameSchool = (sc: string, school: string) => !!sc && !!school && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
export async function managerRows() {
  const r = await sql`select s.email, s.name, s.phone, array(select perm from ama_os.permissions p where p.email = s.email) as perms from ama_os.staff s where s.active and coalesce(s.phone, '') <> ''`;
  return r.filter((x) => { const pm = (x.perms ?? []) as string[]; return pm.includes("admin") || pm.includes("mgmt") || pm.includes("clockboss") || BOSSES.includes(nk(x.name).split(" ")[0]); })
    .map((x) => ({ key: s(x.email), name: s(x.name), phone: s(x.phone) })).sort((a, b) => a.name.localeCompare(b.name));
}
/** The Staff menu's list: everyone rostered at this school today or clocked in here, then the rest of Deputy to search. */
export async function clockList(school: string) {
  const m = await meta(), d = await today(), now = Date.now() / 1000, U = new Map(m.units.map((u) => [u.id, u]));
  const rows = new Map<number, { emp: number; name: string; can: "in" | "out"; when: string; since: string; area: string; over?: number; rEnd?: string }>();
  for (const t of d.ts) { if (!t.IsInProgress) continue; const u = U.get(Number(t.OperationalUnit)); if (!u || !sameSchool(u.school, school)) continue;
    const ro = d.ro.find((x) => Number(x.MatchedByTimesheet) === Number(t.Id)) ?? d.ro.find((x) => Number(x.Employee) === Number(t.Employee) && Number(x.StartTime) <= Number(t.StartTime) + 3 * 3600 && Number(x.EndTime) >= Number(t.StartTime));
    const rEnd = ro ? Number(ro.EndTime) : 0;
    rows.set(Number(t.Employee), { emp: Number(t.Employee), name: m.names[String(t.Employee)] ?? "Employee " + t.Employee, can: "out", when: "", since: hm(Number(t.StartTime)), area: u.name, over: overOf({ rEnd }), rEnd: rEnd ? hm(rEnd) : "" }); }
  for (const r of d.ro.slice().sort((a, b) => Number(a.StartTime) - Number(b.StartTime))) { const u = U.get(Number(r.OperationalUnit)), e = Number(r.Employee);
    if (!e || !u || !sameSchool(u.school, school) || rows.has(e) || Number(r.EndTime) < now - 3600) continue;
    const done = d.ts.some((t) => Number(t.Employee) === e && !t.IsInProgress && Number(r.MatchedByTimesheet) === Number(t.Id));
    rows.set(e, { emp: e, name: m.names[String(e)] ?? "Employee " + e, can: "in", when: (done ? "Done: " : "") + hm(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), since: "", area: u.name }); }
  const managers = (await managerRows()).map((x) => ({ key: x.key, name: x.name }));
  return { ok: true, people: [...rows.values()], everyone: m.people.filter((p) => !rows.has(p.id)).map((p) => ({ emp: p.id, name: p.name })), managers };
}
/** A manager clocks someone in or out: the manager's own AMA OS PIN, then Deputy. */
export async function clockFor(dev: { id: string; school: string; name: string }, b: Record<string, unknown>) { return say(await clockFor0(dev, b), await clockApp()); }
async function clockFor0(dev: { id: string; school: string; name: string }, b: Record<string, unknown>) {
  const lk = "clock_pinfail_" + dev.id, f = await sql`select data from ama_os.cache where key = ${lk} and at > now() - interval '10 minutes'`;
  if (f.length && Number((f[0].data as { n?: number }).n ?? 0) >= 6) return { ok: false, error: "Too many wrong PINs on this tablet. Wait 10 minutes." };
  const boss = (await managerRows()).find((x) => x.key === s(b.mgr)); if (!boss) return { ok: false, error: "Only managers can clock other people in." };
  const pin = s(b.pin).replace(/\D/g, ""); if (pin.length < 4) return { ok: false, pinError: "Enter your AMA OS PIN." };
  const sp = stateOfEmp(Number(b.emp), dev.school, true).catch((e) => ({ error: "Deputy didn't answer (" + String(e).slice(0, 80) + "). Try again." })); // read while the PIN is checked
  const p = await pinOk(boss.phone, pin);
  if (!p.ok) {
    await sql`insert into ama_os.cache (key, data, at) values (${lk}, ${sql.json({ n: 1 } as never)}, now()) on conflict (key) do update set data = jsonb_build_object('n', case when ama_os.cache.at > now() - interval '10 minutes' then coalesce((ama_os.cache.data->>'n')::int, 0) + 1 else 1 end), at = now()`;
    return { ok: false, pinError: p.error };
  }
  await sql`delete from ama_os.cache where key = ${lk}`;
  if (b.check) return { ok: true, checked: true }; // 9 Dec 2026 (Tate): the tablet checks the manager's PIN first, then asks the start and finish times
  const m = await meta(), emp = Number(b.emp), who = m.names[String(emp)]; if (!who) return { ok: false, error: "That person isn't in Deputy." };
  const x0 = await sp; if ("error" in x0) return { ok: false, error: String(x0.error) };
  const x = x0, first = who.split(" ")[0];
  const audit = (action: string, detail: Record<string, unknown>) =>
    sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${boss.name}, ${boss.key}, 'staff', ${action}, ${sql.json({ school: dev.school, device: dev.id, tablet: dev.name, employee: emp, name: who, ...detail } as never)})`.catch(() => {});
  const open = () => openTs(emp), app = await clockApp();
  if (s(b.op) === "out") {
    if (!("live" in x) || !x.live) return { ok: false, error: first + " isn't clocked in on Deputy." };
    const r = await clockOut(emp, x.live, s(b.why), boss.name, who);
    await audit("clocked someone out on check-in tablet", { timesheet: x.live.id, why: s(b.why) || "", ok: r.ok });
    return r.ok ? { ok: true, msg: r.msg + " Done by " + boss.name.split(" ")[0] + "." } : r;
  }
  if ("live" in x && x.live) return { ok: true, msg: first + " is already clocked in (since " + hm(x.live.start) + ")." };
  const sh = "shift" in x ? x.shift : null;
  if (Number(b.replace)) { const r = await coverAndStart(dev.school, emp, Number(b.replace), boss.name, who); await audit("clocked someone in on check-in tablet", { roster: Number(b.replace), replacing: (r as { was?: string }).was ?? "", ok: r.ok });
    return r.ok ? { ok: true, msg: String(r.msg).replace("The shift is now yours", "The shift is now " + first + "'s") + " Done by " + boss.name.split(" ")[0] + "." } : r; }
  let unit = sh?.unit ?? 0;
  if (!sh) { const us = m.units.filter((u) => sameSchool(u.school, dev.school)); const u = us.find((u) => /staff|instruct/i.test(u.name)) ?? us.find((u) => !/admin/i.test(u.name)) ?? us[0];
    if (!u) return { ok: false, error: "AMA OS couldn't find a Deputy area for " + dev.school + "." }; unit = u.id; }
  // 9 Dec 2026 (Tate): the manager can say when they started (didn't clock in on time) and, for an extra shift, when it finishes:
  // the extra shift is then made in Deputy (published, on the hub's Shift changes tab) and the timesheet linked to it
  const nowS = Math.floor(Date.now() / 1000), startAt = Math.floor(Number(b.startAt) || 0), until = Math.floor(Number(b.until) || 0);
  if (startAt && (startAt > nowS + 120 || startAt < nowS - 10 * 3600)) return { ok: false, error: "The start time has to be within the last 10 hours." };
  const from0 = startAt && startAt < nowS - 60 ? startAt : 0;
  let made = 0;
  if (!sh && until) {
    const st0 = from0 || nowS;
    if (until < nowS + 10 * 60) return { ok: false, error: "The finish time has to be later than now." };
    if (until - st0 > 14 * 3600) return { ok: false, error: "That shift would be over 14 hours. Check the times." };
    made = app === "matside" ? Number(await msJ(sql`select ama_ms.ms_add_shift(${emp}, ${unit}, ${st0}, ${until}, ${"Extra shift, approved by " + boss.name + " on the check-in tablet"}) as j`).catch((e) => { console.error("extra shift", String(e)); return 0; })) || 0
      : await addShift(boss.name, emp, unit, st0, until, "Extra shift, approved by " + boss.name + " on the check-in tablet", async (tab, kc, id, f) => {
      await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${boss.name})`; }).catch((e) => { console.error("extra shift", String(e)); return 0; });
  }
  const rid = sh ? sh.roster : made;
  const fixTo = from0 || (sh && s(b.from) === "roster" && sh.start < nowS && sh.start > nowS - 8 * 3600 ? sh.start : 0);
  const started = await startTs(emp, unit, rid, app === "matside" ? fixTo : 0, app === "matside" ? "Clocked in by " + boss.name + " on the check-in tablet" : ""); // Matside takes the earlier start at once
  await forget(); let t = isTs(started, emp) ? started! : (await open())[0];
  let note = "";
  if (t && fixTo && app !== "matside") { // they forgot to clock in: start at the time the manager gave (or the rostered start)
    try { await dep("resource/Timesheet/" + Number(t.Id), { method: "POST", body: JSON.stringify({ StartTime: fixTo }) }); t = { ...t, StartTime: fixTo }; }
    catch (e) { note = " Deputy wouldn't change the start time, so set it to " + hm(fixTo) + " when approving."; console.error("clock start time", String(e)); }
  }
  if (!sh && until && !made) note += " Deputy didn't make the shift, so add it in Deputy (finishing " + hm(until) + ").";
  await audit("clocked someone in on check-in tablet", { roster: rid || null, unrostered: !sh, added: made || null, until: until || null, startAt: from0 || null, from: s(b.from) || "now", timesheet: t ? Number(t.Id) : null, ok: !!t });
  return t ? { ok: true, msg: first + " is clocked in from " + hm(Number(t.StartTime) || Date.now() / 1000) + (sh ? " for " + hm(sh.start) + "–" + hm(sh.end) : made ? " until " + hm(until) + " (extra shift added in Deputy)" : " (no rostered shift, so a manager needs to check it)") + ". Done by " + boss.name.split(" ")[0] + "." + note }
    : { ok: false, error: "Deputy didn't confirm it. Clock them in in Deputy." };
}

/** 9 Dec 2026 (Tate): clock out, with the reason when it is past the rostered finish.
 *  forgot: the timesheet finishes at the rostered time. extended (a manager only): the Deputy shift is extended to now (AMA OS's
 *  extra time, logged on the hub's Shift changes tab) and they are clocked out now. */
// 2 Jan 2027: brk = the unpaid break minutes Deputy is told (the break recorded on the timesheet; before, always 0, which could lose it)
async function clockOut(emp: number, live: { id: number; start: number; unit: number; rid: number; rEnd: number; brk: Brk }, why: string, boss: string | null, who: string, where = "check-in tablet", brk = live.brk.mins) {
  const now = Math.floor(Date.now() / 1000), over = overOf(live);
  const ended = async () => !(await openTs(emp)).some((t) => Number(t.Id) === live.id), app = await clockApp();
  let extra = "";
  if (over && why === "extended" && boss && live.rid) {
    const mins = Math.min(240, Math.ceil((now - live.rEnd) / 60));
    const r = app === "matside" ? await msJ(sql`select ama_ms.ms_extend(${live.rid}, ${mins}) as j`).then((j) => ({ ok: !!(j as { ok?: boolean })?.ok, error: "" })).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }))
      : await extraTime({ name: boss }, { id: live.rid, mins, reason: "Hours extended, confirmed on the check-in tablet", asked: who }, async (tab, kc, id, f) => {
      await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${boss})`; }).catch((e) => ({ ok: false, error: String(e).slice(0, 120) }));
    extra = r.ok ? " Shift extended by " + mins + " min to " + hm(live.rEnd + mins * 60) + "." : " The shift couldn't be extended in Deputy (" + String((r as { error?: string }).error ?? "") + "): fix it when approving.";
  }
  if (app === "matside" && over && why === "forgot" && live.rEnd > live.start) { // finish at the rostered time, in one step
    await msJ(sql`select ama_ms.ms_end(${live.id}, ${live.rEnd}, ${"Forgot to clock out: finished at the rostered time (" + where + (boss ? ", " + boss : "") + ")"}) as j`); await forget();
    return { ok: true, msg: "Clocked out at your rostered finish, " + hm(live.rEnd) + "." };
  }
  const e = await endTs(live.id, brk);
  await forget();
  const done = !!e && Number(e.Id) === live.id && e.IsInProgress === false && Number(e.EndTime) > 0; // Deputy answers with the ended timesheet; ask again only if it didn't
  if (!done && !(await ended())) return { ok: false, error: "Deputy didn't confirm it. Clock out in the Deputy app." };
  if (over && why === "forgot" && live.rEnd > live.start) { // finish at the rostered time
    try { await dep("supervise/timesheet/update", { method: "POST", body: JSON.stringify({ intTimesheetId: live.id, intStartTimestamp: live.start, intEndTimestamp: live.rEnd, intMealbreakMinute: brk, intOpunitId: live.unit, strComment: "Forgot to clock out: finished at the rostered time (" + where + (boss ? ", " + boss : "") + ")" }) });
      const t2 = await dep("resource/Timesheet/" + live.id) as Record<string, unknown>;
      return { ok: true, msg: Number(t2?.EndTime) === live.rEnd ? "Clocked out at your rostered finish, " + hm(live.rEnd) + "." : "Clocked out. Deputy didn't take the " + hm(live.rEnd) + " finish, so a manager will fix it when approving." };
    } catch (e) { console.error("clock forgot", String(e)); return { ok: true, msg: "Clocked out. Deputy didn't take the " + hm(live.rEnd) + " finish, so a manager will fix it when approving." }; }
  }
  if (brk) { // did Deputy take the break off? (within 2 minutes)
    const t = done ? e! : await dep("resource/Timesheet/" + live.id).catch(() => null) as TS, off = t ? (Number(t.EndTime) - Number(t.StartTime)) / 60 - Number(t.TotalTime) * 60 : 0;
    extra += t && Math.abs(off - brk) <= 2 ? " Your " + brk + " minute break is recorded." : " Deputy may not have your " + brk + " minute break, so tell your manager.";
  }
  return { ok: true, msg: "Clocked out at " + hm(now) + "." + extra };
}

/** 2 Jan 2027 (Tate: "make it clock you out on Deputy, not open Deputy"): the signed-in person's own running Deputy timesheet, read fresh. */
async function mineNow(me: { email?: string }) {
  if (await clockApp() !== "deputy") return { bad: { ok: false, error: "The clock has moved to Matside. Reload this page." } };
  const r = await sql`select email, name from ama_os.staff where email = ${s(me.email)} and active limit 1`; if (!r.length) return { bad: { ok: false, error: "AMA OS couldn't find your staff record." } };
  const st: Staff = { key: s(r[0].email), name: s(r[0].name), phone: "" }, x = await stateOf(st, "", true); if ("error" in x) return { bad: { ok: false, deputy: true, error: s(x.error) } };
  return { st, emp: x.emp, live: x.live ?? null };
}
const homeLog = (st: Staff, action: string, detail: Record<string, unknown>) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${st.name}, ${st.key}, 'staff', ${action}, ${sql.json(detail as never)})`.catch(() => {});
const NO_ANSWER = { ok: false, deputy: true, error: "Deputy didn't answer. Try again, or do it in Deputy." };
/** Clock out on the shift card: ends the timesheet, as the check-in tablet does (no PIN: they are signed in). More than 10 minutes past the
 *  rostered finish it asks which first: forgot = finish at the rostered time; worked = finish now (the shift isn't extended, so the manager approves
 *  the extra). With a break rostered and none recorded it asks if they took it, so an unpaid break isn't paid, or a missed one docked. */
export async function selfOut(me: { email?: string }, why: string, took = "") {
  let st: Staff | null = null, id = 0, res: Record<string, unknown>;
  try {
    const x = await mineNow(me); if (x.bad) return x.bad; st = x.st; const live = x.live;
    if (!live) return { ok: true, already: true, msg: "You're already clocked out on Deputy." };
    id = live.id;
    if (live.brk.on) return { ok: false, error: "You're on a break. Finish your break first, then clock out." };
    if (live.brk.paid) return { ok: false, deputy: true, error: "You recorded a rest break in Deputy, so clock out there to keep it." };
    if (overOf(live) && why !== "forgot" && why !== "worked") return { ok: false, ask: true, rEnd: hm(live.rEnd), now: hm(Date.now() / 1000) };
    if (live.rBrk && !live.brk.mins && took !== "yes" && took !== "no") return { ok: false, askBreak: live.rBrk };
    const mins = live.brk.mins || (took === "yes" ? live.rBrk : 0);
    res = await clockOut(x.emp, live, why === "forgot" ? "forgot" : "", null, st.name, "AMA OS home page", mins);
    if (res.ok) res.at = new Date(why === "forgot" && overOf(live) && /rostered finish/.test(s(res.msg)) ? live.rEnd * 1000 : Date.now()).toISOString();
  } catch (e) { console.error("self clock out", String(e)); res = { ...NO_ANSWER }; }
  if (st) await homeLog(st, "clocked out on the home page", { timesheet: id, why, took, ok: !!res.ok });
  return res.ok ? res : { ...res, deputy: true };
}
/** Go on break / finish break on the shift card, for a shift with a break rostered. Deputy's one call turns the break on or off, so their
 *  timesheet is read first (a second tap never undoes the first) and again after, to be sure. */
export async function selfBreak(me: { email?: string }, on: boolean) {
  let st: Staff | null = null;
  try {
    const x = await mineNow(me); if (x.bad) return x.bad; st = x.st; const live = x.live, now = () => Math.floor(Date.now() / 1000);
    if (!live) return { ok: false, error: "You aren't clocked in on Deputy." };
    const done = (b: Brk) => ({ ok: true, on: b.on, since: b.on ? new Date((b.since || now()) * 1000).toISOString() : null, taken: b.on ? 0 : b.mins,
      msg: b.on ? "Your break started at " + hm(b.since || now()) + (live.rBrk ? ". It's " + live.rBrk + " minutes, so be back by " + hm((b.since || now()) + live.rBrk * 60) + "." : ".") : "Your break is finished" + (b.mins ? ": " + b.mins + " minutes." : ".") });
    if (live.brk.on === on) return done(live.brk);
    if (on && !live.rBrk) return { ok: false, error: "This shift doesn't have a break in Deputy. Ask a manager." };
    await dep("supervise/timesheet/pause", { method: "POST", body: JSON.stringify({ intTimesheetId: live.id, intMealbreakMinute: 0 }) });
    await forget();
    const t = await dep("resource/Timesheet/" + live.id) as Record<string, unknown>, b = breakOf(t ?? {}, now() + 5), ok = b.on === on;
    await homeLog(st, on ? "went on break on the home page" : "finished a break on the home page", { timesheet: live.id, ok, ...(ok ? {} : { slots: t?.Slots ?? null, meal: t?.MealbreakSlots ?? null, running: t?.IsInProgress ?? null }) });
    return ok ? done(b) : { ok: false, deputy: true, check: true, error: "Deputy didn't confirm your break. Check it in Deputy before you tap again." };
  } catch (e) { console.error("self break", String(e)); await forget(); if (st) await homeLog(st, "break on the home page", { on, ok: false }); return { ...NO_ANSWER, check: true, error: "Deputy didn't answer, so the break may or may not have changed. Check it in Deputy." }; }
}

/** 9 Dec 2026 (Tate): is this person working today? Rostered today or clocked in today in Deputy (first name, as AMA OS staff are
 *  mostly first names). Uses the shared 1-minute copy of today's roster. */
export async function workingToday(first: string) {
  const f = nk(first).split(" ")[0]; if (!f) return false;
  const m = await meta(), d = await today(); let ids = new Set(m.people.filter((p) => nk(p.name).split(" ")[0] === f).map((p) => p.id));
  if (!ids.size) { const e = await employeeOf(f); if (e) ids = new Set([e.id]); } // nicknames (Geri, Mady, Jinwoo)
  return d.ro.some((r) => ids.has(Number(r.Employee))) || d.ts.some((t) => ids.has(Number(t.Employee)));
}

/** 11 Dec 2026: when a staff text can go (hub staffTell_: rostered staff only get texts during their shift, 15 minutes either side;
 *  otherwise it waits for their next shift). Someone with no Deputy roster in the next week (Mark, Sarah) gets it now.
 *  Returns the time (ms) it can go: now, or the start of their next shift. */
export async function textTime(name: string): Promise<number> {
  const now = Date.now();
  try {
    if (await clockApp() === "matside") return now;
    const e = await employeeOf(name); if (!e) return now;
    const ro = await cached("roster7_" + e.id + "_" + ymd(new Date()), 900, async () => (await depQuery("Roster", {
      s1: { field: "Employee", type: "eq", data: e.id }, s2: { field: "Date", type: "ge", data: ymd(new Date()) },
      s3: { field: "Date", type: "le", data: ymd(new Date(now + 7 * 864e5)) } }) ?? []).map((r) => [Number(r.StartTime) * 1000, Number(r.EndTime) * 1000]));
    const spans = (ro as number[][]).filter((x) => x[0] > 0).sort((a, b) => a[0] - b[0]);
    if (!spans.length) return now;
    if (spans.some(([a, b]) => now >= a - 15 * 60000 && now <= b + 15 * 60000)) return now;
    const next = spans.find(([a]) => a > now);
    return next ? next[0] : now + 864e5; // rostered earlier this week but not again: hold a day, then it goes
  } catch (_) { return now; }
}

/** 12 Dec 2026 (Mark: "link to our new version of Deputy so swaps are accounted for live"): who is rostered at a school on a day (and,
 *  given a time, on at that time), from Matside when it's the live roster, else Deputy. First names, read fresh (swaps show at once). */
export async function rosteredAt(school: string, ymdDay: string, hm?: string, force?: App): Promise<string[]> {
  const a = force ?? await clockApp(), m = force === "matside" ? await msMeta() : force === "deputy" ? await depMeta() as Meta : await meta();
  const ro = a === "matside" ? ((await msJ(sql`select ama_ms.ms_today(${ymdDay}::date) as j`) as { ro?: Record<string, unknown>[] })?.ro ?? [])
    : await depQuery("Roster", { s1: { field: "Date", type: "eq", data: ymdDay } });
  const unitSchool: Record<string, string> = {}; m.units.forEach((u) => { unitSchool[String(u.id)] = u.school; });
  let at = 0; if (hm) { const [h, mi] = hm.split(":").map(Number); at = Math.floor(new Date(ymdDay + "T" + String(h).padStart(2, "0") + ":" + String(mi || 0).padStart(2, "0") + ":00+11:00").getTime() / 1000);
    const off = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", timeZoneName: "shortOffset" }).formatToParts(new Date(at * 1000)).find((p) => p.type === "timeZoneName")?.value ?? "GMT+11";
    if (/\+10/.test(off)) at += 3600; }
  const out = new Set<string>();
  for (const r of ro) {
    if (!r.Employee || (r.Published === false)) continue;
    const sc = unitSchool[String(r.OperationalUnit)] ?? ""; if (sc.toLowerCase() !== school.toLowerCase()) continue;
    if (at && !(Number(r.StartTime) - 1800 <= at && Number(r.EndTime) >= at)) continue; // on at the class (from 30 minutes before)
    const n = s(m.names[String(r.Employee)]); if (n) out.add(n.split(" ")[0]);
  }
  return [...out];
}
/** 12 Dec 2026: as rosteredAt, with each person's area (unit) name, e.g. to find the front desk. */
export async function rosteredUnitsAt(school: string, ymdDay: string, hm?: string, force?: App): Promise<{ first: string; unit: string }[]> {
  const a = force ?? await clockApp(), m = force === "matside" ? await msMeta() : force === "deputy" ? await depMeta() as Meta : await meta();
  const ro = a === "matside" ? ((await msJ(sql`select ama_ms.ms_today(${ymdDay}::date) as j`) as { ro?: Record<string, unknown>[] })?.ro ?? [])
    : await depQuery("Roster", { s1: { field: "Date", type: "eq", data: ymdDay } });
  const unitSchool: Record<string, string> = {}, unitName: Record<string, string> = {}; m.units.forEach((u) => { unitSchool[String(u.id)] = u.school; unitName[String(u.id)] = u.name; });
  let at = 0; if (hm) { const [h, mi] = hm.split(":").map(Number); at = Math.floor(new Date(ymdDay + "T" + String(h).padStart(2, "0") + ":" + String(mi || 0).padStart(2, "0") + ":00+11:00").getTime() / 1000);
    const off = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", timeZoneName: "shortOffset" }).formatToParts(new Date(at * 1000)).find((p) => p.type === "timeZoneName")?.value ?? "GMT+11";
    if (/\+10/.test(off)) at += 3600; }
  const out: { first: string; unit: string }[] = [];
  for (const r of ro) {
    if (!r.Employee || (r.Published === false)) continue;
    const sc = unitSchool[String(r.OperationalUnit)] ?? ""; if (sc.toLowerCase() !== school.toLowerCase()) continue;
    if (at && !(Number(r.StartTime) - 1800 <= at && Number(r.EndTime) >= at)) continue; // on at the class (from 30 minutes before)
    const n = s(m.names[String(r.Employee)]); if (n) out.push({ first: n.split(" ")[0], unit: unitName[String(r.OperationalUnit)] ?? "" });
  }
  return out;
}

/** 18 Dec 2026 (Tate: "a webhook for checking if an admin is clocked in at Marrickville"): who is clocked in right now at a school
 *  in an admin or front desk area, or is on the set list of admin people (ADMIN_ON_PEOPLE in Connections, first or full names),
 *  in Deputy and in Matside both. For GHL workflows (amaos-sync ?adminon=1&key=...). */
/** 20 Dec 2026 (Tate: "make the time in which it checks if admin is rostered faster"): who is clocked in, in Deputy, now. Asking takes about 3 seconds, so
 *  the every-minute job (amaos-dash refresh efcnext) keeps it ready. Up to 3 minutes old answers at once and is renewed behind it; older is asked for again. */
const admKey = () => "clk_on_" + ymd(new Date());
async function admAsk() { const d0 = ymd(new Date()), data = ((await depQuery("Timesheet", { s1: { field: "Date", type: "eq", data: d0 }, s2: { field: "IsInProgress", type: "eq", data: true } })) ?? []).filter((t) => !t.Discarded);
  await sql`insert into ama_os.cache (key, data, at) values (${admKey()}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return data; }
async function admNow(): Promise<Record<string, unknown>[]> {
  const hit = (await sql`select data, extract(epoch from now() - at)::float8 as age from ama_os.cache where key = ${admKey()}`)[0], age = hit ? Number(hit.age) : Infinity;
  if (age > 180) return await admAsk();
  if (age > 75) { const p = admAsk().catch((e) => console.log("who is on: " + e)); (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(p); }
  return hit.data as Record<string, unknown>[];
}
/** The every-minute job: 6am to 10pm Sydney time. Outside that it is asked for when someone rings. */
/** 21 Dec 2026 (Tate: "it took 30 seconds after calling AMA to get the phones here to ring"): GHL once held its webhook step 25 seconds after
 *  our answer. The Phone call workflow now reads a GHL custom value, "AMA admin on" (yes / no, Marrickville), kept up to date here every
 *  minute, so no outside call is made while the caller waits. Written when it changes, and at least every 10 minutes. */
/** 27 Dec 2026 (Tate): one custom value per school: "AMA admin on" (Marrickville), "AMA Sydenham admin on" (the Sydenham phone). */
export async function admGhl(on: boolean, label = "AMA admin on", ck = "adm_ghl") {
  const want = on ? "yes" : "no", last = (await sql`select data, at from ama_os.cache where key = ${ck}`)[0];
  if (last && (last.data as { v?: string }).v === want && Date.now() - new Date(last.at as string).getTime() < 10 * 60000) return;
  const { key } = await import("./keys.ts"), LOC = "mJHWOMMUzCTf7U6UVESA", H = { Authorization: "Bearer " + await key("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" };
  const base = "https://services.leadconnectorhq.com/locations/" + LOC + "/customValues";
  let id = s((last?.data as { id?: string } | undefined)?.id);
  if (!id) { const r = await fetch(base, { headers: H, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error("GHL custom values " + r.status);
    id = s(((await r.json()).customValues ?? []).find((c: { name?: string }) => s(c.name).toLowerCase() === label.toLowerCase())?.id); }
  const r = await fetch(id ? base + "/" + id : base, { method: id ? "PUT" : "POST", headers: H, body: JSON.stringify({ name: label, value: want }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("GHL custom value " + r.status + " " + (await r.text()).slice(0, 120));
  if (!id) id = s((await r.json()).customValue?.id);
  await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json({ v: want, id } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
}
/** 27 Dec 2026 (Tate: the desk phone log): who was on the desk at each school and from when, kept only when it changes (60 days), so the weekly
 *  report can say which school answered a call. */
export async function admLog(school: string, names: string[]) {
  const k = "adm_log", d = (await sql`select data from ama_os.cache where key = ${k}`)[0]?.data as { l?: { t: number; s: string; n: string[] }[] } | undefined, l = d?.l ?? [];
  const now = [...new Set(names)].sort(), last = [...l].reverse().find((x) => x.s === school);
  if (last && last.n.join("|") === now.join("|")) return;
  const keep = [...l.filter((x) => x.t > Date.now() - 60 * 864e5), { t: Date.now(), s: school, n: now }].slice(-5000);
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ l: keep } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
}
/** Who was on the desk at a school at time t (from admLog). */
export function admAt(l: { t: number; s: string; n: string[] }[], school: string, t: number) { let n: string[] = []; for (const x of l) { if (x.t > t) break; if (x.s === school) n = x.n; } return n; }
export async function admWarm() { const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date())) % 24;
  await adminOn("Marrickville").then(async (x) => { if (x.people.length || !x.errors.length) { await admLog("Marrickville", x.people.map((p) => p.name)); return admGhl(x.people.length > 0); } }).catch((e) => console.log("admin on to GHL: " + String(e).slice(0, 160)));
  // 27 Dec 2026 (Tate: "a phone at Sydenham which needs to ring as well, but only if an admin or a person on the list is clocked in")
  await adminOn("Sydenham").then(async (x) => { if (x.people.length || !x.errors.length) { await admLog("Sydenham", x.people.map((p) => p.name)); return admGhl(x.people.length > 0, "AMA Sydenham admin on", "adm_ghl_syd"); } }).catch((e) => console.log("Sydenham admin on to GHL: " + String(e).slice(0, 160)));
  await import("./ghlbrief.ts").then(async (G) => { await G.briefField(); await G.briefClear(); }).catch((e) => console.log("call brief: " + String(e).slice(0, 160)));
  // 21 Dec 2026 (Tate): a missed-call card comes off once staff answer that caller, even if GHL's "staff answered" webhook hangs (voicemissedcall.ts)
  await import("./texts.ts").then((T) => T.callProbe()).then(() => import("./voicemissedcall.ts")).then(async (V) => { const n = await V.answeredSweep(), v = await V.voicemailSweep().catch((e) => { console.log("voicemail: " + String(e).slice(0, 120)); return 0; }); await V.unansweredText().catch((e) => console.log("unanswered text: " + String(e).slice(0, 120))); if (n) console.log("answered: " + n + " card(s)"); if (v) console.log("voicemail: " + v + " to My Day"); }).catch((e) => console.log("answered: " + String(e).slice(0, 160)));
  if (h < 6 || h >= 22) return;
  await admAsk().catch((e) => console.log("who is on: " + e));
  // 20 Dec 2026 (Tate: "calls still take a while to answer"): the first lookup after a quiet spell or a deploy took 4 seconds, waking two copies: GHL's requests land in
  // Ohio, which hands them to Sydney. A knock on Ohio's door each minute keeps both awake.
  const base = Deno.env.get("SUPABASE_URL"); if (base) await fetch(base + "/functions/v1/amaos-sync?adminon=1&ping=1", { headers: { "x-region": "us-east-2" } }).then((r) => r.text()).catch((e) => console.log("ping: " + e)); }
// 20 Dec 2026 (Tate): ADMIN_ON_FORCE ('yes' | 'no', anything else = the real check) is Tate's test switch in Connections; every call check
// (the GHL link, Kate putting a caller through) gets that answer. real = true skips it (the Connections panel shows the real state too).
/** 21 Dec 2026 (Tate: "breaks count as out"): a Deputy timesheet whose break has started and not ended. Deputy keeps breaks in the
 *  timesheet's Slots (a break slot: type "B" / named a break, with a start and no end yet, or an end still to come) and, in some accounts,
 *  in MealbreakSlots as "start-end" pairs of Unix times ("start-" while the break is running). Matside has no breaks. */
const onBreak = (t: Record<string, unknown>, now: number) => breakOf(t, now).on; // 2 Jan 2027: one reader of Deputy breaks (depshift.ts)
export async function adminOn(school: string, real = false): Promise<{ school: string; people: { name: string; area: string; since: string; app: string }[]; errors: string[]; forced?: string }> {
  const rr = await sql`select name, value from ama_os.connections where name in ('ADMIN_ON_PEOPLE', 'ADMIN_ON_FORCE')`.catch(() => []);
  const force = s(rr.find((x) => x.name === "ADMIN_ON_FORCE")?.value).toLowerCase(), r = rr.filter((x) => x.name === "ADMIN_ON_PEOPLE");
  if (!real && (force === "yes" || force === "no"))
    return { school, people: force === "yes" ? [{ name: "Test switch", area: "Always yes", since: hm(Date.now() / 1000), app: "AMA OS" }] : [], errors: [], forced: force };
  let list: string[] = []; try { const v = JSON.parse(s(r[0]?.value || "[]")); list = (Array.isArray(v) ? v : []).map(nk).filter(Boolean); } catch { list = s(r[0]?.value).split(",").map(nk).filter(Boolean); }
  const listed = (name: string) => { const n = nk(name); return !!n && list.some((x) => x === n || (!x.includes(" ") && n.split(" ")[0] === x)); };
  const here = (sc: string) => !!sc && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  const d0 = ymd(new Date()), now = Date.now() / 1000, out: { name: string; area: string; since: string; app: string }[] = [], errors: string[] = [];
  const read = async (app: App) => {
    const [m, dts] = app === "matside" ? [await msMeta(), []] : await Promise.all([cachedNow("clk_meta", 600, () => depMeta()) as Promise<Meta>, admNow()]);
    const ts = app === "matside" ? ((await msJ(sql`select ama_ms.ms_today(${d0}::date) as j`) as { ts?: Record<string, unknown>[] }).ts ?? [])
      : dts;
    const U = new Map(m.units.map((u) => [u.id, u]));
    for (const t of ts) { if (!t.IsInProgress || Number(t.StartTime) > now + 60 || onBreak(t, now)) continue; const u = U.get(Number(t.OperationalUnit)), name = s(m.names[String(t.Employee)]);
      if (!u || !here(u.school)) continue;
      if (/admin|front ?desk|reception|office/i.test(u.name) || listed(name)) out.push({ name, area: u.name, since: hm(Number(t.StartTime)), app: appName(app) }); }
  };
  await Promise.all((["deputy", "matside"] as App[]).map((a) => read(a).catch((e) => { errors.push(appName(a) + ": " + String((e as Error).message ?? e).slice(0, 80)); })));
  const seen = new Set<string>(), people = out.filter((p) => { const k = nk(p.name); if (seen.has(k)) return false; seen.add(k); return true; });
  return { school, people, errors };
}
