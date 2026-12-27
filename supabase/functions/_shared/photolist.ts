// 27 Dec 2026 (Tate: "ok fix"): the list of grading photos the hub copies from, a page at a time. The hub keeps the last photo's `photo_at`
// and sends it back as `since`. As a plain time that lost the microseconds, so the same first 15 came back for ever (15 of 694 copied);
// and photos saved together share one time (up to 83), so a time alone can't say which of them were done. The marker is now
// "<full time>|<photo id>". The hub only stores it and sends it back. An old marker (a time alone) still works.
import { sql } from "./amaos.ts";

export function marker(since: unknown): { at: string; id: string } {
  const m = /^(\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:?\d{2}))(?:\|(.{1,200}))?$/.exec(String(since ?? ""));
  return m ? { at: m[1], id: m[2] ?? "" } : { at: "2000-01-01T00:00:00Z", id: "" };
}
export async function photoList(since: unknown, limit: unknown) {
  const { at, id } = marker(since), n = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = await sql`select photo_id::text as photo_id, kind, member_key, efc_reference, full_name, belt_to, grading_date, location, photo_path,
      to_char(photo_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || photo_id::text as photo_at
    from ama_os.grading_photos g where g.photo_at > ${at}::text::timestamptz or (${id} <> '' and g.photo_at = ${at}::text::timestamptz and g.photo_id::text > ${id})
    order by g.photo_at, g.photo_id::text limit ${n}`;
  return rows.map((r) => ({ ...r, id: String(r.member_key ?? "").replace(/^efc:/, "") }));
}
