// 27 Dec 2026 (Tate: "AMA OS pulls EFC and GHL itself and its own tables become the master"): the tabs "EFC live", "EFC students",
// "EFC parents" and "Grading EFC", made here from AMA OS's own EFC pull (efc.ts), EFC's day registers and the Toolkit's EFC belts.
// The hub's EFC students and Grading EFC were filled by hand from EFC reports and stopped on 14 Dec 2026.
// While the hub owns a feed (tab_owner) it is only built on the side and compared: cache 'feed_check', counts and column names, never values.
// A feed is written only when its sources are complete and fresh, and never when it suddenly loses more than a tenth of its rows.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";
import { latestBelt } from "./newbelts.ts";
import { cell, sydOffset } from "./tabdrift.ts";

type Row = Record<string, unknown>;
export type FRow = { key: string; data: Row };
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "").trim(), DAY = 864e5;
export const FEEDS = ["EFC live", "EFC students", "EFC parents", "Grading EFC"];
const ymdNow = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const shift = (ymd: string, d: number) => new Date(Date.parse(ymd + "T12:00:00Z") + d * DAY).toISOString().slice(0, 10);
const gap = (a: string, b: string) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / DAY);
const cut = (v: unknown) => /^\d{4}-\d{2}-\d{2}/.exec(s(v))?.[0] ?? "";
/** A calendar day as the hub's sheet sends it: midnight in Sydney. */
const sheetDay = (v: unknown) => { const d = cut(v); return d ? d + "T00:00:00" + sydOffset(d) : ""; };
/** Empty cells are left out, as the hub's copy leaves them out. */
const tidy = (r: Row) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== "" && v !== null && v !== undefined));

// ---------------- EFC day registers ----------------
const KEEP = 120, NEED = 42, SCAN_BACK = 85, STORE = 800; // 85: Enrolled vs attending looks back 12 weeks (efcuse.ts); the newest days are always read first
/** Which school days to read next: today hourly, the last 3 days once a night (late sign-ins), older days once. Newest first. */
export function scanDue(today: string, have: { school: string; ymd: string; at: string }[], now = Date.now(), back = SCAN_BACK) {
  const H = new Map(have.map((x) => [x.school + "|" + x.ymd, new Date(x.at).getTime()])), out: { school: string; ymd: string }[] = [];
  for (let d = 0; d <= back; d++) for (const school of SCHOOLS) {
    const ymd = shift(today, -d), at = H.get(school + "|" + ymd), age = at ? now - at : Infinity;
    if (age > (d === 0 ? 36e5 : d <= 3 ? 20 * 36e5 : Infinity) || at === undefined) out.push({ school, ymd });
  }
  return out;
}
/** One school's day. Nothing is saved unless EFC answered both questions, so a bad answer never wipes a day. */
export async function scanDay(school: string, ymd: string) {
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const [ses, bk] = await Promise.all([efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd), efcGet(school, L + "/calendar/sessions/" + ymd + "/bookings")]);
  if (ses.code !== 200 || !Array.isArray(ses.body) || bk.code !== 200 || !Array.isArray(bk.body)) throw new Error(school + " " + ymd + ": EFC " + ses.code + "/" + bk.code);
  const cls = new Map((ses.body as Row[]).filter((x) => (x.location as Row)?.id === loc && cut(x.date) === ymd).map((x) => [s(x.id), { name: s(x.name), start: s(x.startTime).slice(0, 5) }]));
  const rows = new Map<string, Row>();
  for (const x of bk.body as Row[]) {
    if (x.status === "cancelled" || !(x.attended || (x.checkIn as Row | null)?.status === "present")) continue;
    const sid = s((x.bookable as Row)?.id), mid = s((x.member as Row)?.id), c = cls.get(sid); if (!c || !mid) continue;
    rows.set(sid + "|" + mid, { school, ymd, session_id: sid, member_id: mid, name: c.name, start: c.start });
  }
  const list = [...rows.values()];
  await sql.begin(async (tx) => {
    await tx`delete from ama_os.efc_classes where school = ${school} and ymd = ${ymd}`;
    for (let i = 0; i < list.length; i += 500) await tx`insert into ama_os.efc_classes ${tx(list.slice(i, i + 500) as never)} on conflict do nothing`;
    await tx`insert into ama_os.efc_class_scans (school, ymd, present) values (${school}, ${ymd}, ${list.length}) on conflict (school, ymd) do update set at = now(), present = excluded.present`;
  });
  return list.length;
}

