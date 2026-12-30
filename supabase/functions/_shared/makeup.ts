// 30 Dec 2026 (Tate): make-up classes. A family that used fewer classes in a week than its memberships pay for gets the difference as make-up
// classes; going to more than that in a later week uses them, oldest first; what isn't used runs out after 12 months (makeup_months), at the end of that week.
// From the package's name, what was missed is worked out for the family, because many memberships sit on a brother, sister or parent; each one then goes to the child who
// was furthest short that week, because EFC keeps credits per student.
// A week earns nothing until its registers have settled (Wednesday), on a hold, unlimited, when a membership started or stopped part-way, when a
// package isn't recognised, when one of the family's schools had no classes, or with two or more closed days (holiday weeks aren't in the fees):
// a day is closed when it's on the Closed dates list, or a school had nobody on two or more days it usually has classes.
// Classes a week (Tate, 30 Dec 2026): what EFC's enrolments say for each student, each counted on their own. When a programme has no number there,
// or for weeks on an earlier package, the package's name is used and the family is counted together, as below.
// Counted from makeup_from. Worked out fresh from EFC's class registers (efc_classes, kept over two years) and memberships (efc_subs), so a class added late puts itself right.
// EFC: they are real credits on the student's programme (POST .../enrolment/programmes/{id}/credits). EFC may take one itself when an extra class
// is booked, so the balance is always read first and what EFC took is counted, never taken again (settle). Credits a family bought stay theirs.
// When one on EFC runs out, a note goes on the student's EFC account.
// Only Mark and Tate see any of this (Tate, 30 Dec 2026: "visible to us only"). Parents can't see credits in EFC (Tate). Nothing goes to EFC while
// the setting makeup_efc is off: 'try' lets them add one family by hand (the timer keeps it in step), 'on' does every family. Nothing is sent.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import type { Hist } from "./efcuse.ts";
import { oldDays, perWeek } from "./feeds.ts";
import { at, claim, dowOf, err, type Row, s, save, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

/** The last day of a make-up class from the week starting w: the Sunday of the same week this many months on. */
export const lastDay = (w: string, months: number) => { const d = new Date(w + "T12:00:00Z"), day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + months); if (d.getUTCDate() !== day) d.setUTCDate(0); return shift(monday(d.toISOString().slice(0, 10)), 6); };
export const expiredText = (w: string, n: number) => (n === 1 ? "Makeup credit" : n + " makeup credits") + " from " + w.split("-").reverse().join("/") + " expired";
export const monday = (d: string) => shift(d, 1 - dowOf(d));
/** A sheet date as a Sydney day, or "". */
const dayIn = (v: unknown) => { const d = s((v as Row)?.$day); if (d) return d.slice(0, 10); const t = at(v); return t ? ymd(t) : ""; };

export type Week = { w: string; paid: number; went: number; add: number; used: number; why: string };
/** by: how many each child has now; usedBy: how many each child used, by week. */
export type Credits = { credits: number; next: string; nextN: number; weeks: Week[]; state: "ok" | "none" | "unlimited" | "unknown"; /** classes a week now: from EFC's enrolments or the package's name */ from: "efc" | "name"; named: number; by: Record<string, number>; usedBy: Record<string, Record<string, number>>;
  /** each child's, by the week they came from: still to use, soonest to run out first; and run out. */ open: Record<string, Lot[]>; gone: Record<string, Lot[]>; missed: Record<string, number> };
export type Lot = { w: string; exp: string; n: number };
/** 30 Dec 2026 (Tate): OPW is one class a week and Kickstarter is two, so OPW, "once p/w", "1 per week" and misspelt Kickstarters are written the
 *  usual way (and BCC, Black Sash Club, "KC" and "once p + bb cluber week", which the students' EFC programmes and prices show) before the classes are counted. Only here: perWeek itself stays the same as the hub's. */
export const plain = (d: unknown) => s(d).toLowerCase().replace(/\s+/g, " ").replace(/(?:(?:bjj|jxt|tricking|sparring) )?(?<![a-z])opw(?![a-z])/g, "once per week").replace(/once p \+ bb cluber week/g, "once per week + bbc").replace(/(?:(?<![a-z])|(?<=\dx))(?:bcc|bsc|black sash club)(?![a-z])/g, "bbc").replace(/(?<![a-z])kc(?![a-z])/g, "kickstarter").replace(/(?<![\w.])([2-7]) ?(?:p\/w|\/wk)(?![a-z])/g, "$1 classes a week").replace(/(?<![a-z])once p\/?w(?![a-z])|(?<![\w.])1 per week(?![a-z])/g, "once per week")
  .replace(/(?<=\dx)(ks|bbc|mc)(?![a-z])/g, " $1").replace(/kic+k ?(?:s?tar|s?tat|sart)[a-z]*/g, "kickstarter");
