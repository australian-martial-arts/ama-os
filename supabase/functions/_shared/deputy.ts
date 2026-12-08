// 8 Dec 2026 (Mark): Deputy for AMA OS, using the project's DEPUTY_TOKEN secret (a permanent token, the same one the Toolkit can use).
// AMA OS never refreshes the Toolkit's own Deputy sign-in (public.cb_deputy_auth): two systems renewing one sign-in would break it.
import { key } from "./keys.ts";

const DEFAULT_HOST = "748e6a11114707.au.deputy.com";

export async function deputyConnected() { return !!(await key("DEPUTY_TOKEN")); }

/** One Deputy API call (path after /api/v1/). Tries "Bearer" then "OAuth" (Deputy accepts one or the other depending on the install). 20-second limit. */
export async function dep(path: string, init: RequestInit = {}): Promise<unknown> {
  const tok = (await key("DEPUTY_TOKEN")).replace(/^(Bearer|OAuth)\s+/i, "");
  if (!tok) throw new Error("Deputy isn't connected to AMA OS (no DEPUTY_TOKEN secret).");
  const host = ((await key("DEPUTY_HOST")) || DEFAULT_HOST).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const go = (scheme: string) => fetch("https://" + host + "/api/v1/" + path, { ...init, signal: AbortSignal.timeout(20000),
    headers: { Authorization: scheme + " " + tok, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) } });
  let r = await go("Bearer");
  if (r.status === 401 || r.status === 403) r = await go("OAuth");
  const t = await r.text(); let j: unknown = t; try { j = JSON.parse(t); } catch (_) { /* text */ }
  if (!r.ok) throw new Error("Deputy " + r.status + ": " + String(typeof j === "string" ? j : JSON.stringify(j)).slice(0, 160));
  return j;
}
/** Deputy QUERY on a resource (read only). */
export async function depQuery(resource: string, search: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return await dep("resource/" + resource + "/QUERY", { method: "POST", body: JSON.stringify({ search, max: 500, ...extra }) }) as Record<string, unknown>[];
}

/** Every page of a Deputy QUERY (500 a page, like the hub's deputyQuery_). */
export async function depAll(resource: string, search: Record<string, unknown> = {}, max = 5000) {
  let out: Record<string, unknown>[] = [], start = 0;
  for (;;) { const page = await depQuery(resource, search, { start }); out = out.concat(page ?? []); if (!page || page.length < 500 || out.length >= max) break; start += 500; }
  return out;
}

