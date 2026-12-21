// 21 Dec 2026 (Tate: "a calls dashboard that can see who answers the most calls, who places the most calls ... and the positivity of those calls"):
// per person, from AMA's GHL calls and their transcripts. The desk phones all sign in to GHL as one shared user, so who took a call comes from the
// transcript (the name staff say when they answer or ring out); calls where nobody says a name are counted as "Not named". Kate is AMA's AI receptionist.
// Outcome (good / okay / poor) is written by callai.ts from each transcript. Read only.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const d9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
type P = { name: string; ai: boolean; inn: number; out: number; secs: number; good: number; okay: number; poor: number; problems: number };

export async function callStaff(days: number, tests = false) {
  const n = [7, 30, 90].includes(days) ? days : 30;
  const [rows, staff] = await Promise.all([
    sql`select c.dir, c.status, c.duration, coalesce(t.phone, '') as phone, coalesce(a.staff_name, '') as staff, coalesce(a.outcome, '') as outcome, coalesce(a.problem, false) as problem,
        coalesce(a.status, '') as ai
      from ama_os.calls c left join ama_os.call_ai a on a.call_id = c.id left join ama_os.sms_threads t on t.id = c.conv_id
      where not c.hidden and c.at > now() - make_interval(days => ${n})`,
    sql`select phone from ama_os.staff where coalesce(phone, '') <> ''`]);
  const ours = new Set(staff.map((x) => d9(x.phone)).filter((x) => x.length === 9));
  const by = new Map<string, P>(); let missedIn = 0, inAll = 0, outAll = 0, named = 0, talked = 0, waiting = 0, staffCalls = 0;
  for (const r of rows) {
    if (!tests && ours.has(d9(r.phone))) { staffCalls++; continue; } // a staff member ringing the school (testing, or from their own phone)
    const inn = s(r.dir) === "in", ok = /completed|answered/.test(s(r.status)) && Number(r.duration) >= 15;
    if (inn && /no-answer|voicemail|busy|failed/.test(s(r.status))) { missedIn++; continue; }
    if (!ok) continue;
    if (inn) inAll++; else outAll++;
    talked++;
    const raw = s(r.staff).trim().split(/\s+/)[0] ?? "", first = raw ? raw[0].toUpperCase() + raw.slice(1).toLowerCase() : "";
    const ai = first === "Kate" || first === "Jess", name = ai ? "Kate" : first || "Not named";
    if (first) named++;
    if (!s(r.ai) || s(r.ai) === "waiting") waiting++;
    const p = by.get(name) ?? { name, ai, inn: 0, out: 0, secs: 0, good: 0, okay: 0, poor: 0, problems: 0 };
    if (inn) p.inn++; else p.out++;
    p.secs += Number(r.duration) || 0;
    const o = s(r.outcome); if (o === "good") p.good++; else if (o === "okay") p.okay++; else if (o === "poor") p.poor++;
    if (r.problem) p.problems++;
    by.set(name, p);
  }
  const people = [...by.values()].map((p) => { const rated = p.good + p.okay + p.poor;
    return { ...p, total: p.inn + p.out, rated, goodPct: rated ? Math.round((p.good / rated) * 100) : null, avgSecs: p.inn + p.out ? Math.round(p.secs / (p.inn + p.out)) : 0 }; })
    .sort((a, b) => Number(a.name === "Not named") - Number(b.name === "Not named") || b.total - a.total);
  const rated = people.reduce((m, p) => m + p.rated, 0), good = people.reduce((m, p) => m + p.good, 0);
  const left = await sql`select count(*)::int as n from ama_os.call_ai where status = 'done' and (outcome is null or outcome in ('unknown', 'unrated')) and at > now() - interval '90 days'`;
  return { ok: true, days: n, people, totals: { inn: inAll, out: outAll, missedIn, talked, named, rated, good, goodPct: rated ? Math.round((good / rated) * 100) : null, waiting, staffCalls },
    stillRating: Number(left[0]?.n) || 0 };
}