/** Classes a week from a package. A club (Black Belt, Masters, Black Sash) is one a week, as on EFC's enrolments (Tate, 30 Dec 2026); perWeek and the hub say two. */
export const classes = (d: unknown, a: unknown) => { const p = perWeek(plain(d), a); return { ...p, up: p.up / 2 }; };
type Off = { s: string; e: string };
const offIn = (L: Off[] | undefined, w: string, sun: string) => !!L?.some((h) => h.s <= sun && (!h.e || h.e >= w));
/** After a cancel (the week starting stop): nothing until the week they next came, or for good if they only came within 5 weeks of it (notice). */
export function stopGap(stop: string, weeks: string[], now: string): Off {
  const after = weeks.filter((w) => w > stop).sort(), last = after.at(-1); if (!last) return { s: shift(stop, 7), e: "" };
  return last <= shift(stop, 35) && last < shift(now, -28) ? { s: shift(last, 7), e: "" } : { s: shift(stop, 7), e: after[0] > shift(stop, 7) ? shift(after[0], -1) : stop };
}
/** n: the student's classes a week on EFC's enrolments, all programmes together; null: not read, or a programme with no number. */
type Kid = { id: string; n?: number | null; /** this student's own holds, and the time after they cancelled */ off?: Off[]; went: Map<string, number> };
type In = { subs: Hist[]; went: Map<string, number>; kids: Kid[]; holds: { s: string; e: string }[]; closed: Set<string>; weeks: string[]; now: string; keep: number; };

const group = (L: (Lot & { kid: string })[]) => { const o: Record<string, Lot[]> = {}; for (const { kid, ...l } of [...L].sort((a, b) => a.exp.localeCompare(b.exp))) (o[kid] ??= []).push(l); return o; };
/** One family. weeks: Mondays of the finished weeks that have been read in full, oldest first; now: this week's Monday. went: the whole family's
 *  classes; kids: the ones enrolled now, who the make-up classes go to. */
export function creditsOf(x: In): Credits {
  const subs = x.subs.filter((a, i) => !a.i || x.subs.findIndex((b) => b.i === a.i) === i).map((a) => ({ ...a, p: classes(a.d, a.a) })).filter((a) => !a.p.skip);
  const lots: (Lot & { kid: string })[] = [], missed: Record<string, number> = {}, weeks: Week[] = [], usedBy: Credits["usedBy"] = {};
  const sum = (L: typeof subs) => L.reduce((t, a) => t + a.p.base + a.p.up, 0);
  // EFC only has today's enrolment, so it stands for the weeks the family had the packages it has now; before that the package's name is all there is
  const live = subs.filter((a) => a.s <= shift(x.now, 6) && (!a.e || a.e >= x.now)), key = (L: typeof subs) => [...new Set(L.map((a) => plain(a.d)))].sort().join("|"), efc = x.kids.length > 0 && x.kids.every((k) => typeof k.n === "number");
  for (const w of [...x.weeks.filter((d) => d < x.now), x.now]) {
    const sun = shift(w, 6), on = subs.filter((a) => a.s <= sun && (!a.e || a.e >= w)), all = on.filter((a) => a.s <= w && (!a.e || a.e >= sun)), byEfc = efc && key(on) === key(live), went = byEfc ? x.kids.reduce((t, k) => t + (k.went.get(w) ?? 0), 0) : x.went.get(w) ?? 0, efcN = byEfc ? x.kids.reduce((t, k) => t + k.n!, 0) : 0;
    const paid = byEfc ? efcN : Math.floor(sum(all)), most = byEfc ? efcN : Math.ceil(sum(on)), r: Week = { w, paid, went, add: 0, used: 0, why: "" };
    if (!on.length) continue;
    weeks.push(r);
    // a student's own hold leaves out just them when EFC says what each one has; from a package's name a family can't be split, so it's left out
    const off = x.kids.map((k) => offIn(k.off, w, sun)); if (byEfc) r.paid = x.kids.reduce((t, k, i) => t + (off[i] ? 0 : k.n!), 0);
    if (offIn(x.holds, w, sun) || (off.length && off.every((v) => v)) || (!byEfc && off.some((v) => v))) { r.why = "On hold"; continue; }
    if (on.some((a) => a.p.unl)) { r.why = "Unlimited"; continue; }
    if (!byEfc && on.some((a) => a.p.unknown)) { r.why = "Package not recognised"; continue; }
    // how far each child is under (+) or over (-) their own classes; an even share of the family's when a child has no membership of their own
    const own = x.kids.map((k) => sum(on.filter((a) => a.m === k.id))), each = own.every((n) => n > 0), short = x.kids.map((k, i) => (each ? own[i] : most / x.kids.length) - (k.went.get(w) ?? 0));
    if (byEfc) for (const [i, k] of x.kids.entries()) for (let over = (k.went.get(w) ?? 0) - k.n!; over > 0 && !off[i]; over--) { // each student against their own number, and their own make-up classes
      const l = lots.find((l) => l.n > 0 && l.exp >= w && l.kid === k.id); if (!l) break; l.n--; r.used++; const u = usedBy[k.id] ??= {}; u[w] = (u[w] ?? 0) + 1; }
    else for (let over = went - most; over > 0; over--) {
      const i = short.indexOf(Math.min(...short)), open = lots.filter((l) => l.n > 0 && l.exp >= w), l = open.find((l) => l.kid === x.kids[i]?.id) ?? open[0]; if (!l) break;
      l.n--; r.used++; if (i >= 0) short[i]++; const u = usedBy[l.kid] ??= {}; u[w] = (u[w] ?? 0) + 1;
    }
    if (w === x.now) { r.why = "This week so far"; continue; }
    if (all.length !== on.length) { r.why = "Membership changed that week"; continue; }
    const miss = byEfc ? x.kids.map((k, i) => off[i] ? 0 : Math.max(0, k.n! - (k.went.get(w) ?? 0))) : [], owed = byEfc ? miss.reduce((t, n) => t + n, 0) : paid - went; if (owed <= 0) continue;
    if (x.closed.has(w)) { r.why = "Closed that week"; continue; }
    if (!x.kids.length) continue;
    r.add = owed; const exp = lastDay(w, x.keep);
    for (let n = r.add; n > 0; n--) { const i = byEfc ? miss.findIndex((m) => m > 0) : short.indexOf(Math.max(...short)), kid = x.kids[i].id; if (byEfc) miss[i]--; const l = lots.find((l) => l.w === w && l.kid === kid); short[i]--; missed[kid] = (missed[kid] ?? 0) + 1; if (l) l.n++; else lots.push({ w, exp, n: 1, kid }); }
  }
  const left = lots.filter((l) => l.n > 0 && l.exp >= x.now), next = left.map((l) => l.exp).sort()[0] ?? "", by: Record<string, number> = {};
  for (const l of left) by[l.kid] = (by[l.kid] ?? 0) + l.n;
  return { credits: left.reduce((t, l) => t + l.n, 0), next, nextN: left.reduce((t, l) => t + (l.exp === next ? l.n : 0), 0), weeks: weeks.reverse(), by, usedBy, missed, open: group(left), gone: group(lots.filter((l) => l.n > 0 && l.exp < x.now)),
    state: !live.length ? "none" : live.some((a) => a.p.unl) ? "unlimited" : !efc && live.some((a) => a.p.unknown) ? "unknown" : "ok", from: efc ? "efc" : "name", named: sum(live) };
}