// ---------------- Leave for Approvals (hub payLeave_ + the leave/cover part of myApprovals_) ----------------
const TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const fmtDay = (d: string) => d ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(d)).replace(",", "") : "";
const hm = (u: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const payFmt = (u: number) => fmtDay(new Date(u * 1000).toISOString()) + ", " + hm(u); // hub payFmt_ "EEE d MMM, h:mma"
type Unit = { id: number; name: string; school: string; co: number };
let META: { at: number; names: Record<string, string>; school: Record<string, string>; rules: Record<string, string>; units: Unit[]; people: { id: number; name: string }[]; schools: { id: number; name: string }[] } | null = null;
async function meta() { // hub payMeta_ + payLeaveRules_ (10 minutes)
  if (META && Date.now() - META.at < 600000) return META;
  const [cos, units, emps, rules] = await Promise.all([dep("resource/Company"), dep("resource/OperationalUnit"), depAll("Employee", { s1: { field: "Active", type: "eq", data: true } }), dep("resource/LeaveRules")]) as Record<string, unknown>[][];
  const co: Record<string, string> = {}; cos.forEach((c) => { if (c.Active !== false) co[String(c.Id)] = String(c.CompanyName).replace(/^Australian Martial Arts Academy\s*/, "") || String(c.CompanyName); });
  const school: Record<string, string> = {}, ulist: Unit[] = [];
  units.forEach((u) => { if (co[String(u.Company)] && u.Active !== false) { school[String(u.Id)] = co[String(u.Company)]; ulist.push({ id: Number(u.Id), name: String(u.OperationalUnitName).replace(/^Australian Martial Arts Academy\s*/, "") || "General", school: co[String(u.Company)], co: Number(u.Company) }); } });
  const people = emps.map((e) => ({ id: Number(e.Id), name: String(e.DisplayName) })).sort((a, b) => a.name.localeCompare(b.name));
  const names: Record<string, string> = {}; emps.forEach((e) => { names[String(e.Id)] = String(e.DisplayName); });
  const rl: Record<string, string> = {}; rules.forEach((r) => { rl[String(r.Id)] = String(r.Name).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+-\s+Leave$/, "").trim(); });
  const schools = Object.keys(co).map(Number).sort((a, b) => a - b).map((k) => ({ id: k, name: co[String(k)] }));
  META = { at: Date.now(), names, school, rules: rl, units: ulist, people, schools }; return META;
}
let LEAVE: { at: number; items: Record<string, unknown>[] } | null = null;
/** The leave and cover items the hub's Approvals shows (Deputy leave ending today or later: awaiting approval, or approved with rostered shifts to cover). 2 minutes. */
export async function leaveApprovalItems(): Promise<Record<string, unknown>[]> {
  if (LEAVE && Date.now() - LEAVE.at < 120000) return LEAVE.items;
  const now = new Date(), today = ymd(now), to = ymd(new Date(now.getTime() + 150 * 864e5));
  const [m, lv, ro] = await Promise.all([meta(), depAll("Leave", { s1: { field: "DateEnd", type: "ge", data: today } }), depAll("Roster", { s1: { field: "Date", type: "ge", data: today }, s2: { field: "Date", type: "le", data: to } })]);
  const rows = lv.filter((l) => String(l.DateStart).slice(0, 10) <= to).map((l) => {
    const sD = new Date(String(l.DateStart || l.Start)), eD = new Date(String(l.DateEnd || l.End)), sU = sD.getTime() / 1000, eU = eD.getTime() / 1000 + 86399;
    const clash = ro.filter((r) => r.Employee === l.Employee && Number(r.StartTime) <= eU && Number(r.EndTime) >= sU).map((r) => ({ when: payFmt(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), school: m.school[String(r.OperationalUnit)] ?? "" }));
    return { id: String(l.Id), who: m.names[String(l.Employee)] || String(l.EmployeeName ?? "") || "Employee " + l.Employee, status: Number(l.Status), type: m.rules[String(l.LeaveRule)] || "Leave type " + l.LeaveRule,
      start: ymd(sD), end: ymd(eD), comment: String(l.Comment ?? ""), clash };
  }).sort((a, b) => (a.status === 0 ? 0 : 1) - (b.status === 0 ? 0 : 1) || a.start.localeCompare(b.start));
  const out: Record<string, unknown>[] = [];
  for (const l of rows) {
    if (l.end < today) continue;
    if (l.status === 0) out.push({ kind: "leave", id: l.id, area: "Leave", title: l.who + ": " + l.type, school: "", detail: fmtDay(l.start) + (l.end && l.end !== l.start ? " to " + fmtDay(l.end) : "") + (l.comment ? '. "' + l.comment.slice(0, 160) + '"' : "") + (l.clash.length ? ". " + l.clash.length + " shift(s) to cover." : ""), age: null, open: "Open leave" });
    else if (l.status === 1 && l.clash.length) out.push({ kind: "cover", id: l.id, area: "Cover", title: l.who + " is on leave", school: l.clash[0]?.school ?? "", detail: l.clash.map((c) => c.when + (c.school ? " at " + c.school : "")).join("; ") + " still need cover.", age: null, open: "Find cover" });
  }
  LEAVE = { at: Date.now(), items: out }; return out;
}

// ---------------- Extra shifts list (hub osHub_ act list / count, "Shift offers" tab + Deputy open shifts) ----------------
const SHIFTOFF = { tab: "Shift offers", parts: ["Morning", "Afternoon", "All day"] };
const PAYWHO = ["mark", "sarah", "hakan", "ridvan", "busra"]; // hub PAYTILE.who (payCan_)
const str = (v: unknown) => String(v ?? "");
const local = (u: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(u * 1000)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
const atFmt = (v: unknown, withTime: boolean) => { const t = str(v); if (!/^\d{4}-\d{2}-\d{2}T/.test(t)) return t; const d = new Date(t);
  const day = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(d);
  return withTime ? day + " " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, "").toUpperCase() : day; };
