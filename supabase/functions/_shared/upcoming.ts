// 15 Dec 2026 (Mark: "i need everything across still"): Today & coming up (hub upcoming_), built by AMA OS from its own copies:
// today's classes (EFC), grading days (ama_os.grading_days, Tate's Toolkit), Little Dragons grading, prep sessions, holiday camp,
// birthday parties, tomorrow's classes, promotions, private lessons, the Christmas roster and NSW public holidays. Read only.
import { sql } from "./amaos.ts";
import { cached } from "./ghl.ts";
import { efcGet, efcLoc } from "./efc.ts";
import { tab } from "./wave1.ts";
import { liveAtt } from "./liveatt.ts";
import { promoRead } from "./promos.ts";
import { prepView } from "./prep.ts";
import { pvList } from "./privates.ts";
import { partyHub } from "./party.ts";
import { meta as deputyMeta, schoolsToday } from "./deputy.ts";

type Row = Record<string, unknown>;
type Me = { name: string; first: string; hubRole: string };
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hmOf = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 'EEE d MMM' for a yyyy-MM-dd day */
const nice = (ymd: string) => { const p = s(ymd).split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)); return WD[d.getUTCDay()] + " " + p[2] + " " + MO[p[1] - 1]; };
const ymdFromLabel = (lab: string, yr: number, now: Date) => { // "10 Dec 2026" or "21 Dec" (nearest year, as the hub)
  const m = /(\d{1,2}) ([A-Za-z]{3})(?: (\d{4}))?/.exec(lab); if (!m) return ""; const mi = MO.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()); if (mi < 0) return "";
  let y = m[3] ? +m[3] : yr; const mk = (yy: number) => yy + "-" + String(mi + 1).padStart(2, "0") + "-" + String(+m[1]).padStart(2, "0");
  if (!m[3] && new Date(mk(y) + "T12:00:00Z").getTime() < now.getTime() - 60 * 864e5) y++; return mk(y); };
const hm12 = (t: unknown) => { const p = s(t).split(":"), h = +p[0]; return isNaN(h) || !s(t) ? "" : (h % 12 || 12) + ":" + (p[1] || "00") + (h < 12 ? "am" : "pm"); };
const HOLS: [string, string][] = [["2026-12-25", "Christmas Day"], ["2026-12-26", "Boxing Day"], ["2026-12-28", "Boxing Day (extra day)"], ["2027-01-01", "New Year's Day"], ["2027-01-26", "Australia Day"], ["2027-03-26", "Good Friday"], ["2027-03-27", "Easter Saturday"], ["2027-03-28", "Easter Sunday"], ["2027-03-29", "Easter Monday"], ["2027-04-25", "Anzac Day"], ["2027-04-26", "Anzac Day (extra day)"]];

