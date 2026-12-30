// 30 Dec 2026 (Tate): make-up classes. A family that used fewer classes in a week than its memberships pay for gets the difference as make-up
// classes; going to more than that in a later week uses them, oldest first; what isn't used runs out after a set number of weeks (makeup_weeks, 4).
// They belong to the family, not one child: many memberships sit on a brother, sister or parent, so EFC can't say whose class was missed.
// A week earns nothing while it is still being read, on a hold, unlimited, when a membership started or stopped part-way, when a package isn't
// recognised, when one of the family's schools had no classes, or with two or more closed days (holiday weeks aren't in the fees).
// Worked out fresh from EFC's class registers (efc_classes) and memberships (efc_subs), so a class added late puts itself right.
// The EFC profile: a note a week, only when that week changed something, and only while setting makeup_efc is 'on'. Families are sent nothing.
import { sql } from "./amaos.ts";
import { efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import type { Hist } from "./efcuse.ts";
import { perWeek } from "./feeds.ts";
import { at, claim, dowOf, err, load, type Row, s, save, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

export const monday = (d: string) => shift(d, 1 - dowOf(d));
const nice = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(d + "T12:00:00Z"));
const some = (n: number) => n + (n === 1 ? " make-up class" : " make-up classes");
/** A sheet date as a Sydney day, or "". */
const dayIn = (v: unknown) => { const d = s((v as Row)?.$day); if (d) return d.slice(0, 10); const t = at(v); return t ? ymd(t) : ""; };

export type Week = { w: string; paid: number; went: number; add: number; used: number; why: string };
export type Credits = { credits: number; next: string; nextN: number; weeks: Week[]; state: "ok" | "none" | "unlimited" | "unknown" };
type In = { subs: Hist[]; went: Map<string, number>; holds: { s: string; e: string }[]; closed: Set<string>; weeks: string[]; now: string; keep: number };

/** One family. weeks: Mondays of the finished weeks that have been read in full, oldest first; now: this week's Monday. */
export function creditsOf(x: In): Credits {
  const subs = x.subs.filter((a, i) => !a.i || x.subs.findIndex((b) => b.i === a.i) === i).map((a) => ({ ...a, p: perWeek(a.d, a.a) })).filter((a) => !a.p.skip);
  const lots: { exp: string; n: number }[] = [], weeks: Week[] = [];
  for (const w of [...x.weeks.filter((d) => d < x.now), x.now]) {
    const sun = shift(w, 6), on = subs.filter((a) => a.s <= sun && (!a.e || a.e >= w)), all = on.filter((a) => a.s <= w && (!a.e || a.e >= sun)), went = x.went.get(w) ?? 0;
    const sum = (L: typeof on) => L.reduce((t, a) => t + a.p.base + a.p.up, 0), paid = Math.floor(sum(all)), most = Math.ceil(sum(on)), r: Week = { w, paid, went, add: 0, used: 0, why: "" };
    if (!on.length) continue;
    weeks.push(r);
    if (x.holds.some((h) => h.s <= sun && (!h.e || h.e >= w))) { r.why = "On hold"; continue; }
    if (on.some((a) => a.p.unl)) { r.why = "Unlimited"; continue; }
    if (on.some((a) => a.p.unknown)) { r.why = "Package not recognised"; continue; }
    for (let over = went - most; over > 0;) { const l = lots.find((l) => l.n > 0 && l.exp >= w); if (!l) break; const n = Math.min(over, l.n); l.n -= n; over -= n; r.used += n; }
    if (w === x.now) { r.why = "This week so far"; continue; }
    if (all.length !== on.length) { r.why = "Membership changed that week"; continue; }
    if (went >= paid) continue;
    if (x.closed.has(w)) { r.why = "Closed that week"; continue; }
    r.add = paid - went; lots.push({ exp: shift(sun, x.keep * 7), n: r.add });
  }
  const left = lots.filter((l) => l.n > 0 && l.exp >= x.now).sort((a, b) => a.exp.localeCompare(b.exp)), live = subs.filter((a) => a.s <= shift(x.now, 6) && (!a.e || a.e >= x.now));
  return { credits: left.reduce((t, l) => t + l.n, 0), next: left[0]?.exp ?? "", nextN: left[0]?.n ?? 0, weeks: weeks.reverse(),
    state: !live.length ? "none" : live.some((a) => a.p.unl) ? "unlimited" : live.some((a) => a.p.unknown) ? "unknown" : "ok" };
}
const toUse = (c: Credits) => c.credits ? some(c.credits) + " to use, " + (c.nextN < c.credits ? c.nextN + " of them" : "") + (c.nextN < c.credits ? " by " : "by ") + nice(c.next) : "No make-up classes to use";
/** The note for a finished week that added or used some; "" when nothing changed. */
export function weekNote(c: Credits, w: string, many: boolean) {
  const x = c.weeks.find((k) => k.w === w); if (!x || (!x.add && !x.used)) return "";
  return "AMA OS make-up classes" + (many ? " (shared by the family)" : "") + ". Week of " + nice(w) + ": went to " + x.went + " of " + x.paid + ", " + (x.add ? some(x.add) + " added" : some(x.used) + " used") + ". " + toUse(c) + ".";
}

// ---------- the database ----------
type Fam = { ids: { id: string; school: string; name: string }[]; subs: Hist[]; went: Map<string, number>; schools: Set<string>; mobiles: Set<string>; wait: boolean };
const cfg = async () => { const r = Object.fromEntries((await sql`select key, value from ama_os.settings where key in ('makeup_efc', 'makeup_weeks')`).map((x) => [s(x.key), s(x.value)])); return { efc: r.makeup_efc === "on", keep: Math.max(1, Math.min(8, Math.round(Number(r.makeup_weeks)) || 4)) }; };
/** The finished weeks EFC's registers have been read for in full (every school, every day, after the day was over), and each school's weeks with no classes. */
async function calendar(today: string) {
  const full: string[] = [], empty = new Map<string, Set<string>>(), closed = new Set<string>(), now = monday(today), n = new Map<string, number>();
  for (const r of await sql`select date_trunc('week', ymd)::date::text as w, school, count(*) filter (where (at at time zone 'Australia/Sydney')::date > ymd)::int as n, sum(present)::int as p from ama_os.efc_class_scans where school = any(${SCHOOLS}) group by 1, 2`) {
    const w = s(r.w); n.set(w, (n.get(w) ?? 0) + Number(r.n)); if (!Number(r.p)) empty.set(w, (empty.get(w) ?? new Set()).add(s(r.school))); }
  for (const [w, k] of n) if (w < now && k === 7 * SCHOOLS.length) full.push(w);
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
  for (const p of P) { const k = m9s ? "one" : s(p.m9) || "id" + s(p.member_id); let f = F.get(k); if (!f) F.set(k, f = { ids: [], subs: [], went: new Map(), schools: new Set(), mobiles: new Set(), wait: false });
    of.set(s(p.member_id), f); if (s(p.m9)) f.mobiles.add(s(p.m9)); f.subs.push(...((p.hist ?? []) as Hist[])); if (p.here) { f.ids.push({ id: s(p.member_id), school: s(p.school), name: s(p.student) }); f.schools.add(s(p.school)); if (!p.hist) f.wait = true; } }
  const ids = [...of.keys()]; if (!ids.length) return F;
  for (const r of await sql`select member_id, date_trunc('week', ymd)::date::text as w, count(*)::int as n from ama_os.efc_classes where ${m9s ? sql`member_id = any(${ids})` : sql`true`} group by 1, 2`) { const f = of.get(s(r.member_id)); if (f) f.went.set(s(r.w), (f.went.get(s(r.w)) ?? 0) + Number(r.n)); }
  return F;
}
type Cal = Awaited<ReturnType<typeof calendar>>;
const work = (f: Fam, C: Cal, H: Awaited<ReturnType<typeof holdsBy>>, keep: number) => creditsOf({ subs: f.subs, went: f.went, holds: [...f.mobiles].flatMap((m) => H.get(m) ?? []), weeks: C.full, now: C.now, keep,
  closed: new Set([...C.closed, ...[...C.empty].filter(([, S]) => [...f.schools].some((x) => S.has(x))).map(([w]) => w)]) });
const usable = (f: Fam) => f.ids.length > 0 && f.ids.length <= 10 && !f.wait; // a number on more than 10 students is a placeholder, not a family

/** One family's make-up classes, for the family page. null when they aren't a family in EFC now. */
export async function makeupFor(m9s: string[]) {
  const f = (await families(m9s)).get("one"); if (!f || !f.ids.length) return null;
  const [C, H, K] = await Promise.all([calendar(ymd()), holdsBy(), cfg()]); if (!usable(f)) return { credits: 0, next: "", nextN: 0, weeks: [], state: "reading", keep: K.keep, kids: f.ids.length, efc: K.efc };
  const c = work(f, C, H, K.keep); return { ...c, weeks: c.weeks.slice(0, 8), keep: K.keep, kids: f.ids.length, efc: K.efc };
}

// ---------- the EFC profile ----------
async function addNote(school: string, id: string, text: string, idem: string) {
  const path = "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id) + "/notes";
  let r = await efcWrite(school, "POST", path, { content: text }, { "Idempotency-Key": idem });
  if (r.code === 400 || r.code === 422) r = await efcWrite(school, "POST", path, { text }, { "Idempotency-Key": crypto.randomUUID() }); // as efcjoin.ts: the field name isn't in EFC's page
  return r.code >= 200 && r.code < 300 ? "" : "EFC " + r.code + " " + s(r.text).slice(0, 120);
}
/** Mark and Tate: put this family's number on their EFC profiles now (a note on each student). */
export async function noteNow(m9s: string[], who: string): Promise<Row> {
  const f = m9s.length ? (await families(m9s)).get("one") : undefined, m = m9s.length ? await makeupFor(m9s) : null; if (!f || !m) return { ok: false, error: "This family isn't in EFC now." };
  if (m.state !== "ok") return { ok: false, error: "There's no make-up class count for this family to add." };
  const body = "AMA OS make-up classes" + (f.ids.length > 1 ? " (shared by the family)" : "") + ", " + nice(ymd()) + ". " + toUse(m as Credits) + ".", bad: string[] = [];
  for (const k of f.ids) { const e = await addNote(k.school, k.id, body, crypto.randomUUID()).catch(err); if (e) bad.push(k.name.split(" ")[0] + " (" + e + ")"); }
  await sql`insert into ama_os.audit (actor, action, detail) values (${who}, 'makeup note', ${sql.json({ members: f.ids.map((k) => k.id), body, bad } as never)})`.catch(() => {});
  return bad.length ? { ok: false, error: "EFC didn't take the note for " + bad.join(", ") + "." } : { ok: true, n: f.ids.length, body };
}
export async function setMakeup(b: Row, who: string): Promise<Row> {
  const set = (k: string, v: string) => sql`insert into ama_os.settings (key, value, set_by, set_at) values (${k}, ${v}, ${who}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  if (b.weeks !== undefined) { const n = Number(b.weeks); if (!Number.isInteger(n) || n < 1 || n > 8) return { ok: false, error: "Choose 1 to 8 weeks." }; await set("makeup_weeks", String(n)); } // registers are kept 17 weeks, so 8 to use and 8 to look back
  if (typeof b.efc === "boolean") await set("makeup_efc", b.efc ? "on" : "off");
  return { ok: true, ...(await cfg()) };
}
/** Every 10 minutes, only while makeup_efc is on: last week's notes are written once its registers have settled (Wednesday), then added a few at a time. */
export async function makeupTick(o: { preview?: boolean } = {}): Promise<Row> {
  const K = await cfg(); if (!K.efc && !o.preview) return { ok: true, off: true };
  const today = ymd(), C = await calendar(today), w = shift(C.now, -7); if (!C.full.includes(w) || today < shift(C.now, 2)) return { ok: true, waiting: w };
  if (!o.preview && !(await claim("makeup_run", 8))) return { ok: true, busy: true };
  let queued = 0;
  if (o.preview || (await load<{ w: string }>("makeup_week"))?.w !== w) {
    const H = await holdsBy(), rows: { member_id: string; week: string; school: string; body: string }[] = []; let fams = 0, credits = 0;
    for (const f of (await families()).values()) { if (!usable(f)) continue; const c = work(f, C, H, K.keep); if (c.state !== "ok") continue; const body = weekNote(c, w, f.ids.length > 1); credits += c.credits; if (!body) continue; fams++; for (const k of f.ids) rows.push({ member_id: k.id, week: w, school: k.school, body }); }
    if (o.preview) return { ok: true, week: w, families: fams, notes: rows.length, credits, keep: K.keep };
    for (let i = 0; i < rows.length; i += 400) await sql`insert into ama_os.makeup_notes ${sql(rows.slice(i, i + 400) as never)} on conflict (member_id, week) do nothing`;
    await save("makeup_week", { w }); queued = rows.length;
  }
  const L = await sql`update ama_os.makeup_notes set status = 'sending', tries = tries + 1, at = now() where (member_id, week) in (select member_id, week from ama_os.makeup_notes where week = ${w} and (status = 'queued' or (status = 'sending' and at < now() - interval '15 minutes')) order by at limit 24 for update skip locked) returning member_id, school, body, idem, tries`;
  let sent = 0, failed = 0;
  for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(async (r) => { const e = await addNote(s(r.school), s(r.member_id), s(r.body), s(r.idem)).catch(err); if (e) failed++; else sent++;
    await sql`update ama_os.makeup_notes set status = ${!e ? "sent" : Number(r.tries) >= 3 ? "failed" : "queued"}, error = ${e}, at = now() where member_id = ${r.member_id} and week = ${w}`; }));
  return { ok: true, week: w, queued, sent, failed };
}