// ---------------- Classes a week from a subscription (hub efcUsePerWeek_, 10 Nov 2026, Mark) ----------------
export function perWeek(desc: unknown, amt: unknown) {
  const t = s(desc).toLowerCase().replace(/\s+/g, " "), a = Number(amt) || 0;
  if (!t) return { base: 0, up: 0, unl: false, unknown: true, odd: false, skip: false, ups: [] as string[] };
  if (/georgia|membership fee/.test(t)) return { base: 0, up: 0, unl: false, unknown: false, odd: false, skip: true, ups: [] as string[] };
  const re = /(?:(\d+)\s*x?\s*\(?\s*)?(kick ?starters?|(?<![a-z])ks(?![a-z])|gold|unlimited|prestige|once (?:per|a) (?:week|wk)|one class(?: per (?:week|family member))?|1\s*x?\s*\/?\s*(?:pw|wk|week)(?![a-z])|1\s*x?\s*(?:tkd|adults)|(?<![a-z])bbc(?![a-z])|black belt club|(?<![a-z])mc(?![a-z])|masters? club|bjj|jxt|tricking|sparring|ninjas?|online sign ?up|(\d+)\s*classes? per month|(\d+)\s*classes? (?:a|per) week|twice)(?:\s*x\s*(\d+)(?!\d))?/g;
  const near = (v: number, unit: number) => { const k = Math.round(v / unit); return k >= 1 && Math.abs(v - unit * k) <= 3 ? k : 0; };
  let m: RegExpExecArray | null, main = 0, up = 0, unl = false, hit = false, odd = false; const extra: number[] = [], ups: string[] = [];
  while ((m = re.exec(t))) {
    hit = true; const kw = m[2]; let k = Number(m[1] || m[5] || 1); if (!(k > 0) || k > 6) k = 1;
    if (/^kick|^ks$/.test(kw)) main += 2 * k;
    else if (kw === "gold") main += 3 * k;
    else if (kw === "unlimited" || kw === "prestige") unl = true;
    else if (kw === "twice") main += 2 * k; // the hub's line adds 1 and then 1 more
    else if (/^once|^one class|^ninja/.test(kw) || (/^1/.test(kw) && !m[3] && !m[4])) main += k;
    else if (m[4]) main += Number(m[4]) * k;
    else if (m[3]) { main += Number(m[3]) / 4; odd = true; }
    else if (/online/.test(kw)) { const ks = near(a, 53) || near(a, 59) || near(a, 48); main += ks ? 2 * ks : near(a, 35) || 2; }
    else if (kw === "bbc" || kw === "black belt club" || kw === "mc" || /master/.test(kw)) { up += 2 * k; const u = /^b/.test(kw) ? "Black Belt Club" : "Masters Club"; if (!ups.includes(u)) ups.push(u); }
    else extra.push(k);
  }
  const only = !(main > 0 || unl || up), units = extra.reduce((x, k) => x + k, 0), each = a && units ? (a / units >= 45 ? 2 : 1) : 2;
  extra.forEach((k) => { main += (only ? each : 1) * k; });
  return { base: main, up, unl, unknown: !hit, odd, skip: false, ups };
}
async function subsTick(members: { id: string; school: string; mobile: string }[], n: number) {
  const { keepSubs, activeSubs, subsKey, queueFamily, nameSubs } = await import("./efcuse.ts"), own = await (await import("./send.ts")).owns("efcuse");
  const at = new Map((await sql`select member_id, at, hist is not null as full, subs from ama_os.efc_subs`).map((r) => [s(r.member_id), { t: r.full ? new Date(r.at as string).getTime() : 0, subs: r.subs as import("./efcuse.ts").Sub[] | null }])), when = (id: string) => at.get(id)?.t ?? 0;
  const due = members.filter((m) => Date.now() - when(m.id) > DAY).sort((a, b) => when(a.id) - when(b.id)).slice(0, n), today = ymdNow(); // 27 Dec 2026: every member daily, as the hub does (it was weekly)
  let ok = 0, failed = 0;
  for (let i = 0; i < due.length; i += 4) await Promise.all(due.slice(i, i + 4).map(async (m) => {
    try {
      const r = await efcGet(m.school, "/version/1/locations/" + await efcLoc(m.school) + "/members/" + encodeURIComponent(m.id) + "/subscriptions");
      if (r.code !== 200 || !Array.isArray(r.body)) { failed++; return; }
      r.body = await nameSubs(m.id, r.body as Row[]);
      const was = at.get(m.id)?.subs; // changed: the old copy stays until the whole family is checked, in a few minutes (Upgrades and downgrades)
      if (own && was && subsKey(was) !== subsKey(activeSubs(r.body as Row[], today)) && s(m.mobile).replace(/\D/g, "").length >= 9) { await queueFamily(m.mobile); await sql`update ama_os.efc_subs set at = now() where member_id = ${m.id}`; }
      else await keepSubs(m.id, m.school, r.body as Row[], today); ok++;
    } catch { failed++; }
  }));
  return { ok, failed, left: members.filter((m) => !at.has(m.id)).length - ok };
}

// ---------------- Building each tab (no reading or writing here, so it can be tested) ----------------
export type Att = { member_id: string; ymd: string; name: string; start: string; school: string };
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], WO = [1, 2, 3, 4, 5, 6, 0];
const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
/** Usual classes: the same class on the same weekday twice or more in 6 weeks. If there is none, the latest few ("Lately: ..."). */
export function habits(att: Att[], home: string, today: string) {
  const a6 = att.filter((x) => gap(today, x.ymd) < NEED && x.ymd <= today), slots = new Map<string, { wd: number; start: string; text: string; n: number; last: string }>();
  for (const x of a6) {
    const wd = new Date(x.ymd + "T12:00:00Z").getUTCDay(), k = wd + "|" + x.start + "|" + x.name.toLowerCase() + "|" + x.school;
    const o = slots.get(k) ?? { wd, start: x.start, text: WD[wd] + " " + (x.start ? clock(x.start) + " " : "") + x.name + (x.school !== home ? " (" + x.school + ")" : ""), n: 0, last: "" };
    o.n++; if (x.ymd > o.last) o.last = x.ymd; slots.set(k, o);
  }
  const by = (p: { wd: number; start: string }, q: { wd: number; start: string }) => WO.indexOf(p.wd) - WO.indexOf(q.wd) || p.start.localeCompare(q.start);
  const all = [...slots.values()], often = all.filter((x) => x.n >= 2).sort(by), pick = often.length ? often : all.sort((p, q) => q.last.localeCompare(p.last)).slice(0, 3).sort(by);
  return { c6: a6.length, c30: att.filter((x) => gap(today, x.ymd) < 30 && x.ymd <= today).length,
    usual: pick.length ? (often.length ? "" : "Lately: ") + pick.map((x) => x.text).join("; ") : "", days: [...new Set(pick.map((x) => WD[x.wd]))].join(", ") };
}
/** Belt order and classes needed, as the hub's Grading EFC tab has them (the Toolkit says 24 for Yellow to Purple; the hub's 20 is kept). */
const TKD = ["White", "Yellow", "Orange", "Green", "Blue", "Purple", "Brown", "Red", "Red Two", "Red Three"], TKD_NEED = [12, 20, 20, 20, 20, 20, 24, 24, 24, 24];
const LD = ["White", "Yellow", "Orange", "Green", "Blue", "Purple", "Brown", "Red", "Red/Black", "Master"];
const beltName = (b: unknown) => s(b).replace(/ Belt$/i, "");
export function beltInfo(programme: "Taekwondo" | "Little Dragon", belt: unknown) {
  const L = programme === "Taekwondo" ? TKD : LD, i = L.findIndex((x) => x.toLowerCase() === beltName(belt).toLowerCase()); if (i < 0) return null;
  const next = L[i + 1] ? L[i + 1] + " Belt" : programme === "Taekwondo" ? "Cho Dan Bo" : "";
  return { belt: L[i] + " Belt", rank: (programme === "Taekwondo" ? 21 : 1) + i, need: programme === "Taekwondo" ? TKD_NEED[i] : "", next };
}
/** Little Dragons are on the grading tab once they turn 6 within 12 weeks (they grade into Dragons). */
export const ldReady = (dob: string, today: string) => { if (!cut(dob)) return false; const y = Number(dob.slice(0, 4)), six = (y + 6) + dob.slice(4, 10); return gap(six, today) < 84 && y > Number(today.slice(0, 4)) - 11; };

