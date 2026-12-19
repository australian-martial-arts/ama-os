// 18 Dec 2026 (Tate: "for the checkin screen make it so events can sign into there and there is a dashboard for people that are there"):
// holiday camp and Parents' Night Out check-in. Kids booked for today's camp day or PNO show up when they type their name on the
// check-in tablet (like a class); staff see who's here, who isn't yet, medical notes, parent contacts, and sign kids out to whoever
// picks them up, on the tablet (staff PIN) and in AMA OS. Bookings come from the hub's Camp bookings and PNO bookings tabs (read only);
// who came and went is kept in ama_os.event_attend. Nothing is texted or emailed to anyone.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { minsNow, type Row, s, ymdNow } from "./checkday.ts";

export const CAMP_SCHOOL = "Marrickville";
/* 19 Dec 2026 (Tate: "add settings to the page so we can edit this, like can sign into other things"): the event check-in rules, edited on
   AMA OS > Event check-in > Settings, kept in ama_os.settings 'evck_rules' (JSON). Anything not set uses these. */
export const EVR_DEF = { opensBefore: 90, closesAfter: 60, campStart: "09:00", campEnd: "15:00", pnoStart: "16:00", pnoEnd: "19:00",
  camp: true, pno: true, selfIn: true, alsoClasses: true, anySchool: false, needPickup: true, pickupCheck: true,
  // 19 Dec 2026: parents sign their child out on the tablet (name and signature), then the tablet shows a Google review QR code for that school
  selfOut: false, review: false, reviewMarrickville: "", reviewSydenham: "" };
export type EvRules = typeof EVR_DEF;
let RC: { at: number; r: EvRules } | null = null;
const hhmm = (v: unknown, d: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s(v)) ? s(v) : d;
const url = (v: unknown) => /^https:\/\/[^\s<>"']{4,400}$/.test(s(v).trim()) ? s(v).trim() : "";
const mins = (v: unknown, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(480, n)) : d; };
export function evClean(x: Record<string, unknown>): EvRules {
  const D = EVR_DEF, b = (k: keyof EvRules) => typeof x[k] === "boolean" ? x[k] as boolean : D[k] as boolean;
  return { opensBefore: mins(x.opensBefore, D.opensBefore), closesAfter: mins(x.closesAfter, D.closesAfter), campStart: hhmm(x.campStart, D.campStart), campEnd: hhmm(x.campEnd, D.campEnd),
    pnoStart: hhmm(x.pnoStart, D.pnoStart), pnoEnd: hhmm(x.pnoEnd, D.pnoEnd), camp: b("camp"), pno: b("pno"), selfIn: b("selfIn"), alsoClasses: b("alsoClasses"),
    anySchool: b("anySchool"), needPickup: b("needPickup"), pickupCheck: b("pickupCheck"), selfOut: b("selfOut"), review: b("review"),
    reviewMarrickville: url(x.reviewMarrickville), reviewSydenham: url(x.reviewSydenham) };
}
export async function evRules(fresh = false): Promise<EvRules> {
  if (!fresh && RC && Date.now() - RC.at < 60000) return RC.r;
  const v = s((await sql`select value from ama_os.settings where key = 'evck_rules'`.catch(() => []))[0]?.value);
  let x: Record<string, unknown> = {}; try { x = JSON.parse(v || "{}"); } catch { x = {}; }
  RC = { at: Date.now(), r: evClean(x) }; return RC.r;
}
export async function evRulesSet(x: Record<string, unknown>, by: string) {
  const r = evClean(x);
  await sql`insert into ama_os.settings (key, value, set_by) values ('evck_rules', ${JSON.stringify(r)}, ${by}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by`;
  RC = { at: Date.now(), r }; return { ok: true, rules: r };
}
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
  const out: Ev[] = [], RR = await evRules();
  if (!school || school === CAMP_SCHOOL) {
    const rows = await tab("Camp bookings", "Booking ID").catch((e) => { console.error("evck camp", String(e)); return [] as Row[]; });
    const people = (rows as Row[]).filter((r) => !GONE.test(s(r["Status"])) && s(r["Child"]) && s(r["Days"]).split(",").some((d) => d.trim().slice(0, 10) === ymd))
      .map((r) => ({ key: "cb:" + s(r["Booking ID"]), ev: "camp:" + ymd, name: s(r["Child"]).trim(), age: s(r["Age"]), parent: [s(r["Parent first"]), s(r["Parent last"])].filter(Boolean).join(" "),
        mobile: mob(r["Mobile"]), email: s(r["Email"]), pickup: clean(r["Pickup people"]), emergency: clean(r["Emergency contact"]), medical: clean(r["Medical"]), allergies: clean(r["Allergies"]),
        medication: clean(r["Medication"]), notes: clean(s(r["Notes"]).replace(/\[No marketing\]/gi, "")), paid: /paid/i.test(s(r["Status"])) && !/wait/i.test(s(r["Status"])) ? "Paid" : s(r["Status"]) || "",
        photoOk: s(r["Photo OK"]), booking: s(r["Booking ID"]) }));
    if (people.length) out.push({ key: "camp:" + ymd, kind: "camp", title: "Holiday camp", school: CAMP_SCHOOL, start: RR.campStart, end: RR.campEnd, people: people.sort((a, b) => a.name.localeCompare(b.name)) });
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
      out.push({ key: "pno:" + s(e["Id"]), kind: "pno", title: s(e["Title"]) || "Parents' Night Out", school: s(e["School"]), start: s(ed.start) || RR.pnoStart, end: s(ed.end) || RR.pnoEnd,
        people: people.sort((a, b) => a.name.localeCompare(b.name)) });
    }
  }
  return out;
}

