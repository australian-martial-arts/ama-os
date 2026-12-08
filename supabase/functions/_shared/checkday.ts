// Today at a school, from EFC: the timetable, who is booked or present, and AMA OS's copy of every EFC member.
// Shared by the check-in tablets (amaos-checkin) and AMA Stars (stars.ts). 8 Dec 2026 (Tate).
import { sql } from "./amaos.ts";
import { efcGet, efcLoc } from "./efc.ts";

export type Row = Record<string, unknown>;
export const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
export const ymdNow = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const minsNow = () => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number); return h * 60 + m; };
export const mins = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const NOT_PROGRAMMES = /^(birthday parties|holds|manual payment|old leads|ndis)$/i;
export const groupsOf = (m: Row) => s(m["Groups"]).split(",").map((g) => g.trim()).filter((g) => g && !NOT_PROGRAMMES.test(g));

/** Today's classes at a school from EFC, and who is booked or present in each (kept for 60 seconds). */
export async function dayAt(school: string, fresh = false) {
  const ymd = ymdNow(), k = "checkin_day_" + school + "_" + ymd;
  if (!fresh) { const hit = await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '60 seconds'`; if (hit.length) return hit[0].data as { classes: Row[]; booked: Record<string, Record<string, boolean>>; error: string }; }
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const [ses, bk] = await Promise.all([efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd), efcGet(school, L + "/calendar/sessions/" + ymd + "/bookings")]);
  const classes = (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === ymd)
    .map((x) => ({ id: s(x.id), name: s(x.name), prog: s((x.programme as Row)?.name), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5) }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const booked: Record<string, Record<string, boolean>> = {}; // session id -> member id -> present
  for (const x of (Array.isArray(bk.body) ? bk.body as Row[] : [])) {
    if (x.status === "cancelled") continue; const sid = s((x.bookable as Row)?.id), mid = s((x.member as Row)?.id); if (!sid || !mid) continue;
    (booked[sid] = booked[sid] || {})[mid] = !!(x.attended || (x.checkIn as Row)?.status === "present");
  }
  const out = { classes, booked, error: ses.code !== 200 ? "EFC didn't send today's classes just now." : "" };
  if (!out.error) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}

/** Every enrolled member AMA OS has from EFC (all schools), with their home school. */
export async function members() {
  const out: (Row & { school: string })[] = [];
  for (const h of await sql`select key, data from ama_os.cache where key like 'efc_school_%'`) for (const r of (h.data as { rows: Row[] }).rows) out.push({ ...r, school: s(h.key).replace("efc_school_", "") });
  return out;
}