export type Grade = { efc_id: string; programme: string; belt: string; promoted_on: string; classes: number; dob: string };
export type Src = { today: string; pulledAt: string; stamp: string; members: Row[]; att: Map<string, Att[]>; grades: Grade[]; subs: Map<string, number>; old: { students: Map<string, Row>; grading: Map<string, Row> };
  passes: Record<string, { belt: string; date: string; programme: string }> };
const names = (m: Row) => { const f = s(m["First name"]), l = s(m["Last name"]); if (f || l) return [f, l]; const p = s(m["Student"]).split(/\s+/); return [p[0] ?? "", p.slice(1).join(" ")]; };
const parents = (m: Row) => { const f = s(m["Parent first"]), l = s(m["Parent last"]); if (f || l) return [f, l]; const p = s(m["Parent"]).split(/\s+/); return [p[0] ?? "", p.slice(1).join(" ")]; };
/** Mobiles as the hub's sheet has them in these two tabs: 0412 345 678. */
const mob = (v: unknown) => { const d = s(v).replace(/\D/g, "").replace(/^61(?=4\d{8}$)/, "0"); return /^04\d{8}$/.test(d) ? d.slice(0, 4) + " " + d.slice(4, 7) + " " + d.slice(7) : d || ""; };
const LIVE = ["School", "Member ID", "Reference", "Student", "Age", "Parent", "Mobile", "Email", "Groups", "Last attended", "Days since", "Classes this month", "Total classes", "Next invoice", "Next amount", "Overdue", "Enrolled on", "Hub hold", "Flags"];