// ---------- keeping EFC's balance in step (no reading or writing here, so it can be tested) ----------
export type Kept = { ours: number; bal: number; pend: { exp: string; n: number }[]; seen: Record<string, number> };
/** What to change in EFC. k: what we last left there; bal: EFC's balance now; open: the make-up classes the student has; used: the ones used, by
 *  week. A credit EFC has already taken stops counting when the oldest one still open would have run out. A drop in EFC is a make-up class spent there, even before the class is attended; when
 *  its attendance shows up in `used` the two cancel out. A rise first gives back what EFC took (a cancelled booking); the rest was bought. */
export function settle(k: Kept, bal: number, open: Lot[], used: Record<string, number>, today: string): Kept & { delta: number } {
  let ours = k.ours, pend = k.pend.filter((p) => p.n > 0 && p.exp >= today).map((p) => ({ ...p }));
  const take = (n: number, L: typeof pend) => { let got = 0; for (const p of L) { const m = Math.min(p.n, n - got); p.n -= m; got += m; } return got; };
  if (bal > k.bal) ours += take(bal - k.bal, [...pend].reverse());
  else if (bal < k.bal) { let n = Math.min(k.bal - bal, ours); ours -= n;
    for (const l of open) { const p = pend.find((p) => p.exp === l.exp), m = Math.min(n, l.n - (p?.n ?? 0)); if (m <= 0) continue; if (p) p.n += m; else pend.push({ exp: l.exp, n: m }); n -= m; } }
  take(Object.entries(used).reduce((t, [w, n]) => t + Math.max(0, n - (k.seen[w] ?? 0)), 0), pend);
  pend = pend.filter((p) => p.n > 0);
  const target = Math.max(0, open.reduce((t, l) => t + l.n, 0) - pend.reduce((t, p) => t + p.n, 0)), delta = target - ours;
  return { ours: target, bal: bal + delta, pend, seen: used, delta };
}

// ---------- the database ----------
type Fam = { ids: { id: string; school: string; name: string }[]; subs: Hist[]; went: Map<string, number>; by: Map<string, Map<string, number>>; schools: Set<string>; mobiles: Set<string>; wait: boolean; enrol: Map<string, Enrol[]>; sheet: Map<string, { kind: string; s: string; e: string; /** a cancel: the weeks they came after it, also from before the count starts */ back: string[] }[]> };
type Enrol = { name: string; n: number | null };
const cfg = async () => { const r = Object.fromEntries((await sql`select key, value from ama_os.settings where key in ('makeup_efc', 'makeup_months', 'makeup_from')`).map((x) => [s(x.key), s(x.value)])); return { efc: r.makeup_efc === "on", add: r.makeup_efc === "on" || r.makeup_efc === "try", keep: Math.max(1, Math.min(24, Math.round(Number(r.makeup_months)) || 12)), from: monday(/^\d{4}-\d{2}-\d{2}$/.test(r.makeup_from) ? r.makeup_from : "2025-12-29") }; };
/** The finished weeks EFC's registers have been read for in full (every school, every day, after the day was over) and have settled: late sign-ins
 *  are read again for 3 days, so a week counts from Wednesday. ready: none are missing since the start. Also each school's closed weeks. */
