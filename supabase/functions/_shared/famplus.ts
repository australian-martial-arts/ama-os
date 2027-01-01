// 29 Dec 2026 (Tate: "rebuild the family page with payment data, belts, and all the data you think is useful"): everything the new family
// page shows that the family card (family.ts) doesn't have. For each student: EFC memberships and payments, belt and progress, classes a
// week for 12 weeks, classes booked ahead. For the family: camps, Parents' Night Out, private lessons, parties and AMA Stars.
// Read only: nothing is written to EFC and nothing is sent. Payments, memberships' prices and overdue amounts only leave the server for
// staff with the pay permission (Mark's rule); everyone else gets the page without them.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";
import { splitsFor } from "./efcnotes.ts";
import { ldBeltsOpen, ldFamily } from "./ldbelts.ts";
import { beltEdits, decide, newBelts } from "./newbelts.ts";
import { makeupFor } from "./makeup.ts";
import { famKey, famWallet, starsCfg } from "./stars.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "").trim(), r2 = (n: number) => Math.round(n * 100) / 100;
const sydDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
export const shift = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
/** A sheet date, EFC date or timestamp as a Sydney calendar day, or "". */
export function dayOf(v0: unknown): string {
  const v = (v0 as Row)?.$date ?? (v0 as Row)?.$day ?? v0; if (v instanceof Date) return isNaN(v.getTime()) ? "" : sydDay(v);
  const t = s(v); if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d\d:?\d\d)$/.test(t)) { const d = new Date(t); return isNaN(d.getTime()) ? "" : sydDay(d); }
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : "";
}
const listOf = (b: unknown): Row[] => { if (Array.isArray(b)) return b as Row[]; for (const k of ["records", "items", "data"]) if (Array.isArray((b as Row)?.[k])) return (b as Row)[k] as Row[]; return []; };

// ---------- the parts that only work things out (tested in supabase/tests/security/famplus.test.ts) ----------
export type Pay = { id: string; d: string; amt: number; st: "paid" | "failed" | "refunded" | "due"; mid?: string; who?: string };
export type Sub = { id: string; name: string; amt: number; freq: string; start: string; end: string; next: string; nextAmt: number; live: boolean; by?: string; n?: number };
/** EFC's payment status in our four words; null for one that never counted (cancelled or voided). */
export function payState(v: unknown): Pay["st"] | null {
  const t = s(v).toLowerCase();
  if (/refund|revers|chargeback/.test(t)) return "refunded"; if (/fail|declin|dishon|reject/.test(t)) return "failed";
  if (/cancel|void/.test(t)) return null; if (/unpaid|pending|schedul|await|processing/.test(t)) return "due";
  return /success|processed|paid|settled|complete|charged/.test(t) ? "paid" : "due";
}
export function tidyPays(body: unknown): Pay[] {
  const out: Pay[] = [], seen = new Set<string>();
  for (const p of listOf(body)) {
    const st = payState(p.status), d = dayOf(p.dateProcessed ?? p.dateFailed ?? p.dateDue ?? p.dueDate ?? p.date ?? p.created), id = s(p.id); if (!st || !d || (id && seen.has(id))) continue;
    if (id) seen.add(id); out.push({ id, d, amt: r2(Number(p.amount) || 0), st });
  }
  return out.sort((a, b) => b.d.localeCompare(a.d));
}
export function tidySubs(body: unknown, today: string): Sub[] {
  return listOf(body).map((x) => { const end = dayOf(x.endDate) || (x.cancelled ? dayOf(x.cancelledOn) : "");
    return { id: s(x.id), name: s(x.description), amt: r2(Number(x.followingPaymentAmount) || 0), freq: s(x.frequency), start: dayOf(x.startDate), end, next: dayOf(x.nextInvoiceDate), nextAmt: r2(Number(x.nextInvoiceAmount) || 0),
      live: x.cancelled !== true && (!end || end >= today) }; })
    .sort((a, b) => Number(b.live) - Number(a.live) || b.start.localeCompare(a.start));
}
/** Often the membership sits on another EFC account (a parent who doesn't train), not on the student (Tate, 29 Dec 2026). Which students each
 *  of those active memberships covers: the ones its name mentions ("Jarvis and Tate"); else, if the payer isn't a student, the students the
 *  account was found from who have no active membership of their own. */
