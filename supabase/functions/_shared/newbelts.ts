// 19 Dec 2026 (Tate): the Toolkit's grading passes, ama_os.grading_new_belts (a view of cb_new_belts). One row per pass,
// kept even if the grading entry changes later. AMA OS lays these over the belts it gets from the hub's Grading EFC tab
// and from EFC, which can be days behind a grading. Read only.
import { sql } from "./amaos.ts";

export type NewBelt = { name: string; mid: string; school: string; programme: string; from: string; belt: string; date: string; at: string; since?: string }; // since: a hand change (beltedit.ts), the day EFC has for it
const s = (v: unknown) => String(v ?? "");
let C: { at: number; rows: NewBelt[] } | null = null;

/** Every pass, newest first (kept in memory a minute). */
export async function newBelts(): Promise<NewBelt[]> {
  if (C && Date.now() - C.at < 60_000) return C.rows;
  try {
    const r = await sql`select full_name, efc_member_id, school, programme, belt_from, new_belt, grading_date::text as gd, passed_at::text as pa
      from ama_os.grading_new_belts order by grading_date desc, passed_at desc`;
    const rows = r.map((x) => ({ name: s(x.full_name).replace(/\s+/g, " ").trim(), mid: s(x.efc_member_id), school: s(x.school), programme: s(x.programme),
      from: s(x.belt_from), belt: s(x.new_belt), date: s(x.gd).slice(0, 10), at: s(x.pa) }));
    C = { at: Date.now(), rows }; return rows;
  } catch { return C?.rows ?? []; }
}
export type BeltEdit = { mid: string; programme: string; belt: string; on: string; at: string };
let E: { at: number; rows: BeltEdit[] } | null = null;
export const forgetBelts = () => { E = null; };
/** 2 Jan 2027: belts changed by hand in EFC (beltedit.ts), newest first (kept in memory a minute). */
export async function beltEdits(): Promise<BeltEdit[]> {
  if (E && Date.now() - E.at < 60_000) return E.rows;
  try { const r = await sql`select mid, programme, belt, promoted_on::text as d, at from ama_os.belt_edits order by at desc, id desc`;
    const rows = r.map((x) => ({ mid: s(x.mid), programme: s(x.programme), belt: s(x.belt), on: s(x.d).slice(0, 10), at: new Date(x.at as string).toISOString() })); E = { at: Date.now(), rows }; return rows;
  } catch { return E?.rows ?? []; }
}
const fam = (p: string) => p.trim().toLowerCase().replace(/^bjj kids$/, "bjj"); // the Toolkit says BJJ for both
/** The passes that still decide a belt: any entered before a hand change is out. For 3 days the change itself stands in as the newest pass, dated
 *  the day it was made, while the nightly copies of EFC's belts catch up; after that EFC's own belt shows. */
export function decide(passes: NewBelt[], edits: BeltEdit[], now = Date.now()): NewBelt[] {
  const last = new Map<string, BeltEdit>(); for (const e of edits) { const k = e.mid + "|" + fam(e.programme); if (!last.has(k)) last.set(k, e); }
  if (!last.size) return passes;
  const keep = passes.filter((p) => { const e = last.get(p.mid + "|" + fam(p.programme)); return !e || Date.parse(p.at) > Date.parse(e.at); }), day = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });
  const mine = [...last.values()].filter((e) => now - Date.parse(e.at) < 3 * 864e5).map((e) => ({ name: "", mid: e.mid, school: "", programme: e.programme, from: "", belt: e.belt, date: day.format(new Date(e.at)), at: e.at, since: e.on }));
  return [...keep, ...mine].sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.at) - Date.parse(a.at));
}
/** The latest pass for each EFC member (and programme when given). */
export async function latestBelt(): Promise<Record<string, NewBelt>> {
  const out: Record<string, NewBelt> = {};
  for (const b of decide(await newBelts(), await beltEdits())) { if (b.mid && !out[b.mid] && (!b.since || fam(b.programme) === "taekwondo")) out[b.mid] = b; if (b.mid && !out[b.mid + "|" + b.programme.toLowerCase()]) out[b.mid + "|" + b.programme.toLowerCase()] = b; }
  return out;
}
/** "2026-12-11" from anything that holds a date (ISO, "11/12/2026", "11 Dec 2026"); "" if none. */
export function ymdOf(v: unknown): string {
  const t = s(v).trim(); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  const d = t ? new Date(t) : null; return d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "";
}

/** Promotions page, New belts tab: every pass in the last `days` days (default 28), newest first, with counts. */
export async function newBeltsList(b: Record<string, unknown>) {
  const days = Math.min(Math.max(Number(b.days) || 28, 1), 180), now = new Date(), syd = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" });
  const today = syd.format(now), from = syd.format(new Date(now.getTime() - days * 864e5)), wk = syd.format(new Date(now.getTime() - 7 * 864e5)), mon = today.slice(0, 7);
  const all = await newBelts(), rows = all.filter((x) => x.date >= from);
  return { ok: true, days, today, week: all.filter((x) => x.date > wk).length, month: all.filter((x) => x.date.slice(0, 7) === mon).length, total: rows.length,
    passes: rows.map((x) => ({ name: x.name, mid: x.mid, school: x.school, programme: x.programme, from: x.from, belt: x.belt, date: x.date })) };
}