export let RAW1: unknown = null;
let OPEN: { at: number; v: Record<string, unknown>[] } | null = null;
async function openShifts(units: Unit[]) { // hub osOpen_ (5 minutes)
  if (OPEN && Date.now() - OPEN.at < 300000) return OPEN.v;
  const U = new Map(units.map((u) => [u.id, u])), now = new Date(), nowS = Math.floor(now.getTime() / 1000);
  const ro = await depAll("Roster", { s1: { field: "Date", type: "ge", data: ymd(now) }, s2: { field: "Date", type: "le", data: ymd(new Date(now.getTime() + 42 * 864e5)) } });
  const v = ro.filter((r) => !r.Employee && Number(r.StartTime) > nowS && U.has(Number(r.OperationalUnit))).map((r) => { const u = U.get(Number(r.OperationalUnit))!, st = Number(r.StartTime), en = Number(r.EndTime);
    return { id: Number(r.Id), date: local(st).slice(0, 10), when: payFmt(st) + "–" + hm(en), school: u.school, area: u.name, unit: u.id, start: local(st), end: local(en) } as Record<string, unknown>; })
    .sort((a, b) => str(a.start) < str(b.start) ? -1 : 1);
  OPEN = { at: Date.now(), v }; return v;
}
type Tab = (source: string, keyCol: string) => Promise<(Record<string, unknown> & { _row: number })[]>;
export async function shiftsList(who: { name: string; first: string }, tab: Tab, day: (v: unknown) => string, act = "list") {
  const boss = PAYWHO.includes(who.first), today = ymd(new Date());
  const raw = await tab(SHIFTOFF.tab, "Id"); RAW1 = raw[0] ?? null;
  const rows = raw.map((r) => ({ row: r._row, id: str(r["Id"]), at: atFmt(r["At"], true), person: str(r["Person"]), emp: Number(r["Deputy id"]) || 0, date: /^\d{4}-\d{2}-\d{2}T/.test(str(r["Date"])) ? day(r["Date"]) : str(r["Date"]).slice(0, 10), school: str(r["School"]),
    part: str(r["Part"]), start: str(r["Start"]).replace(/^'/, "").slice(0, 5), end: str(r["End"]).replace(/^'/, "").slice(0, 5), note: str(r["Note"]), status: str(r["Status"]), kind: str(r["Kind"]) || "offer", open: Number(r["Open shift id"]) || 0, by: str(r["Decided by"]),
    byAt: atFmt(r["Decided at"], false), rid: str(r["Deputy roster id"]), logged: str(r["Logged by"]) })).filter((o) => o.id);
  if (act === "count") return { ok: true, n: boss ? rows.filter((o) => o.status === "Offered" && o.date >= today).length : null };
  const m = await meta(), nm = who.name.trim().toLowerCase(), first = nm.split(/\s+/)[0];
  let me = m.people.find((x) => x.name.toLowerCase() === nm) ?? null;
  if (!me) { const f = m.people.filter((x) => x.name.toLowerCase().split(/\s+/)[0] === first); if (f.length === 1) me = f[0]; }
  const schools: string[] = []; m.units.forEach((u) => { if (!schools.includes(u.school)) schools.push(u.school); });
  let open: Record<string, unknown>[] = []; try { open = (await openShifts(m.units)).map((x) => ({ ...x })); } catch { /* Deputy busy */ }
  const mine = me ? rows.filter((o) => o.emp === me!.id && (o.date >= today || o.status === "Offered")).slice(-30) : [];
  open.forEach((x) => { x.mine = !!(me && rows.some((o) => o.open === x.id && o.emp === me!.id && o.status === "Offered")); x.hands = rows.filter((o) => o.open === x.id && o.status === "Offered").length; });
  const out: Record<string, unknown> = { ok: true, copied: rows.length, boss, me: me ? me.name : "", schools, parts: SHIFTOFF.parts, mine: mine.reverse(), open };
  if (boss) {
    out.queue = rows.filter((o) => o.status === "Offered" && o.date >= today).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1);
    out.done = rows.filter((o) => o.status !== "Offered" && o.date >= today).slice(-15).reverse();
    out.units = m.units.map((u) => ({ id: u.id, name: u.name, school: u.school }));
    out.people = m.people;
  }
  return out;
}

