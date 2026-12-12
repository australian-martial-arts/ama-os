// 12 Dec 2026 (Mark: "have that dashboard be live and correct. everything in OS needs to be instant"). A family who signs AMA OS's joining
// form counts as joined straight away, before their enrolment reaches the Enrolments tab (that copy can be 15 minutes or more behind).
// One entry per student, matched against the Enrolments tab by mobile and first name (as the hub de-duplicates), so nobody counts twice.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const isTest = (v: Row) => [v.heard, v.parent, v.first, v.last, v.email, ...((v.names ?? []) as unknown[])].some((x) => /^\s*zz\b|\btest\b/i.test(s(x))); // hubIsTest_: test sign-ups never count
export type LiveJoin = { cid: string; at: number; loc: string; m9: string; name: string; nm: string; heard: string };
export async function liveJoins(enrol: Row[], days = 100): Promise<LiveJoin[]> {
  const have = new Set<string>(); enrol.forEach((r) => { const k = m9(r["Mobile"]) + "|" + s(r["Student name"]).toLowerCase().split(/\s+/)[0]; if (k.length > 2) have.add(k); });
  const rows = await sql`select distinct on (cid) cid, data, at from ama_os.joins where at > now() - make_interval(days => ${days}) and result not ilike 'fail%' order by cid, at`.catch(() => [] as Row[]);
  const out: LiveJoin[] = [];
  for (const r of rows) { const v = (r.data ?? {}) as Row; if (isTest(v)) continue; const names = ((v.names ?? []) as unknown[]).slice(0, Number(v.count) || 1).map(s).filter(Boolean), mob = m9(v.phone);
    for (const n of names) { const nm = n.toLowerCase().split(/\s+/)[0]; if (have.has(mob + "|" + nm)) continue;
      out.push({ cid: s(r.cid), at: new Date(r.at as string).getTime(), loc: s(v.location), m9: mob, name: n, nm, heard: s(v.heard) }); } }
  return out;
}
/** Earliest join per GHL contact (Enrolments tab, or the joining form if it hasn't reached the tab yet). */
export async function joinedAt(enrol: Row[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const when = (v: unknown) => { const t = s(v); const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); const d = m ? new Date(m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") + "T12:00:00+11:00").getTime() : new Date(t).getTime(); return isNaN(d) ? 0 : d; };
  enrol.forEach((r) => { const c = s(r["Contact ID"]), d = when(r["Enrolled date"]); if (c && d && (!out[c] || d < out[c])) out[c] = d; });
  for (const r of await sql`select cid, data, at from ama_os.joins where result not ilike 'fail%' order by at`.catch(() => [] as Row[])) { if (isTest((r.data ?? {}) as Row)) continue; const c = s(r.cid), d = new Date(r.at as string).getTime(); if (c && !out[c]) out[c] = d; }
  return out;
}

/** 12 Dec 2026 (Mark, Joseph R.): who in each family has joined, and when (by first name), so a parent trialling isn't shown as enrolled
    because their child is. Enrolments tab plus the joining form. */
export async function joinedWho(enrol: Row[]): Promise<Record<string, { nm: string; name: string; d: number }[]>> {
  const out: Record<string, { nm: string; name: string; d: number }[]> = {};
  const when = (v: unknown) => { const t = s(v); const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); const d = m ? new Date(m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") + "T12:00:00+11:00").getTime() : new Date(t).getTime(); return isNaN(d) ? 0 : d; };
  const add = (c: string, name: string, d: number) => { if (!c || !name || !d) return; const nm = name.toLowerCase().split(/\s+/)[0]; const L = out[c] ??= []; const ex = L.find((x) => x.nm === nm); if (ex) { if (d < ex.d) ex.d = d; } else L.push({ nm, name, d }); };
  enrol.forEach((r) => add(s(r["Contact ID"]), s(r["Student name"]), when(r["Enrolled date"])));
  for (const r of await sql`select cid, data, at from ama_os.joins where result not ilike 'fail%'`.catch(() => [] as Row[])) { const v = (r.data ?? {}) as Row; if (isTest(v)) continue;
    ((v.names ?? []) as unknown[]).slice(0, Number(v.count) || 1).forEach((n) => add(s(r.cid), s(n), new Date(r.at as string).getTime())); }
  return out;
}
