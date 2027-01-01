// 8 Dec 2026 (Tate): student profile photos from the Toolkit (cropped from grading photos), kept by AMA OS.
// syncPhotos copies any new or newer photo into ama_os.profile_photos (migration 0027). A copy is only replaced by a newer
// version and is never removed here, so it is kept until the Toolkit makes a new one. photosFor hands them to signed-in staff.
// The Toolkit's private bucket is read with the project's service key, for this one bucket, read-only (never written).
import { sql } from "./amaos.ts";

const nameKey = (n: unknown) => String(n ?? "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const last9 = (p: unknown) => { const d = String(p ?? "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
const schoolKey = (s: unknown) => nameKey(String(s ?? "").replace(/^\s*west\s*$/i, "Auburn")).replace(/\b(ama|australian|martial|arts|school|dojo)\b/g, "").replace(/\s+/g, " ").trim(); // the Toolkit calls Auburn "West"

async function fetchImage(path: string): Promise<{ img: Uint8Array; mime: string } | null> {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) throw new Error("no storage key");
  const r = await fetch(url + "/storage/v1/object/profile-photos/" + path.split("/").map(encodeURIComponent).join("/"),
    { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!r.ok) { await r.body?.cancel(); return null; }
  const img = new Uint8Array(await r.arrayBuffer());
  return img.length > 200 && img.length < 1_500_000 ? { img, mime: r.headers.get("content-type") || "image/jpeg" } : null;
}

export async function syncPhotos(maxMs = 90000) {
  const t0 = Date.now();
  // names, schools and mobiles follow the Toolkit and EFC; the picture only changes with a newer version
  await sql`update ama_os.profile_photos p set name = coalesce(s.full_name, p.name), name_key = lower(trim(regexp_replace(regexp_replace(coalesce(s.full_name, p.name), '[^A-Za-z ]', ' ', 'g'), ' +', ' ', 'g'))),
      efc_reference = coalesce(s.efc_reference, p.efc_reference), school = coalesce(s.location, p.school), m9 = coalesce(nullif(s.m9, ''), p.m9), m9b = coalesce(nullif(s.m9b, ''), p.m9b)
    from ama_os.profile_photo_src s where s.member_key = p.member_key
      and (p.name is distinct from s.full_name or p.school is distinct from s.location or p.m9 is distinct from s.m9 or p.efc_reference is distinct from s.efc_reference)`;
  const due = await sql`select s.member_key, s.full_name, s.path, s.updated_at, s.efc_reference, s.location, s.m9, s.m9b
    from ama_os.profile_photo_src s left join ama_os.profile_photos p on p.member_key = s.member_key
    where p.member_key is null or s.updated_at > p.src_updated_at order by s.updated_at limit 400`;
  let saved = 0, i = 0; const failed: string[] = [];
  const worker = async () => {
    while (i < due.length && Date.now() - t0 < maxMs) {
      const r = due[i++];
      const got = await fetchImage(String(r.path)).catch(() => null);
      if (!got) { failed.push(String(r.member_key)); continue; }
      await sql`insert into ama_os.profile_photos (member_key, name, name_key, efc_reference, school, m9, m9b, mime, img, src_updated_at, saved_at)
        values (${r.member_key}, ${r.full_name ?? ""}, ${nameKey(r.full_name)}, ${r.efc_reference}, ${r.location ?? ""}, ${r.m9 ?? ""}, ${r.m9b ?? ""}, ${got.mime}, ${got.img}, ${r.updated_at}, now())
        on conflict (member_key) do update set name = excluded.name, name_key = excluded.name_key, efc_reference = excluded.efc_reference, school = excluded.school,
          m9 = excluded.m9, m9b = excluded.m9b, mime = excluded.mime, img = excluded.img, src_updated_at = excluded.src_updated_at, saved_at = now()
        where ama_os.profile_photos.src_updated_at < excluded.src_updated_at`;
      saved++;
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const joined = await (await import("./joinphoto.ts")).placePhotos().catch((e) => ({ error: String(e).slice(0, 160) })); // photos families added on the joining form
  return { joined, photos: { saved, failed: failed.length, waiting: Math.max(0, due.length - i), ms: Date.now() - t0 } };
}

/* Wanted as 'Name|School|Mobile' (like the hub: a name shared by several students needs the school or mobile to match, and a
   different school never matches) or by EFC reference / Toolkit key. Returns { [asked]: data URL }. */
export async function famPhotos(mobile: string) { // every photo for a family, by the student's or parent's mobile (the family page key)
  const m = last9(mobile); if (m.length !== 9) return [];
  const rows = await sql`select name, name_key, mime, encode(img, 'base64') as b64 from ama_os.profile_photos where m9 = ${m} or m9b = ${m} order by name limit 12`;
  return rows.map((r) => ({ name: String(r.name), nk: String(r.name_key), url: "data:" + r.mime + ";base64," + String(r.b64).replace(/\s/g, "") }));
}

export async function photosFor(names: string[], refs: string[]) {
  names = names.map(String).filter(Boolean).slice(0, 60); refs = refs.map(String).filter(Boolean).slice(0, 60);
  const keys = [...new Set(names.map((n) => nameKey(n.split("|")[0])).filter(Boolean))];
  if (!keys.length && !refs.length) return {};
  const rows = await sql`select member_key, name_key, efc_reference, school, m9, m9b, mime, encode(img, 'base64') as b64
    from ama_os.profile_photos where name_key = any(${keys}) or efc_reference = any(${refs}) or member_key = any(${refs})`;
  const out: Record<string, string> = {}, url = (r: typeof rows[number]) => "data:" + r.mime + ";base64," + String(r.b64).replace(/\s/g, ""); // Postgres breaks base64 into lines
  for (const ref of refs) { const r = rows.find((x) => x.efc_reference === ref || x.member_key === ref); if (r) out[ref] = url(r); }
  for (const n of names) {
    const [nm, sc, mo] = n.split("|"), s = schoolKey(sc), m = last9(mo);
    let c = rows.filter((r) => r.name_key === nameKey(nm));
    if (s) c = c.filter((r) => { const rs = schoolKey(r.school); return !rs || rs.includes(s) || s.includes(rs); });
    if (c.length > 1 && m) { const cm = c.filter((r) => r.m9 === m || r.m9b === m); if (cm.length) c = cm; }
    if (c.length === 1) out[n] = url(c[0]);
  }
  return out;
}