// ---------------- Leave approve / decline (hub payLeaveAct_), written to Deputy by AMA OS ----------------
const LEAVE_ST: Record<number, string> = { 0: "Awaiting approval", 1: "Approved", 2: "Declined", 3: "Cancelled" };
/** Approve or decline a Deputy leave request, then log it on the hub's "Shift changes" tab (through the outbox) like the hub does. */
export async function leaveAct(who: { name: string }, b: Record<string, unknown>, queue: (tab: string, keyCol: string, id: string, fields: Record<string, unknown>) => Promise<void>) {
  const st = b.action === "approve" ? 1 : b.action === "decline" ? 2 : -1; if (st < 0) return { ok: false, error: "Unknown action." };
  const note = str(b.comment).trim().slice(0, 300) || (st === 1 ? "Approved" : "Declined") + " by " + (who.name || "manager");
  const id = Number(b.id); if (!id) return { ok: false, error: "Leave request not found in Deputy." };
  const l = await dep("resource/Leave/" + id) as Record<string, unknown>; if (!l || !l.Id) return { ok: false, error: "Leave request not found in Deputy." };
  await dep("resource/Leave/" + id, { method: "POST", body: JSON.stringify({ Status: st, ApprovalComment: note }) });
  const l2 = await dep("resource/Leave/" + id) as Record<string, unknown>, okd = Number(l2?.Status) === st;
  const m = await meta().catch(() => null);
  await queue("Shift changes", "Deputy roster id", String(id), { At: { $date: new Date().toISOString() }, By: who.name || "?", Action: st === 1 ? "Leave approved" : "Leave declined", Person: m?.names[String(l.Employee)] ?? "", School: "",
    Shift: str(l.DateStart).slice(0, 10) + " to " + str(l.DateEnd).slice(0, 10), Change: LEAVE_ST[st], Reason: note, Result: okd ? "Saved in Deputy (AMA OS)" : "Deputy did not confirm" }).catch(() => {});
  LEAVE = null;
  return okd ? { ok: true, native: true } : { ok: false, error: "Deputy did not save it. Approve or decline in Deputy (Me, Needs approval)." };
}

// ---------------- Roster (hub payRoster_): Deputy roster and timesheets for a week ----------------
const addDay = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export async function rosterWeek(b: Record<string, unknown>) {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(str(b.from)) ? str(b.from) : ymd(new Date());
  const days = Math.min(14, Math.max(1, Number(b.days) || 7)), to = addDay(from, days - 1);
  const range = { s1: { field: "Date", type: "ge", data: from }, s2: { field: "Date", type: "le", data: to } };
  const [m, ro, ts0] = await Promise.all([meta(), depAll("Roster", range), depAll("Timesheet", range)]);
  const ts = ts0.filter((t) => !t.Discarded), U = new Map(m.units.map((u) => [u.id, u])), T = new Map(ts.map((t) => [Number(t.Id), t])), used = new Set<number>();
  const tsOf = (t: Record<string, unknown>) => ({ id: Number(t.Id), start: Number(t.StartTime), end: t.IsInProgress ? 0 : Number(t.EndTime), live: !!t.IsInProgress, ok: !!t.TimeApproved, hrs: Number(t.TotalTime) || 0 });
  const nm = (e: unknown) => m.names[String(e)] || "Employee " + e;
  const shifts: Record<string, unknown>[] = ro.map((r) => {
    const u = U.get(Number(r.OperationalUnit)), t = r.MatchedByTimesheet ? T.get(Number(r.MatchedByTimesheet)) : undefined; if (t) used.add(Number(t.Id));
    return { id: Number(r.Id), emp: Number(r.Employee) || 0, who: r.Employee ? nm(r.Employee) : "Open shift", start: Number(r.StartTime), end: Number(r.EndTime), day: local(Number(r.StartTime)).slice(0, 10),
      hrs: Number(r.TotalTime) || 0, brk: Math.max(0, Math.round(((Number(r.EndTime) - Number(r.StartTime)) / 3600 - (Number(r.TotalTime) || 0)) * 60)), unit: Number(r.OperationalUnit), area: u?.name ?? "", school: u?.school ?? "",
      published: !!r.Published, note: str(r.Comment), ts: t ? tsOf(t) : null };
  });
  ts.forEach((t) => { if (used.has(Number(t.Id))) return; const u = U.get(Number(t.OperationalUnit));
    shifts.push({ id: 0, emp: Number(t.Employee), who: nm(t.Employee), start: Number(t.StartTime), end: t.IsInProgress ? 0 : Number(t.EndTime), day: local(Number(t.StartTime)).slice(0, 10),
      hrs: Number(t.TotalTime) || 0, brk: 0, unit: Number(t.OperationalUnit), area: u?.name ?? "", school: u?.school ?? "", published: true, note: "", unrostered: true, ts: tsOf(t) }); });
  shifts.sort((a, c) => Number(a.start) - Number(c.start) || str(a.who).localeCompare(str(c.who)));
  return { ok: true, from, to, now: Math.floor(Date.now() / 1000), shifts, people: m.people, units: m.units, schools: m.schools };
}

