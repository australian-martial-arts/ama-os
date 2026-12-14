// 14 Dec 2026 (Tate): service award presentations. The Toolkit books a long-service-award member into the class their award is presented
// in and keeps one row per person in public.lsa_presentations (same project). AMA OS only reads it (service role, REST) to flag the class
// in Live attendance and on the check-in tablets' staff page, and lists what's coming up so the awards go to the right school. The only
// write is "Presented" (status done, or back to booked). Nothing goes to EFC, and nothing is texted from here (the Toolkit texts the admin).
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export type Lsa = { token: string; person_name: string; years: number; round: number; school: string; location: string; class_date: string; class_time: string;
  class_name: string; efc_session_id: string; status: string; was_suggested: boolean; admin_texted_at: string | null; admin_texted_to: string | null; booked_at: string; updated_at: string; member_key: string };

async function rest(path: string, init: RequestInit = {}) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const r = await fetch(url + "/rest/v1/" + path, { ...init, signal: AbortSignal.timeout(8000), headers: { apikey: key, Authorization: "Bearer " + key, "content-type": "application/json", ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error("lsa " + r.status + " " + (await r.text()).slice(0, 200));
  return await r.json();
}
let memo: { at: number; from: string; rows: Lsa[] } | null = null;
/** Presentations from a date on (not cancelled), oldest first. Kept for a minute. */
export async function lsaFrom(from: string, fresh = false): Promise<Lsa[]> {
  if (!fresh && memo && memo.from === from && Date.now() - memo.at < 60000) return memo.rows;
  const rows = await rest("lsa_presentations?select=*&status=neq.cancelled&class_date=gte." + from + "&order=class_date.asc,class_time.asc") as Lsa[];
  memo = { at: Date.now(), from, rows }; return rows;
}
const sameSchool = (a: string, b: string) => !!a && !!b && (a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase()));
/** The awards to present in each class at a school on a day: { [efc session id]: [{ name, years, status }] }. */
export async function lsaByClass(school: string, ymd: string) {
  const out: Record<string, { name: string; years: number; status: string; key: string }[]> = {};
  for (const r of await lsaFrom(ymd).catch((e) => { console.error(String(e)); return [] as Lsa[]; })) {
    if (s(r.class_date).slice(0, 10) !== ymd || !sameSchool(s(r.location || r.school), school) || !r.efc_session_id) continue;
    (out[s(r.efc_session_id)] = out[s(r.efc_session_id)] || []).push({ name: s(r.person_name), years: Number(r.years) || 0, status: s(r.status), key: s(r.member_key) });
  }
  return out;
}
/** "Presented" (or undo): the one write AMA OS makes. */
export async function lsaDone(token: string, undo: boolean) {
  if (!token) return { ok: false, error: "Which one?" };
  const r = await rest("lsa_presentations?token=eq." + encodeURIComponent(token) + "&status=neq.cancelled", { method: "PATCH", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ status: undo ? "booked" : "done", updated_at: new Date().toISOString() }) }) as Row[];
  memo = null;
  return r.length ? { ok: true, status: s(r[0].status) } : { ok: false, error: "Not found (it may have been cancelled)." };
}
