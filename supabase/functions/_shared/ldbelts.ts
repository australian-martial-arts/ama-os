// 22 Dec 2026 (Tate): Little Dragons belts and stripes. Every Little Dragons class a child attends is one stripe (a double class is two).
// Each belt needs a set number of classes (the Little Dragon Belt Achievement Timeline): White 8, Yellow 12, Orange 14, Green 16, Blue 18,
// Purple 20, Brown 22, Red 24, Red & Black 26, then the Little Dragon Master Belt. A child who has the count shows as Ready on the double class
// app, and staff with "Promote and correct Little Dragons belts" promote them there; stripes then start again from 0. Staff can also correct a
// belt or a stripe count. Everyone started at White with 0 stripes on 22 Dec 2026 (Tate). Attendance comes from EFC (checked in or marked
// attended in a Little Dragons class), read every 10 minutes for today and once each night for the last 3 days. Nothing is texted or emailed.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";
import { members, type Row, s, TZ, ymdNow } from "./checkday.ts";

export const LADDER = [
  { name: "White", need: 8, col: "#ffffff" }, { name: "Yellow", need: 12, col: "#f6d32d" }, { name: "Orange", need: 14, col: "#f5891f" },
  { name: "Green", need: 16, col: "#2e9b46" }, { name: "Blue", need: 18, col: "#2a6fd6" }, { name: "Purple", need: 20, col: "#7d3cc8" },
  { name: "Brown", need: 22, col: "#8a5a2b" }, { name: "Red", need: 24, col: "#d62828" }, { name: "Red & Black", need: 26, col: "#d62828" },
  { name: "Little Dragon Master Belt", need: 0, col: "#c9a227" },
];
export const isLd = (n: unknown) => /little dragons?/i.test(s(n)) && !/grading/i.test(s(n));
const BOSS = ["mark", "tate"];

async function cfg(): Promise<{ start: string; all: boolean }> {
  const v = JSON.parse(s((await sql`select value from ama_os.settings where key = 'ld_belts'`)[0]?.value) || "{}");
  return { start: /^\d{4}-\d{2}-\d{2}$/.test(s(v.start)) ? s(v.start) : "2026-12-22", all: v.all === true };
}
/** Mark and Tate first (Mark's rule for new screens staff see); everyone once ld_belts.all is on. */
export async function ldBeltsOpen(name: string) { return (await cfg()).all || BOSS.includes(s(name).split(" ")[0].toLowerCase()); }

const sydAt = (ymd: string, hhmm: string) => { // a Sydney date and time as a timestamp
  const guess = new Date(ymd + "T" + (hhmm || "00:00") + ":00Z"), off = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, timeZoneName: "longOffset" }).formatToParts(guess).find((x) => x.type === "timeZoneName")?.value ?? "GMT+11:00";
  return new Date(ymd + "T" + (hhmm || "00:00") + ":00" + (off.replace("GMT", "") || "+11:00")).toISOString();
};
const ymdShift = (ymd: string, d: number) => { const t = new Date(ymd + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };

/** Little Dragons classes on one day at one school, and who attended each (from EFC). */
async function ldDay(school: string, ymd: string) {
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const ses = await efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd);
  const cls = (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === ymd && isLd(x.name))
    .map((x) => ({ id: s(x.id), name: s(x.name), start: s(x.startTime).slice(0, 5) }));
  if (!cls.length) return { cls, here: [] as { sid: string; mid: string }[] };
  const bk = await efcGet(school, L + "/calendar/sessions/" + ymd + "/bookings"), ids = new Set(cls.map((c) => c.id)), here: { sid: string; mid: string }[] = [];
  for (const x of (Array.isArray(bk.body) ? bk.body as Row[] : [])) {
    if (x.status === "cancelled") continue; const sid = s((x.bookable as Row)?.id), mid = s((x.member as Row)?.id);
    if (sid && mid && ids.has(sid) && (x.attended || (x.checkIn as Row)?.status === "present")) here.push({ sid, mid });
  }
  return { cls, here };
}

