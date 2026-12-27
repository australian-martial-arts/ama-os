// Staff KPI scorecards (14 Dec 2026, Mark: "You draft the targets"). A weekly scorecard for each person by role (front desk and admin,
// instructors, head instructors): the numbers that matter for their job, this week against a target, the last 4 weeks, and "what you
// need to do and what you get". Targets are drafted from the last 13 weeks of real work (the same records as the staff review pack):
// for each measure, the weekly count a strong team member in that role reaches (the 75th percentile of people's weekly averages),
// rounded, never below 1. Mark edits the targets and the rewards; nothing changes for staff until he switches it on.
// Preview: Mark and Tate.
import { dtf } from "./au.ts";
import { sql } from "./amaos.ts";
import { ALIAS, firstOf, M, ymd } from "./review.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const KPI_USERS = ["mark", "tate"];
export const ROLES = ["Front desk and admin", "Instructor", "Head instructor"] as const;
type Role = typeof ROLES[number];
// which measures each role is scored on (labels from the review pack)
const BY_ROLE: Record<Role, string[]> = {
  "Front desk and admin": ["Trials booked", "24-hour trial confirmation calls", "Trial follow-ups done", "Sales chase actions", "Absentee follow-ups", "Contact log entries", "Holds taken", "Cancellations taken"],
  "Instructor": ["Recommendations made", "Enrolments credited", "Trial attendance reported", "Class attendance added", "Little Dragons grading nominations"],
  "Head instructor": ["Recommendations made", "Enrolments credited", "Trial attendance reported", "Absentee follow-ups", "Little Dragons grading nominations"],
};
const DO: Record<string, string> = {
  "Trials booked": "Call every new enquiry within 5 minutes and book the trial on the call.",
  "24-hour trial confirmation calls": "Make every confirmation call the day before, from My Day.",
  "Trial follow-ups done": "Follow up every trial within 24 hours.",
  "Sales chase actions": "Work Close the sale: call on days 2, 4, 7 and 14 and log each call.",
  "Absentee follow-ups": "Call absentees on their day and book the return class.",
  "Contact log entries": "Log every family call and conversation.",
  "Holds taken": "Find the reason first; log holds the same day.",
  "Cancellations taken": "Try to save every cancellation; log it the same day.",
  "Recommendations made": "Give every trial family a recommendation after class.",
  "Enrolments credited": "Hand the family over with one specific win from class.",
  "Trial attendance reported": "Fill in the trial report straight after class.",
  "Class attendance added": "Mark every class in EFC before you leave.",
  "Little Dragons grading nominations": "Nominate every ready Little Dragon for grading.",
};
const WEEKS = 13, DAY = 864e5;
const syd = (t: number) => dtf("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t));
function weekStart(t = Date.now()) { const d = new Date(syd(t) + "T00:00:00Z"), dow = (d.getUTCDay() + 6) % 7; return syd(d.getTime() - dow * DAY); } // Monday
const canon = (v: unknown) => { const f = firstOf(v); for (const [k, a] of Object.entries(ALIAS)) if (a.includes(f)) return k; return f; };

async function roleOf(): Promise<Record<string, Role>> {
  const hs = await tab("Hub staff", "Name").catch(() => [] as Row[]), out: Record<string, Role> = {};
  for (const r of hs) { if (/false|no/i.test(s(r["Active"]))) continue; const f = canon(r["Name"]), p = s(r["Position"]);
    if (/owner|director|developer|general manager|operations manager/i.test(p)) continue; // management isn't scored on these weekly counts
    out[f] = /head/i.test(p) ? "Head instructor" : /instructor|coach/i.test(p) ? "Instructor" : /admin|front|desk|recep|office|sales/i.test(p) ? "Front desk and admin" : (out[f] ?? "Instructor"); }
  return out;
}
/** Weekly counts per person per measure, last WEEKS full weeks plus this week. */
let WK: { t: number; v: ReturnType<typeof weeklyRaw> } | null = null;
/** Kept 5 minutes. 27 Dec 2026: the count being made is shared too (the board and the draft targets ask at the same moment, so it was all done twice). */
function weekly() { if (WK && Date.now() - WK.t < 300000) return WK.v; const w = { t: Date.now(), v: weeklyRaw() }; WK = w; w.v.catch(() => { if (WK === w) WK = null; }); return w.v; }
async function weeklyRaw() {
  // 27 Dec 2026 (CPU limit): only the person and date columns are read (whole rows were 4 MB to unpack), plus what whose-hold-is-it needs
  const want: Record<string, string[]> = { Holds: ["Request ID", "Taken by", "Approved by", "EFC actioned by"] }, by: Record<string, Row[]> = {}; for (const [, , t, who, date] of M) (want[t] ??= []).push(who, date);
  const cols = Object.entries(want).flatMap(([source, c]) => [...new Set(c)].map((col) => ({ source, col })));
  const rows = await sql`select m.source, x.data from ama_os.mirror m join (select source, array_agg(col) as cols from jsonb_to_recordset(${sql.json(cols)}) as w(source text, col text) group by source) c on c.source = m.source
    cross join lateral (select coalesce(jsonb_object_agg(k, m.data->k), '{}'::jsonb) as data from unnest(c.cols) k) x`;
  rows.forEach((r) => (by[s(r.source)] ??= []).push(r.data as Row));
  await (await import("./holdstats.ts")).creditRows(by["Holds"]); // 17 Dec 2026: holds count for the person who did them
  const w0 = weekStart(), first = syd(new Date(w0 + "T00:00:00Z").getTime() - WEEKS * 7 * DAY), wk = (d: string) => weekStart(new Date(d + "T12:00:00Z").getTime());
  const out: Record<string, Record<string, Record<string, number>>> = {}; // measure -> person -> week -> n
  for (const [label, , tabName, who, date] of M) for (const r of by[tabName] ?? []) {
    const d = ymd(r[date]); if (!d || d < first || !r[who]) continue;
    for (const p of s(r[who]).split(/\s*[\/&,+]\s*|\s+and\s+/i).map(canon).filter(Boolean)) { const o = ((out[label] ??= {})[p] ??= {}); o[wk(d)] = (o[wk(d)] ?? 0) + 1; }
  }
  return { out, w0, first };
}
function pct(a: number[], q: number) { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * q, lo = Math.floor(i); return b[lo] + (b[Math.ceil(i)] - b[lo]) * (i - lo); }

/** Draft targets from the last 13 weeks: per role and measure, the 75th percentile of people's weekly averages (people with any). */
export async function kpiDraft() {
  const [{ out, w0 }, R] = await Promise.all([weekly(), roleOf()]);
  const full: string[] = []; for (let i = WEEKS; i >= 1; i--) full.push(syd(new Date(w0 + "T00:00:00Z").getTime() - i * 7 * DAY));
  const roles: Record<string, Record<string, { target: number; basis: string; do: string }>> = {};
  for (const role of ROLES) { roles[role] = {};
    for (const m of BY_ROLE[role]) {
      const people = Object.keys(out[m] ?? {}).filter((p) => R[p] === role), avgs = people.map((p) => full.reduce((n, w) => n + (out[m][p][w] ?? 0), 0) / WEEKS).filter((v) => v > 0);
      const t = Math.max(1, Math.round(pct(avgs, 0.75)));
      roles[role][m] = { target: t, basis: avgs.length ? avgs.length + " people, weekly averages " + Math.min(...avgs).toFixed(1) + " to " + Math.max(...avgs).toFixed(1) : "no records yet in this role; set by hand", do: DO[m] ?? "" };
    } }
  return { roles, weeks: full };
}
type Cfg = { live: boolean; roles: Record<string, Record<string, { target: number; basis?: string; do?: string }>>; rewards: Record<string, string>; by?: string; at?: number };
const REWARD_DRAFT: Record<string, string> = {
  "Front desk and admin": "Hit every target this week: a shout-out in the Monday huddle. 4 weeks in a row: Mark to decide (suggested: a $50 voucher or an early finish).",
  "Instructor": "Hit every target this week: a shout-out in the Monday huddle. 4 weeks in a row: Mark to decide (suggested: a $50 voucher or a free private lesson slot).",
  "Head instructor": "Hit every target this week: named in the executive meeting. A full term: Mark to decide (suggested: a bonus tied to enrolments).",
};
async function cfg(): Promise<Cfg> {
  const r = await sql`select data from ama_os.cache where key = 'kpi_cfg'`; if (r.length) return r[0].data as Cfg;
  const d = await kpiDraft(); return { live: false, roles: d.roles, rewards: { ...REWARD_DRAFT } };
}
export async function kpiSave(me: { name: string }, b: Row) {
  const c = await cfg(), roles = (b.roles ?? c.roles) as Cfg["roles"], rewards = (b.rewards ?? c.rewards) as Cfg["rewards"];
  for (const r of Object.values(roles)) for (const m of Object.values(r)) m.target = Math.max(0, Math.min(500, Math.round(Number(m.target) || 0)));
  const next: Cfg = { live: b.live === undefined ? c.live : !!b.live, roles, rewards, by: me.name, at: Date.now() };
  await sql`insert into ama_os.cache (key, data, at) values ('kpi_cfg', ${sql.json(next as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"kpi targets saved"}, ${sql.json({ live: next.live } as never)})`;
  return { ok: true };
}
/** Everyone's scorecards for this week (or one person's): measure, this week, target, last 4 weeks, hit or not. */
export async function kpiBoard(only?: string) {
  const [c, { out, w0 }, R] = await Promise.all([cfg(), weekly(), roleOf()]);
  const last4: string[] = []; for (let i = 4; i >= 1; i--) last4.push(syd(new Date(w0 + "T00:00:00Z").getTime() - i * 7 * DAY));
  const people = Object.keys(R).filter((p) => !only || p === only).sort();
  const cards = people.map((p) => { const role = R[p], T = c.roles[role] ?? {};
    const rows = Object.entries(T).map(([m, t]) => { const W = out[m]?.[p] ?? {}, now = W[w0] ?? 0;
      return { m, now, target: t.target, hit: t.target ? now >= t.target : true, last: last4.map((w) => W[w] ?? 0), do: t.do ?? DO[m] ?? "" }; });
    const hit = rows.filter((r) => r.hit).length;
    return { name: p[0].toUpperCase() + p.slice(1), role, rows, hit, of: rows.length, reward: c.rewards[role] ?? "" }; });
  return { ok: true, live: c.live, week: w0, cards, roles: c.roles, rewards: c.rewards, by: c.by ?? "", at: c.at ?? null };
}
