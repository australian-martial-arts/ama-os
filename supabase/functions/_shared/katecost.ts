// 22 Dec 2026 (Tate: "can you also add cost tracking for kate"): what Kate, the AI receptionist, costs. Two parts:
// 1. Kate's talk time on GHL Voice AI, times the per-minute rate Mark or Tate enter (GHL bills it from AMA's GHL wallet; its API doesn't
//    report the price), and 2. Claude reading, sorting and rating each call's transcript (tokens logged in ama_os.ai_usage from 22 Dec).
// Read only. All money in US dollars, as GHL and Claude bill.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
// US$ per million tokens (input, output). Cache reads are a tenth of input; cache writes 1.25 times input.
const PRICE: Record<string, [number, number]> = { "claude-haiku-5-5": [0.10, 0.50], "claude-sonnet-5-6": [2, 10], "claude-sonnet-5-5": [2, 10], "claude-opus-5-6": [4, 20], "claude-opus-5-5": [4, 20] };
const priceOf = (m: string) => PRICE[m] ?? (/haiku/.test(m) ? PRICE["claude-haiku-5-5"] : /opus/.test(m) ? PRICE["claude-opus-5-6"] : PRICE["claude-sonnet-5-6"]);
const KATE = /\b(i'?m|i am|this is|it'?s) (kate|jess)\b|\bai (assistant|receptionist)\b/i, isKate = (n: unknown) => /^(kate|jess)$/i.test(s(n));