/** Every 10 minutes (today) and at night (the last 3 days): record each Little Dragons class a child attended, once. */
export async function ldBeltTick(nightly = false) {
  const c = await cfg(), today = ymdNow(), days = (nightly ? [0, 1, 2, 3] : [0]).map((d) => ymdShift(today, -d)).filter((d) => d >= c.start);
  const byId = new Map((await members()).map((m) => [s(m["Member ID"]), m]));
  const out: Row[] = [];
  for (const ymd of days) for (const school of SCHOOLS) {
    let day; try { day = await ldDay(school, ymd); } catch (e) { out.push({ school, ymd, error: String(e).slice(0, 120) }); continue; }
    let n = 0;
    for (const h of day.here) {
      const cl = day.cls.find((x) => x.id === h.sid)!, m = byId.get(h.mid);
      const r = await sql`insert into ama_os.ld_classes (member_id, session_id, ymd, school, class_name, class_at)
        values (${h.mid}, ${h.sid}, ${ymd}::date, ${school}, ${cl.name}, ${sydAt(ymd, cl.start)}) on conflict do nothing returning member_id`;
      n += r.length;
      await sql`insert into ama_os.ld_belts (member_id, name, school, since) values (${h.mid}, ${s(m?.["Student"])}, ${s(m?.school) || school}, ${sydAt(c.start, "00:00")})
        on conflict (member_id) do update set name = case when excluded.name <> '' then excluded.name else ld_belts.name end`;
    }
    if (day.cls.length) out.push({ school, ymd, classes: day.cls.length, attended: day.here.length, newStripes: n });
  }
  return { ok: true, nightly, out };
}

type Kid = { id: string; name: string; school: string; belt: number; beltName: string; col: string; next: string; stripes: number; need: number; ready: boolean; since: string };
/** Belt and stripes for these children (a child with no record yet is White with 0). */
export async function ldKids(ids: string[], names: Map<string, string> = new Map()): Promise<Kid[]> {
  if (!ids.length) return [];
  const c = await cfg();
  const rows = await sql`select b.member_id, b.name, b.school, b.belt, b.since, b.adj,
      (select count(*) from ama_os.ld_classes k where k.member_id = b.member_id and k.class_at > b.since)::int as n
    from ama_os.ld_belts b where b.member_id = any(${ids})`;
  const R = new Map(rows.map((r) => [s(r.member_id), r]));
  return ids.map((id) => {
    const r = R.get(id), belt = Math.max(0, Math.min(LADDER.length - 1, Number(r?.belt ?? 0))), L = LADDER[belt];
    const stripes = Math.max(0, Number(r?.n ?? 0) + Number(r?.adj ?? 0));
    return { id, name: s(r?.name) || names.get(id) || "", school: s(r?.school), belt, beltName: L.name, col: L.col, next: LADDER[belt + 1]?.name ?? "",
      stripes, need: L.need, ready: L.need > 0 && stripes >= L.need, since: r ? new Date(r.since as string).toISOString() : sydAt(c.start, "00:00") };
  });
}

/** The belts view on the double class app: today's Little Dragons children at a school (booked or here), or a name search across all schools. */
export async function ldBeltsView(school: string, booked: Record<string, Record<string, boolean>>, classes: Row[], q: string) {
  const all = await members(), name = new Map(all.map((m) => [s(m["Member ID"]), s(m["Student"])]));
  if (q.trim().length >= 2) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = all.filter((m) => { const n = s(m["Student"]).toLowerCase().split(/\s+/); return words.every((w) => n.some((x) => x.startsWith(w))); })
      .filter((m) => /little dragon/i.test(s(m["Groups"])) || Number(m["Age"]) < 7).slice(0, 20);
    const kids = await ldKids(hit.map((m) => s(m["Member ID"])), name);
    return { ok: true, search: kids.map((k) => ({ ...k, school: k.school || s(hit.find((m) => s(m["Member ID"]) === k.id)?.school) })) };
  }
  const ld = classes.filter((c) => isLd(c.name)), out = [];
  for (const c of ld) {
    const bk = booked[s(c.id)] ?? {}, ids = Object.keys(bk);
    const kids = (await ldKids(ids, name)).map((k) => ({ ...k, here: !!bk[k.id] })).sort((a, b) => Number(b.ready) - Number(a.ready) || a.name.localeCompare(b.name));
    out.push({ id: s(c.id), name: s(c.name), start: s(c.start), end: s(c.end), kids });
  }
  const ready = (await sql`select count(*)::int as n from ama_os.ld_belts b where b.belt < ${LADDER.length - 1} and b.school = ${school}
    and (select count(*) from ama_os.ld_classes k where k.member_id = b.member_id and k.class_at > b.since) + b.adj >= (${LADDER.map((l) => l.need)}::int[])[b.belt + 1]`)[0]?.n ?? 0;
  return { ok: true, classes: out, ladder: LADDER, readyAtSchool: ready };
}

