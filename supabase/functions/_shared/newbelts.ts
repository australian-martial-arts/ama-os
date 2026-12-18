// 19 Dec 2026 (Tate): the Toolkit's grading passes, ama_os.grading_new_belts (a view of cb_new_belts). One row per pass,
// kept even if the grading entry changes later. AMA OS lays these over the belts it gets from the hub's Grading EFC tab
// and from EFC, which can be days behind a grading. Read only.
import { sql } from "./amaos.ts";

export type NewBelt = { name: string; mid: string; school: string; programme: string; from: string; belt: string; date: string; at: string };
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
/** The latest pass for each EFC member (and programme when given). */
export async function latestBelt(): Promise<Record<string, NewBelt>> {
  const out: Record<string, NewBelt> = {};
  for (const b of await newBelts()) { if (b.mid && !out[b.mid]) out[b.mid] = b; if (b.mid && !out[b.mid + "|" + b.programme.toLowerCase()]) out[b.mid + "|" + b.programme.toLowerCase()] = b; }
  return out;
}
/** "2026-12-11" from anything that holds a date (ISO, "11/12/2026", "11 Dec 2026"); "" if none. */
export function ymdOf(v: unknown): string {
  const t = s(v).trim(); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  const d = t ? new Date(t) : null; return d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "";
}