async function calendar(today: string, from: string) {
  const now = monday(today), days = new Map<string, Map<string, number>>(), full: string[] = [], shut = new Map<string, Set<string>>(), closed = new Set<string>(), read = new Map<string, number>();
  for (const r of await sql`select school, ymd::text as ymd, present, (at at time zone 'Australia/Sydney')::date > ymd as over from ama_os.efc_class_scans where school = any(${SCHOOLS}) and ymd >= ${shift(from, -84)} and ymd < ${now}`) { // 12 weeks before the start too, to know a school's usual days
    const sc = s(r.school), d = s(r.ymd); let m = days.get(sc); if (!m) days.set(sc, m = new Map()); m.set(d, Number(r.present)); if (r.over) read.set(monday(d), (read.get(monday(d)) ?? 0) + 1); }
  let weeks = 0; for (let w = from; w < now && today >= shift(w, 9); w = shift(w, 7)) { weeks++; if (read.get(w) === 7 * SCHOOLS.length) full.push(w); }
  for (const [sc, m] of days) { // the days a school usually has classes, then the weeks it had nobody on two of them (or at all)
    const usual = [1, 2, 3, 4, 5, 6, 7].filter((k) => { const L = [...m].filter(([d]) => dowOf(d) === k); return L.length > 0 && L.filter(([, n]) => n > 0).length * 2 >= L.length; }), S = new Set<string>();
    for (const w of full) { const off = usual.filter((k) => !m.get(shift(w, k - 1))).length; if (off >= 2 || off === usual.length) S.add(w); }
    shut.set(sc, S); }
  const list = new Map<string, Set<string>>(); for (const r of await tab("Closed dates", "Date")) { const d = dayIn(r["Date"]); if (d) list.set(monday(d), (list.get(monday(d)) ?? new Set()).add(d)); }
  for (const [w, d] of list) if (d.size >= 2) closed.add(w);
  return { full, shut, closed, now, weeks, /** the first week isn't over yet, so there is nothing to count */ early: !weeks, ready: weeks > 0 && full.length === weeks };
}
async function holdsBy() {
  const by = new Map<string, { s: string; e: string }[]>();
  for (const r of await tab("Holds", "Request ID")) { if (/declin|withdrawn|^saved|cancel|test|no freeze|await/i.test(s(r["Status"]))) continue;
    const m = s(r["Mobile"]).replace(/\D/g, "").slice(-9), a = dayIn(r["Freeze starts"]); if (m.length !== 9 || !a) continue; by.set(m, [...(by.get(m) ?? []), { s: a, e: dayIn(r["Resumed at"]) || dayIn(r["Freeze ends"]) }]); }
  return by;
}
/** Families by mobile (all of them, or the one these numbers belong to). People who left are read too, so earlier weeks add up. */
async function families(from: string, m9s?: string[]) {
  const P = await sql`select p.member_id, p.school, p.student, p.m9, p.left_on is null as here, x.hist from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) where ${m9s ? sql`p.m9 = any(${m9s})` : sql`true`} order by p.member_id`, F = new Map<string, Fam>(), of = new Map<string, Fam>();
  for (const p of P) { const k = m9s ? "one" : s(p.m9) || "id" + s(p.member_id); let f = F.get(k); if (!f) F.set(k, f = { ids: [], subs: [], went: new Map(), by: new Map(), schools: new Set(), mobiles: new Set(), wait: false, enrol: new Map(), sheet: new Map() });
    of.set(s(p.member_id), f); if (s(p.m9)) f.mobiles.add(s(p.m9)); f.subs.push(...((p.hist ?? []) as Hist[])); if (p.here) { f.ids.push({ id: s(p.member_id), school: s(p.school), name: s(p.student) }); f.schools.add(s(p.school)); if (!p.hist) f.wait = true; } }
  const ids = [...of.keys()]; if (!ids.length) return F;
  for (const r of await sql`select member_id, progs from ama_os.makeup_enrol where progs is not null and ${m9s ? sql`member_id = any(${ids})` : sql`true`}`) of.get(s(r.member_id))?.enrol.set(s(r.member_id), r.progs as Enrol[]);
  for (const r of await sql`select member_id, kind, starts::text as s, coalesce(ends::text, '') as e, case when kind = 'stop' then (select json_agg(distinct date_trunc('week', c.ymd)::date::text) from ama_os.efc_classes c where c.member_id = m.member_id and c.ymd >= m.starts) end as back from ama_os.makeup_sheet m where ${m9s ? sql`member_id = any(${ids})` : sql`member_id is not null`}`) { const g = of.get(s(r.member_id))?.sheet, k = s(r.member_id); g?.set(k, [...(g.get(k) ?? []), { kind: s(r.kind), s: s(r.s), e: s(r.e), back: (r.back ?? []) as string[] }]); }
  for (const r of await sql`select member_id, json_object_agg(w, n) as j from (select member_id, date_trunc('week', ymd)::date::text as w, count(*)::int as n from ama_os.efc_classes where ymd >= ${from} and ${m9s ? sql`member_id = any(${ids})` : sql`true`} group by 1, 2) x group by 1`) { const f = of.get(s(r.member_id)); if (!f) continue;
    const g = new Map(Object.entries(r.j as Record<string, number>)); f.by.set(s(r.member_id), g); for (const [w, n] of g) f.went.set(w, (f.went.get(w) ?? 0) + n); }
  return F;
}
/** A student's classes a week on EFC's enrolments; null when one of their programmes has no number, or they haven't been read. */
const enrolOf = (L: Enrol[] | undefined) => !L?.length || L.some((p) => p.n === null) ? null : L.reduce((t, p) => t + p.n!, 0);
type Cal = Awaited<ReturnType<typeof calendar>>;
const work = (f: Fam, C: Cal, H: Awaited<ReturnType<typeof holdsBy>>, keep: number) => creditsOf({ subs: f.subs, went: f.went, kids: f.ids.map((k) => ({ id: k.id, went: f.by.get(k.id) ?? new Map(), n: enrolOf(f.enrol.get(k.id)), off: (f.sheet.get(k.id) ?? []).map((h) => h.kind === "stop" ? stopGap(h.s, h.back, C.now) : { s: h.s, e: h.e ? shift(h.e, -1) : "" }) })), holds: [...f.mobiles].flatMap((m) => H.get(m) ?? []), weeks: C.full, now: C.now, keep,
  closed: new Set([...C.closed, ...[...f.schools].flatMap((x) => [...(C.shut.get(x) ?? [])])]) });