/** Promote, set a belt, or set the stripe count. Logged; nothing is sent to the family. */
export async function ldBeltSet(by: string, b: Row) {
  const id = s(b.member); if (!id) return { ok: false, error: "Which child?" };
  const name = s((await members()).find((m) => s(m["Member ID"]) === id)?.["Student"]);
  const [k] = await ldKids([id], new Map([[id, name]]));
  await sql`insert into ama_os.ld_belts (member_id, name, school, since) values (${id}, ${k.name || name}, ${s(b.school)}, ${k.since}) on conflict (member_id) do nothing`;
  const counted = k.stripes - Number((await sql`select adj from ama_os.ld_belts where member_id = ${id}`)[0]?.adj ?? 0);
  let belt = k.belt, stripes = k.stripes, action = "";
  if (b.op === "promote") {
    if (k.belt >= LADDER.length - 1) return { ok: false, error: k.name.split(" ")[0] + " already has the Master Belt." };
    belt = k.belt + 1; stripes = 0; action = "promoted";
    await sql`update ama_os.ld_belts set belt = ${belt}, since = now(), adj = 0, updated_at = now(), updated_by = ${by} where member_id = ${id}`;
  } else if (b.op === "set") {
    const nb = Number(b.belt), ns = Number(b.stripes);
    if (!Number.isInteger(nb) || nb < 0 || nb >= LADDER.length) return { ok: false, error: "Pick a belt." };
    if (!Number.isInteger(ns) || ns < 0 || ns > 60) return { ok: false, error: "Stripes must be a number from 0 to 60." };
    if (nb !== k.belt) { // a different belt: its stripes count from now, plus the number given
      await sql`update ama_os.ld_belts set belt = ${nb}, since = now(), adj = ${ns}, updated_at = now(), updated_by = ${by} where member_id = ${id}`;
    } else await sql`update ama_os.ld_belts set adj = ${ns - counted}, updated_at = now(), updated_by = ${by} where member_id = ${id}`;
    belt = nb; stripes = ns; action = "corrected";
  } else return { ok: false, error: "What should change?" };
  await sql`insert into ama_os.ld_belt_log (member_id, name, by_name, action, from_belt, to_belt, from_stripes, to_stripes)
    values (${id}, ${k.name || name}, ${by}, ${action}, ${k.belt}, ${belt}, ${k.stripes}, ${stripes})`;
  const [now] = await ldKids([id], new Map([[id, name]]));
  return { ok: true, kid: now, msg: action === "promoted" ? (k.name || name).split(" ")[0] + " is now " + LADDER[belt].name + "." : "Saved." };
}

/** The last changes for one child (who promoted or corrected, and when). */
export async function ldBeltLog(id: string) {
  const r = await sql`select at, by_name, action, from_belt, to_belt, from_stripes, to_stripes from ama_os.ld_belt_log where member_id = ${id} order by at desc limit 10`;
  return { ok: true, log: r.map((x) => ({ at: x.at, by: s(x.by_name), action: s(x.action), from: LADDER[Number(x.from_belt)]?.name, to: LADDER[Number(x.to_belt)]?.name, fs: Number(x.from_stripes), ts: Number(x.to_stripes) })) };
}

/** The family card (22 Dec 2026, Tate: "shouldn't it be showing on the family screen"): the Little Dragons in a family, found by the parent's
 *  mobile in EFC, with belt and stripes. Children with a belt record, in a Little Dragons group, or under 7. */
export async function ldFamily(key: string, mobile: string) {
  const m9s = new Set((key + " " + mobile).match(/\d{9,}/g)?.map((x) => x.slice(-9)) ?? []); if (!m9s.size) return { ok: true, kids: [] };
  const all = (await members()).filter((m) => m9s.has(s(m["Mobile"]).replace(/\D/g, "").slice(-9)));
  const ids = [...new Set(all.map((m) => s(m["Member ID"])).filter(Boolean))];
  const have = new Set((await sql`select member_id from ama_os.ld_belts where member_id = any(${ids})`).map((r) => s(r.member_id)));
  const ld = all.filter((m) => have.has(s(m["Member ID"])) || /little dragon/i.test(s(m["Groups"])) || (Number(m["Age"]) > 0 && Number(m["Age"]) < 7));
  const kids = await ldKids([...new Set(ld.map((m) => s(m["Member ID"])))], new Map(ld.map((m) => [s(m["Member ID"]), s(m["Student"])])));
  return { ok: true, kids: kids.map((k) => ({ ...k, name: k.name || s(ld.find((m) => s(m["Member ID"]) === k.id)?.["Student"]) })) };
}