export function covered(kids: { mid: string; name: string; subs: Sub[] }[], accts: { name: string; enrolled: boolean; from: string[]; subs: Sub[] }[]) {
  const out = new Map<string, Sub[]>(), word = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}'-]+/u);
  for (const a of accts) for (const x of a.subs) { if (!x.live) continue;
    const named = kids.filter((k) => word(x.name).includes(word(k.name)[0])), who = named.length ? named : a.enrolled ? [] : kids.filter((k) => a.from.includes(k.mid) && !k.subs.some((y) => y.live));
    for (const k of who) out.set(k.mid, [...(out.get(k.mid) ?? []), { ...x, by: a.name, n: who.length }]); }
  return out;
}
/** What one membership costs a week (EFC's frequencies, as in efcuse.ts); null when EFC's frequency isn't one we know. */
export const aWeek = (x: { amt: number; freq: string }) => { const f = ({ week: 1, twoWeeks: 1 / 2, fourWeeks: 1 / 4, month: 12 / 52, year: 1 / 52 } as Record<string, number>)[x.freq]; return f === undefined ? null : x.amt * f; };
/** The family's money at a glance. A payment EFC lists under two children (same payment id) counts once. */
export function moneyOf(kids: { mid: string; name: string; overdue: number; subs: Sub[]; pays: Pay[] }[], today: string) {
  const by = new Map<string, Pay>();
  kids.forEach((k) => k.pays.forEach((p, i) => { const key = p.id || k.mid + i, have = by.get(key), first = k.name.split(" ")[0];
    if (have) { if (!s(have.who).split(", ").includes(first)) have.who += ", " + first; } else by.set(key, { ...p, mid: k.mid, who: first }); }));
  const pays = [...by.values()].sort((a, b) => b.d.localeCompare(a.d)), from = shift(today, -365), yr = pays.filter((p) => p.d >= from && p.d <= today);
  const live = [...new Map(kids.flatMap((k) => k.subs.filter((x) => x.live && x.start <= today)).map((x, i) => [x.id || i, x])).values()], wk = live.map(aWeek), sum = (L: Pay[]) => r2(L.reduce((a, p) => a + p.amt, 0));
  const nexts = kids.flatMap((k) => k.subs.filter((x) => x.live && x.next && x.next >= today).map((x) => ({ d: x.next, amt: x.nextAmt || x.amt, who: k.name.split(" ")[0], what: x.name }))).sort((a, b) => a.d.localeCompare(b.d));
  const months: { m: string; paid: number; failed: number }[] = [];
  for (let i = 11; i >= 0; i--) { const t = new Date(today.slice(0, 7) + "-15T12:00:00Z"); t.setUTCMonth(t.getUTCMonth() - i); const m = t.toISOString().slice(0, 7), M = pays.filter((p) => p.d.slice(0, 7) === m);
    months.push({ m, paid: sum(M.filter((p) => p.st === "paid")), failed: M.filter((p) => p.st === "failed").length }); }
  const lastPaid = pays.find((p) => p.st === "paid") ?? null, lastFail = pays.find((p) => p.st === "failed") ?? null;
  return { weekly: r2(wk.reduce((a: number, x) => a + (x ?? 0), 0)), weeklyPart: wk.some((x) => x === null), overdue: r2(kids.reduce((a, k) => a + k.overdue, 0)),
    paid12: sum(yr.filter((p) => p.st === "paid")), failed12: yr.filter((p) => p.st === "failed").length, lastPaid, lastFail, next: nexts, months, pays: pays.slice(0, 400),
    since: pays.length ? pays[pays.length - 1].d : "" };
}
const bare = (b: unknown) => s(b).replace(/ Belt$/i, "");
export const progOf = (p: unknown) => /little dragon/i.test(s(p)) ? "Little Dragons" : s(p) || "Taekwondo";
export type Belt = { prog: string; name: string; next: string; done: number; need: number; unit: string; ready: boolean; since: string };
type LdKid = { beltName: string; next: string; stripes: number; need: number; ready: boolean };
/** Every belt a student holds, one a programme, main one first (Taekwondo, then Little Dragons, then the one they train in most).
 *  ld = the Little Dragons stripes list, g = their Grading EFC row (Taekwondo classes needed), grades = EFC's belt in each programme, passes = Toolkit
 *  grading passes, newest first. EFC gives some people a starting white in programmes they've never trained in: those are left out. */
