// 15 Dec 2026 (Mark's video: Close the sale said "Not in EFC yet" for a family who IS in EFC, with an ended membership): AMA OS looks the
// family up in EFC itself (every school, by mobile and by surname) and says exactly what it found: in EFC with billing, in EFC with no
// active billing (and when it ended), or really not in EFC. Read only. Kept for 6 hours per contact.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const ymd = (v: unknown) => s(v).slice(0, 10);
const dmy = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return y ? new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("en-AU", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }) : d; };
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());

export async function efcFamily(cid: string, phone: string, name: string): Promise<{ text: string; level: string } | null> {
  const ck = "efcfam:" + cid, c = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '6 hours'`;
  if (c.length) return c[0].data as { text: string; level: string };
  const m9 = last9(phone), sur = s(name).split(/\s+/).pop() ?? "";
  if (m9.length !== 9 && sur.length < 3) return null;
  const found: { school: string; m: Row; loc: string }[] = [];
  await Promise.all(SCHOOLS.map(async (school) => {
    const loc = await efcLoc(school).catch(() => ""); if (!loc) return;
    const look = async (q: string) => { const r = await efcGet(school, `/version/1/locations/${loc}/members/query?pageSize=30&search=${encodeURIComponent(q)}`); return ((r.body as { records?: Row[] })?.records ?? []); };
    const recs = [...(m9.length === 9 ? await look(m9) : []), ...(sur.length >= 3 ? await look(sur) : [])];
    const seen = new Set<string>();
    for (const m of recs) { const id = s(m.id); if (!id || seen.has(id) || m.archived) continue; seen.add(id);
      const mobOk = m9.length === 9 && [m.telephoneMobile, m.telephoneHome, m.telephoneWork, (m.primaryContact as Row | undefined)?.telephoneMobile].some((p) => last9(p) === m9);
      const surOk = sur.length >= 3 && s(m.lastName).toLowerCase() === sur.toLowerCase();
      if (mobOk || surOk) found.push({ school, m, loc }); }
  }));
  let out: { text: string; level: string };
  if (!found.length) out = { level: "problem", text: "Not in EFC at any school (checked by mobile and surname). Add the family in EFC and set up billing." };
  else {
    const t = todayYmd(), active: string[] = [], ended: { who: string; end: string }[] = [];
    await Promise.all(found.map(async (f) => {
      const r = await efcGet(f.school, `/version/1/locations/${f.loc}/members/${s(f.m.id)}/subscriptions`), subs = Array.isArray(r.body) ? r.body as Row[] : ((r.body as { records?: Row[] })?.records ?? []);
      const who = s(f.m.firstName) + " " + s(f.m.lastName) + " (" + f.school + ")";
      const live = subs.filter((sb) => !sb.cancelled && (!ymd(sb.endDate) || ymd(sb.endDate) >= t));
      if (live.length) active.push(who);
      else { const last = subs.map((sb) => ymd(sb.endDate) || ymd(sb.cancelledOn)).filter(Boolean).sort().pop() ?? ""; ended.push({ who, end: last }); }
    }));
    if (active.length) out = { level: "ok", text: "In EFC with active billing: " + active.join(", ") + "." };
    else out = { level: "problem", text: "In EFC (" + ended.map((e) => e.who).join(", ") + ") but no active billing" + (ended.some((e) => e.end) ? ": the membership ended " + ended.filter((e) => e.end).map((e) => dmy(e.end)).join(", ") : "") + ". Check with the family: set up billing in EFC if they are joining, or choose Not going ahead." };
  }
  await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}
