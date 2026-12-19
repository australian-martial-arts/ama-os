// 19 Dec 2026 (Tate: "can't you cancel it"): cancel an EFC booking that AMA OS made by mistake.
// A sign-in taken out of AMA OS's list (checkin_signins.removed_at set) whose sign-in booked the class in EFC
// is queued as ama_os.cache key 'efcundo:<sign-in id>' with data {want: true}. The every-minute EFC timer (efcnext) works
// the queue: it finds that member's booking on that class that day in EFC and cancels that one day only (scope=instance).
// Only bookings that sign-in made ("Added and marked present") are cancelled; a booking the family made stays.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, efcWrite } from "./efc.ts";

const s = (v: unknown) => (v == null ? "" : String(v));
type Bk = { id?: string; member?: { id?: string } | null; status?: string };

/** Cancel in EFC the booking one taken-out sign-in made. Returns what happened, in words. */
export async function efcUndoOne(id: number, by = "AMA OS"): Promise<string> {
  const r = await sql`select school, ymd::text as ymd, session_id, member_id, efc_ok, efc_result, removed_at from ama_os.checkin_signins where id = ${id}`;
  if (!r.length) return "no such sign-in";
  const x = r[0];
  if (!x.removed_at) return "still signed in, left as it is";
  if (!x.efc_ok || !/^Added/.test(s(x.efc_result))) return "not booked by AMA OS, left as it is";
  const L = "/version/1/locations/" + await efcLoc(s(x.school)) + "/calendar/sessions/" + encodeURIComponent(s(x.session_id)) + "/" + s(x.ymd) + "/bookings";
  const list = await efcGet(s(x.school), L);
  if (list.code !== 200 || !Array.isArray(list.body)) return "EFC list failed " + list.code;
  const mine = (list.body as Bk[]).filter((b) => s(b.member?.id) === s(x.member_id) && s(b.status) !== "cancelled");
  if (!mine.length) return "already not booked in EFC";
  const res: string[] = [];
  for (const b of mine) { const d = await efcWrite(s(x.school), "delete", L + "/" + encodeURIComponent(s(b.id)) + "?scope=instance"); res.push(d.code >= 200 && d.code < 300 ? "cancelled" : "EFC " + d.code + " " + d.text.slice(0, 80)); }
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, 'system', 'system', 'EFC booking cancelled (sign-in taken out)', ${sql.json({ signin: id, school: x.school, ymd: x.ymd, session: x.session_id, result: res } as never)})`;
  return res.join(", ");
}

export async function efcUndoTick(): Promise<string[]> {
  const q = await sql`select key, data from ama_os.cache where key like 'efcundo:%' and (data->>'want')::boolean is true order by at limit 5`;
  const out: string[] = [];
  for (const row of q) {
    const id = Number(s(row.key).split(":")[1]) || 0, state = await efcUndoOne(id);
    await sql`update ama_os.cache set data = ${sql.json({ want: false, state, at: new Date().toISOString() } as never)}, at = now() where key = ${row.key}`; out.push(id + ": " + state);
  }
  return out;
}