export function beltsOf(ld: LdKid | null, g: Row | null, grades: Row[], passes: { programme: string; belt: string; date: string; since?: string }[]): Belt[] {
  const by = new Map<string, Belt>(), start = (b: Belt) => /^white( (belt|sash|band))?$/i.test(b.name);
  for (const r of grades) { const prog = progOf(r.programme), since = dayOf(r.promoted_on), have = by.get(prog); if (!have || since > have.since) by.set(prog, { prog, name: bare(r.belt), next: "", done: Number(r.classes) || 0, need: 0, unit: "classes", ready: false, since }); }
  if (g) { const prog = progOf(g["Programme"]), need = Number(g["Classes needed"]) || 0, done = Number(g["Classes since belt"]) || 0, since = dayOf(g["Promoted"]), have = by.get(prog);
    if (s(g["Belt"]) && (!have || since >= have.since)) by.set(prog, { prog, name: bare(g["Belt"]), next: bare(g["Next belt"]), done, need, unit: "classes", ready: need > 0 && done >= need, since }); }
  // a grading pass newer than EFC's belt wins, in its own programme only; the class count then belongs to the old belt, so it is left out
  const seen = new Set<string>(); for (const p of passes) { const prog = progOf(p.programme); if (seen.has(prog)) continue; seen.add(prog); const have = by.get(prog);
    if (p.since && have && have.name === bare(p.belt) && have.since === p.since) continue; // EFC's copy has the hand change already
    if (!have || p.date > have.since) by.set(prog, { prog, name: bare(p.belt), next: "", done: 0, need: 0, unit: "classes", ready: false, since: p.since ?? p.date }); }
  const LD = "Little Dragons", tk = by.get("Taekwondo"), le = by.get(LD), up = !!tk && (!start(tk) || tk.done > 0 || (!!le && tk.since > le.since)); // moved up from Little Dragons
  if (up) by.delete(LD); else if (ld) by.set(LD, { prog: LD, name: ld.beltName, next: ld.next, done: ld.stripes, need: ld.need, unit: "stripes", ready: ld.ready, since: "" });
  if (!up && by.has(LD)) by.delete("Taekwondo");
  const rank = (b: Belt) => b.prog === "Taekwondo" ? 0 : b.prog === LD ? 1 : 2, all = [...by.values()].filter((b) => b.name).sort((a, b) => rank(a) - rank(b) || b.done - a.done || b.since.localeCompare(a.since));
  const real = all.filter((b) => b.unit === "stripes" || !start(b) || b.done > 0 || passes.some((p) => progOf(p.programme) === b.prog)); return real.length ? real : all.slice(0, 1);
}
/** Classes a week for the last 12 weeks (Monday to Sunday, oldest first), and what is booked ahead. */
export function trainingOf(body: unknown, today: string) {
  const mon = (d: string) => shift(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7)), w0 = shift(mon(today), -77), weeks = Array.from({ length: 12 }, (_, i) => ({ w: shift(w0, i * 7), n: 0 }));
  const past: Row[] = [], next: Row[] = [];
  for (const x of listOf(body)) { if (x.status === "cancelled") continue; const bb = (x.bookable ?? {}) as Row, d = s(x.date).slice(0, 10), row = { d, t: s(x.startTime ?? bb.startTime).slice(0, 5), n: s(bb.name) }; if (!d) continue;
    const here = !!x.attended || (x.checkIn as Row)?.status === "present";
    if (here) { past.push(row); const w = weeks.find((k) => k.w === mon(d)); if (w) w.n++; } else if (d >= today) next.push(row); }
  const at = (r: Row) => s(r.d) + s(r.t); past.sort((a, b) => at(b).localeCompare(at(a))); next.sort((a, b) => at(a).localeCompare(at(b)));
  return { weeks, recent: past.slice(0, 12), next: next.slice(0, 6) };
}