const usable = (f: Fam) => f.ids.length > 0 && f.ids.length <= 10 && !f.wait; // a number on more than 10 students is a placeholder, not a family

/** Why a student is on the skip list now (or from the next fortnight): the day they're due back and the Monday their missed classes count from; until "" is no date. null: not on it. */
export function skipOf(sheet: { kind: string; s: string; e: string; back: string[] }[], hub: Off[], today: string, from: string) {
  const live = (h: Off) => h.s <= shift(today, 14) && (!h.e || h.e >= today), L = [...sheet.filter((h) => h.kind === "hold").map((h) => ({ s: h.s, e: h.e && shift(h.e, -1), back: h.e })), ...hub.map((h) => ({ ...h, back: h.e }))].filter(live).sort((a, b) => (a.e || "9") < (b.e || "9") ? 1 : -1);
  if (L.length) { const n = L[0].e ? shift(monday(L[0].e), 7) : ""; return { why: "hold", until: L[0].back, count: n && n < from ? from : n }; }
  return sheet.some((h) => h.kind === "stop" && live(stopGap(h.s, h.back, monday(today)))) ? { why: "stop", until: "", count: "" } : null;
}

/** One family's make-up classes, for the family page. null when they aren't a family in EFC now. */
export async function makeupFor(m9s: string[]) {
  const K = await cfg(), f = (await families(K.from, m9s)).get("one"); if (!f || !f.ids.length) return null;
  const [C, H, E] = await Promise.all([calendar(ymd(), K.from), holdsBy(), sql`select member_id, active, ours, bal, programme, error, op is not null as busy from ama_os.makeup_efc where member_id = any(${f.ids.map((k) => k.id)})`]), row = new Map(E.map((r) => [s(r.member_id), r]));
  const c = usable(f) ? work(f, C, H, K.keep) : null, kids = f.ids.map((k) => { const r = row.get(k.id); return { id: k.id, name: k.name, n: c?.by[k.id] ?? 0, efc: r?.active ? { n: Number(r.ours), bal: Number(r.bal), prog: s(r.programme), error: s(r.error) || (r.busy ? "Waiting for EFC to answer." : "") } : null, skip: skipOf(f.sheet.get(k.id) ?? [], [...f.mobiles].flatMap((m) => H.get(m) ?? []), ymd(), K.from) }; });
  return { credits: c?.credits ?? 0, next: c?.next ?? "", nextN: c?.nextN ?? 0, weeks: c?.weeks.slice(0, 8) ?? [], state: c?.state ?? "reading", keep: K.keep, kids, auto: K.efc, add: K.add, from: K.from, read: C.ready || C.early ? null : { n: C.full.length, of: C.weeks } };
}

/** Every student now in EFC: how many make-up classes they have, and why when they aren't counted. Kept as ama_os.cache 'makeup_list', hourly. */
function tallyOf(F: Map<string, Fam>, C: Cal, H: Awaited<ReturnType<typeof holdsBy>>, K: { keep: number; from: string }) {
  const rows: Row[] = []; for (const f of F.values()) { if (!f.ids.length) continue; const ok = usable(f), c = ok ? work(f, C, H, K.keep) : null;
    for (const k of f.ids) { const state = c?.state ?? (f.wait ? "reading" : "number"), on = state === "ok"; rows.push({ id: k.id, name: k.name, school: k.school, state, n: on ? c!.by[k.id] ?? 0 : 0, missed: on ? c!.missed[k.id] ?? 0 : 0, used: on ? Object.values(c!.usedBy[k.id] ?? {}).reduce((t, n) => t + n, 0) : 0, next: on ? c!.open[k.id]?.[0]?.exp ?? "" : "", fam: f.ids.length, own: f.subs.some((x) => x.m === k.id && (!x.e || x.e >= C.now)), enrol: f.enrol.get(k.id) ?? null,
      pack: [...new Set(f.subs.filter((x) => x.s <= shift(C.now, 6) && (!x.e || x.e >= C.now)).map((x) => s(x.d)))], by: c?.from ?? null, named: c?.named ?? null, enrolled: enrolOf(f.enrol.get(k.id)) }); } }
  return { at: new Date().toISOString(), from: K.from, months: K.keep, read: C.full.length, of: C.weeks, ready: C.ready || C.early, shut: Object.fromEntries([...C.shut].map(([k, S]) => [k, [...S]])), closed: [...C.closed].filter((w) => w >= K.from && w < C.now), rows };
}

