// 30 Dec 2026 (Tate): make-up classes. A family that used fewer classes in a week than its memberships pay for gets the difference as make-up
// classes; going to more than that in a later week uses them, oldest first; what isn't used runs out after a set number of weeks (makeup_weeks, 4).
// What was missed is worked out for the family, because many memberships sit on a brother, sister or parent; each one then goes to the child who
// was furthest short that week, because EFC keeps credits per student.
// A week earns nothing until its registers have settled (Wednesday), on a hold, unlimited, when a membership started or stopped part-way, when a
// package isn't recognised, when one of the family's schools had no classes, or with two or more closed days (holiday weeks aren't in the fees).
// Worked out fresh from EFC's class registers (efc_classes) and memberships (efc_subs), so a class added late puts itself right.
// EFC: they are real credits on the student's programme (POST .../enrolment/programmes/{id}/credits). EFC may take one itself when an extra class
// is booked, so the balance is always read first and what EFC took is counted, never taken again (settle). Credits a family bought stay theirs.
// The timer keeps the families someone added by hand in step; it does every family only while the setting makeup_efc is 'on'. Nothing is sent.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import type { Hist } from "./efcuse.ts";
import { perWeek } from "./feeds.ts";
import { at, claim, dowOf, err, type Row, s, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

export const monday = (d: string) => shift(d, 1 - dowOf(d));
/** A sheet date as a Sydney day, or "". */
const dayIn = (v: unknown) => { const d = s((v as Row)?.$day); if (d) return d.slice(0, 10); const t = at(v); return t ? ymd(t) : ""; };

export type Week = { w: string; paid: number; went: number; add: number; used: number; why: string };
/** by: how many each child has now; usedBy: how many each child used, by week. */
export type Credits = { credits: number; next: string; nextN: number; weeks: Week[]; state: "ok" | "none" | "unlimited" | "unknown"; by: Record<string, number>; usedBy: Record<string, Record<string, number>> };
type Kid = { id: string; went: Map<string, number> };
type In = { subs: Hist[]; went: Map<string, number>; kids: Kid[]; holds: { s: string; e: string }[]; closed: Set<string>; weeks: string[]; now: string; keep: number };

/** One family. weeks: Mondays of the finished weeks that have been read in full, oldest first; now: this week's Monday. went: the whole family's
 *  classes; kids: the ones enrolled now, who the make-up classes go to. */
export function creditsOf(x: In): Credits {
  const subs = x.subs.filter((a, i) => !a.i || x.subs.findIndex((b) => b.i === a.i) === i).map((a) => ({ ...a, p: perWeek(a.d, a.a) })).filter((a) => !a.p.skip);
  const lots: { exp: string; n: number; kid: string }[] = [], weeks: Week[] = [], usedBy: Credits["usedBy"] = {};
  const sum = (L: typeof subs) => L.reduce((t, a) => t + a.p.base + a.p.up, 0);
  for (const w of [...x.weeks.filter((d) => d < x.now), x.now]) {
    const sun = shift(w, 6), on = subs.filter((a) => a.s <= sun && (!a.e || a.e >= w)), all = on.filter((a) => a.s <= w && (!a.e || a.e >= sun)), went = x.went.get(w) ?? 0;
    const paid = Math.floor(sum(all)), most = Math.ceil(sum(on)), r: Week = { w, paid, went, add: 0, used: 0, why: "" };
    if (!on.length) continue;
    weeks.push(r);
    if (x.holds.some((h) => h.s <= sun && (!h.e || h.e >= w))) { r.why = "On hold"; continue; }
    if (on.some((a) => a.p.unl)) { r.why = "Unlimited"; continue; }
    if (on.some((a) => a.p.unknown)) { r.why = "Package not recognised"; continue; }
    // how far each child is under (+) or over (-) their own classes; an even share of the family's when a child has no membership of their own
    const own = x.kids.map((k) => sum(on.filter((a) => a.m === k.id))), each = own.every((n) => n > 0), short = x.kids.map((k, i) => (each ? own[i] : most / x.kids.length) - (k.went.get(w) ?? 0));
    for (let over = went - most; over > 0; over--) {
      const i = short.indexOf(Math.min(...short)), open = lots.filter((l) => l.n > 0 && l.exp >= w), l = open.find((l) => l.kid === x.kids[i]?.id) ?? open[0]; if (!l) break;
      l.n--; r.used++; if (i >= 0) short[i]++; const u = usedBy[l.kid] ??= {}; u[w] = (u[w] ?? 0) + 1;
    }
    if (w === x.now) { r.why = "This week so far"; continue; }
    if (all.length !== on.length) { r.why = "Membership changed that week"; continue; }
    if (went >= paid) continue;
    if (x.closed.has(w)) { r.why = "Closed that week"; continue; }
    if (!x.kids.length) continue;
    r.add = paid - went; const exp = shift(sun, x.keep * 7);
    for (let n = r.add; n > 0; n--) { const i = short.indexOf(Math.max(...short)), kid = x.kids[i].id, l = lots.find((l) => l.exp === exp && l.kid === kid); short[i]--; if (l) l.n++; else lots.push({ exp, n: 1, kid }); }
  }
  const left = lots.filter((l) => l.n > 0 && l.exp >= x.now), live = subs.filter((a) => a.s <= shift(x.now, 6) && (!a.e || a.e >= x.now)), next = left.map((l) => l.exp).sort()[0] ?? "", by: Record<string, number> = {};
  for (const l of left) by[l.kid] = (by[l.kid] ?? 0) + l.n;
  return { credits: left.reduce((t, l) => t + l.n, 0), next, nextN: left.reduce((t, l) => t + (l.exp === next ? l.n : 0), 0), weeks: weeks.reverse(), by, usedBy,
    state: !live.length ? "none" : live.some((a) => a.p.unl) ? "unlimited" : live.some((a) => a.p.unknown) ? "unknown" : "ok" };
}

// ---------- keeping EFC's balance in step (no reading or writing here, so it can be tested) ----------
export type Kept = { ours: number; bal: number; pend: { exp: string; n: number }[]; seen: Record<string, number> };
/** What to change in EFC. k: what we last left there; bal: EFC's balance now; want: make-up classes the student has; used: the ones used, by week;
 *  exp: when a credit EFC has already taken stops counting. A drop in EFC is a make-up class spent there, even before the class is attended; when
 *  its attendance shows up in `used` the two cancel out. A rise first gives back what EFC took (a cancelled booking); the rest was bought. */
export function settle(k: Kept, bal: number, want: number, used: Record<string, number>, exp: string, today: string): Kept & { delta: number } {
  let ours = k.ours, pend = k.pend.filter((p) => p.n > 0 && p.exp >= today).map((p) => ({ ...p }));
  const take = (n: number, L: typeof pend) => { let got = 0; for (const p of L) { const m = Math.min(p.n, n - got); p.n -= m; got += m; } return got; };
  if (bal > k.bal) ours += take(bal - k.bal, [...pend].reverse());
  else if (bal < k.bal) { const n = Math.min(k.bal - bal, ours); ours -= n; if (n) pend.push({ exp, n }); }
  take(Object.entries(used).reduce((t, [w, n]) => t + Math.max(0, n - (k.seen[w] ?? 0)), 0), pend);
  pend = pend.filter((p) => p.n > 0);
  const target = Math.max(0, want - pend.reduce((t, p) => t + p.n, 0)), delta = target - ours;
  return { ours: target, bal: bal + delta, pend, seen: used, delta };
}

// ---------- the database ----------
type Fam = { ids: { id: string; school: string; name: string }[]; subs: Hist[]; went: Map<string, number>; by: Map<string, Map<string, number>>; schools: Set<string>; mobiles: Set<string>; wait: boolean };
const cfg = async () => { const r = Object.fromEntries((await sql`select key, value from ama_os.settings where key in ('makeup_efc', 'makeup_weeks')`).map((x) => [s(x.key), s(x.value)])); return { efc: r.makeup_efc === "on", keep: Math.max(1, Math.min(8, Math.round(Number(r.makeup_weeks)) || 4)) }; };
/** The finished weeks EFC's registers have been read for in full (every school, every day, after the day was over) and have settled: late sign-ins
 *  are read again for 3 days, so a week counts from Wednesday. Also each school's weeks with no classes. */
async function calendar(today: string) {
  const full: string[] = [], empty = new Map<string, Set<string>>(), closed = new Set<string>(), now = monday(today), n = new Map<string, number>();
  for (const r of await sql`select date_trunc('week', ymd)::date::text as w, school, count(*) filter (where (at at time zone 'Australia/Sydney')::date > ymd)::int as n, sum(present)::int as p from ama_os.efc_class_scans where school = any(${SCHOOLS}) group by 1, 2`) {
    const w = s(r.w); n.set(w, (n.get(w) ?? 0) + Number(r.n)); if (!Number(r.p)) empty.set(w, (empty.get(w) ?? new Set()).add(s(r.school))); }
  for (const [w, k] of n) if (w < now && today >= shift(w, 9) && k === 7 * SCHOOLS.length) full.push(w);
  const days = new Map<string, Set<string>>(); for (const r of await tab("Closed dates", "Date")) { const d = dayIn(r["Date"]); if (d) days.set(monday(d), (days.get(monday(d)) ?? new Set()).add(d)); }
  for (const [w, d] of days) if (d.size >= 2) closed.add(w);
  return { full: full.sort(), empty, closed, now };
}
async function holdsBy() {
  const by = new Map<string, { s: string; e: string }[]>();
  for (const r of await tab("Holds", "Request ID")) { if (/declin|withdrawn|^saved|cancel|test|no freeze|await/i.test(s(r["Status"]))) continue;
    const m = s(r["Mobile"]).replace(/\D/g, "").slice(-9), a = dayIn(r["Freeze starts"]); if (m.length !== 9 || !a) continue; by.set(m, [...(by.get(m) ?? []), { s: a, e: dayIn(r["Resumed at"]) || dayIn(r["Freeze ends"]) }]); }
  return by;
}
/** Families by mobile (all of them, or the one these numbers belong to). People who left are read too, so earlier weeks add up. */
async function families(m9s?: string[]) {
  const P = await sql`select p.member_id, p.school, p.student, p.m9, p.left_on is null as here, x.hist from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) where ${m9s ? sql`p.m9 = any(${m9s})` : sql`true`} order by p.member_id`, F = new Map<string, Fam>(), of = new Map<string, Fam>();
  for (const p of P) { const k = m9s ? "one" : s(p.m9) || "id" + s(p.member_id); let f = F.get(k); if (!f) F.set(k, f = { ids: [], subs: [], went: new Map(), by: new Map(), schools: new Set(), mobiles: new Set(), wait: false });
    of.set(s(p.member_id), f); if (s(p.m9)) f.mobiles.add(s(p.m9)); f.subs.push(...((p.hist ?? []) as Hist[])); if (p.here) { f.ids.push({ id: s(p.member_id), school: s(p.school), name: s(p.student) }); f.schools.add(s(p.school)); if (!p.hist) f.wait = true; } }
  const ids = [...of.keys()]; if (!ids.length) return F;
  for (const r of await sql`select member_id, date_trunc('week', ymd)::date::text as w, count(*)::int as n from ama_os.efc_classes where ${m9s ? sql`member_id = any(${ids})` : sql`true`} group by 1, 2`) { const id = s(r.member_id), f = of.get(id), w = s(r.w), n = Number(r.n); if (!f) continue;
    f.went.set(w, (f.went.get(w) ?? 0) + n); let g = f.by.get(id); if (!g) f.by.set(id, g = new Map()); g.set(w, n); }
  return F;
}
type Cal = Awaited<ReturnType<typeof calendar>>;
const work = (f: Fam, C: Cal, H: Awaited<ReturnType<typeof holdsBy>>, keep: number) => creditsOf({ subs: f.subs, went: f.went, kids: f.ids.map((k) => ({ id: k.id, went: f.by.get(k.id) ?? new Map() })), holds: [...f.mobiles].flatMap((m) => H.get(m) ?? []), weeks: C.full, now: C.now, keep,
  closed: new Set([...C.closed, ...[...C.empty].filter(([, S]) => [...f.schools].some((x) => S.has(x))).map(([w]) => w)]) });
const usable = (f: Fam) => f.ids.length > 0 && f.ids.length <= 10 && !f.wait; // a number on more than 10 students is a placeholder, not a family

/** One family's make-up classes, for the family page. null when they aren't a family in EFC now. */
export async function makeupFor(m9s: string[]) {
  const f = (await families(m9s)).get("one"); if (!f || !f.ids.length) return null;
  const [C, H, K, E] = await Promise.all([calendar(ymd()), holdsBy(), cfg(), sql`select member_id, active, ours, bal, programme, error, op is not null as busy from ama_os.makeup_efc where member_id = any(${f.ids.map((k) => k.id)})`]), row = new Map(E.map((r) => [s(r.member_id), r]));
  const c = usable(f) ? work(f, C, H, K.keep) : null, kids = f.ids.map((k) => { const r = row.get(k.id); return { id: k.id, name: k.name, n: c?.by[k.id] ?? 0, efc: r?.active ? { n: Number(r.ours), bal: Number(r.bal), prog: s(r.programme), error: s(r.error) || (r.busy ? "Waiting for EFC to answer." : "") } : null }; });
  return { credits: c?.credits ?? 0, next: c?.next ?? "", nextN: c?.nextN ?? 0, weeks: c?.weeks.slice(0, 8) ?? [], state: c?.state ?? "reading", keep: K.keep, kids, auto: K.efc };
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
/** One student: EFC's balance is read, what EFC took is counted, and the difference is added or taken off. "" when in step. */
async function syncOne(k: { id: string; school: string }, want: number, used: Record<string, number>, exp: string, who: string): Promise<string> {
  await sql`insert into ama_os.makeup_efc (member_id, school) values (${k.id}, ${k.school}) on conflict (member_id) do nothing`;
  const row = (await sql`update ama_os.makeup_efc set busy_at = now(), school = ${k.school} where member_id = ${k.id} and (busy_at is null or busy_at < now() - interval '3 minutes') returning *`)[0]; if (!row) return "Already being done.";
  try {
    if (row.op) { const op = row.op as Change; if (Date.now() - Date.parse(op.at) < 23 * 36e5) { const e = await change(k.id, s(row.school), s(row.programme_id), op, who); if (e) return e; return await syncAgain(k, want, used, exp, who); }
      // EFC has forgotten the key: its balance says whether the change went through
      const now = (await progsOf(k.school, k.id)).find((p) => p.id === s(row.programme_id))?.credits, went = now === Number(row.bal); await sql`update ama_os.makeup_efc set op = null, ours = ours - ${went ? 0 : op.delta}, bal = bal - ${went ? 0 : op.delta} where member_id = ${k.id}`; return await syncAgain(k, want, used, exp, who); }
    const P = await pick(k.school, k.id, await progsOf(k.school, k.id), s(row.programme_id)), first = P.id !== s(row.programme_id); // new here, or moved to another programme: EFC's balance there is all theirs
    const was: Kept = first ? { ours: 0, bal: P.credits, pend: [], seen: used } : { ours: Number(row.ours), bal: Number(row.bal), pend: row.pend as Kept["pend"], seen: row.seen as Kept["seen"] };
    const n = settle(was, P.credits, want, used, exp || shift(ymd(), 28), ymd()), op: Change | null = n.delta ? { idem: crypto.randomUUID(), delta: n.delta, at: new Date().toISOString() } : null;
    await sql`update ama_os.makeup_efc set programme_id = ${P.id}, programme = ${P.name}, ours = ${n.ours}, bal = ${n.bal}, pend = ${sql.json(n.pend as never)}, seen = ${sql.json(n.seen as never)}, op = ${op ? sql.json(op as never) : null}, error = '', checked_at = now() where member_id = ${k.id}`;
    return op ? await change(k.id, k.school, P.id, op, who) : "";
  } catch (e) { const t = err(e); await sql`update ama_os.makeup_efc set error = ${t}, checked_at = now() where member_id = ${k.id}`; return t; }
  finally { await sql`update ama_os.makeup_efc set busy_at = null where member_id = ${k.id}`; }
}
const syncAgain = async (k: { id: string; school: string }, want: number, used: Record<string, number>, exp: string, who: string) => { await sql`update ama_os.makeup_efc set busy_at = null where member_id = ${k.id}`; return await syncOne(k, want, used, exp, who); };
const kidWant = (c: Credits, id: string) => c.state === "ok" ? c.by[id] ?? 0 : 0; // membership ended or unlimited now: none

/** Mark and Tate: put this family's make-up classes on their EFC credits now (on), and keep them in step from here; or take them out again. */
export async function familyEfc(m9s: string[], on: boolean, who: string): Promise<Row> {
  const f = m9s.length ? (await families(m9s)).get("one") : undefined; if (!f || !f.ids.length) return { ok: false, error: "This family isn't in EFC now." };
  const [C, H, K] = await Promise.all([calendar(ymd()), holdsBy(), cfg()]), c = usable(f) ? work(f, C, H, K.keep) : null; if (on && c?.state !== "ok") return { ok: false, error: "There are no make-up classes to count for this family." };
  const have = new Set((await sql`select member_id from ama_os.makeup_efc where member_id = any(${f.ids.map((k) => k.id)})`).map((r) => s(r.member_id))), bad: string[] = [];
  for (const k of f.ids) { if (!on && !have.has(k.id)) continue; const e = await syncOne(k, on ? c!.by[k.id] ?? 0 : 0, c?.usedBy[k.id] ?? {}, c?.next ?? "", who); if (e) bad.push(k.name.split(" ")[0] + " (" + e + ")"); else await sql`update ama_os.makeup_efc set active = ${on} where member_id = ${k.id}`; }
  await sql`insert into ama_os.audit (actor, action, detail) values (${who}, ${on ? "makeup credits in EFC" : "makeup credits out of EFC"}, ${sql.json({ members: f.ids.map((k) => k.id), bad } as never)})`.catch(() => {});
  return bad.length ? { ok: false, error: "EFC didn't take it for " + bad.join(", ") + "." } : { ok: true, makeup: await makeupFor(m9s) };
}
export async function setMakeup(b: Row, who: string): Promise<Row> {
  const set = (k: string, v: string) => sql`insert into ama_os.settings (key, value, set_by, set_at) values (${k}, ${v}, ${who}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  if (b.weeks !== undefined) { const n = Number(b.weeks); if (!Number.isInteger(n) || n < 1 || n > 8) return { ok: false, error: "Choose 1 to 8 weeks." }; await set("makeup_weeks", String(n)); } // registers are kept 17 weeks, so 8 to use and 8 to look back
  if (typeof b.efc === "boolean") await set("makeup_efc", b.efc ? "on" : "off");
  return { ok: true, ...(await cfg()) };
}
/** Every 10 minutes: families whose number changed first, then the ones read longest ago (EFC may have taken a credit), 24 students a run.
 *  Only families added by hand, or every family while makeup_efc is on. The preview changes nothing: counts, and 20 students' settings in EFC. */
export async function makeupTick(o: { preview?: boolean } = {}): Promise<Row> {
  const K = await cfg(), rows = new Map((await sql`select member_id, active, ours, pend, op is not null as busy, checked_at, error from ama_os.makeup_efc`).map((r) => [s(r.member_id), r])), any = [...rows.values()].some((r) => r.active);
  if (!o.preview && !K.efc && !any) return { ok: true, off: true };
  if (!o.preview && !(await claim("makeup_run", 8))) return { ok: true, busy: true };
  const [C, H, F] = await Promise.all([calendar(ymd()), holdsBy(), families()]), due: { k: { id: string; school: string }; want: number; used: Record<string, number>; next: string; rank: number }[] = []; let fams = 0, credits = 0;
  for (const f of F.values()) { if (!usable(f)) continue; const mine = f.ids.filter((k) => { const r = rows.get(k.id); return r ? r.active : K.efc || o.preview; }); if (!mine.length) continue;
    const c = work(f, C, H, K.keep); if (c.state === "unknown") continue; if (c.credits && c.state === "ok") { fams++; credits += c.credits; }
    for (const k of mine) { const r = rows.get(k.id), want = kidWant(c, k.id), age = r?.checked_at ? Date.now() - new Date(r.checked_at as string).getTime() : Infinity; if (!r && !want) continue;
      const should = r ? Math.max(0, want - (r.pend as Kept["pend"]).reduce((t, p) => t + (p.exp >= ymd() ? p.n : 0), 0)) : want, off = !r || r.busy || Number(r.ours) !== should;
      if (off ? age > (r?.error ? 36e5 : 0) : age > 12 * 36e5) due.push({ k, want, used: c.usedBy[k.id] ?? {}, next: c.next, rank: off ? -1 : -age }); } }
  if (o.preview) { const n = { limit: 0, noLimit: 0, haveCredits: 0, several: 0, failed: 0 }, L = due.filter((d) => d.want).slice(0, 20); for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(async ({ k }) => { try { const P = await progsOf(k.school, k.id); if (P.some((p) => p.perWeek !== null)) n.limit++; else n.noLimit++; if (P.some((p) => p.credits)) n.haveCredits++; if (P.length > 1) n.several++; } catch { n.failed++; } }));
    return { ok: true, families: fams, students: due.filter((d) => d.want).length, credits, keep: K.keep, sample: n }; }
  const L = due.sort((a, b) => a.rank - b.rank || 0).sort((a, b) => Number(b.rank === -1) - Number(a.rank === -1)).slice(0, 24); let done = 0, failed = 0; const t0 = Date.now();
  for (let i = 0; i < L.length && Date.now() - t0 < 60000; i += 4) await Promise.all(L.slice(i, i + 4).map(async (d) => { if (await syncOne(d.k, d.want, d.used, d.next, "AMA OS")) failed++; else done++; }));
  return { ok: true, done, failed, left: due.length - L.length };
}