// ---------- EFC, one student ----------
const none = { code: -1, body: null as unknown };
const cap = (p: Promise<{ code: number; body: unknown }>) => Promise.race([p.catch(() => none), new Promise<typeof none>((ok) => setTimeout(() => ok(none), 15000))]);
/** AMA OS's saved copy only has enrolled members, so a family who left is looked up in EFC itself, at every school, by mobile. Kept 6 hours. */
async function pastMembers(m9s: string[], fresh: boolean): Promise<{ rows: Row[]; missed: string[] }> {
  const ck = "famplus_past_" + m9s.join("_");
  if (!fresh) { const hit = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '6 hours'`; if (hit.length) return { rows: (hit[0].data as { rows: Row[] }).rows, missed: [] }; }
  const rows: Row[] = [], missed: string[] = [];
  await Promise.all(SCHOOLS.flatMap((school) => m9s.slice(0, 2).map(async (m9) => {
    const r = await cap((async () => await efcGet(school, "/version/1/locations/" + await efcLoc(school) + "/members/query?telephone=" + encodeURIComponent("0" + m9) + "&pageSize=20"))());
    if (r.code !== 200) { if (!missed.includes(school)) missed.push(school); return; }
    for (const m of listOf(r.body)) if (!m.archived && famKey(m.telephoneMobile) === m9) rows.push({ "School": school, "Member ID": s(m.id), "Reference": s(m.reference), "Student": [m.firstName, m.lastName].filter(Boolean).join(" ").trim(), "Age": m.age ?? "",
      "Last attended": dayOf(m.lastAttended), "Total classes": m.totalAttended ?? "", "Overdue": Number(m.overdueBalance) || 0, "Enrolled on": dayOf(m.enrolledOn) });
  })));
  if (!missed.length) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json({ rows } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { rows, missed };
}
/** Every payment. EFC lists them OLDEST first, 100 at a time (seen 29 Dec 2026: a member's first 100 stopped at Jan 2022), so the pages are
 *  followed to the newest. cut = EFC wouldn't give the rest, so the newest are missing and the months can't be added up. */
export async function allPays(get: (path: string) => Promise<{ code: number; body: unknown }>, path: string, ms = 20000): Promise<{ code: number; rows: Row[]; cut: boolean; how: string }> {
  const by = new Map<string, Row>(), end = Date.now() + ms, next = (b: unknown) => s((b as Row)?.nextCursor);
  const add = (L: Row[]) => { const n = by.size; L.forEach((p, i) => by.set(s(p.id) || by.size + "_" + i, p)); return by.size - n; };
  const r = await get(path + "?limit=100"); if (r.code !== 200) return { code: r.code, rows: [], cut: false, how: "" };
  const L = listOf(r.body); add(L); let cur = next(r.body), pages = 1;
  if (!cur && L.length >= 100) { const big = await get(path + "?limit=1000"), B = listOf(big.body), more = big.code === 200 && add(B) > 0; return { code: 200, rows: [...by.values()], cut: !more || B.length >= 1000 || !!next(big.body), how: "limit " + B.length }; }
  while (cur && pages < 20 && Date.now() < end) { const p = await get(path + "?limit=100&cursor=" + encodeURIComponent(cur)); if (p.code !== 200) break; pages++; const n = add(listOf(p.body)), c = next(p.body); if (c && (c === cur || !n)) break; cur = c; }
  return { code: 200, rows: [...by.values()], cut: !!cur, how: "cursor " + pages };
}
type Efc = { subs: Row[]; pays: Row[]; books: Row[]; bad: string[]; at: string; how?: string };
type Acct = { id: string; school: string; name: string; overdue: number };
/** The other EFC accounts with this student's email or phone (EFC's exact look-ups, as in holdefc.ts). An address or number on many records is
 *  a placeholder, not a household, so it is skipped. */
async function household(school: string, id: string, fresh: boolean): Promise<Acct[]> {
  const ck = "famhouse1_" + id;
  if (!fresh) { const hit = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '20 minutes'`; if (hit.length) return (hit[0].data as { rows: Acct[] }).rows; }
  const L = "/version/1/locations/" + await efcLoc(school) + "/members/", me = await cap(efcGet(school, L + encodeURIComponent(id))); if (me.code !== 200) throw new Error("EFC " + me.code);
  const m = (me.body ?? {}) as Row, qs = [...new Set([s(m.email) ? "email=" + encodeURIComponent(s(m.email)) : "", ...[m.telephoneMobile, m.telephoneHome].map(s).filter((t) => t.replace(/\D/g, "").length >= 8).map((t) => "telephone=" + encodeURIComponent(t))].filter(Boolean))];
  const by = new Map<string, Acct>();
  for (const r of await Promise.all(qs.map((q) => cap(efcGet(school, L + "query?" + q + "&pageSize=20"))))) { if (r.code !== 200) throw new Error("EFC " + r.code);
    const O = listOf(r.body); if (O.length > 10) continue; for (const o of O) if (s(o.id) && s(o.id) !== id) by.set(s(o.id), { id: s(o.id), school, name: [o.firstName, o.lastName].map(s).filter(Boolean).join(" "), overdue: Number(o.overdueBalance) || 0 }); }
  const rows = [...by.values()]; await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json({ rows } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return rows;
}
async function efcOne(id: string, school: string, today: string, fresh: boolean, payer = false): Promise<Efc> {
  const ck = (payer ? "famplus2p_" : "famplus2_") + id; // a payer's classes aren't read
  if (!fresh) { const hit = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '20 minutes'`; if (hit.length) return hit[0].data as Efc; }
  const base = "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(id);
  const [sub, pay, bk] = await Promise.all([cap(efcGet(school, base + "/subscriptions")), allPays((p) => cap(efcGet(school, p)), base + "/payments").then((r) => ({ code: r.code, body: r.rows as unknown, cut: r.cut, how: r.how })), payer ? Promise.resolve({ code: 200, body: [] as unknown }) : cap(efcGet(school, base + "/bookings?startDate=" + shift(today, -84) + "&endDate=" + shift(today, 21)))]);
  const out: Efc = { subs: listOf(sub.body), pays: listOf(pay.body), books: listOf(bk.body), bad: [["memberships", sub], ["payments", pay], ["classes", bk]].filter((x) => (x[1] as { code: number }).code !== 200).map((x) => x[0] as string), at: new Date().toISOString(), how: pay.how };
  if (pay.cut) out.bad.push("newer payments");
  // only the fields used are kept
  const keep = (L: Row[], f: string[]) => L.map((r) => Object.fromEntries(f.filter((k) => r[k] !== undefined).map((k) => [k, r[k]])));
  out.subs = keep(out.subs, ["id", "description", "frequency", "followingPaymentAmount", "startDate", "endDate", "cancelled", "cancelledOn", "nextInvoiceDate", "nextInvoiceAmount"]);
  out.pays = keep(out.pays, ["id", "status", "amount", "dateProcessed", "dateFailed", "dateDue", "dueDate", "date", "created"]);
  out.books = out.books.map((r) => ({ status: r.status, attended: r.attended, date: r.date, startTime: r.startTime, checkIn: { status: (r.checkIn as Row)?.status }, bookable: { name: (r.bookable as Row)?.name, startTime: (r.bookable as Row)?.startTime } }));
  if (!out.bad.length) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}

/** Bookings outside classes. A source that can't be read is named, not hidden. */
async function extras(m9s: string[], money: boolean, bad: string[]) {
  const ph = (c: string) => sql`right(regexp_replace(${sql(c)}, '\\D', '', 'g'), 9) = any(${m9s})`, out: Row[] = [];
  const add = async (name: string, fn: () => Promise<void>) => { try { await fn(); } catch (e) { bad.push(name); console.log("famplus " + name + " " + String((e as Error).message ?? e).slice(0, 120)); } };
  await Promise.all([
    add("camps", async () => { for (const r of await sql`select child, days, status, total from ama_os.camp_bookings where ${ph("mobile")} and status not ilike 'test%' order by at desc limit 12`) {
      const days = s(r.days).split(/[,\s]+/).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(); out.push({ kind: "Holiday camp", who: s(r.child), d: days[0] ?? "", end: days[days.length - 1] ?? "", what: days.length + (days.length === 1 ? " day" : " days"), st: s(r.status), ...(money ? { amt: Number(r.total) || 0 } : {}) }); } }),
    add("Parents' Night Out", async () => { for (const r of await sql`select b.child, b.status, b.price, n.date::text as d, n.title from ama_os.pno_bookings b join ama_os.pno_nights n on n.id = b.night_id where ${ph("mobile")} and b.status not ilike 'test%' and b.status <> 'checkout' order by n.date desc limit 12`)
      out.push({ kind: "Parents\u2019 Night Out", who: s(r.child), d: s(r.d).slice(0, 10), what: s(r.title), st: s(r.status), ...(money ? { amt: Number(r.price) || 0 } : {}) }); }),
    add("private lessons", async () => { for (const r of await sql`select student, d::text as d, start_t, mins, inst, status, price from ama_os.pv_bookings where ${ph("mobile")} order by d desc limit 12`)
      out.push({ kind: "Private lesson", who: s(r.student), d: s(r.d).slice(0, 10), t: s(r.start_t).slice(0, 5), what: r.mins + " min with " + s(r.inst), st: s(r.status), ...(money ? { amt: Number(r.price) || 0 } : {}) }); }),
    add("parties", async () => { for (const r of await sql`select child, ymd::text as d, start_hm, school, stage, total from ama_os.parties where ${ph("mobile")} order by ymd desc nulls last limit 6`)
      out.push({ kind: "Birthday party", who: s(r.child), d: s(r.d).slice(0, 10), t: s(r.start_hm).slice(0, 5), what: s(r.school), st: s(r.stage), ...(money ? { amt: Number(r.total) || 0 } : {}) }); }),
  ]);
  return out.sort((a, b) => s(b.d).localeCompare(s(a.d)));
}

export const famMobiles = (key: unknown, mobile: unknown) => [...new Set((s(key) + "|" + s(mobile)).split("|").filter((k) => !/^[cn]:/.test(k)).map((x) => x.replace(/\D/g, "")).filter((d) => d.length >= 9).map((d) => d.slice(-9)))];

/** What this family's students pay for, a week (efcnotes.ts), found by the family's mobiles. */
export async function famSplits(key: unknown, mobile: unknown) {
  const m9s = famMobiles(key, mobile); if (!m9s.length) return [];
  const rows = await sql`select x->>'Member ID' as id from ama_os.cache c, jsonb_array_elements(c.data->'rows') x where c.key like 'efc_school_%' and right(regexp_replace(coalesce(x->>'Mobile', ''), '\\D', '', 'g'), 9) = any(${m9s})`;
  return await splitsFor([...new Set(rows.map((r) => s(r.id)))]);
}
export async function famPlus(b: Row, me: { name: string; money: boolean; makeup?: boolean }) {
  const m9s = famMobiles(b.key, b.mobile), today = sydDay(new Date()), bad: string[] = [];
  if (!m9s.length) return { ok: true, money: me.money, kids: [], extras: [], bad, today };
  const rows = await sql`select x as r, c.at from ama_os.cache c, jsonb_array_elements(c.data->'rows') x where c.key like 'efc_school_%' and right(regexp_replace(coalesce(x->>'Mobile', ''), '\\D', '', 'g'), 9) = any(${m9s})`;
  let found = rows.map((x) => x.r as Row), past = false;
  if (!found.length) { const r = await pastMembers(m9s, b.fresh === true); found = r.rows; past = true; if (r.missed.length) bad.push("EFC at " + r.missed.join(", ")); }
  const seen = new Set<string>(), mem = found.filter((m) => { const id = s(m["Member ID"]); if (!/^[0-9a-f-]{36}$/i.test(id) || seen.has(id)) return false; seen.add(id); return true; }).slice(0, 8);
  const soft = async <T>(name: string, p: () => Promise<T>, d: T): Promise<T> => { try { return await p(); } catch (e) { bad.push(name); console.log("famplus " + name + " " + String((e as Error).message ?? e).slice(0, 120)); return d; } };
  const [grading, passes, grades, ld, ext, stars, efc, accts, makeup, splits] = await Promise.all([
    mem.length ? soft("belts", () => tab("Grading EFC", "Member ID") as Promise<Row[]>, [] as Row[]) : Promise.resolve([] as Row[]), soft("gradings", newBelts, []),
    soft("belts in other programmes", async () => mem.length && (await sql`select to_regprocedure('ama_os.tk_belts(text[])') is not null as y`)[0]?.y ? await sql`select efc_id, programme, belt, promoted_on::text as promoted_on, classes from ama_os.tk_belts(${mem.map((m) => s(m["Member ID"]))}::text[])` as unknown as Row[] : [], [] as Row[]),
    soft("Little Dragons belts", async () => await ldBeltsOpen(me.name) ? (await ldFamily(m9s.map((m) => "0" + m).join(" "), "")).kids : [], []),
    extras(m9s, me.money, bad),
    soft("AMA Stars", async () => { const cfg = await starsCfg(); if (!cfg.on) return null; const w = await famWallet(famKey(m9s[0]), cfg); return { balance: w.balance, next: w.next }; }, null),
    Promise.all(mem.map((m) => efcOne(s(m["Member ID"]), s(m["School"]), today, b.fresh === true).catch(() => ({ subs: [], pays: [], books: [], bad: ["memberships", "payments", "classes"], at: "" } as Efc)))),
    soft("the account that pays", async () => { const ids = new Set(mem.map((m) => s(m["Member ID"]))), by = new Map<string, Acct & { from: string[] }>();
      const H = await Promise.all(mem.map((m) => household(s(m["School"]), s(m["Member ID"]), b.fresh === true)));
      H.forEach((L, i) => L.forEach((a) => { if (ids.has(a.id)) return; const have = by.get(a.id) ?? { ...a, from: [] }; have.from.push(s(mem[i]["Member ID"])); by.set(a.id, have); }));
      const L = [...by.values()].slice(0, 8); if (!L.length) return [];
      const enr = new Set((await sql`select x->>'Member ID' as id from ama_os.cache c, jsonb_array_elements(c.data->'rows') x where c.key like 'efc_school_%' and x->>'Member ID' = any(${L.map((a) => a.id)})`).map((r) => s(r.id)));
      return (await Promise.all(L.map(async (a) => { const E = await efcOne(a.id, a.school, today, b.fresh === true, true).catch(() => ({ subs: [], pays: [], books: [], bad: ["memberships", "payments"], at: "" } as Efc));
        return { mid: a.id, name: a.name, overdue: a.overdue, from: a.from, enrolled: enr.has(a.id), subs: tidySubs(E.subs, today), pays: tidyPays(E.pays), bad: E.bad }; }))).filter((a) => a.subs.length || a.pays.length || a.overdue || a.bad.length); }, []),
    past || !me.makeup ? Promise.resolve(null) : soft("make-up classes", () => makeupFor(m9s), null), // 30 Dec 2026
    me.money ? soft("what they pay for", () => splitsFor(mem.map((m) => s(m["Member ID"]))), []) : Promise.resolve([]), // 30 Dec 2026 (Tate): who pays for what, a week
  ]);
  const edits = await beltEdits(), rule = decide(passes, edits); // 2 Jan 2027: a belt changed by hand beats the gradings before it
  const full = mem.map((m, i) => { const id = s(m["Member ID"]), g = grading.find((r) => s(r["Member ID"]) === id), k = ld.find((x) => x.id === id), E = efc[i], name = s(m["Student"]);
    const own = passes.filter((p) => p.mid === id), hist = own.map((p) => ({ d: p.date, from: bare(p.from), belt: bare(p.belt), prog: progOf(p.programme) }));
    const belts = beltsOf(k ?? null, g ?? null, grades.filter((r) => s(r.efc_id) === id), rule.filter((p) => p.mid === id)), belt = belts[0] ?? null;
    return { mid: id, ref: s(m["Reference"]), name, age: s(m["Age"]), school: s(m["School"]), groups: s(m["Groups"]), joined: dayOf(m["Enrolled on"]), last: dayOf(m["Last attended"]), month: Number(m["Classes this month"]) || 0, total: Number(m["Total classes"]) || 0,
      overdue: Number(m["Overdue"]) || 0, belt, belts, history: hist, subs: tidySubs(E.subs, today), pays: tidyPays(E.pays), subsOk: !E.bad.includes("memberships"), training: E.bad.includes("classes") ? null : trainingOf(E.books, today), bad: E.bad }; });
  const cov = covered(full, accts), all = [...full, ...accts];
  for (const k of all) for (const x of k.bad) { if (!me.money && x.endsWith("payments")) continue; const t = k.name.split(" ")[0] + "\u2019s " + x; if (!bad.includes(t)) bad.push(t); }
  const money = me.money ? { ...moneyOf(all, today), cut: all.some((k) => k.bad.includes("newer payments")) } : null;
  const seen1 = (x: Sub) => me.money ? x : { id: x.id, name: x.name, start: x.start, end: x.end, live: x.live, by: x.by, n: x.n };
  const kids = full.map(({ pays: _p, overdue, bad: _b, subs, ...k }) => ({ ...k, ...(me.money ? { overdue } : {}), subs: [...cov.get(k.mid) ?? [], ...subs].sort((a, b) => Number(b.live) - Number(a.live)).slice(0, 8).map(seen1) }));
  const payOk = !(past && bad.some((x) => x.startsWith("EFC at "))) && !bad.includes("the account that pays") && !all.some((k) => k.bad.includes("payments"));
  return { ok: true, money: me.money, today, past: past && kids.length > 0, payOk, at: efc.map((e) => e.at).filter(Boolean).sort()[0] ?? "", kids, accts: accts.map((a) => ({ name: a.name, subs: a.subs.slice(0, 8).map(seen1) })), pay: money, splits, extras: ext, stars, makeup, bad };
}