export async function kateRate() {
  const r = await sql`select value, set_by, set_at from ama_os.settings where key = 'kate_cost'`;
  let v: { perMin?: number } = {}; try { v = JSON.parse(s(r[0]?.value) || "{}"); } catch (_) { /* none yet */ }
  return { perMin: Number(v.perMin) > 0 ? Number(v.perMin) : 0, setBy: s(r[0]?.set_by), setAt: r[0]?.set_at ?? null };
}
export async function kateRateSet(me: { name: string }, perMin: unknown) {
  const n = Math.round(Number(perMin) * 10000) / 10000; if (!(n >= 0 && n < 5)) return { ok: false, error: "Enter the cost of one minute in US dollars, e.g. 0.13" };
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('kate_cost', ${JSON.stringify({ perMin: n })}, ${me.name}, now())
    on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  return { ok: true };
}
export async function kateCost(days: number, tests: boolean) {
  days = [7, 30, 90].includes(days) ? days : 30;
  const [legs, staff, use, rateRow] = await Promise.all([
    sql`select c.id, c.conv_id, c.at, c.duration, (c.at at time zone 'Australia/Sydney')::date::text as day, coalesce(t.phone, '') as phone, coalesce(a.staff_name, '') as staff_name, a.sorted->>'by' as sby,
        (select string_agg(x->>'text', ' ') from (select x from jsonb_array_elements(case when jsonb_typeof(a.transcript) = 'array' then a.transcript else '[]'::jsonb end) x where x->>'w' <> 'c' limit 12) z) as opening
      from ama_os.calls c left join ama_os.call_ai a on a.call_id = c.id left join ama_os.sms_threads t on t.id = c.conv_id
      where c.dir = 'in' and coalesce(c.duration, 0) > 0 and c.status ~ 'completed|answered' and not c.hidden and c.at > now() - make_interval(days => ${days})`,
    sql`select phone from ama_os.staff where coalesce(phone, '') <> ''`,
    sql`select (at at time zone 'Australia/Sydney')::date::text as day, model, sum(in_tok)::bigint as i, sum(out_tok)::bigint as o, sum(cache_read)::bigint as cr, sum(cache_write)::bigint as cw, count(*)::int as n
      from ama_os.ai_usage where purpose like 'calls:%' and at > now() - make_interval(days => ${days}) group by 1, 2`,
    kateRate()]);
  const d9 = (p: unknown) => s(p).replace(/\D/g, "").slice(-9), ours = new Set(staff.map((x) => d9(x.phone)).filter((x) => x.length === 9));
  type L = { conv: string; at: number; end: number; day: string; kate: boolean; staffOnly: boolean; dur: number; test: boolean };
  const L: L[] = legs.map((r) => { const at = new Date(r.at as string).getTime(), dur = Number(r.duration) || 0, k = isKate(r.staff_name) || s(r.sby) === "kate" || KATE.test(s(r.opening));
    return { conv: s(r.conv_id) || s(r.id), at, end: at + dur * 1000, day: s(r.day), kate: k, staffOnly: !k && (!!s(r.staff_name) || s(r.sby) === "staff"), dur, test: ours.has(d9(r.phone)) }; }).sort((a, b) => a.at - b.at);
  // one caller's legs that overlap are one call (Kate, then the transfer to staff); Kate's time = her leg less the part after staff picked up
  const groups: L[][] = [], open = new Map<string, { g: L[]; end: number }>();
  for (const l of L) { const o = open.get(l.conv); if (o && l.at <= o.end + 5000) { o.g.push(l); o.end = Math.max(o.end, l.end); } else { const g = [l]; groups.push(g); open.set(l.conv, { g, end: l.end }); } }
  const D: Record<string, { day: string; calls: number; kateCalls: number; passed: number; kateSecs: number; aiUsd: number; aiReads: number }> = {};
  const day = (k: string) => D[k] ??= { day: k, calls: 0, kateCalls: 0, passed: 0, kateSecs: 0, aiUsd: 0, aiReads: 0 };
  let testCalls = 0;
  for (const g of groups) {
    if (!tests && g.every((l) => l.test)) { if (g.some((l) => l.kate)) testCalls++; continue; }
    const x = day(g[0].day); x.calls++;
    const k = g.filter((l) => l.kate); if (!k.length) continue;
    const kMax = Math.max(...k.map((l) => l.dur)), sMax = Math.max(0, ...g.filter((l) => l.staffOnly).map((l) => l.dur));
    x.kateCalls++; if (sMax > 0) x.passed++; x.kateSecs += sMax > 0 ? Math.max(0, kMax - sMax) : kMax;
  }
  for (const u of use) { const [pi, po] = priceOf(s(u.model)), x = day(s(u.day));
    x.aiUsd += (Number(u.i) * pi + Number(u.o) * po + Number(u.cr) * pi * 0.1 + Number(u.cw) * pi * 1.25) / 1e6; x.aiReads += Number(u.n); }
  const r2 = (n: number) => Math.round(n * 100) / 100, rate = rateRow.perMin;
  const list = Object.values(D).sort((a, b) => b.day.localeCompare(a.day)).map((x) => { const voice = x.kateSecs / 60 * rate;
    return { ...x, kateMins: Math.round(x.kateSecs / 6) / 10, voiceUsd: rate ? r2(voice) : null, aiUsd: Math.round(x.aiUsd * 1000) / 1000, totalUsd: r2(voice + x.aiUsd), perCall: x.kateCalls ? r2((voice + x.aiUsd) / x.kateCalls) : null }; });
  const T = list.reduce((t, x) => ({ calls: t.calls + x.calls, kateCalls: t.kateCalls + x.kateCalls, passed: t.passed + x.passed, kateSecs: t.kateSecs + x.kateSecs, aiUsd: t.aiUsd + x.aiUsd, aiReads: t.aiReads + x.aiReads }), { calls: 0, kateCalls: 0, passed: 0, kateSecs: 0, aiUsd: 0, aiReads: 0 });
  const voiceT = T.kateSecs / 60 * rate, weeks = days / 7;
  const firstLog = await sql`select min(at) as at from ama_os.ai_usage where purpose like 'calls:%'`;
  return { ok: true, days, perMin: rate, rateBy: rateRow.setBy, list, testCalls,
    totals: { ...T, kateMins: Math.round(T.kateSecs / 6) / 10, voiceUsd: rate ? r2(voiceT) : null, aiUsd: r2(T.aiUsd), totalUsd: r2(voiceT + T.aiUsd),
      perCall: T.kateCalls ? r2((voiceT + T.aiUsd) / T.kateCalls) : null, perWeek: r2((voiceT + T.aiUsd) / weeks), perDay: r2((voiceT + T.aiUsd) / days) },
    aiSince: firstLog[0]?.at ?? null };
}