// ---------------- Roster changes written to Deputy by AMA OS (hub payShiftSave_ / payShiftDelete_) ----------------
type Queue = (tab: string, keyCol: string, id: string, fields: Record<string, unknown>) => Promise<void>;
/** "yyyy-MM-ddTHH:mm" in Sydney time -> unix seconds (hub payLocal_). */
function localUnix(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s); if (!m) return NaN;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 1000;
  const off = (u: number) => { const l = local(u); return (Date.UTC(+l.slice(0, 4), +l.slice(5, 7) - 1, +l.slice(8, 10), +l.slice(11, 13), +l.slice(14, 16)) / 1000) - u; };
  let u = guess - off(guess); u = guess - off(u); return u;
}
const brkOf = (r: Record<string, unknown>) => Math.max(0, Math.round(((Number(r.EndTime) - Number(r.StartTime)) / 3600 - (Number(r.TotalTime) || 0)) * 60));
async function getRoster(id: number) { const r = await dep("resource/Roster/" + id) as Record<string, unknown>; if (!r || !r.Id) throw new Error("Shift " + id + " not found in Deputy"); return r; }
async function putRoster(o: { id: number; start: number; end: number; emp: number; unit: number; brk: number; note: string }) {
  const body: Record<string, unknown> = { intStartTimestamp: o.start, intEndTimestamp: o.end, intRosterEmployee: o.emp || 0, intOpunitId: o.unit, intMealbreakMinute: o.brk || 0, strComment: o.note || "", blnPublish: 1, blnForceOverwrite: 1 };
  if (o.id) body.intRosterId = o.id;
  return await dep("supervise/roster", { method: "POST", body: JSON.stringify(body) }) as Record<string, unknown>;
}
const logShift = (q: Queue, who: string, action: string, person: string, school: string, shift: string, change: string, reason: string, rid: unknown, result: string) =>
  q("Shift changes", "Deputy roster id", String(rid ?? ""), { At: { $date: new Date().toISOString() }, By: who || "?", Action: action, Person: person, School: school, Shift: shift, Change: change, Reason: reason, Result: result }).catch(() => {});
