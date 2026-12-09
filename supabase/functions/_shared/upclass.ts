// 9 Dec 2026 (Mark): "Who is in this class" for upgrades and downgrades done by AMA OS (hub upClass_): who is booked into a class on a
// day, and its regulars (2 of the last 4 same weekdays) not booked. Straight from EFC; 30 minutes per class and day.
import { cached } from "./ghl.ts";
import { efcGet, efcLoc } from "./efc.ts";

type Row = Record<string, unknown>;
type B = { status?: string; attended?: boolean; checkIn?: { status?: string } | null; startTime?: string; bookable?: { id?: string; name?: string; startTime?: string }; member?: { id?: string; firstName?: string; lastName?: string }; grade?: { name?: string } };
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const schoolOf = (t: string) => /marrick/i.test(t) ? "Marrickville" : /concord/i.test(t) ? "Concord" : /syden/i.test(t) ? "Sydenham" : /auburn|west/i.test(t) ? "Auburn" : /sylvan/i.test(t) ? "Sylvania" : "";

export async function upClass(b: Row): Promise<Row> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const school = schoolOf(s(b.school)), ymd = s(b.date), sid = s(b.id);
  if (!school || !/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !sid) return { ok: false, error: "Choose a class." };
  if (ymd < today) return { ok: false, error: "That day has passed." };
  return await cached("upcls_" + school + "_" + ymd + "_" + sid + "_" + s(b.name).trim().toLowerCase() + "|" + s(b.start).slice(0, 5), 1800, async () => {
    const loc = await efcLoc(school), L = "/version/1/locations/" + loc, base = new Date(ymd + "T12:00:00Z");
    const past = [1, 2, 3, 4].map((w) => new Date(base.getTime() - w * 7 * 864e5).toISOString().slice(0, 10));
    const res = (await Promise.all([ymd, ...past].map((d) => efcGet(school, L + "/calendar/sessions/" + d + "/bookings")))).map((r) => Array.isArray(r.body) ? r.body as B[] : []);
    const nm = (m?: B["member"]) => [m?.firstName, m?.lastName].filter(Boolean).join(" ").trim(), belt = (x: B) => s(x.grade?.name).replace(/ Belt$/i, "");
    const list = res[0].filter((x) => x.status !== "cancelled" && s(x.bookable?.id) === sid).map((x) => ({ name: nm(x.member), belt: belt(x) })).sort((p, q) => p.name.localeCompare(q.name));
    const want = s(b.name).trim().toLowerCase() + "|" + s(b.start).slice(0, 5), got: Record<string, 1> = {}, seen: Record<string, { name: string; belt: string; n: number }> = {};
    list.forEach((x) => { got[x.name] = 1; });
    res.slice(1).forEach((l) => l.forEach((x) => {
      const here = x.status !== "cancelled" && (x.attended || (x.checkIn && x.checkIn.status === "present")); if (!here) return;
      if (s(x.bookable?.name).trim().toLowerCase() + "|" + s(x.startTime || x.bookable?.startTime).slice(0, 5) !== want) return;
      const id = x.member?.id; if (!id) return; (seen[id] = seen[id] || { name: nm(x.member), belt: belt(x), n: 0 }).n++; }));
    const usual = Object.values(seen).filter((m) => m.n >= 2 && !got[m.name]).sort((p, q) => q.n - p.n || p.name.localeCompare(q.name)).slice(0, 40);
    return { ok: true, list, usual };
  });
}