export async function upcoming(me: Me, b: Row) {
  const k = "upc6:" + me.first.toLowerCase() + ":" + ymdOf(new Date());
  if (!b.fresh) { const hit = (await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '3 minutes'`)[0]; if (hit) return { ...(hit.data as Row), now: hmOf(new Date()) }; }
  const v = await build(me);
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  return v;
}

async function build(me: Me) {
  const now = new Date(), today = ymdOf(now), hm = hmOf(now), until = ymdOf(new Date(now.getTime() + 31 * 864e5));
  const out: Row & { classes: Row[]; events: Row[] } = { ok: true, today, now: hm, classes: [], events: [] };
  const who = { first: me.first, name: me.name, hubRole: me.hubRole };
  const W = await import("./wave3.ts"); // the wave 3 reads (ldg, camp, Christmas) live there
  // The parts run side by side; each one that fails is left out, as the hub does.
  // The parts run one after another (less memory at once than all together); each one that fails is left out, as the hub does.
  const took: Record<string, number> = {};
  const step = async <T>(k: string, f: () => Promise<T>): Promise<T | null> => { const t0 = Date.now(); try { return await f(); } catch { return null; } finally { took[k] = Date.now() - t0; took[k + "_mb"] = Math.round(Deno.memoryUsage().heapUsed / 1e6); await sql`insert into ama_os.cache (key, data, at) values ('upc_took', ${sql.json(took as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {}); } };
  const base = await step("base", () => liveAtt(who, {}, tab) as Promise<Row>);
  const gd = (await step("gdays", async () => await sql`select date::text as date, school, venue, start_time::text as start_time, black_belt, private, status, floor_url from ama_os.grading_days` as unknown as Row[])) ?? [];
  const ldg = await step("ldg", () => W.ldgList(me)), prep = await step("prep", () => prepView()) as Row | null, camp = await step("camp", () => W.campHub(me, {})) as Row | null;
  const ph = await step("party", async () => partyHub({ name: me.name }, tab, (await deputyMeta()).people)) as Row | null;
  const pr = await step("promo", () => promoRead({ name: me.name }, {})), pv = await step("pv", () => pvList({ name: me.name })) as Row | null, xh = await step("xmas", () => W.xmasHub(me)) as Row | null;
  const ALL = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"]; // owners and full access: every school, as their hub roster row says ALL
  const mine = /^(owner|full)$/i.test(me.hubRole) ? ALL.filter((x) => ((base?.schools as string[]) || ALL).includes(x)) : (await step("mine", () => schoolsToday(me.first.toLowerCase()))) ?? []; // everyone else: the schools they are rostered at today
  const schools = (mine.length ? mine : base?.schools) as string[] || [];
  // Classes today at this person's schools: start, end and how many are signed in (the same counts as live attendance, without its student lists)
  const here = (x: Row) => x.status !== "cancelled" && (x.attended || s((x.checkIn as Row)?.status) === "present");
  const days = await Promise.all(schools.slice(0, 6).map((sc) => cached("upc_today_" + sc + "_" + today, 120, async () => {
    const loc = await efcLoc(sc), L = "/version/1/locations/" + loc;
    const [ses, bks] = await Promise.all([efcGet(sc, L + "/calendar/sessions?dateFrom=" + today + "&dateTo=" + today), efcGet(sc, L + "/calendar/sessions/" + today + "/bookings")]);
    if (ses.code !== 200) throw new Error("EFC " + ses.code);
    const n: Record<string, number> = {}; (Array.isArray(bks.body) ? bks.body as Row[] : []).forEach((x) => { const id = s((x.bookable as Row)?.id); if (id && here(x)) n[id] = (n[id] || 0) + 1; });
    return (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === today)
      .map((x) => ({ s: sc, id: x.id, n: x.name, a: s(x.startTime).slice(0, 5), b: s(x.endTime).slice(0, 5), c: n[s(x.id)] || 0 }))
      .sort((p, q) => p.a.localeCompare(q.a) || s(p.n).localeCompare(s(q.n)));
  }).catch(() => [] as Row[])));
  days.forEach((list) => list.forEach((c) => out.classes.push(c)));
  // Grading days (Tate's AMA Toolkit)
  const kind = (d: Row) => d.black_belt ? "Black belt grading" : d.private ? "Private grading" : "Colour belt grading";
  const G = (gd as Row[]).map((d): Row & { date: string } => ({ ...d, date: s(d.date).slice(0, 10) })).filter((d) => s(d.status) !== "cancelled");
  out.gdays = G.filter((d) => d.date === today).map((d) => ({ t: kind(d), s: d.venue || d.school, a: s(d.start_time).slice(0, 5), st: d.status, u: d.floor_url })).sort((p, q) => p.a < q.a ? -1 : 1);
  G.filter((d) => d.date > today && d.date <= until).forEach((d) => out.events.push({ k: "gday", t: kind(d) + " · " + s(d.venue || d.school), w: nice(d.date) + (d.start_time ? " · " + hm12(d.start_time) : ""), d: d.date + " " + s(d.start_time).slice(0, 5), u: d.floor_url }));
  // Little Dragons grading day
  if (ldg?.ok && ldg.day) { const ymd = ymdFromLabel(s(ldg.day), +today.slice(0, 4), now);
    if (ymd && ymd >= today && ymd <= until) { const rows = ldg.rows as Row[], ap = rows.filter((x) => /approved/i.test(s(x.status))).length, wait = rows.filter((x) => !x.status || /nominat|pending|asked|waiting/i.test(s(x.status))).length;
      out.events.push({ k: "ldg", t: "Little Dragons grading", w: s(ldg.day).trim(), d: ymd, a: (wait ? wait + " waiting for approval · " : "") + ap + " approved" }); } }
  // Colour belt prep sessions
  (((prep as Row | null)?.rounds as Row[]) || []).forEach((r) => { const d = s(r.day); if (d && d >= today && d <= until) out.events.push({ k: "prep", t: "Colour belt prep session", w: nice(d) + (r.where ? " · " + s(r.where).split(",")[0] : ""), d }); });
  // Holiday camp
  const cd = (((camp as Row | null)?.days as Row[]) || []).filter((x) => s(x.date) >= today);
  if (cd.length && s(cd[0].date) <= until) { const kids = cd.reduce((t, x) => t + (Number(x.count) || 0), 0), gaps = cd.filter((x) => (Number(x.gap) || 0) > 0).length;
    out.events.push({ k: "camp", t: "Holiday camp starts", w: nice(s(cd[0].date)) + " · " + kids + " place" + (kids === 1 ? "" : "s") + " booked", d: cd[0].date, a: gaps ? gaps + " day" + (gaps === 1 ? "" : "s") + " still need staff" : "All days staffed" }); }
  // Birthday parties with a date
  (((ph as Row | null)?.parties as Row[]) || []).forEach((x) => { const d = s(x.date); if (d && d >= today && d <= until) out.events.push({ k: "parties", t: "Birthday party" + (x.child ? ": " + s(x.child).split(" ")[0] + (x.turning ? " turns " + x.turning : "") : ""), w: nice(d) + (x.time ? " · " + x.time : "") + (x.school ? " · " + x.school : ""), d }); });
  // Tomorrow's classes for schools with nothing left today
  const left: Record<string, 1> = {}; out.classes.forEach((c) => { if (s(c.b) > hm && !/grading/i.test(s(c.n))) left[s(c.s)] = 1; });
  const tmr = ymdOf(new Date(now.getTime() + 864e5));
  out.next = (await Promise.all(schools.slice(0, 6).filter((sc) => !left[sc]).map(async (sc) => {
    const list = await cached("upc_next2_" + sc + "_" + tmr, 1800, async () => {
      const loc = await efcLoc(sc), L = "/version/1/locations/" + loc;
      const [ses, bks] = await Promise.all([efcGet(sc, L + "/calendar/sessions?dateFrom=" + tmr + "&dateTo=" + tmr), efcGet(sc, L + "/calendar/sessions/" + tmr + "/bookings")]);
      const bk: Record<string, number> = {}; (Array.isArray(bks.body) ? bks.body as Row[] : []).forEach((x) => { const id = s((x.bookable as Row)?.id); if (id && x.status !== "cancelled") bk[id] = (bk[id] || 0) + 1; });
      return (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === tmr && s(x.status).toLowerCase() !== "cancelled")
        .map((x) => ({ id: x.id, n: x.name, a: s(x.startTime).slice(0, 5), c: bk[s(x.id)] || 0 })).filter((x) => !/grading/i.test(s(x.n))).sort((p, q) => p.a < q.a ? -1 : p.a > q.a ? 1 : 0);
    }).catch(() => [] as Row[]);
    return list.length ? { s: sc, d: tmr, w: "Tomorrow", first: list.slice(0, 30), n: list.length } : null;
  }))).filter(Boolean);
  // Promotion sessions today and tomorrow, and offers that are running
  if ((pr as Row | null)?.ok) { const P = pr as Row, grp: Record<string, Row & { n: number }> = {};
    ([["today", P.day], ["tomorrow", P.tmr]] as [string, unknown][]).forEach(([z, d]) => ((P[z] as Row[]) || []).forEach((x) => { const gk = d + "|" + x.time + "|" + x.school + "|" + x.promo; grp[gk] = grp[gk] || { d, time: x.time, school: x.school, promo: x.promo, n: 0, t: x.t || 0 }; grp[gk].n++; }));
    Object.values(grp).forEach((g) => out.events.push({ k: "promos", t: s(g.promo || "Promotion") + " session", w: (g.d === today ? "Today" : "Tomorrow") + " · " + g.time + " · " + g.school + " · " + g.n + " booked", d: g.d + " " + (g.t ? hmOf(new Date(Number(g.t))) : "") }));
    ((P.promos as Row[]) || []).forEach((p) => { if (s(p.status) === "Live" && (!p.end || s(p.end) >= today)) out.events.push({ k: "promos", t: "Offer running: " + p.name, w: (p.start ? "Since " + nice(s(p.start)) : "") + (p.end ? " until " + nice(s(p.end)) : ""), d: "", end: p.end || "" }); }); }
  // Booked private lessons
  (((pv as Row | null)?.books as Row[]) || []).forEach((bk) => { const d = s(bk.date); if (s(bk.status) === "cancelled" || !d || d < today || d > until) return; const tm = s(bk.time || bk.start);
    out.events.push({ k: "privates", t: "Private lesson" + (bk.inst ? " with " + bk.inst : ""), w: nice(d) + (tm ? " · " + tm : "") + (bk.school ? " · " + bk.school : ""), d: d + " " + tm }); });
  // Christmas timetable and closed days
  const xd = (((xh as Row | null)?.days as Row[]) || []).map((x) => ({ y: ymdFromLabel(s(x.d), +today.slice(0, 4), now), c: !!x.closed, l: x.d })).filter((x) => x.y);
  if (xd.length) { if (xd[0].y >= today && xd[0].y <= until) out.events.push({ k: "xmas", t: "Christmas timetable starts", w: nice(xd[0].y) + " · runs to " + nice(xd[xd.length - 1].y), d: xd[0].y });
    const closed = xd.filter((x) => x.c && x.y >= today && x.y <= until); if (closed.length) out.events.push({ k: "xmas", t: "AMA closed", w: closed.map((x) => x.l).join(", "), d: closed[0].y }); }
  // NSW public holidays
  const hols = HOLS.filter((h) => h[0] >= today && h[0] <= until);
  if (hols.length) out.events.push({ k: "hol", t: "Public holiday" + (hols.length > 1 ? "s" : ""), w: hols.map((h) => nice(h[0]) + " " + h[1]).join(", "), d: hols[0][0] });
  out.events.sort((a, c) => s(a.d || "9").localeCompare(s(c.d || "9")));
  console.log("upcoming parts ms " + JSON.stringify(took));
  return out;
}