export async function shiftSave(who: { name: string }, b: Record<string, unknown>, q: Queue) {
  const m = await meta(), U = new Map(m.units.map((u) => [u.id, u])), N = (e: unknown) => m.names[String(e)];
  const start = localUnix(str(b.start)), end = localUnix(str(b.end));
  if (!(end > start)) return { ok: false, error: "The finish time must be after the start time." };
  if (end - start > 14 * 3600) return { ok: false, error: "That shift is over 14 hours. Check the times." };
  const unit = Number(b.unit), emp = Number(b.emp) || 0, u = U.get(unit); if (!u) return { ok: false, error: "Pick a school and area." };
  const reason = str(b.reason).trim().slice(0, 300);
  let before: Record<string, unknown> | null = null;
  if (b.id) { before = await getRoster(Number(b.id)); if (!reason) return { ok: false, error: 'Add a reason for the change (for example "Phu covering for Lincoln").' }; }
  const brk = b.brk != null && b.brk !== "" ? Math.max(0, Math.min(120, Number(b.brk) || 0)) : (before ? brkOf(before) : 0);
  const note = str(b.note != null ? b.note : (before ? before.Comment ?? "" : "")).slice(0, 500);
  const r = await putRoster({ id: b.id ? Number(b.id) : 0, start, end, emp, unit, brk, note });
  const rid = (r && (r.Id || r.id)) || b.id || "";
  const shiftTxt = payFmt(start) + " to " + hm(end);
  let change = "New shift";
  if (before) {
    const bits: string[] = [];
    if ((Number(before.Employee) || 0) !== emp) bits.push((N(before.Employee) || "Open shift") + " → " + (N(emp) || "Open shift"));
    if (Number(before.StartTime) !== start || Number(before.EndTime) !== end) bits.push(payFmt(Number(before.StartTime)) + "–" + hm(Number(before.EndTime)) + " → " + hm(start) + "–" + hm(end));
    if (Number(before.OperationalUnit) !== unit) bits.push((U.get(Number(before.OperationalUnit))?.school ?? "?") + " → " + u.school + " " + u.name);
    change = bits.join("; ") || "No change";
  }
  await logShift(q, who.name, before ? "Changed shift" : "Added shift", N(emp) || "Open shift", u.school, shiftTxt, change, reason, rid, "Saved and published in Deputy (AMA OS)");
  OPEN = null; LEAVE = null;
  return { ok: true, id: rid, change, native: true };
}
export async function shiftDelete(who: { name: string }, b: Record<string, unknown>, q: Queue) {
  const reason = str(b.reason).trim(); if (!reason) return { ok: false, error: "Add a reason for removing the shift." };
  const r = await getRoster(Number(b.id)), m = await meta(), U = new Map(m.units.map((u) => [u.id, u]));
  if (r.MatchedByTimesheet) return { ok: false, error: "Someone has already clocked on for this shift, so it cannot be removed. Edit the timesheet in Deputy instead." };
  await dep("supervise/roster/discard", { method: "POST", body: JSON.stringify({ intRosterArray: [r.Id] }) });
  let gone = false; try { const chk = await dep("resource/Roster/" + r.Id) as Record<string, unknown>; gone = !chk || !chk.Id; } catch (e) { gone = /404|not found/i.test(String(e)); }
  await logShift(q, who.name, "Removed shift", m.names[String(r.Employee)] || "Open shift", U.get(Number(r.OperationalUnit))?.school ?? "", payFmt(Number(r.StartTime)) + " to " + hm(Number(r.EndTime)), "Removed", reason, r.Id, gone ? "Removed from Deputy (AMA OS)" : "Deputy did not confirm");
  OPEN = null; LEAVE = null;
  return gone ? { ok: true, native: true } : { ok: false, error: "Deputy did not remove the shift. Remove it in Deputy (Schedule)." };
}