// ---------- EFC's credits ----------
type Prog = { id: string; name: string; credits: number; perWeek: number | null };
/** The student's programmes in EFC. The credits go where they already are, else on the programme they've trained in most in the last 6 weeks. */
async function progsOf(school: string, id: string): Promise<Prog[]> {
  const r = await efcGetFull(school, "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id) + "/enrolment"); if (r.code !== 200) throw new Error("EFC " + r.code);
  return (((r.body as Row)?.programmes ?? []) as Row[]).map((p) => ({ id: s(p.programmeId), name: s(p.name), credits: Number(p.credits) || 0, perWeek: p.sessionsPerWeek === null || p.sessionsPerWeek === undefined ? null : Number(p.sessionsPerWeek) })).filter((p) => p.id);
}
async function pick(school: string, id: string, L: Prog[], have: string): Promise<Prog> {
  const was = L.find((p) => p.id === have); if (was) return was; if (!L.length) throw new Error("Not on a programme in EFC, so there's nowhere to put the credits."); if (L.length === 1) return L[0];
  const r = await efcGetFull(school, "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id) + "/bookings?startDate=" + shift(ymd(), -42) + "&endDate=" + ymd()), n = new Map<string, number>(); if (r.code !== 200) throw new Error("EFC " + r.code);
  for (const x of Array.isArray(r.body) ? r.body as Row[] : []) if (x.status !== "cancelled" && (x.attended || (x.checkIn as Row)?.status === "present")) { const p = s(((x.bookable as Row)?.programme as Row)?.name).toLowerCase(); n.set(p, (n.get(p) ?? 0) + 1); }
  const of = (p: Prog) => n.get(p.name.toLowerCase()) ?? 0, best = [...L].sort((a, b) => of(b) - of(a) || Number(/taekwondo|little dragon/i.test(b.name)) - Number(/taekwondo|little dragon/i.test(a.name)))[0]; return best;
}
/** Every student's programmes and classes a week from EFC, each once a day: max a run, the ones never read first. Only reads EFC. */
async function readEnrol(max: number): Promise<number> {
  const L = await sql`select p.member_id as id, p.school from ama_os.efc_people p left join ama_os.makeup_enrol e using (member_id) where p.left_on is null and p.school = any(${SCHOOLS}) and (e.tried_at is null or e.tried_at < now() - interval '1 day') order by e.tried_at nulls first, p.member_id limit ${max}`, t0 = Date.now(); let n = 0, bad = 0;
  for (let i = 0; i < L.length && bad < 5 && Date.now() - t0 < 20000; i += 6) await Promise.all(L.slice(i, i + 6).map(async (r) => { let v: Enrol[] | null = null; try { v = (await progsOf(s(r.school), s(r.id))).map((p) => ({ name: p.name, n: p.perWeek })); n++; } catch { bad++; }
    await sql`insert into ama_os.makeup_enrol (member_id, progs) values (${s(r.id)}, ${v ? sql.json(v as never) : null}) on conflict (member_id) do update set progs = coalesce(excluded.progs, ama_os.makeup_enrol.progs), tried_at = now()`; }));
  return n;
}
type Change = { idem: string; delta: number; at: string };
/** Makes the change noted in the row. EFC runs one key once for 24 hours, so a change it never answered is simply asked again. "" when done. */
async function change(id: string, school: string, prog: string, op: Change, who: string): Promise<string> {
  const r = await efcWrite(school, "POST", "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id) + "/enrolment/programmes/" + encodeURIComponent(prog) + "/credits", { credits: op.delta }, { "Idempotency-Key": op.idem }), code = s(r.body?.code);
  if (r.code >= 200 && r.code < 300) { await sql.begin(async (tx) => { await tx`update ama_os.makeup_efc set op = null, error = '' where member_id = ${id}`; await tx`insert into ama_os.makeup_log (member_id, delta, bal, who) values (${id}, ${op.delta}, ${Number(r.body?.credits) || 0}, ${who})`; }); return ""; }
  const e = "EFC " + r.code + " " + (code || s(r.text).slice(0, 100));
  // refused outright: nothing moved, so our record goes back to what it was; anything else may have gone through and is asked again with the same key
  if (r.code >= 400 && r.code < 500 && r.code !== 408 && r.code !== 429 && code !== "idempotencyKeyInFlight") await sql`update ama_os.makeup_efc set op = null, ours = ours - ${op.delta}, bal = bal - ${op.delta}, error = ${e} where member_id = ${id}`;
  else await sql`update ama_os.makeup_efc set error = ${e} where member_id = ${id}`;
  return e;
}
/** The "expired" notes for a student, once the credit itself is off. Tried on 3 runs, with the same key so EFC adds it once. */
async function notes(k: { id: string; school: string }) {
  for (const x of await sql`update ama_os.makeup_expired set tries = tries + 1, at = now() where member_id = ${k.id} and status = 'queued' returning week::text as week, body, idem, tries`) {
    const r = await efcWrite(k.school, "POST", "/version/1/locations/" + await efcLoc(k.school) + "/members/" + encodeURIComponent(k.id) + "/notes", { content: s(x.body) }, { "Idempotency-Key": s(x.idem) }), ok = r.code >= 200 && r.code < 300;
    await sql`update ama_os.makeup_expired set status = ${ok ? "sent" : Number(x.tries) >= 3 ? "failed" : "queued"}, error = ${ok ? "" : "EFC " + r.code + " " + s(r.text).slice(0, 120)} where member_id = ${k.id} and week = ${x.week}`; }
}
/** One student: EFC's balance is read, what EFC took is counted, and the difference is added or taken off. "" when in step. */
async function syncOne(k: { id: string; school: string }, w: Want, who: string): Promise<string> {
  await sql`insert into ama_os.makeup_efc (member_id, school) values (${k.id}, ${k.school}) on conflict (member_id) do nothing`;
  const row = (await sql`update ama_os.makeup_efc set busy_at = now(), school = ${k.school} where member_id = ${k.id} and (busy_at is null or busy_at < now() - interval '3 minutes') returning *`)[0]; if (!row) return "Already being done.";
  try {
    if (row.op) { const op = row.op as Change; if (Date.now() - Date.parse(op.at) < 23 * 36e5) { const e = await change(k.id, s(row.school), s(row.programme_id), op, who); if (e) return e; return await syncAgain(k, w, who); }
      // EFC has forgotten the key: its balance says whether the change went through
      const now = (await progsOf(k.school, k.id)).find((p) => p.id === s(row.programme_id))?.credits, went = now === Number(row.bal); await sql`update ama_os.makeup_efc set op = null, ours = ours - ${went ? 0 : op.delta}, bal = bal - ${went ? 0 : op.delta} where member_id = ${k.id}`; return await syncAgain(k, w, who); }
    const P = await pick(k.school, k.id, await progsOf(k.school, k.id), s(row.programme_id)), first = P.id !== s(row.programme_id); // new here, or moved to another programme: EFC's balance there is all theirs
    const was: Kept = first ? { ours: 0, bal: P.credits, pend: [], seen: w.used } : { ours: Number(row.ours), bal: Number(row.bal), pend: row.pend as Kept["pend"], seen: row.seen as Kept["seen"] };
    const n = settle(was, P.credits, w.open, w.used, ymd()), op: Change | null = n.delta ? { idem: crypto.randomUUID(), delta: n.delta, at: new Date().toISOString() } : null;
    // the ones that ran out while they were on EFC: a note each, except where EFC had already taken it for a booking
    for (const l of w.gone) { const added = ymd(new Date(row.added_at as string)); if (first || l.exp < added) continue; const n = Math.max(0, l.n - was.pend.reduce((t, p) => t + (p.exp === l.exp ? p.n : 0), 0));
      await sql`insert into ama_os.makeup_expired (member_id, week, n, body, status) values (${k.id}, ${l.w}, ${n}, ${n ? expiredText(l.w, n) : ""}, ${n ? "queued" : "skip"}) on conflict (member_id, week) do nothing`; }
    await sql`update ama_os.makeup_efc set programme_id = ${P.id}, programme = ${P.name}, ours = ${n.ours}, bal = ${n.bal}, pend = ${sql.json(n.pend as never)}, seen = ${sql.json(n.seen as never)}, op = ${op ? sql.json(op as never) : null}, error = '', checked_at = now() where member_id = ${k.id}`;
    const e = op ? await change(k.id, k.school, P.id, op, who) : ""; if (!e) await notes(k); return e;
  } catch (e) { const t = err(e); await sql`update ama_os.makeup_efc set error = ${t}, checked_at = now() where member_id = ${k.id}`; return t; }
  finally { await sql`update ama_os.makeup_efc set busy_at = null where member_id = ${k.id}`; }
}
const syncAgain = async (k: { id: string; school: string }, w: Want, who: string) => { await sql`update ama_os.makeup_efc set busy_at = null where member_id = ${k.id}`; return await syncOne(k, w, who); };
type Want = { open: Lot[]; gone: Lot[]; used: Record<string, number> };
const wantOf = (c: Credits | null, id: string): Want => ({ open: c?.state === "ok" ? c.open[id] ?? [] : [], gone: c?.gone[id] ?? [], used: c?.usedBy[id] ?? {} }); // membership ended or unlimited now: none

/** Mark and Tate: put this family's make-up classes on their EFC credits now (on), and keep them in step from here; or take them out again. */
export async function familyEfc(m9s: string[], on: boolean, who: string): Promise<Row> {
  const K = await cfg(); if (on && !K.add) return { ok: false, error: "Adding to EFC is switched off until the numbers have been checked." };
  const f = m9s.length ? (await families(K.from, m9s)).get("one") : undefined; if (!f || !f.ids.length) return { ok: false, error: "This family isn't in EFC now." };
  const [C, H] = await Promise.all([calendar(ymd(), K.from), holdsBy()]); if (on && C.early) return { ok: false, error: "Make-up classes haven't started counting yet." };
  if (on && !C.ready) return { ok: false, error: "Still reading classes from EFC (" + C.full.length + " of " + C.weeks + " weeks). Try again once they're all in, so the number is right." };
  const c = usable(f) ? work(f, C, H, K.keep) : null; if (on && c?.state !== "ok") return { ok: false, error: "There are no make-up classes to count for this family." };
  const have = new Set((await sql`select member_id from ama_os.makeup_efc where member_id = any(${f.ids.map((k) => k.id)})`).map((r) => s(r.member_id))), bad: string[] = [];
  for (const k of f.ids) { if (!on && !have.has(k.id)) continue; const e = await syncOne(k, on ? wantOf(c!, k.id) : { ...wantOf(c, k.id), open: [], gone: [] }, who); if (e) bad.push(k.name.split(" ")[0] + " (" + e + ")"); else await sql`update ama_os.makeup_efc set active = ${on} where member_id = ${k.id}`; }
  await sql`insert into ama_os.audit (actor, action, detail) values (${who}, ${on ? "makeup credits in EFC" : "makeup credits out of EFC"}, ${sql.json({ members: f.ids.map((k) => k.id), bad } as never)})`.catch(() => {});
  return bad.length ? { ok: false, error: "EFC didn't take it for " + bad.join(", ") + "." } : { ok: true, makeup: await makeupFor(m9s) };
}
export async function setMakeup(b: Row, who: string): Promise<Row> {
  const set = (k: string, v: string) => sql`insert into ama_os.settings (key, value, set_by, set_at) values (${k}, ${v}, ${who}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  if (b.months !== undefined) { const n = Number(b.months); if (!Number.isInteger(n) || n < 1 || n > 24) return { ok: false, error: "Choose 1 to 24 months." }; await set("makeup_months", String(n)); }
  if (b.from !== undefined) { const d = s(b.from); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > shift(ymd(), 92) || d < shift(ymd(), -780)) return { ok: false, error: "Choose a day in the last two years or the next three months." }; await set("makeup_from", monday(d)); }
  if (b.efc !== undefined) { const v = s(b.efc); if (!["off", "try", "on"].includes(v)) return { ok: false, error: "Choose off, try or on." }; await set("makeup_efc", v); }
  return { ok: true, ...(await cfg()) };
}
/** Every minute: what the count needs from EFC. A year of class registers once, 60 a run, and every student's enrolments once a day, 120 a run. */
export async function readTick(): Promise<Row> {
  if (!(await claim("makeup_read", 0.7))) return { ok: true, busy: true };
  const t0 = Date.now(), old = await oldDays((await cfg()).from, 60), enrol = old.errs.length < 3 ? await readEnrol(120) : 0, r = { ok: true, ...old, enrol, ms: Date.now() - t0 }; await save("makeup_read_last", r); return r;
}
/** Every 10 minutes: families whose number changed first, then the ones read longest ago (EFC may have taken a credit), 24 students a run.
 *  Only families added by hand, or every family while makeup_efc is on. The preview changes nothing: counts, and 20 students' settings in EFC. */
export async function makeupTick(o: { preview?: boolean } = {}): Promise<Row> {
  const K = await cfg(), rows = new Map((await sql`select member_id, active, ours, pend, op is not null as busy, checked_at, error from ama_os.makeup_efc`).map((r) => [s(r.member_id), r])), any = [...rows.values()].some((r) => r.active);
  // the list: hourly, or every run until the whole year has been read
  const tally = !o.preview && await claim("makeup_tally", (await sql`select 1 from ama_os.cache where key = 'makeup_list' and data->'ready' = 'true'`).length ? 55 : 8);
  if (!o.preview && !tally && (!K.add || (!K.efc && !any))) return { ok: true, off: true };
  if (!o.preview && !(await claim("makeup_run", 8))) return { ok: true, busy: true };
  const [C, H, F] = await Promise.all([calendar(ymd(), K.from), holdsBy(), families(K.from)]), due: { k: { id: string; school: string }; want: Want; n: number; rank: number }[] = []; let fams = 0, credits = 0;
  if (tally) await save("makeup_list", tallyOf(F, C, H, K));
  if (!o.preview && (!K.add || (!K.efc && !any) || !C.ready)) return { ok: true, tally, off: !K.add || (!K.efc && !any), read: C.full.length, of: C.weeks };
  for (const f of F.values()) { if (!usable(f)) continue; const mine = f.ids.filter((k) => { const r = rows.get(k.id); return r ? r.active : K.efc || o.preview; }); if (!mine.length) continue;
    const c = work(f, C, H, K.keep); if (c.state === "unknown") continue; if (c.credits && c.state === "ok") { fams++; credits += c.credits; }
    for (const k of mine) { const r = rows.get(k.id), want = wantOf(c, k.id), n = want.open.reduce((t, l) => t + l.n, 0), age = r?.checked_at ? Date.now() - new Date(r.checked_at as string).getTime() : Infinity; if (!r && !n) continue;
      const should = r ? Math.max(0, n - (r.pend as Kept["pend"]).reduce((t, p) => t + (p.exp >= ymd() ? p.n : 0), 0)) : n, off = !r || r.busy || Number(r.ours) !== should;
      if (off ? age > (r?.error ? 36e5 : 0) : age > 12 * 36e5) due.push({ k, want, n, rank: off ? 1 : -age }); } }
  if (o.preview) { const n = { limit: 0, noLimit: 0, haveCredits: 0, several: 0, failed: 0 }, L = due.filter((d) => d.n).slice(0, 20); for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(async ({ k }) => { try { const P = await progsOf(k.school, k.id); if (P.some((p) => p.perWeek !== null)) n.limit++; else n.noLimit++; if (P.some((p) => p.credits)) n.haveCredits++; if (P.length > 1) n.several++; } catch { n.failed++; } }));
    return { ok: true, families: fams, read: C.full.length, of: C.weeks, students: due.filter((d) => d.n).length, credits, keep: K.keep, sample: n }; }
  const L = due.sort((a, b) => Number(b.rank === 1) - Number(a.rank === 1) || a.rank - b.rank || 0).slice(0, 24); let done = 0, failed = 0; const t0 = Date.now();
  for (let i = 0; i < L.length && Date.now() - t0 < 60000; i += 4) await Promise.all(L.slice(i, i + 4).map(async (d) => { if (await syncOne(d.k, d.want, "AMA OS")) failed++; else done++; }));
  return { ok: true, done, failed, left: due.length - L.length };
}
