// 18 Dec 2026 (Tate: "for the checkin screen make it so events can sign into there and there is a dashboard for people that are there"):
// holiday camp and Parents' Night Out check-in. Kids booked for today's camp day or PNO show up when they type their name on the
// check-in tablet (like a class); staff see who's here, who isn't yet, medical notes, parent contacts, and sign kids out to whoever
// picks them up, on the tablet (staff PIN) and in AMA OS. Bookings come from the hub's Camp bookings and PNO bookings tabs (read only);
// who came and went is kept in ama_os.event_attend. Nothing is texted or emailed to anyone.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { minsNow, type Row, s, ymdNow } from "./checkday.ts";

export const CAMP_SCHOOL = "Marrickville";
const CAMP_HOURS = { start: "09:00", end: "15:00" };
const GONE = /test|remov|cancel|refund|declin|no.?show|void/i;
const nothing = (v: string) => !v || /^(none|no|nil|n\/?a|-|na|nothing|no allergies|none known|not applicable)\.?$/i.test(v.trim());
const clean = (v: unknown) => { const t = s(v).replace(/\s+/g, " ").trim(); return nothing(t) ? "" : t; };
const mob = (v: unknown) => { let d = s(v).replace(/\D/g, ""); if (/^61\d{9}$/.test(d)) d = "0" + d.slice(2); if (/^4\d{8}$/.test(d)) d = "0" + d; return d; };
const nameKey = (v: unknown) => s(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export type EvPerson = { key: string; ev: string; name: string; age: string; parent: string; mobile: string; email: string; pickup: string; emergency: string;
  medical: string; allergies: string; medication: string; notes: string; paid: string; photoOk: string; booking: string };
export type Ev = { key: string; kind: "camp" | "pno"; title: string; school: string; start: string; end: string; people: EvPerson[] };

/** Today's camp day and PNO events (at one school, or every school). */
export async function eventsToday(school = "", ymd = ymdNow()): Promise<Ev[]> {
  const out: Ev[] = [];
  if (!school || school === CAMP_SCHOOL) {
    const rows = await tab("Camp bookings", "Booking ID").catch((e) => { console.error("evck camp", String(e)); return [] as Row[]; });
    const people = (rows as Row[]).filter((r) => !GONE.test(s(r["Status"])) && s(r["Child"]) && s(r["Days"]).split(",").some((d) => d.trim().slice(0, 10) === ymd))
      .map((r) => ({ key: "cb:" + s(r["Booking ID"]), ev: "camp:" + ymd, name: s(r["Child"]).trim(), age: s(r["Age"]), parent: [s(r["Parent first"]), s(r["Parent last"])].filter(Boolean).join(" "),
        mobile: mob(r["Mobile"]), email: s(r["Email"]), pickup: clean(r["Pickup people"]), emergency: clean(r["Emergency contact"]), medical: clean(r["Medical"]), allergies: clean(r["Allergies"]),
        medication: clean(r["Medication"]), notes: clean(s(r["Notes"]).replace(/\[No marketing\]/gi, "")), paid: /paid/i.test(s(r["Status"])) && !/wait/i.test(s(r["Status"])) ? "Paid" : s(r["Status"]) || "",
        photoOk: s(r["Photo OK"]), booking: s(r["Booking ID"]) }));
    if (people.length) out.push({ key: "camp:" + ymd, kind: "camp", title: "Holiday camp", school: CAMP_SCHOOL, ...CAMP_HOURS, people: people.sort((a, b) => a.name.localeCompare(b.name)) });
  }
  const evs = (await tab("PNO events", "Id").catch(() => [] as Row[]) as Row[]).filter((e) => s(e["Date"]).slice(0, 10) === ymd && (!school || s(e["School"]) === school));
  if (evs.length) {
    const bk = await tab("PNO bookings", "Id").catch(() => [] as Row[]) as Row[];
    for (const e of evs) {
      let ed: Row = {}; try { ed = JSON.parse(s(e["Data"]) || "{}"); } catch { ed = {}; }
      const people = bk.filter((b) => s(b["Event id"]) === s(e["Id"]) && !GONE.test(s(b["Status"])) && s(b["Name"])).map((b) => {
        let d: Row = {}; try { d = JSON.parse(s(b["Data"]) || "{}"); } catch { d = {}; }
        return { key: "pn:" + s(b["Id"]), ev: "pno:" + s(e["Id"]), name: s(b["Name"]).trim(), age: s(d.age), parent: s(d.parent), mobile: mob(b["Mobile"]), email: s(d.email),
          pickup: clean(d.collectors), emergency: clean(d.emergency), medical: clean(d.medical), allergies: clean(d.allergies), medication: clean(d.medication), notes: clean(d.notes),
          paid: s(d.paid), photoOk: s(d.photos), booking: s(d.bookingId) || s(b["Id"]) };
      });
      out.push({ key: "pno:" + s(e["Id"]), kind: "pno", title: s(e["Title"]) || "Parents' Night Out", school: s(e["School"]), start: s(ed.start) || "16:00", end: s(ed.end) || "19:00",
        people: people.sort((a, b) => a.name.localeCompare(b.name)) });
    }
  }
  return out;
}

/** The tablet's search: booked kids at this school today whose name matches every typed word. ids start with e_ so the tablet treats them like a class. */
export async function evSearch(school: string, q: string) {
  const words = nameKey(q).split(" ").filter(Boolean); if (!words.length) return [];
  const evs = await eventsToday(school), hits: { id: string; name: string; prog: string; promo: string; away: string }[] = [];
  for (const e of evs) for (const p of e.people) { const n = nameKey(p.name).split(" ");
    if (words.every((w) => n.some((x) => x.startsWith(w)))) hits.push({ id: "e_" + e.key + "|" + p.key, name: p.name, prog: e.title, promo: e.title, away: "" }); }
  return hits.slice(0, 6);
}
function split(id: string) { const x = id.replace(/^e_/, ""), i = x.indexOf("|"); return { ev: x.slice(0, i), person: x.slice(i + 1) }; }
async function find(school: string, id: string) { const k = split(id), e = (await eventsToday(school)).find((x) => x.key === k.ev); return { e, p: e?.people.find((x) => x.key === k.person) }; }
const hm = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : 0; };

