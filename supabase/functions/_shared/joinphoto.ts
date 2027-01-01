// 2 Jan 2027 (Tate): the joining form's "Student photo" step. Optional: a photo that can't be used never stops a family joining.
// - the form sends each student's photo with the signed form (never with the draft), and it is kept in ama_os.join_photos;
// - placePhotos (with the profile photos job, every 10 minutes) puts it on the student's profile once they are in EFC, so staff see it
//   on the family page, the class iPads and check-in. A photo already there that is newer is kept.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const nameKey = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const last9 = (p: unknown) => { const d = s(p).replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };

/** Is the step shown to this family? (off | test | on; test = the contact's name has "test") */
export async function photoOn(isTest: boolean) {
  const v = s((await sql`select value from ama_os.settings where key = 'join_photo'`.catch(() => []))[0]?.value);
  return v === "on" || (v === "test" && isTest);
}
/** The photos sent with the form, one place per student: only real JPEGs of a sensible size, anything else is left out. */
export function readPhotos(v: unknown, count: number): (Uint8Array | null)[] {
  return Array.from({ length: count }, (_, i) => {
    const m = (Array.isArray(v) ? s(v[i]) : "").match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]{600,540000})$/); if (!m) return null;
    try { const b = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)); return b.length <= 400000 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null; } catch { return null; }
  });
}
export async function savePhotos(cid: string, f: { names: string[]; phone: string; school: string }, photos: (Uint8Array | null)[]) {
  let n = 0;
  for (const [i, img] of photos.entries()) { if (!img || !f.names[i]) continue;
    await sql`insert into ama_os.join_photos (cid, name, m9, school, img) values (${cid}, ${f.names[i]}, ${last9(f.phone)}, ${f.school}, ${img})`; n++; }
  return n;
}
/** The one EFC member a photo belongs to: the same mobile and the same name (or the only one in the family with that first name). */
export function memberFor(p: { name: string; m9: string }, members: Row[]): Row | null {
  const fam = [...new Map(members.filter((m) => p.m9 && last9(m["Mobile"]) === p.m9 && s(m["Member ID"])).map((m) => [s(m["Member ID"]), m])).values()], nk = nameKey(p.name); if (!nk) return null;
  const full = fam.filter((m) => nameKey(m["Student"]) === nk); if (full.length) return full.length === 1 ? full[0] : null;
  const first = fam.filter((m) => nameKey(m["Student"]).split(" ")[0] === nk.split(" ")[0]); return first.length === 1 ? first[0] : null;
}
export async function placePhotos(list?: Row[]) {
  const due = await sql`select id, name, m9, at from ama_os.join_photos where placed_at is null and img is not null order by at, id limit 200`;
  if (!due.length) return { waiting: 0, placed: 0 };
  const mem = list ?? await (await import("./checkday.ts")).members() as Row[]; let placed = 0;
  for (const p of due) {
    const m = memberFor({ name: s(p.name), m9: s(p.m9) }, mem); if (!m) continue;
    const key = "efc:" + s(m["Member ID"]), nm = s(m["Student"]);
    await sql.begin(async (tx) => {
      await tx`insert into ama_os.profile_photos (member_key, name, name_key, efc_reference, school, m9, mime, img, src_updated_at, saved_at)
        select ${key}, ${nm}, ${nameKey(nm)}, ${s(m["Reference"]) || null}, ${s(m.school)}, m9, mime, img, at, now() from ama_os.join_photos where id = ${p.id}
        on conflict (member_key) do update set mime = excluded.mime, img = excluded.img, src_updated_at = excluded.src_updated_at, saved_at = now()
        where ama_os.profile_photos.src_updated_at < excluded.src_updated_at`;
      await tx`update ama_os.join_photos set img = null, member_key = ${key}, placed_at = now() where id = ${p.id}`;
    });
    placed++;
  }
  return { waiting: due.length - placed, placed };
}
