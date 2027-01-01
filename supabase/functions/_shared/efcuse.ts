// 27 Dec 2026 (Tate: "do the 13 hub timers"): what families pay for in EFC. Three hub jobs that all read the same subscriptions: Upgrades and
// downgrades (hub efcUseRefreshSubs_, movesQueueRun_, movesSpot_), Revenue movement (revTick_, revHistory_) and Enrolled vs attending
// (efcUseBuild_). Same rules as the hub. EFC is only read and nothing is sent. Built beside the hub's all the time; the screens and the
// Membership moves list use AMA OS's own once the automation efc_use is AMA OS's. Subscriptions are read by feeds.ts (subsTick).
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";
import { perWeek } from "./feeds.ts";
import { owns } from "./send.ts";
import { at, claim, clockOf, DAY, err, load, m9, now$, queue, type Row, s, save, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

export type Sub = { i: string; d: string; f: string; a: number };
export type Hist = Sub & { s: string; e: string; m: string };
const cut = (v: unknown) => s(v).slice(0, 10), r2 = (n: number) => Math.round(n * 100) / 100;
export const activeSubs = (all: Row[], today: string): Sub[] => all.filter((x) => !x.cancelled && (!x.endDate || cut(x.endDate) >= today)).map((x) => ({ i: s(x.id), d: s(x.description), f: s(x.frequency), a: Number(x.followingPaymentAmount) || 0 }));
export const histSubs = (all: Row[], id: string): Hist[] => all.map((x) => { const st = cut(x.startDate); let e = cut(x.endDate); if (!e && x.cancelled) e = x.cancelledOn ? cut(x.cancelledOn) : st;
  return { i: s(x.id), d: s(x.description), f: s(x.frequency), a: Number(x.followingPaymentAmount) || 0, s: st, e, m: id }; }).filter((x) => x.s && (!x.e || x.e > x.s));
const memo = new Map<string, ReturnType<typeof perWeek>>(), pw = (x: Sub) => { const k = x.d + "|" + x.a; let r = memo.get(k); if (!r) memo.set(k, r = perWeek(x.d, x.a)); return r; };
export const subsKey = (L: Sub[]) => L.map((x) => [x.d.toLowerCase(), x.f, Number(x.a || 0)].join("|")).sort().join(";");
export function weekly(L: Sub[]) { let wk = 0, n = 0, unl = false; for (const x of L) { const e = pw(x); if (e.skip) continue; const a = Number(x.a || 0);
  wk += x.f === "week" ? a : x.f === "twoWeeks" ? a / 2 : x.f === "fourWeeks" ? a / 4 : x.f === "month" ? a * 12 / 52 : x.f === "year" ? a / 52 : 0; n += e.base + e.up; if (e.unl) unl = true; } return { wk: r2(wk), n: unl ? 99 : n }; }
export const label = (L: Sub[]) => L.map((x) => x.d + " ($" + Number(x.a || 0) + (x.f === "week" ? "/wk" : x.f === "twoWeeks" ? "/fortnight" : x.f === "month" ? "/month" : x.f ? "/" + x.f : "") + ")").join(" + ");
const descs = (L: Sub[]) => L.map((x) => x.d.toLowerCase().replace(/\s+/g, " ")).sort().join(";");
const KIND: [string, RegExp][] = [["kickstarter", /kick ?starter|(^|[^a-z])ks([^a-z]|$)/], ["gold", /gold/], ["unlimited", /unlimited/], ["prestige", /prestige/], ["bbc", /(^|[^a-z])bbc([^a-z]|$)|black belt club/], ["mc", /(^|[^a-z])mc([^a-z]|$)|masters? club/],
  ["bjj", /bjj|jiu/], ["jxt", /jxt/], ["tricking", /tricking/], ["sparring", /sparring/], ["online", /online/], ["ninja", /ninja/], ["once", /once|one class|1\s*x?\s*\/?\s*(pw|wk|week)|1\s*x?\s*(tkd|adults)/], ["twice", /twice/]];
const plans = (L: Sub[]) => KIND.filter(([, re]) => L.some((x) => re.test(x.d.toLowerCase()))).map(([k]) => k).sort().join(",");
const typeOf = (d: number, a: { n: number }, b: { n: number }) => Math.abs(d) >= 1 ? (d > 0 ? "Upgrade" : "Downgrade") : a.n > b.n ? "Upgrade" : a.n < b.n ? "Downgrade" : "Switch";

// ---------------- Upgrades and downgrades ----------------
/** A family's change, or null when it isn't one: joined, stopped paying, only the price moved, or only the number of children changed. */
export function spot(old: Sub[], neu: Sub[]) {
  if ([...old, ...neu].some((x) => PLAIN.test(x.d))) return null; // not known what they were on, so not a change
  if (!old.length || !neu.length || subsKey(old) === subsKey(neu) || descs(old) === descs(neu) || plans(old) === plans(neu)) return null;
  const b = weekly(old), a = weekly(neu), d = r2(a.wk - b.wk); return { type: typeOf(d, a, b), before: b, after: a, change: d };
}
/** The signed Membership changes form for the same mobile, up to 45 days before and 15 after. */
export function agreement(forms: { id: string; m9: string; signed: boolean; t: number }[], mob: string, when: number) {
  const f = forms.filter((z) => mob && z.m9 === mob && z.t <= when + 15 * DAY && z.t >= when - 45 * DAY), sg = f.find((z) => z.signed), any = sg ?? f[0]; return { form: any?.id ?? "", text: sg ? "Signed" : any ? "Sent, not signed" : "No signed agreement" };
}
const seenKey = (ids: string, to: string) => ids.split("+").sort().join("+") + "|" + to.split(" + ").sort().join(" + "); // the same family in another order is the same change
type Person = { member_id: string; school: string; student: string; parent: string; mobile: string };
/** 2 Jan 2027 (Tate): "AMA Weekly (DDR)" and the other three packages don't say what the family is on, which classes a week, upgrades and make-ups all
 *  read from the name. So our copy adds the memberships from the recommendation behind their joining form: "AMA Weekly (DDR): 2 x Kickstarter". */
const PLAIN = /^ama (weekly|fortnightly)\b(?!.*:)/i;
export function planLabel(memberships: string) {
  const c = new Map<string, number>(); for (const x of memberships.split(",")) { const t = s(x.split(/\s[\u2014\u2013-]\s/).pop()).replace(/\s*special rate/i, "").replace(/^1 per week$/i, "Once a week"); if (/^(once a week|kickstarter|gold|unlimited)$/i.test(t)) c.set(t, (c.get(t) ?? 0) + 1); }
  return [...c].map(([t, n]) => n + " x " + t).join(" + ");
}
export async function nameSubs(id: string, all: Row[]) {
  if (!all.some((x) => PLAIN.test(s(x.description)))) return all;
  const r = (await sql`select a.detail->>'memberships' as m from ama_os.efc_people p join ama_os.joins j on right(regexp_replace(j.data->>'phone', '\\D', '', 'g'), 9) = p.m9 and j.result like 'ok%'
    join ama_os.audit a on a.action = 'recsend' and a.detail->>'cid' = j.cid and a.at <= j.at where p.member_id = ${id} order by j.id desc, a.id desc limit 1`)[0], l = planLabel(s(r?.m));
  return l ? all.map((x) => PLAIN.test(s(x.description)) ? { ...x, description: s(x.description) + ": " + l } : x) : all;
}
export async function readSubs(p: { member_id: string; school: string }) { const r = await efcGet(p.school, "/version/1/locations/" + await efcLoc(p.school) + "/members/" + encodeURIComponent(p.member_id) + "/subscriptions"); return r.code === 200 && Array.isArray(r.body) ? await nameSubs(p.member_id, r.body as Row[]) : null; }
export async function keepSubs(id: string, school: string, all: Row[], today = ymd()) {
  const L = activeSubs(all, today), t = L.reduce((a, x) => { const e = pw(x); return { base: a.base + e.base, up: a.up + e.up, unl: a.unl || e.unl }; }, { base: 0, up: 0, unl: false });
  await sql`insert into ama_os.efc_subs (member_id, school, per_week, base_week, unlimited, subs, hist) values (${id}, ${school}, ${t.base + t.up}, ${t.base}, ${t.unl}, ${sql.json(L as never)}, ${sql.json(histSubs(all, id) as never)})
    on conflict (member_id) do update set school = excluded.school, per_week = excluded.per_week, base_week = excluded.base_week, unlimited = excluded.unlimited, subs = excluded.subs, hist = excluded.hist, at = now()`;
}
/** Look at this family on the next run (a change was seen, or a membership change was just done in EFC). */
export async function queueFamily(mobile: unknown) { const k = m9(mobile); if (k) await sql`insert into ama_os.cache (key, data, at) values (${"moves_q:" + k}, '{}'::jsonb, now()) on conflict (key) do nothing`; }
/** Reads one family's memberships now and notes an upgrade or downgrade. Returns how many members it read. */
export async function checkFamily(mobile: string): Promise<number> {
  const P = await sql`select member_id, school, student, parent, mobile from ama_os.efc_people where m9 = ${m9(mobile)} and left_on is null order by member_id` as unknown as Person[]; if (!P.length) return 0;
  const had = new Map((await sql`select member_id, subs from ama_os.efc_subs where member_id = any(${P.map((p) => p.member_id)})`).map((r) => [s(r.member_id), r.subs as Sub[] | null])), all = await Promise.all(P.map(readSubs));
  if (all.some((x) => !x)) throw new Error("EFC did not answer"); // a half answer would look like a downgrade
  const today = ymd(), F = P.map((p, i) => ({ p, old: had.get(p.member_id) ?? null, neu: activeSubs(all[i]!, today) })).filter((x) => x.old), old = F.flatMap((x) => x.old!), neu = F.flatMap((x) => x.neu), m = spot(old, neu);
  if (m) {
    const ids = F.map((x) => x.p.member_id).sort().join("+"), rows = await tab("Membership moves", "Move ID", true);
    if (!rows.some((r) => seenKey(s(r["Member ID"]), s(r["To"])) === seenKey(ids, label(neu)))) {
      const forms = (await tab("Membership changes", "Request ID", true)).filter((r) => at(r["Logged at"]) >= Date.now() - 120 * DAY && !/withdrawn/i.test(s(r["Status"]))).map((r) => ({ id: s(r["Request ID"]), m9: m9(r["Mobile"]), signed: !!s(r["Signed at"]), t: at(r["Logged at"]) }));
      const p = F[0].p, g = agreement(forms, m9(p.mobile), Date.now()), id = "MV" + new Date().toISOString().replace(/\D/g, "").slice(2, 12) + Math.floor(Math.random() * 900 + 100), n = (x: number) => x === 99 ? "Unlimited" : x;
      await queue("Membership moves", "Move ID", id, "add", { "Move ID": id, "Spotted at": now$(), School: p.school, "Member ID": ids, Student: [...new Set(F.map((x) => x.p.student).filter(Boolean))].join(" & "), Parent: p.parent, Mobile: p.mobile, Type: m.type, From: label(old), To: label(neu),
        "Weekly $ before": m.before.wk, "Weekly $ after": m.after.wk, "Weekly $ change": m.change, "Classes/wk before": n(m.before.n), "Classes/wk after": n(m.after.n), Form: g.form, Agreement: g.text });
    }
  }
  await Promise.all(P.map((p, i) => keepSubs(p.member_id, p.school, all[i]!, today))); return P.length;
}
async function runQueue() {
  const out: string[] = [], Q = await sql`select key from ama_os.cache where key like 'moves_q:%' order by at limit 3`;
  for (const q of Q) try { await checkFamily(s(q.key).slice(8)); await sql`delete from ama_os.cache where key = ${q.key}`; out.push("checked"); } catch (e) { out.push(err(e)); await sql`update ama_os.cache set at = now() where key = ${q.key}`; } // to the back of the line
  return out;
}

// ---------------- Who is in each family, those who left since 1 Nov 2025 included ----------------
const LEFT_SINCE = "2025-11-01";
async function people() {
  const L = (await sql`select r->>'Member ID' as member_id, r->>'School' as school, r->>'Student' as student, r->>'Parent' as parent, r->>'Mobile' as mobile from ama_os.cache c, jsonb_array_elements(c.data->'rows') r where c.key like 'efc_school_%'`).filter((r) => s(r.member_id)) as unknown as Person[];
  for (const sc of SCHOOLS) { const N = L.filter((x) => s(x.school) === sc); if (N.length < 20) continue; // a school that didn't come through is left alone
    await sql.begin(async (tx) => { for (let i = 0; i < N.length; i += 400) await tx`insert into ama_os.efc_people ${tx(N.slice(i, i + 400).map((p) => ({ member_id: s(p.member_id), school: sc, student: s(p.student), parent: s(p.parent), mobile: s(p.mobile), m9: m9(p.mobile), left_on: null })) as never)}
        on conflict (member_id) do update set school = excluded.school, student = excluded.student, parent = excluded.parent, mobile = excluded.mobile, m9 = excluded.m9, left_on = null`;
      await tx`update ama_os.efc_people set left_on = ${ymd()} where school = ${sc} and left_on is null and member_id <> all(${N.map((p) => s(p.member_id))})`; }); }
  return L.length;
}
/** Members who have left, a few pages a run, each school again every week. */
async function former() {
  const st = (await load<Record<string, { cur: string; at: number }>>("efc_former")) ?? {}, sc = SCHOOLS.find((x) => st[x]?.cur) ?? SCHOOLS.find((x) => Date.now() - (st[x]?.at ?? 0) > 7 * DAY); if (!sc) return "";
  let cur = st[sc]?.cur ?? "", n = 0; const L0 = "/version/1/locations/" + await efcLoc(sc);
  for (let i = 0; i < 6; i++) { const r = await efcGet(sc, L0 + "/members/query?status=inactive&pageSize=200" + (cur ? "&cursor=" + encodeURIComponent(cur) : "")), b = r.body as { records?: Row[]; nextCursor?: string } | null; if (r.code !== 200 || !b) throw new Error(sc + ": EFC " + r.code);
    const N = (b.records ?? []).filter((m) => cut(m.expiredOn) >= LEFT_SINCE).map((m) => ({ member_id: s(m.id), school: sc, student: (s(m.firstName) + " " + s(m.lastName)).trim(), parent: (s(m.contactFirstName) + " " + s(m.contactLastName)).trim(), mobile: s(m.telephoneMobile), m9: m9(m.telephoneMobile), left_on: cut(m.expiredOn) }));
    if (N.length) { await sql`insert into ama_os.efc_people ${sql(N as never)} on conflict (member_id) do nothing`; n += N.length; } cur = s(b.nextCursor); if (!cur) break; }
  await save("efc_former", { ...st, [sc]: { cur, at: cur ? st[sc]?.at ?? 0 : Date.now() } }); return sc + ": " + n + (cur ? " (more next run)" : "");
}
async function formerSubs(n: number) {
  const P = await sql`select p.member_id, p.school from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) where p.left_on is not null and (x.hist is null or x.at < now() - interval '14 days' or x.at < p.left_on + interval '3 days' and p.left_on > current_date - 10 and x.at < now() - interval '20 hours') order by x.hist is null desc, x.at limit ${n}` as unknown as { member_id: string; school: string }[]; let ok = 0;
  for (let i = 0; i < P.length; i += 4) await Promise.all(P.slice(i, i + 4).map(async (p) => { const a = await readSubs(p).catch(() => null); if (a) { await keepSubs(p.member_id, p.school, a); ok++; } })); return ok;
}

// ---------------- Revenue movement ----------------
export type Ev = [string, string, number, number, number, string, string];
const kids = (L: Hist[]) => new Set(L.map((x) => x.m)).size;
function event(day: string, type: string | null, before: Hist[], after: Hist[]): Ev | null {
  const b = weekly(before), a = weekly(after), d = r2(a.wk - b.wk); let sib = 0;
  if (!type) {
    if (subsKey(before) === subsKey(after)) return null; const kb = kids(before), ka = kids(after);
    if (ka > kb && d > 0) { type = "New"; sib = 1; } else if (ka < kb && d < 0) { type = "Cancelled"; sib = 1; }
    else if (descs(before) === descs(after) || plans(before) === plans(after)) { if (Math.abs(d) < 0.005) return null; type = "Price change"; } else type = typeOf(d, a, b);
  }
  return [day, type, b.wk, a.wk, sib, label(before).slice(0, 160), label(after).slice(0, 160)];
}
/** A family's events. Changes within 14 days are one; stopping and starting again within 30 days is a change, not a cancel and a join. */
export function history(subs: Hist[], from: string, to: string): Ev[] {
  const on = (d: string) => subs.filter((x) => x.s <= d && (!x.e || d <= x.e)), ev: (Ev | null)[] = [], d0 = shift(from, -1), open = on(d0); if (open.length) ev.push(event(d0, "Opening", [], open));
  const dates = [...new Set(subs.flatMap((x) => { const n = x.e ? shift(x.e, 1) : ""; return [x.s >= from && x.s <= to ? x.s : "", n >= from && n <= to ? n : ""].filter(Boolean); }))].sort(), G: { a: string; b: string }[] = [];
  for (const d of dates) { const g = G[G.length - 1]; if (g && d <= shift(g.b, 14)) g.b = d; else G.push({ a: d, b: d }); }
  let prev = open, pend: { day: string; prev: Hist[] } | null = null;
  for (const g of G) { const after = on(g.b); if (!after.length) { if (prev.length && !pend) pend = { day: g.a, prev }; continue; }
    if (pend) { if (g.a <= shift(pend.day, 30)) prev = pend.prev; else { ev.push(event(pend.day, "Cancelled", pend.prev, [])); prev = []; } pend = null; }
    ev.push(prev.length ? event(g.b, null, prev, after) : event(g.b, "New", [], after)); prev = after; }
  if (pend) ev.push(event(pend.day, "Cancelled", pend.prev, []));
  return ev.filter((e): e is Ev => !!e && (e[1] === "Opening" || Math.abs(e[3] - e[2]) >= 0.005 || /^(Switch|Upgrade|Downgrade)$/.test(e[1])));
}
const FROM = "2026-01-01";
async function buildRevenue() {
  const R = await sql`select p.member_id, p.school, p.student, p.parent, p.mobile, p.m9, x.hist from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) order by p.left_on nulls first, p.member_id`, F = new Map<string, { school: string; names: string[]; parent: string; mobile: string; subs: Hist[]; wait: boolean }>();
  for (const r of R) { const k = s(r.school) + "|" + (s(r.m9) || "id" + s(r.member_id)); let f = F.get(k); if (!f) F.set(k, f = { school: s(r.school), names: [], parent: "", mobile: "", subs: [], wait: false });
    if (s(r.student) && !f.names.includes(s(r.student))) f.names.push(s(r.student)); f.parent ||= s(r.parent); f.mobile ||= s(r.mobile); if (!r.hist) f.wait = true;
    for (const x of (r.hist ?? []) as Hist[]) if (!x.i || !f.subs.some((y) => y.i === x.i)) f.subs.push(x); } // one family membership can show on each child: counted once
  const to = ymd(), fam: unknown[] = []; let pending = 0; for (const f of F.values()) { if (f.wait) { pending++; continue; } const ev = history(f.subs, FROM, to); if (ev.length) fam.push([f.school, f.names.join(" & "), f.parent, f.mobile, ev]); }
  await save("efc_revenue", { ok: true, fam, pending, from: FROM }); return { families: fam.length, pending, weekly: r2((fam as [string, string, string, string, Ev[]][]).reduce((t, f) => t + f[4].reduce((x, e) => x + e[3] - e[2], 0), 0)) };
}

// ---------------- Enrolled vs attending (built after 3am) ----------------
export type Fam = { school: string; fam: string; mobile: string; kids: string[]; progs: string[]; noProg: string[]; subs: Sub[]; a4: number; a12: number };
export function useRow(f: Fam) {
  const L = f.subs.filter((x, i) => !pw(x).skip && f.subs.findIndex((y) => (y.i || y.d + "|" + y.a) === (x.i || x.d + "|" + x.a)) === i), ups: string[] = []; let paid = 0, unk = false, unl = false, odd = false, wk = 0;
  for (const x of L) { const e = pw(x); paid += e.base + e.up; unl ||= e.unl; unk ||= e.unknown; odd ||= e.odd; e.ups.forEach((u) => { if (!ups.includes(u)) ups.push(u); }); if (x.f === "week") wk += Number(x.a || 0); }
  const p4 = f.a4 / 4, p12 = f.a12 / 12, flags: string[] = [];
  if (!L.length && f.a4 > 0) flags.push("Training, no billing");
  if (L.length && f.a4 === 0) flags.push("Paying, not training (4 wks)"); else if (L.length && !unl && paid && p12 < paid * 0.5) flags.push("Using less than paid"); else if (unl && L.length && p12 < 1.5) flags.push("Unlimited, under 1.5 a week");
  if (paid && !unl && p4 > paid + 0.5) flags.push("Using more than paid"); if (f.noProg.length) flags.push("No programme: " + f.noProg.join(", ")); if (unk) flags.push("Package not recognised"); if (odd) flags.push("Non-standard package");
  return { school: f.school, fam: f.fam, mobile: f.mobile, kids: f.kids.join(", "), progs: (f.progs.join(", ") || "None") + (ups.length ? " · Upgrade: " + ups.join(", ") : ""), subs: L.map((x) => x.d).join("; ") || "No active subscription", wk: wk ? String(r2(wk)) : "", paid: unl ? "Unlimited" : paid ? String(paid) : "",
    a4: String(f.a4), pw4: p4.toFixed(1), a12: String(f.a12), pw12: p12.toFixed(1), flags: flags.join("; ") };
}
/** Programme names for each member, one school a run, kept for the day. */
async function programmes(sc: string) {
  const L0 = "/version/1/locations/" + await efcLoc(sc), pr = await efcGet(sc, L0 + "/programmes"), P: Record<string, string[]> = {}; if (pr.code !== 200 || !Array.isArray(pr.body)) throw new Error(sc + " programmes: EFC " + pr.code);
  const L = pr.body as Row[]; for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(async (p) => { let cur = "", n = 0; do { const q = await efcGet(sc, L0 + "/members/query?status=enrolled&programme=" + s(p.id) + "&pageSize=200" + (cur ? "&cursor=" + encodeURIComponent(cur) : "")), b = q.body as { records?: Row[]; nextCursor?: string } | null;
    if (q.code !== 200) throw new Error(sc + " programme: EFC " + q.code); (b?.records ?? []).forEach((m) => (P[s(m.id)] ??= []).push(s(p.name))); cur = s(b?.nextCursor); n++; } while (cur && n < 20); }));
  await save("efc_prog:" + sc, P);
}
async function buildUse(force = false) {
  const today = ymd(); if (!force && (clockOf().h < 3 || (await load<{ day: string }>("efc_use"))?.day === today)) return "";
  const fresh = new Set((await sql`select key from ama_os.cache where key like 'efc_prog:%' and at > now() - interval '20 hours'`).map((r) => s(r.key).slice(9))), next = SCHOOLS.find((x) => !fresh.has(x)); if (next) { await programmes(next); return "programmes: " + next; }
  const from = shift(today, -84), need = 84 * SCHOOLS.length, got = Number((await sql`select count(*)::int n from ama_os.efc_class_scans where ymd >= ${from} and ymd < ${today}`)[0].n); if (got < need) return "still reading EFC's class registers (" + got + " of " + need + " school days)";
  const A = new Map((await sql`select member_id, count(*)::int a12, count(*) filter (where ymd >= ${shift(today, -28)})::int a4 from ama_os.efc_classes where ymd >= ${from} and ymd < ${today} group by 1`).map((r) => [s(r.member_id), r])), prog: Record<string, string[]> = {};
  for (const sc of SCHOOLS) Object.assign(prog, await load<Record<string, string[]>>("efc_prog:" + sc) ?? {});
  const F = new Map<string, Fam>(); for (const r of await sql`select p.*, x.subs from ama_os.efc_people p left join ama_os.efc_subs x using (member_id) where p.left_on is null order by p.school, p.member_id`) {
    const id = s(r.member_id), k = s(r.school) + "|" + (s(r.m9) || id); let f = F.get(k); if (!f) F.set(k, f = { school: s(r.school), fam: s(r.parent) || s(r.student), mobile: s(r.mobile), kids: [], progs: [], noProg: [], subs: [], a4: 0, a12: 0 });
    f.kids.push(s(r.student)); f.a4 += Number(A.get(id)?.a4 ?? 0); f.a12 += Number(A.get(id)?.a12 ?? 0); const p = prog[id] ?? []; if (!p.length) f.noProg.push(s(r.student).split(" ")[0]); p.forEach((x) => { if (!f!.progs.includes(x)) f!.progs.push(x); }); f.subs.push(...((r.subs ?? []) as Sub[])); }
  type Sum = { families: number; students: number; a12: number; flags: Record<string, number>; avg: number }; const schools: Record<string, Sum> = {}, list: Row[] = [];
  for (const f of F.values()) { const o = useRow(f), S = schools[f.school] ??= { families: 0, students: 0, a12: 0, flags: {}, avg: 0 }; S.families++; S.students += f.kids.length; S.a12 += f.a12; if (o.flags) { list.push(o); o.flags.split("; ").forEach((x) => { const t = x.split(":")[0]; S.flags[t] = (S.flags[t] ?? 0) + 1; }); } }
  for (const S of Object.values(schools)) S.avg = S.students ? r2(S.a12 / 12 / S.students) : 0;
  await save("efc_use", { day: today, summary: { at: new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", dateStyle: "short", timeStyle: "short", hourCycle: "h23" }).format(new Date()).replace(",", ""), schools }, list }); return "built: " + F.size + " families, " + list.length + " flagged";
}

/** Every 10 minutes. Reads EFC and keeps AMA OS's own copies; only an owned run looks for moves. */
export async function useTick(): Promise<Row> {
  if (!(await claim("efcuse_run", 8))) return { busy: true }; const own = await owns("efcuse"), out: Row = { ok: true, own }, go = async (k: string, fn: () => Promise<unknown>) => { try { const r = await fn(); if (r) out[k] = r; } catch (e) { out[k] = err(e); } };
  if (await claim("efcuse_people", 55)) await go("people", people); if (own) await go("moves", runQueue); await go("former", former); await go("formerSubs", () => formerSubs(12));
  await go("use", () => buildUse()); if (await claim("efcuse_rev", 55)) await go("revenue", buildRevenue); await save("efcuse_last", out); return out;
}
/** The screens, once AMA OS owns it: null = the hub answers. */
export async function useScreen() { if (!(await owns("efcuse"))) return null; const r = await load<Row>("efc_use"); return r ? { ok: true, summary: r.summary, list: r.list } : null; }
export async function movesScreen(act: string, b: Row): Promise<Row | null> { if (!(await owns("efcuse"))) return null; if (act === "revenue") return await load<Row>("efc_revenue"); const n = await checkFamily(s(b.mobile)).catch((e) => e as Error); return n instanceof Error ? { ok: false, error: "EFC didn't answer. Try again in a minute." } : { ok: true, checked: n }; }
/** Families by flag for the retention report. */
export async function usage() { const r = (await owns("efcuse")) ? await load<{ summary: { schools: Record<string, { families: number }> }; list: Row[] }>("efc_use") : null; if (!r) return null;
  const n = (sc: string, re: RegExp) => r.list.filter((x) => x.school === sc && re.test(s(x.flags))).length; return Object.entries(r.summary.schools).map(([school, S]) => ({ school, families: S.families, notTraining: n(school, /Paying, not training/), lessThanPaid: n(school, /Using less than paid|Unlimited, under/), noBilling: n(school, /Training, no billing/), moreThanPaid: n(school, /Using more than paid/) })); }
/** AMA OS's figures next to the hub's, for the check before handing over (counts only). */
export async function useCheck(): Promise<Row> {
  const u = await load<{ day: string; list: Row[]; summary: Row }>("efc_use"), r = await load<{ fam: unknown[]; pending: number }>("efc_revenue"), c = (await sql`select count(*)::int people, count(*) filter (where left_on is not null)::int gone, count(x.hist)::int read from ama_os.efc_people p left join ama_os.efc_subs x using (member_id)`)[0];
  return { ok: true, last: await load("efcuse_last"), people: c, use: u ? { day: u.day, flagged: u.list.length, summary: u.summary } : null, revenue: r ? { families: r.fam.length, pending: r.pending } : null };
}