// ---------------- Leave screen (hub payLeave_), closed dates (payClosed_ list) and cover assign (payCoverSet_) ----------------
const HEADLV = { who: ["mark", "sarah", "hakan", "busra"], rules: [{ id: 1, name: "Annual leave" }, { id: 2, name: "Unpaid leave" }, { id: 8, name: "Long service leave" }, { id: 9, name: "Time off in lieu" }, { id: 10, name: "Other paid leave" }] };
export async function closedMap(tab: Tab, day: (v: unknown) => string) {
  const map: Record<string, string> = {};
  for (const r of await tab("Closed dates", "Date")) { const v = str(r["Date"]).trim(), d = /^\d{4}-\d{2}-\d{2}T/.test(v) ? day(v) : v; if (/^\d{4}-\d{2}-\d{2}$/.test(d)) map[d] = str(r["Reason"]) || "Closed"; }
  return map;
}
export async function closedList(tab: Tab, day: (v: unknown) => string) {
  const map = await closedMap(tab, day), today = ymd(new Date());
  return { ok: true, closed: map, list: Object.keys(map).filter((d) => d >= today).sort().map((d) => ({ date: d, reason: map[d] })) };
}
const hm12 = (t: string) => { const h = +t.slice(0, 2), mi = t.slice(3, 5); return ((h % 12) || 12) + (mi !== "00" ? ":" + mi : "") + (h < 12 ? "am" : "pm"); };
const dowOf = (d: string) => { const w = new Date(d + "T12:00:00Z").getUTCDay(); return String(w === 0 ? 7 : w); }; // Apps Script 'u': 1 Monday .. 7 Sunday
export async function leaveScreen(who: { first: string }, tab: Tab, day: (v: unknown) => string) {
  const now = new Date(), today = ymd(now), from = ymd(new Date(now.getTime() - 30 * 864e5)), to = ymd(new Date(now.getTime() + 150 * 864e5));
  const [m, lv0, ro, past, CLS] = await Promise.all([meta(), depAll("Leave", { s1: { field: "DateEnd", type: "ge", data: from } }),
    depAll("Roster", { s1: { field: "Date", type: "ge", data: today }, s2: { field: "Date", type: "le", data: to } }),
    depAll("Roster", { s1: { field: "Date", type: "ge", data: ymd(new Date(now.getTime() - 28 * 864e5)) }, s2: { field: "Date", type: "le", data: today } }).catch(() => [] as Record<string, unknown>[]),
    closedMap(tab, day)]);
  const U = new Map(m.units.map((u) => [u.id, u])), lv = lv0.filter((l) => str(l.DateStart).slice(0, 10) <= to);
  const pat: Record<string, number> = {};
  past.forEach((r) => { if (!r.Employee || !r.StartTime) return; const st = local(Number(r.StartTime)); const k = r.Employee + "|" + dowOf(st.slice(0, 10)) + "|" + st.slice(11) + "|" + local(Number(r.EndTime)).slice(11) + "|" + (U.get(Number(r.OperationalUnit))?.school ?? ""); pat[k] = (pat[k] || 0) + 1; });
  const usualOf: Record<string, { dow: string; st: string; en: string; sc: string }[]> = {};
  Object.keys(pat).forEach((k) => { if (pat[k] < 2) return; const p = k.split("|"); (usualOf[p[0]] = usualOf[p[0]] || []).push({ dow: p[1], st: p[2], en: p[3], sc: p[4] }); });
  const nowS = now.getTime() / 1000;
  const items: Record<string, unknown>[] = lv.map((l) => {
    const sD = new Date(str(l.DateStart || l.Start)), eD = new Date(str(l.DateEnd || l.End)), sU = sD.getTime() / 1000, eU = eD.getTime() / 1000 + 86399;
    const uc: string[] = [];
    const pats = usualOf[String(l.Employee)] || [];
    if (pats.length) {
      const onRoster: Record<string, 1> = {}; ro.forEach((r) => { if (r.Employee === l.Employee) onRoster[local(Number(r.StartTime)).slice(0, 10)] = 1; });
      let d = ymd(new Date(Math.max(sD.getTime(), now.getTime())));
      for (let i = 0; i < 70 && localUnix(d + "T12:00") <= eU; i++) { const w = dowOf(d); if (!onRoster[d] && !CLS[d]) pats.forEach((p) => { if (p.dow === w) uc.push(fmtDay(d + "T12:00:00+11:00") + " " + hm12(p.st) + "–" + hm12(p.en) + (p.sc ? " " + p.sc : "")); }); d = addDay(d, 1); }
    }
    const clash = ro.filter((r) => r.Employee === l.Employee && Number(r.StartTime) <= eU && Number(r.EndTime) >= sU).map((r) => ({ id: Number(r.Id), when: payFmt(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), school: U.get(Number(r.OperationalUnit))?.school ?? "" }));
    return { id: Number(l.Id), emp: Number(l.Employee), who: m.names[String(l.Employee)] || str(l.EmployeeName) || "Employee " + l.Employee, status: Number(l.Status), statusText: LEAVE_ST[Number(l.Status)] || String(l.Status),
      type: m.rules[String(l.LeaveRule)] || "Leave type " + l.LeaveRule, start: ymd(sD), end: ymd(eD), hours: Number(l.TotalHours) || 0, comment: str(l.Comment), reply: str(l.ApprovalComment), clash, usual: uc };
  }).sort((a, c) => (a.status === 0 ? 0 : 1) - (c.status === 0 ? 0 : 1) || str(a.start).localeCompare(str(c.start)));
  void nowS;
  for (const r of await tab("Head leave", "ID")) {
    const f = /^\d{4}-\d{2}-\d{2}T/.test(str(r["From"])) ? day(r["From"]) : str(r["From"]), t = /^\d{4}-\d{2}-\d{2}T/.test(str(r["To"])) ? day(r["To"]) : str(r["To"]), st = str(r["Status"]);
    if (!(t >= today && (st === "Waiting" || (st === "Approved" && !/^Added/.test(str(r["Deputy"])))))) continue;
    items.push({ id: str(r["ID"]), emp: r["Deputy ID"] ?? "", who: str(r["Name"]), status: st === "Waiting" ? 0 : 1, statusText: st === "Waiting" ? "Waiting for Grand Master" : "Approved (not in Deputy yet)", type: str(r["Leave type"]), start: f, end: t, hours: 0, comment: str(r["Reason"]), reply: str(r["Reply"]), clash: [], usual: [], head: true });
  }
  return { ok: true, items, from, to, closed: CLS, canHead: HEADLV.who.includes(who.first), headRules: HEADLV.rules };
}
export async function coverSet(who: { name: string }, b: Record<string, unknown>, q: Queue) {
  const r = await getRoster(Number(b.rid)), emp = Number(b.emp); if (!emp) return { ok: false, error: "Pick a person." };
  const m = await meta(), U = new Map(m.units.map((u) => [u.id, u]));
  await putRoster({ id: Number(r.Id), start: Number(r.StartTime), end: Number(r.EndTime), emp, unit: Number(r.OperationalUnit), brk: brkOf(r), note: str(r.Comment) });
  const r2 = await getRoster(Number(r.Id)), ok = Number(r2?.Employee) === emp;
  await logShift(q, who.name, "Cover assigned", m.names[String(emp)] || String(emp), U.get(Number(r.OperationalUnit))?.school ?? "", payFmt(Number(r.StartTime)) + " to " + hm(Number(r.EndTime)), "From " + (m.names[String(r.Employee)] || "open shift") + " to " + (m.names[String(emp)] || emp), str(b.reason), r.Id, ok ? "Saved in Deputy (AMA OS)" : "Deputy did not confirm");
  OPEN = null; LEAVE = null;
  return ok ? { ok: true, native: true } : { ok: false, error: "Deputy did not save the change. Try the Roster tab or Deputy." };
}