export function buildLive(x: Src): FRow[] {
  return x.members.map((m) => ({ key: s(m["Member ID"]), data: { ...tidy(Object.fromEntries(LIVE.map((k) => [k, m[k]]))), "Pulled at": x.pulledAt } }));
}
export function buildParents(x: Src): FRow[] {
  return x.members.map((m) => { const [f, l] = parents(m); return { key: s(m["Member ID"]), data: tidy({ "School": m["School"], "Member ID": m["Member ID"], "Parent first name": f, "Parent last name": l, "Parent mobile": mob(m["Mobile"]), "Parent email": m["Email"] }) }; });
}
export function buildStudents(x: Src): FRow[] {
  const dob = new Map(x.grades.map((g) => [g.efc_id, g.dob]));
  return x.members.map((m) => {
    const id = s(m["Member ID"]), [f, l] = names(m), h = habits(x.att.get(id) ?? [], s(m["School"]), x.today), o = x.old.students.get(id) ?? {};
    return { key: id, data: tidy({ "School": m["School"], "Member ID": id, "Reference": m["Reference"], "First name": f, "Last name": l, "Age": m["Age"], "DOB": sheetDay(m["DOB"]) || sheetDay(dob.get(id)) || o["DOB"], "EFC groups": m["Groups"],
      "Sessions per week": x.subs.get(id) || o["Sessions per week"], "Usual classes": h.usual, "Usual days": h.days, "Classes last 6 weeks": h.c6, "Classes last month": h.c30,
      "Last attended": sheetDay(m["Last attended"]), "Enrolled on": sheetDay(m["Enrolled on"]), "Pulled at": x.stamp }) };
  });
}
export function buildGrading(x: Src): FRow[] {
  const M = new Map(x.members.map((m) => [s(m["Member ID"]), m])), best = new Map<string, FRow>();
  for (const g of x.grades.slice().sort((a) => a.programme === "Taekwondo" ? 1 : -1)) { // a student in both: Taekwondo wins (set last)
    const m = M.get(g.efc_id); if (!m) continue; // not enrolled now
    const prog = g.programme === "Taekwondo" ? "Taekwondo" as const : "Little Dragon" as const, dob = cut(m["DOB"]) || cut(g.dob), att = x.att.get(g.efc_id) ?? [];
    let belt = g.belt, prom = cut(g.promoted_on), classes = Number(g.classes) || 0;
    const p = x.passes[g.efc_id + "|" + g.programme.toLowerCase()]; // a pass in the Toolkit that EFC's report doesn't have yet
    if (p && p.date > prom && beltInfo(prog, p.belt)) { belt = p.belt; prom = p.date; classes = att.filter((a) => a.ymd > prom).length; }
    const b = beltInfo(prog, belt); if (!b || (prog === "Little Dragon" && !ldReady(dob, x.today))) continue;
    const [f, l] = names(m), o = x.old.grading.get(g.efc_id) ?? {};
    best.set(g.efc_id, { key: g.efc_id, data: tidy({ "School": m["School"], "Member ID": g.efc_id, "Reference": m["Reference"], "First name": f, "Last name": l, "Age": m["Age"], "DOB": sheetDay(dob) || o["DOB"], "Mobile": mob(m["Mobile"]), "Email": m["Email"],
      "Programme": prog, "Belt": b.belt, "Rank": b.rank, "Next belt": b.next, "Classes needed": b.need, "Classes since belt": classes, "Promoted": sheetDay(prom), "Weeks at belt": prom ? Math.max(0, Math.floor(gap(x.today, prom) / 7)) : "",
      "Classes last month": habits(att, s(m["School"]), x.today).c30, "Membership per week": x.subs.get(g.efc_id) || o["Membership per week"], "Last attended": sheetDay(m["Last attended"]), "Enrolled on": sheetDay(m["Enrolled on"]), "Pulled at": x.stamp }) });
  }
  return [...best.values()];
}