/** The tablet's search: booked kids at this school today whose name matches every typed word. ids start with e_ so the tablet treats them like a class. */
export async function evSearch(school: string, q: string) {
  const words = nameKey(q).split(" ").filter(Boolean); if (!words.length) return [];
  const RR = await evRules(), evs = (await eventsToday(RR.anySchool ? "" : school)).filter((e) => RR[e.kind]), hits: { id: string; name: string; prog: string; promo: string; away: string }[] = [];
  for (const e of evs) for (const p of e.people) { const n = nameKey(p.name).split(" ");
    if (words.every((w) => n.some((x) => x.startsWith(w)))) hits.push({ id: "e_" + e.key + "|" + p.key, name: p.name, prog: e.title, promo: e.title, away: e.school !== school ? e.school : "" }); }
  return hits.slice(0, 6);
}
function split(id: string) { const x = id.replace(/^e_/, ""), i = x.indexOf("|"); return { ev: x.slice(0, i), person: x.slice(i + 1) }; }
async function find(school: string, id: string) { const k = split(id), RR = await evRules(), e = (await eventsToday(RR.anySchool ? "" : school)).find((x) => x.key === k.ev); return { e, p: e?.people.find((x) => x.key === k.person) }; }
const hm = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : 0; };

/** The tablet's "student" answer for an event booking: one "class" to check in to. */
export async function evStudent(school: string, id: string) {
  const { e, p } = await find(school, id); if (!e || !p) return null;
  const r = await sql`select in_at, out_at from ama_os.event_attend where ev_key = ${e.key} and person_key = ${p.key}`;
  const RR = await evRules(), now = minsNow(), opens = hm(e.start) - RR.opensBefore, closes = hm(e.end) + RR.closesAfter, inTime = now >= opens && now <= closes;
  const why = !RR[e.kind] ? "Sign-in for this is switched off. Please see a member of staff." : !RR.selfIn ? "Please see a member of staff to sign in." : !inTime ? (now < opens ? "Sign-in hasn't opened yet" : "Sign-in has closed") : "";
  const signed = !!r[0]?.in_at && !r[0]?.out_at;
  return { e, p, why, cls: { id: e.key, name: e.title, start: e.start, end: e.end, kind: "open", grading: false, open: !why, opens, closes, signed, out: signed && RR.selfOut, gone: !!r[0]?.out_at } };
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

/** A parent signs their child out on the tablet: who is collecting them, and a signature. With "check the name against the pick-up list"
 * on, someone not on the booking (the parent or a listed pick-up person) is sent to a staff member. Answers the school's review link. */
export async function evOutSelf(school: string, id: string, b: Row, device = "") {
  const RR = await evRules(); if (!RR.selfOut) return { ok: false, error: "Please see a member of staff to sign out." };
  const { e, p } = await find(school, id); if (!e || !p) return { ok: false, error: "We couldn't find the booking for today. Please see a member of staff." };
  const who = s(b.picked).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (who.length < 2) return { ok: false, error: "Type the name of the person picking up." };
  const sig = s(b.sig); if (!/^data:image\/png;base64,[A-Za-z0-9+/=]{200,}$/.test(sig) || sig.length > 300000) return { ok: false, error: "Please sign in the box." };
  if (RR.pickupCheck) { const ok = nameKey(p.parent + " " + p.pickup + " " + p.emergency).split(" "), w = nameKey(who).split(" ").filter((x) => x.length > 1);
    if (!w.some((x) => ok.includes(x))) return { ok: false, staff: true, error: "Your name isn't on " + p.name.split(" ")[0] + "'s pick-up list. Please see a member of staff." }; }
  const r = await sql`update ama_os.event_attend set out_at = now(), out_by = 'Parent on the tablet', picked_by = ${who}, out_sig = ${sig}, out_device = ${device}
    where ev_key = ${e.key} and person_key = ${p.key} and in_at is not null and out_at is null returning id`;
  if (!r.length) return { ok: false, error: p.name.split(" ")[0] + " isn't signed in. Please see a member of staff." };
  const review = RR.review ? s((RR as Record<string, unknown>)["review" + e.school]) : "";
  return { ok: true, name: p.name, title: e.title, school: e.school, review };
}

/** 19 Dec 2026 (Tate: "they can sign out on their phone"): the parent's own phone (site/event/out/, from the QR code at the door). They find
 * their child by the child's name and the mobile on the booking (nothing shows without both), then sign out as on the tablet. */
async function phoneFind(b: Row) {
  const RR = await evRules(); if (!RR.selfOut) return { err: "Signing out on your phone is switched off. Please see a member of staff." };
  const school = s(b.school), words = nameKey(b.child).split(" ").filter(Boolean), m = mob(b.mobile);
  if (!words.length || !/^04\d{8}$/.test(m)) return { err: "Type your child's name and your mobile." };
  const evs = (await eventsToday(RR.anySchool || s(b.ev) ? "" : school)).filter((e) => RR[e.kind] && (!s(b.ev) || e.key === s(b.ev)));
  if (s(b.ev) && !evs.length) return { err: "This sign-out code is for another day's event. Please see a member of staff." };
  for (const e of evs) for (const p of e.people) { const n = nameKey(p.name).split(" ");
    if (p.mobile === m && words.every((w) => n.some((x) => x.startsWith(w)))) return { id: "e_" + e.key + "|" + p.key, e, p, school: e.school }; }
  return { err: "We couldn't find a booking today with that name and mobile. Check them, or see a member of staff." };
}
export async function evPhone(act: string, b: Row) {
  const f = await phoneFind(b); if ("err" in f) return { ok: false, error: f.err };
  if (act === "evfind") { const r = await sql`select in_at, out_at from ama_os.event_attend where ev_key = ${f.e.key} and person_key = ${f.p.key}`;
    return { ok: true, name: f.p.name.split(" ")[0], title: f.e.title, here: !!r[0]?.in_at && !r[0]?.out_at, gone: !!r[0]?.out_at }; }
  return evOutSelf(f.school, f.id, b, "phone");
}

/** Staff: sign out to whoever collected them, undo a sign-in, or undo a sign-out. */
export async function evAct(op: string, b: Row, by: string) {
  const ev = s(b.ev), person = s(b.person);
  if (op === "out") {
    let who = s(b.picked).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 80);
    if (!who) { if ((await evRules()).needPickup) return { ok: false, error: "Who picked them up?" }; who = "Not recorded"; }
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
  return { ok: true, ymd: ymdNow(), rules: await evRules(), events: evs.map((e) => {
    const people = e.people.map((p) => { const a = by.get(e.key + "|" + p.key);
      return { ...p, state: !a ? "due" : a.out_at ? "gone" : "here", in: t(a?.in_at), inBy: s(a?.in_by), out: t(a?.out_at), outBy: s(a?.out_by), picked: s(a?.picked_by) }; });
    const n = (st: string) => people.filter((p) => p.state === st).length;
    return { key: e.key, kind: e.kind, title: e.title, school: e.school, start: e.start, end: e.end, booked: people.length, here: n("here"), gone: n("gone"), due: n("due"), people };
  }) };
}
