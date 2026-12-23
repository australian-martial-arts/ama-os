// 23 Dec 2026 (Tate: "lets redo the marketing screen"): one read for the Marketing screen. Read only, sends nothing.
//  - Leads and results: trials booked in the period by "How they heard" (the trial form), how many came (the after-trial check)
//    and how many joined (a new member with the same mobile on or after the trial was booked).
//  - Social posts: what is set to post in the next 7 days, and posts waiting for an OK.
//  - Promotions: each live promotion's hand-outs, attendance and joins; referrals: who referred most in the period.
//  - Poster requests: the ones sent from AMA OS (the hub emails Laurie and keeps its own tab).
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const HEARD: [RegExp, string][] = [[/google/i, "Google"], [/walk|drove|past/i, "Walked or drove past"], [/friend|family|member|referr/i, "Friends, family and members"],
  [/facebook|instagram|tiktok|social/i, "Facebook and Instagram"], [/party/i, "Birthday parties"], [/school|community|event|flyer|letterbox|banner/i, "Schools, events and flyers"]];
export const heardGroup = (h: string, referred = "") => { if (s(referred).trim()) return "Friends, family and members"; const t = s(h).trim(); if (!t) return "Not asked"; for (const [re, g] of HEARD) if (re.test(t)) return g; return "Other"; };

export async function mktDash(b: Row) {
  const days = [7, 30, 90].includes(Number(b.days)) ? Number(b.days) : 30;
  const [tb, tf, nm] = await Promise.all([
    sql`select event_id, mobile9, school, booked_at, data from ama_os.trial_bookings where booked_at >= (now() at time zone 'Australia/Sydney')::date - ${days}::int`,
    sql`select data from ama_os.trial_followups`,
    sql`select data from ama_os.new_members`]);
  const att = new Map<string, string>(); for (const r of tf) { const d = r.data as Row; if (s(d["Event ID"])) att.set(s(d["Event ID"]), s(d["Attended"])); }
  const joinedOn = new Map<string, string>(); for (const r of nm) { const d = r.data as Row, k = m9(d["Mobile"]); if (k.length === 9) { const st = s(d["Start date"]).slice(0, 10) || s(d["Updated at"]).slice(0, 10); if (!joinedOn.has(k) || st > (joinedOn.get(k) ?? "")) joinedOn.set(k, st); } }
  const by: Record<string, { source: string; trials: number; came: number; joined: number }> = {}, sch: Record<string, number> = {};
  let trials = 0, came = 0, joined = 0;
  for (const r of tb) {
    const d = r.data as Row; if (s(d["Rebook of"])) continue; // a rebooked trial is the same lead
    const g = heardGroup(s(d["How they heard"]), s(d["Referred by"])), o = by[g] ??= { source: g, trials: 0, came: 0, joined: 0 };
    const booked = r.booked_at instanceof Date ? r.booked_at.toISOString().slice(0, 10) : s(r.booked_at).slice(0, 10);
    const c = /^attended/i.test(att.get(s(r.event_id)) ?? ""), j = !!(joinedOn.get(s(r.mobile9)) && (joinedOn.get(s(r.mobile9)) ?? "") >= booked);
    o.trials++; trials++; if (c) { o.came++; came++; } if (j) { o.joined++; joined++; }
    sch[s(r.school) || "Other"] = (sch[s(r.school) || "Other"] || 0) + 1;
  }
  const sources = Object.values(by).sort((a, z) => z.trials - a.trials || a.source.localeCompare(z.source));
  const schools = Object.entries(sch).map(([school, n]) => ({ school, trials: n })).sort((a, z) => z.trials - a.trials);

  // social posts: the next 7 days, and waiting for an OK
  let social: Row = { next: [], waiting: 0, problems: 0 };
  try {
    const nx = await sql`select id, kind, status, caption, publish_at, thumb, accounts from ama_os.social_posts where hidden_at is null and status not in ('cancelled', 'draft', 'done')
      and publish_at is not null and publish_at < now() + interval '7 days' order by publish_at limit 12`;
    const w = await sql`select count(*) filter (where status = 'waiting')::int as waiting, count(*) filter (where status = 'problem')::int as problems from ama_os.social_posts where hidden_at is null`;
    social = { next: nx.map((p) => ({ id: p.id, kind: s(p.kind), status: s(p.status), caption: s(p.caption).slice(0, 140), at: p.publish_at, thumb: s(p.thumb), accounts: Array.isArray(p.accounts) ? (p.accounts as unknown[]).length : 0 })),
      waiting: Number(w[0]?.waiting) || 0, problems: Number(w[0]?.problems) || 0 };
  } catch (e) { social = { next: [], waiting: 0, problems: 0, error: String((e as Error).message ?? e).slice(0, 120) }; }

  // promotions: live ones with their numbers (the hub's promo tabs)
  const mir = async (src: string) => (await sql`select data from ama_os.mirror where source = ${src}`).map((r) => r.data as Row);
  const [P, H, A, J, R] = await Promise.all([mir("Promotions"), mir("Promo hand-outs"), mir("Promo attendance"), mir("Promo joins"), mir("Referral history")]);
  const cnt = (L: Row[], id: string) => L.filter((x) => s(x["Promotion"]) === id).length;
  const ppl = (L: Row[], id: string) => new Set(L.filter((x) => s(x["Promotion"]) === id).map((x) => s(x["Contact id"]) || s(x["Name"]))).size;
  const promos = P.filter((p) => !/ended|archiv|off/i.test(s(p["Status"]))).map((p) => { const id = s(p["Id"]);
    return { id, name: s(p["Name"]) || id, status: s(p["Status"]), start: s(p["Start"]).slice(0, 10), length: s(p["Length"]), handouts: cnt(H, id), came: ppl(A, id), joined: ppl(J, id) }; });

  // referrals: who referred most in the period (Enrolled date), and the total
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10), rc: Record<string, number> = {}; let refs = 0;
  for (const r of R) { const d = s(r["Enrolled date"]).slice(0, 10); if (!d || d < since) continue; refs++; const k = s(r["Member who referred"]).trim() || "Unknown"; rc[k] = (rc[k] || 0) + 1; }
  const referrers = Object.entries(rc).map(([who, n]) => ({ who, n })).sort((a, z) => z.n - a.n || a.who.localeCompare(z.who)).slice(0, 6);

  // poster requests sent from AMA OS
  const rq = await sql`select at, actor, detail from ama_os.audit where action = 'marketing request' order by at desc limit 8`.catch(() => [] as Row[]);
  const requests = rq.map((r) => { const d = (r.detail ?? {}) as Row; return { at: r.at, by: s(r.actor), what: s(d.what), school: s(d.school), needBy: s(d.by), ok: d.ok !== false }; });

  return { ok: true, days, totals: { trials, came, joined }, sources, schools, social, promos, referrals: { total: refs, top: referrers }, requests };
}