/** Ours next to what is there now, by member. Counts and column names only. */
export function feedDiff(now: Row[], next: FRow[]) {
  const N = new Map(now.map((r) => [s(r["Member ID"]), r])), cols: Record<string, number> = {}; let same = 0, both = 0;
  for (const r of next) { const o = N.get(s(r.data["Member ID"])); if (!o) continue; both++; let d = false;
    for (const c of new Set([...Object.keys(o), ...Object.keys(r.data)])) if (c !== "Pulled at" && cell(o[c]) !== cell(r.data[c])) { cols[c] = (cols[c] ?? 0) + 1; d = true; }
    if (!d) same++; }
  return { now: now.length, next: next.length, both, same, onlyNow: now.length - both, onlyNext: next.length - both, cols };
}

/** Replaces the tab with the new rows, touching only the ones that changed. */
async function writeFeed(tab: string, rows: FRow[]) {
  return await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${"own:" + tab}))`; // never at the same moment as a move or a hub copy
    if (!(await tx`select 1 from ama_os.tab_owner where tab = ${tab} and owner = 'amaos'`).length) return false;
    await tx`delete from ama_os.mirror where source = ${tab} and key <> all(${rows.map((r) => r.key)})`;
    for (let i = 0; i < rows.length; i += 400) await tx`insert into ama_os.mirror ${tx(rows.slice(i, i + 400).map((r) => ({ source: tab, key: r.key, data: tx.json(r.data as never) })), "source", "key", "data")}
      on conflict (source, key) do update set data = excluded.data, synced_at = now()`;
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
    await tx`insert into ama_os.mirror_runs (source, rows, cols, note) values (${tab}, ${rows.length}, ${cols}, 'Built by AMA OS')`;
    await tx`update ama_os.tab_owner set drift = null where tab = ${tab}`;
    return true;
  });
}

const canGrades = async () => !!(await sql`select to_regprocedure('ama_os.tk_grades()') is not null as y`)[0]?.y;
/** Everything the four tabs need, and why any of them can't be built yet. */
async function load() {
  const { membersSaved } = await import("./efc.ts"), W1 = await import("./wave1.ts"), why: Record<string, string> = {}, today = ymdNow(), now = new Date();
  const hold = W1.pauses(await W1.tab("Holds", "Request ID"), [], today).hold; // the hub's own words ("On hold until 9 Jan", "Hold requested (...)"), so the label and the flags match its tab
  const M = await membersSaved(Object.fromEntries(Object.entries(hold).map(([m, h]) => [m, h.text || "On hold"]))) as { at: string; rows: Row[] } | null, per = new Map<string, number>(); (M?.rows ?? []).forEach((r) => per.set(s(r["School"]), (per.get(s(r["School"])) ?? 0) + 1));
  const stale = !M || Date.now() - new Date(M.at).getTime() > 3 * 36e5, gone = SCHOOLS.filter((x) => !per.get(x));
  if (stale || gone.length) FEEDS.forEach((f) => { why[f] = stale ? "AMA OS's EFC copy is more than 3 hours old" : "no members for " + gone.join(", "); });
  const from = shift(today, -(NEED - 1)), scans = Number((await sql`select count(*)::int n from ama_os.efc_class_scans where ymd >= ${from} and ymd <= ${today}`)[0].n), need = NEED * SCHOOLS.length;
  if (scans < need) for (const f of ["EFC students", "Grading EFC"]) why[f] ??= "still reading EFC's class registers (" + scans + " of " + need + " school days)";
  const attRows = await sql`select member_id, ymd::text as ymd, name, start, school from ama_os.efc_classes where ymd >= ${shift(today, -KEEP)}` as unknown as Att[], att = new Map<string, Att[]>();
  for (const a of attRows) { const l = att.get(a.member_id); if (l) l.push(a); else att.set(a.member_id, [a]); }
  let grades: Grade[] = [];
  if (await canGrades()) { const g = await sql`select efc_id, programme, belt, promoted_on::text as promoted_on, classes, dob, updated_at from ama_os.tk_grades()`; grades = g as unknown as Grade[];
    const newest = g.reduce((a, r) => Math.max(a, new Date(r.updated_at as string).getTime()), 0); if (Date.now() - newest > 4 * DAY) why["Grading EFC"] ??= "the Toolkit hasn't read belts from EFC for 4 days"; }
  else why["Grading EFC"] ??= "supabase/owner/0202_toolkit_grades.sql hasn't been run yet";
  const old = async (t: string) => new Map((await sql`select data from ama_os.mirror where source = ${t}`).map((r) => [s((r.data as Row)["Member ID"]), r.data as Row]));
  const src: Src = { today, members: M?.rows ?? [], att, grades, subs: new Map((await sql`select member_id, per_week from ama_os.efc_subs`).map((r) => [s(r.member_id), Number(r.per_week) || 0])),
    pulledAt: new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(M ? new Date(M.at) : now).replace(",", ""),
    stamp: new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).format(now),
    old: { students: await old("EFC students"), grading: await old("Grading EFC") }, passes: await latestBelt() as never };
  return { src, why };
}
const BUILD: Record<string, (x: Src) => FRow[]> = { "EFC live": buildLive, "EFC students": buildStudents, "EFC parents": buildParents, "Grading EFC": buildGrading };

/** Builds the tabs: written if AMA OS owns them, compared if the hub does. */
export async function buildFeeds(only?: string) {
  const { src, why } = await load(), own = new Set((await sql`select tab from ama_os.tab_owner where owner = 'amaos'`).map((r) => s(r.tab))), out: Record<string, Row> = {};
  for (const tab of only ? [only] : FEEDS) {
    try {
      const rows = BUILD[tab](src), now = (await sql`select data from ama_os.mirror where source = ${tab}`).map((r) => r.data as Row), d = feedDiff(now, rows); let no = why[tab] ?? "";
      if (!no && own.has(tab) && now.length > 50 && rows.length < now.length * 0.9) no = "only " + rows.length + " rows where there were " + now.length + ": not written";
      out[tab] = { ...d, ...(no ? { why: no } : { ready: true }), owner: own.has(tab) ? "amaos" : "hub", written: !no && own.has(tab) ? await writeFeed(tab, rows) : false };
    } catch (e) { out[tab] = { why: "failed: " + s((e as Error).message ?? e).slice(0, 200) }; }
  }
  return out;
}

/** 30 Dec 2026: the older registers the make-up count needs (before the newest 85 days, which feedTick keeps), n a run. Stops when EFC refuses 3. */
export async function oldDays(from: string, n: number) {
  const today = ymdNow(), have = (await sql`select school, ymd::text as ymd, at from ama_os.efc_class_scans`) as unknown as { school: string; ymd: string; at: string }[], edge = shift(today, -SCAN_BACK);
  const due = scanDue(today, have, Date.now(), Math.min(STORE - 10, gap(today, from))).filter((x) => x.ymd < edge), t0 = Date.now(), errs: string[] = []; let days = 0;
  for (let i = 0; i < Math.min(due.length, n) && errs.length < 3 && Date.now() - t0 < 25000; i += 6) await Promise.all(due.slice(i, i + 6).map(async (x) => { try { await scanDay(x.school, x.ymd); days++; } catch (e) { errs.push(s((e as Error).message ?? e).slice(0, 100)); } }));
  return { days, left: due.length - days, errs };
}
/** Every 10 minutes: read a few class registers and subscriptions. Building is its own job (feedBuildTick), so neither runs out of CPU time. */
export async function feedTick() {
  const claim = await sql`insert into ama_os.cache (key, data, at) values ('feed_tick', '{}', now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '8 minutes' returning key`;
  if (!claim.length) return { ok: true, busy: true };
  const t0 = Date.now(), today = ymdNow(), errs: string[] = []; let days = 0, present = 0;
  const have = (await sql`select school, ymd::text as ymd, at from ama_os.efc_class_scans`) as unknown as { school: string; ymd: string; at: string }[], from = s((await sql`select value from ama_os.settings where key = 'makeup_from'`.catch(() => []))[0]?.value), // 30 Dec 2026: make-up classes count from this day, so its registers are read too (newest first)
    due = scanDue(today, have, Date.now(), cut(from) ? Math.min(STORE - 10, Math.max(SCAN_BACK, gap(today, from))) : SCAN_BACK);
  for (let i = 0; i < Math.min(due.length, 20) && Date.now() - t0 < 45000; i += 4) await Promise.all(due.slice(i, i + 4).map(async (x) => { try { present += await scanDay(x.school, x.ymd); days++; } catch (e) { errs.push(s((e as Error).message ?? e).slice(0, 100)); } }));
  await sql`delete from ama_os.efc_classes where ymd < ${shift(today, -STORE)}`; await sql`delete from ama_os.efc_class_scans where ymd < ${shift(today, -STORE)}`; // kept over two years: a make-up class lasts 12 months
  const ms = (await sql`select r->>'Member ID' as id, r->>'School' as school, r->>'Mobile' as mobile from ama_os.cache c, jsonb_array_elements(c.data->'rows') r where c.key like 'efc_school_%'`) as unknown as { id: string; school: string; mobile: string }[];
  const subs = Date.now() - t0 < 60000 ? await subsTick(ms, 16) : null, res = { ok: true, today, days, daysLeft: due.length - days, present, subs, errs: errs.slice(0, 6), ms: Date.now() - t0 };
  await sql`update ama_os.cache set data = ${sql.json(res as never)} where key = 'feed_tick'`;
  return res;
}
/** Every 10 minutes, a few minutes later: build the tabs, and write or compare them. */
export async function feedBuildTick() {
  const t0 = Date.now(), tabs = await buildFeeds(), res = { ok: true, tabs, ms: Date.now() - t0 };
  await sql`insert into ama_os.cache (key, data, at) values ('feed_check', ${sql.json(res as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return res;
}