// ---------------- Extra time on a shift (hub payExtra_), written to Deputy by AMA OS ----------------
export async function extraTime(who: { name: string }, b: Record<string, unknown>, q: Queue) {
  const mins = Math.round(Number(b.mins) || 0), reason = str(b.reason).trim().slice(0, 300), asked = str(b.asked || who.name).trim();
  if (!(mins > 0 && mins <= 240)) return { ok: false, error: "Extra time must be between 1 and 240 minutes." };
  if (!reason) return { ok: false, error: 'Add the reason (for example "stayed back to lock up").' };
  const r = await getRoster(Number(b.id)), m = await meta(), U = new Map(m.units.map((u) => [u.id, u]));
  const oldEnd = Number(r.EndTime), newEnd = oldEnd + mins * 60, tag = "Extra time +" + mins + " min: " + reason + " (asked by " + asked + ", added by " + (who.name || "?") + ")";
  await putRoster({ id: Number(r.Id), start: Number(r.StartTime), end: newEnd, emp: Number(r.Employee), unit: Number(r.OperationalUnit), brk: brkOf(r), note: (str(r.Comment) + (r.Comment ? " | " : "") + tag).slice(0, 500) });
  let tsMsg = "They have not clocked off yet, so Deputy will pay to the new finish time when they do.";
  if (r.MatchedByTimesheet) {
    const t = await dep("resource/Timesheet/" + r.MatchedByTimesheet) as Record<string, unknown>;
    if (t && !t.IsInProgress) {
      if (t.TimeApproved) tsMsg = "Their timesheet is already approved. Un-approve it in Deputy and set the finish to " + hm(newEnd) + ".";
      else if (Number(t.EndTime) >= oldEnd - 60) {
        try {
          await dep("supervise/timesheet/update", { method: "POST", body: JSON.stringify({ intTimesheetId: t.Id, intStartTimestamp: t.StartTime, intEndTimestamp: newEnd, intMealbreakMinute: brkOf(t), intOpunitId: t.OperationalUnit, strComment: tag }) });
          const t2 = await dep("resource/Timesheet/" + t.Id) as Record<string, unknown>;
          tsMsg = t2 && Number(t2.EndTime) === newEnd ? "Their timesheet now finishes at " + hm(newEnd) + "." : "Deputy did not update the timesheet. Set the finish to " + hm(newEnd) + " when approving.";
        } catch (e) { tsMsg = "Deputy did not update the timesheet (" + String(e).slice(0, 80) + "). Set the finish to " + hm(newEnd) + " when approving."; }
      } else tsMsg = "They clocked off at " + hm(Number(t.EndTime)) + ", before the rostered finish, so the timesheet was not changed. Check with them.";
    }
  }
  await logShift(q, who.name, "Extra time", m.names[String(r.Employee)] || "?", U.get(Number(r.OperationalUnit))?.school ?? "", payFmt(Number(r.StartTime)) + " to " + hm(oldEnd), "+" + mins + " min, now finishes " + hm(newEnd), reason + " (asked by " + asked + ")", r.Id, tsMsg);
  return { ok: true, newEnd, message: tsMsg, native: true };
}