/** The tablet's "student" answer for an event booking: one "class" to check in to. */
export async function evStudent(school: string, id: string) {
  const { e, p } = await find(school, id); if (!e || !p) return null;
  const r = await sql`select in_at, out_at from ama_os.event_attend where ev_key = ${e.key} and person_key = ${p.key}`;
  const now = minsNow(), open = now >= hm(e.start) - 90 && now <= hm(e.end) + 60;
  return { e, p, cls: { id: e.key, name: e.title, start: e.start, end: e.end, kind: "open", grading: false, open, opens: hm(e.start) - 90, closes: hm(e.end) + 60, signed: !!r[0]?.in_at && !r[0]?.out_at } };
}

/** Sign a booked child in (tablet tap, or staff). Signing in again after being signed out starts a new visit. */
export async function evIn(school: string, id: string, by: string, device = "") {
  const { e, p } = await find(school, id); if (!e || !p) return { ok: false, error: "We couldn't find the booking for today. Please see a member of staff." };
  const r = await sql`insert into ama_os.event_attend (ymd, school, ev_key, ev_title, person_key, name, in_at, in_by, in_device)
    values (${ymdNow()}, ${e.school}, ${e.key}, ${e.title}, ${p.key}, ${p.name}, now(), ${by}, ${device})
    on conflict (ev_key, person_key) do update set in_at = case when ama_os.event_attend.in_at is null or ama_os.event_attend.out_at is not null then now() else ama_os.event_attend.in_at end,
      in_by = case when ama_os.event_attend.in_at is null or ama_os.event_attend.out_at is not null then excluded.in_by else ama_os.event_attend.in_by end,
      out_at = null, out_by = null, picked_by = null, in_device = excluded.in_device
    returning id, (xmax = 0) as fresh`;
  return { ok: true, id: Number(r[0].id), name: p.name, title: e.title };
}

/** Staff: sign out to whoever collected them, undo a sign-in, or undo a sign-out. */
export async function evAct(op: string, b: Row, by: string) {
  const ev = s(b.ev), person = s(b.person);
  if (op === "out") {
    const who = s(b.picked).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 80); if (!who) return { ok: false, error: "Who picked them up?" };
    const r = await sql`update ama_os.event_attend set out_at = now(), out_by = ${by}, picked_by = ${who} where ev_key = ${ev} and person_key = ${person} and in_at is not null and out_at is null returning id`;
    return r.length ? { ok: true } : { ok: false, error: "They aren't signed in." };
  }
  if (op === "unout") { await sql`update ama_os.event_attend set out_at = null, out_by = null, picked_by = null where ev_key = ${ev} and person_key = ${person}`; return { ok: true }; }
  if (op === "unin") { await sql`delete from ama_os.event_attend where ev_key = ${ev} and person_key = ${person} and out_at is null`; return { ok: true }; }
  return { ok: false, error: "Unknown action" };
}

/** The dashboard: each event today with everyone booked, here, gone home or not here yet. */
export async function evDash(school = "") {
  const evs = await eventsToday(school), keys = evs.map((e) => e.key);
  const att = keys.length ? await sql`select ev_key, person_key, in_at, in_by, out_at, out_by, picked_by from ama_os.event_attend where ev_key = any(${keys})` : [];
  const by = new Map(att.map((a) => [s(a.ev_key) + "|" + s(a.person_key), a]));
  const t = (v: unknown) => v ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(v as string)).replace(/\s/g, "").toLowerCase() : "";
  return { ok: true, ymd: ymdNow(), events: evs.map((e) => {
    const people = e.people.map((p) => { const a = by.get(e.key + "|" + p.key);
      return { ...p, state: !a ? "due" : a.out_at ? "gone" : "here", in: t(a?.in_at), inBy: s(a?.in_by), out: t(a?.out_at), outBy: s(a?.out_by), picked: s(a?.picked_by) }; });
    const n = (st: string) => people.filter((p) => p.state === st).length;
    return { key: e.key, kind: e.kind, title: e.title, school: e.school, start: e.start, end: e.end, booked: people.length, here: n("here"), gone: n("gone"), due: n("due"), people };
  }) };
}
