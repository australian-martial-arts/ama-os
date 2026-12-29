// 18 Dec 2026 (Tate: "for the checkin screen make it so events can sign into there and there is a dashboard for people that are there"):
// holiday camp and Parents' Night Out check-in. Kids booked for today's camp day or PNO show up when they type their name on the
// check-in tablet (like a class); staff see who's here, who isn't yet, medical notes, parent contacts, and sign kids out to whoever
// picks them up, on the tablet (staff PIN) and in AMA OS. Bookings come from the hub's Camp bookings and PNO bookings tabs (read only);
// who came and went is kept in ama_os.event_attend. Nothing is texted or emailed to anyone.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts"; // PNO tabs (camp uses campRows below)
import { minsNow, type Row, s, ymdNow } from "./checkday.ts";

export const CAMP_SCHOOL = "Marrickville";
/* 19 Dec 2026 (Tate: "add settings to the page so we can edit this, like can sign into other things"): the event check-in rules, edited on
   AMA OS > Event check-in > Settings, kept in ama_os.settings 'evck_rules' (JSON). Anything not set uses these. */
export const EVR_DEF = { opensBefore: 90, closesAfter: 60, campStart: "09:00", campEnd: "15:00", pnoStart: "16:00", pnoEnd: "19:00",
  camp: true, pno: true, selfIn: true, alsoClasses: true, anySchool: false, needPickup: true, pickupCheck: true,
  // 19 Dec 2026: parents sign their child out on the tablet (name and signature), then the tablet shows a Google review QR code for that school
  selfOut: false, review: false, reviewMarrickville: "", reviewSydenham: "",
  // 21 Dec 2026 (Tate: "make it so we can hide everyone else like their normal classes"): while an event's sign-in is open at a school,
  // that school's tablet only finds the kids booked in it (members, promo kids and their classes don't show)
  onlyEvent: false,
  // 21 Dec 2026 (Tate): after a camp child signs in on the tablet, ask "Staying for classes after camp?"
  askStay: true,
  // 21 Dec 2026 (Tate: "if they have [left a review] then do like same screen, but like refer a friend"): off until Mark OKs the wording
  refer: false };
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
    reviewMarrickville: url(x.reviewMarrickville), reviewSydenham: url(x.reviewSydenham), onlyEvent: b("onlyEvent"), askStay: b("askStay"), refer: b("refer") };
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
  medical: string; allergies: string; medication: string; notes: string; paid: string; photoOk: string; booking: string;
  parentFirst?: string; parentLast?: string; member?: string; door?: boolean; total?: string; days?: string[] };

/* 21 Dec 2026 (Tate: "make it easy for Hakan to add someone, mark them as paid or add any details"): the camp bookings as the hub has them,
   with AMA OS's changes still waiting in the outbox already applied (a child added at the door shows at once, before the hub copies it).
   Rows the hub has are changed by sheet row ('_row') when a booking has more than one child, so a sibling's details stay their own. */
const CAMP_TAB = "Camp bookings";
const stampless = (v: unknown) => v && typeof v === "object" ? s((v as Row).$date ?? (v as Row).$day) : v;
async function campRows(): Promise<(Row & { _row: number })[]> {
  { const C = await import("./camp.ts"); if (await C.campOn()) return await C.nativeRows(); } // 22 Dec 2026: once AMA OS runs the camp (camp_native on), its own table
  const [rows, pend] = await Promise.all([sql`select key, data from ama_os.mirror where source = ${CAMP_TAB}`,
    sql`select record_id, key_col, fields, op from ama_os.hub_outbox where tab = ${CAMP_TAB} and done_at is null order by id`]);
  const out: (Row & { _row: number })[] = rows.map((r) => ({ ...(r.data as Row), _row: Number(String(r.key).replace(/^r/, "")) || 0 })).sort((a, b) => a._row - b._row);
  for (const p of pend) { const f = Object.fromEntries(Object.entries((p.fields ?? {}) as Row).map(([k, v]) => [k, stampless(v)]));
    if (p.op === "add") { out.push({ ...f, "Booking ID": s(p.record_id), _row: 0 }); continue; }
    const r = s(p.key_col) === "_row" ? out.find((x) => x._row === Number(p.record_id)) : out.find((x) => s(x["Booking ID"]) === s(p.record_id)); if (!r) continue;
    if (p.op === "append") { for (const [k, v] of Object.entries(f)) r[k] = s(r[k]) + s(v); } else if (p.op !== "delete") Object.assign(r, f); }
  return out;
}
/** Each child's own key: the first child on a booking is "cb:<id>", a brother or sister on the same booking "cb:<id>~2", "~3". */
function campKeys(rows: Row[]) { const n = new Map<string, number>(), k = new Map<Row, string>();
  for (const r of rows) { const id = s(r["Booking ID"]), i = (n.get(id) ?? 0) + 1; n.set(id, i); k.set(r, "cb:" + id + (i > 1 ? "~" + i : "")); }
  return k; }
export type Ev = { key: string; kind: "camp" | "pno"; title: string; school: string; start: string; end: string; people: EvPerson[] };

/** Today's camp day and PNO events (at one school, or every school). */
export async function eventsToday(school = "", ymd = ymdNow()): Promise<Ev[]> {
  const out: Ev[] = [], RR = await evRules();
  if (!school || school === CAMP_SCHOOL) {
    const rows = await campRows().catch((e) => { console.error("evck camp", String(e)); return [] as Row[]; }), keys = campKeys(rows);
    const people = (rows as Row[]).filter((r) => !GONE.test(s(r["Status"])) && s(r["Child"]) && s(r["Days"]).split(",").some((d) => d.trim().slice(0, 10) === ymd))
      .map((r) => ({ key: keys.get(r) ?? "cb:" + s(r["Booking ID"]), ev: "camp:" + ymd, name: s(r["Child"]).trim(), age: s(r["Age"]), parent: [s(r["Parent first"]), s(r["Parent last"])].filter(Boolean).join(" "),
        mobile: mob(r["Mobile"]), email: s(r["Email"]), pickup: clean(r["Pickup people"]), emergency: clean(r["Emergency contact"]), medical: clean(r["Medical"]), allergies: clean(r["Allergies"]),
        medication: clean(r["Medication"]), notes: clean(s(r["Notes"]).replace(/\[No marketing\]/gi, "")), paid: /^paid/i.test(s(r["Status"]).trim()) ? "Paid" : s(r["Status"]) || "",
        photoOk: s(r["Photo OK"]), booking: s(r["Booking ID"]), parentFirst: s(r["Parent first"]).trim(), parentLast: s(r["Parent last"]).trim(), member: s(r["Member"]),
        door: /door|tablet/i.test(s(r["Source"])), total: s(r["Total"]), days: s(r["Days"]).split(",").map((d) => d.trim().slice(0, 10)).filter(Boolean) }));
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
  const late = evs.some((e) => campInClosed(e.kind, minsNow()));
  const here = late ? new Set((await sql`select ev_key || '|' || person_key k from ama_os.event_attend where ymd = ${ymdNow()} and in_at is not null and out_at is null`).map((r) => s(r.k))) : new Set<string>();
  for (const e of evs) for (const p of e.people) { if (campInClosed(e.kind, minsNow()) && !here.has(e.key + "|" + p.key)) continue; const n = nameKey(p.name).split(" ");
    if (words.every((w) => n.some((x) => x.startsWith(w)))) hits.push({ id: "e_" + e.key + "|" + p.key, name: p.name, prog: e.title, promo: e.title, away: e.school !== school ? e.school : "" }); }
  return hits.slice(0, 6);
}
function split(id: string) { const x = id.replace(/^e_/, ""), i = x.indexOf("|"); return { ev: x.slice(0, i), person: x.slice(i + 1) }; }
async function find(school: string, id: string) { const k = split(id), RR = await evRules(), e = (await eventsToday(RR.anySchool ? "" : school)).find((x) => x.key === k.ev); return { e, p: e?.people.find((x) => x.key === k.person) }; }
// 29 Dec 2026 (Tate): camp sign-in on the tablet closes at 12 pm. A child already signed in can still sign out; pick-up runs as before.
const CAMP_IN_UNTIL = 12 * 60;
const campInClosed = (kind: string, now: number) => kind === "camp" && now >= CAMP_IN_UNTIL;
const hm = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? +m[1] * 60 + +m[2] : 0; };

/** The tablet's "student" answer for an event booking: one "class" to check in to. */
export async function evStudent(school: string, id: string) {
  const { e, p } = await find(school, id); if (!e || !p) return null;
  const r = await sql`select in_at, out_at from ama_os.event_attend where ev_key = ${e.key} and person_key = ${p.key}`;
  const RR = await evRules(), now = minsNow(), opens = hm(e.start) - RR.opensBefore, closes = hm(e.end) + RR.closesAfter, inTime = now >= opens && now <= closes;
  let why = !RR[e.kind] ? "Sign-in for this is switched off. Please see a member of staff." : !RR.selfIn ? "Please see a member of staff to sign in." : !inTime ? (now < opens ? "Sign-in hasn't opened yet" : "Sign-in has closed") : "";
  const signed = !!r[0]?.in_at && !r[0]?.out_at;
  if (!why && !signed && campInClosed(e.kind, now)) why = "Camp sign-in has closed. Please see a member of staff.";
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
  const RR = await evRules(), unpaidCamp = e.kind === "camp" && !/^paid$/i.test(p.paid);
  return { ok: true, id: Number(r[0].id), name: p.name, title: e.title, askStay: e.kind === "camp" && RR.askStay,
    // 21 Dec 2026 (Tate): not paid yet: the tablet asks who is picking up and the best number too (the number on the booking only shows masked)
    details: unpaidCamp ? { pickup: p.pickup, mobileMask: mask(p.mobile) } : null };
}
export const mask = (m: string) => /^04\d{8}$/.test(m) ? m.slice(0, 2) + "\u2022\u2022 \u2022\u2022\u2022 " + m.slice(7) : "";

/* 21 Dec 2026 (Tate: "what happens if you can't link a person to a booking for camp ... make it so it shows to everyone and people who haven't
   paid it asks for details as well like who is picking up, best contact number, and for members it's pre-filled. And if they staying for
   classes"): while camp sign-in is open at the camp's school, every member who signs in on the tablet gets a Holiday camp option, and the
   tablet has "Here for camp? Can't find your name". Either way the family gives who is picking up, the best number and whether they stay
   for classes; the child is added to today's camp as not paid and signed in, and staff see them on Event check-in to take payment. */
/* 21 Dec 2026 (Tate: "for unbooked people, did you want to book another day?"): the camp days after today that still have places, the
   same days as the hub's camp (CAMP.first to CAMP.last, weekdays, minus CAMP.closed; 50 a day), for the tablet to offer. */
const CAMP_CFG = { first: "2026-12-21", last: "2027-01-27", cap: 50, day: 80, fivePlus: 70, closed: ["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-31", "2027-01-01", "2027-01-26"] };
export async function campDaysAhead(rows?: Row[]) {
  const today = ymdNow(), list = rows ?? await campRows(), n = new Map<string, number>();
  for (const r of list) { if (GONE.test(s(r["Status"])) || !s(r["Child"])) continue; for (const d of s(r["Days"]).split(",")) { const k = d.trim().slice(0, 10); n.set(k, (n.get(k) ?? 0) + 1); } }
  const out: { date: string; label: string; left: number }[] = [];
  for (let d = new Date(CAMP_CFG.first + "T12:00:00Z"); d.toISOString().slice(0, 10) <= CAMP_CFG.last; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10), wd = d.getUTCDay(); if (k <= today || wd === 0 || wd === 6 || CAMP_CFG.closed.includes(k)) continue;
    const left = CAMP_CFG.cap - (n.get(k) ?? 0); if (left <= 0) continue;
    out.push({ date: k, label: new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(d), left });
  }
  return out.slice(0, 12);
}
export async function campOpen(school: string) {
  const RR = await evRules(); if (!RR.camp || (!RR.anySchool && school !== CAMP_SCHOOL)) return { open: false, only: false, camp: null as Ev | null };
  const camp = (await eventsToday(CAMP_SCHOOL)).find((e) => e.kind === "camp") ?? null, now = minsNow();
  const open = !!camp && now >= hm(camp.start) - RR.opensBefore && now <= hm(camp.end) + RR.closesAfter && !campInClosed("camp", now);
  return { open, only: open && RR.onlyEvent, camp };
}
export async function evJoin(school: string, b: Row, device: string, member: Row | null) {
  const c = await campOpen(school); if (!c.open || !c.camp) return { ok: false, error: "Camp sign-in isn't open right now. Please see a member of staff." };
  const n = await sql`select count(*)::int as n from ama_os.event_attend where ymd = ${ymdNow()} and in_device = ${device} and in_by = 'Check-in tablet (camp at the door)'`;
  if (n[0].n >= 40) return { ok: false, error: "Please see a member of staff." };
  const child = member ? s(member["Student"]).trim() : txt(b.child, 80), pickup = txt(b.pickup, 200), mobile = b.useSaved && member ? mob(member["Mobile"]) : mob(b.mobile);
  if (child.length < 2) return { ok: false, error: "Type the child's name." };
  if (pickup.length < 2) return { ok: false, error: "Type who is picking up today." };
  if (!/^04\d{8}$/.test(mobile)) return { ok: false, error: "Type the best mobile number, like 0412 345 678." };
  if (typeof b.stay !== "boolean") return { ok: false, error: "Are they staying for classes after camp? Tap Yes or No." };
  const booked = c.camp.people.find((p) => nameKey(p.name) === nameKey(child));
  if (booked) { const id = "e_" + c.camp.key + "|" + booked.key, r = await evIn(school, id, "Check-in tablet", device); if (!r.ok) return r;
    await evStay(school, id, b.stay as boolean); return { ok: true, name: booked.name, booked: true, paid: /^paid$/i.test(booked.paid) }; }
  const open = new Set((await campDaysAhead()).map((d) => d.date)), more = (Array.isArray(b.more) ? b.more : []).map(s).filter((d) => open.has(d));
  const parent = member ? s(member["Parent"]).trim() : txt(b.parent, 80), sp = parent.split(" ");
  const r = await evManage("add", { Child: child, Age: member ? s(member["Age"]) : txt(b.age, 3), "Parent first": sp[0] || "Parent", "Parent last": sp.slice(1).join(" "), Mobile: mobile,
    Email: member ? s(member["Email"]) : "", "Pickup people": pickup, Member: member ? "Yes" : "Not sure", tablet: true, signIn: true, stay: b.stay, device, again: true, total: 80, more }, "Check-in tablet (camp at the door)");
  return r.ok ? { ok: true, name: child, booked: false, paid: false, days: (r as { days?: number }).days ?? 1, total: (r as { total?: number }).total ?? 80 } : r;
}
/** A booked child who hasn't paid: who is picking up, a new best number (blank keeps the one on the booking), staying for classes. */
export async function evDetails(school: string, id: string, b: Row) {
  const { e, p } = await find(school, id); if (!e || !p) return { ok: false, error: "We couldn't find the booking for today. Please see a member of staff." };
  const pickup = txt(b.pickup, 200), m = mob(b.mobile), set: Row = {};
  if (pickup.length < 2) return { ok: false, error: "Type who is picking up today." };
  if (s(b.mobile) && !/^04\d{8}$/.test(m)) return { ok: false, error: "Type the best mobile number, like 0412 345 678." };
  if (pickup !== p.pickup) set["Pickup people"] = pickup; if (s(b.mobile) && m !== p.mobile) set.Mobile = m;
  if (Object.keys(set).length) { const r = await evManage("edit", { person: p.key, set }, "Check-in tablet"); if (!r.ok) return r; }
  if (typeof b.stay === "boolean") await evStay(school, id, b.stay);
  return { ok: true };
}

/** 21 Dec 2026: the camp child's answer to "Staying for classes after camp?" (tablet), or staff changing it. */
export async function evStay(school: string, id: string, stay: boolean | null) {
  const { e, p } = await find(school, id); if (!e || !p) return { ok: false, error: "We couldn't find the booking for today. Please see a member of staff." };
  const r = await sql`update ama_os.event_attend set stay = ${stay}, stay_at = now() where ev_key = ${e.key} and person_key = ${p.key} returning id`;
  return r.length ? { ok: true } : { ok: false, error: "Sign in first." };
}

/** A parent signs their child out on the tablet: who is collecting them, and a signature. With "check the name against the pick-up list"
 * on, someone not on the booking (the parent or a listed pick-up person) is sent to a staff member. Answers the school's review link. */
/** 21 Dec 2026: the "Refer a friend" card after sign-out, for families who have already reviewed AMA (wording for Mark's OK). */
export const REFER_LINK = "https://train.australianmartialarts.com.au/book";
export const REFER_TEXT = "I thought your kids might like Australian Martial Arts. You can book a trial class here: " + REFER_LINK;
export async function evOutSelf(school: string, id: string, b: Row, device = "") {
  const RR = await evRules(); if (!RR.selfOut) return { ok: false, error: "Please see a member of staff to sign out." };
  const { e, p } = await find(school, id); if (!e || !p) return { ok: false, error: "We couldn't find the booking for today. Please see a member of staff." };
  const who = s(b.picked).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (who.length < 2) return { ok: false, error: "Type the name of the person picking up." };
  // 21 Dec 2026 (Tate: "I don't want signature for sign out for camp"): holiday camp signs out with the name only; Parents' Night Out still signs
  const sigNeed = e.kind !== "camp", sig = sigNeed ? s(b.sig) : ""; if (sigNeed && (!/^data:image\/png;base64,[A-Za-z0-9+/=]{200,}$/.test(sig) || sig.length > 300000)) return { ok: false, error: "Please sign in the box." };
  if (RR.pickupCheck) { const ok = nameKey(p.parent + " " + p.pickup + " " + p.emergency).split(" "), w = nameKey(who).split(" ").filter((x) => x.length > 1);
    if (!w.some((x) => ok.includes(x))) return { ok: false, staff: true, error: "Your name isn't on " + p.name.split(" ")[0] + "'s pick-up list. Please see a member of staff." }; }
  const r = await sql`update ama_os.event_attend set out_at = now(), out_by = 'Parent on the tablet', picked_by = ${who}, out_sig = ${sig}, out_device = ${device}
    where ev_key = ${e.key} and person_key = ${p.key} and in_at is not null and out_at is null returning id`;
  if (!r.length) return { ok: false, error: p.name.split(" ")[0] + " isn't signed in. Please see a member of staff." };
  let review = RR.review ? s((RR as Record<string, unknown>)["review" + e.school]) : "";
  // 21 Dec 2026 (Tate): a parent whose name matches a Google reviewer (from Google's review emails, _shared/reviews.ts) isn't asked again;
  // they see "Refer a friend" instead when that is switched on
  const { reviewedAs } = await import("./reviews.ts");
  const reviewed = review ? (await reviewedAs(p.parent).catch(() => "")) || (await reviewedAs(who).catch(() => "")) : "";
  if (reviewed) review = "";
  const refer = reviewed && RR.refer ? { link: REFER_LINK, text: REFER_TEXT } : null;
  return { ok: true, name: p.name, title: e.title, school: e.school, review, refer };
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
  // 21 Dec 2026 (Tate: "make it so i can sign out siblings"): every child on the same booking mobile at this event comes back, so the parent
  // signs them all out at once. Only children with that same mobile are ever shown or signed out.
  const fam = f.e.people.filter((q) => q.mobile === f.p.mobile);
  if (act === "evfind") {
    const r = await sql`select person_key, in_at, out_at from ama_os.event_attend where ev_key = ${f.e.key} and person_key = any(${fam.map((q) => q.key)})`;
    const st = new Map(r.map((x) => [s(x.person_key), x]));
    const kids = fam.map((q) => { const x = st.get(q.key); return { key: q.key, name: q.name.split(" ")[0], me: q.key === f.p.key, here: !!x?.in_at && !x?.out_at, gone: !!x?.out_at }; });
    const me = kids.find((k) => k.me)!;
    return { ok: true, name: me.name, title: f.e.title, kind: f.e.kind, here: me.here, gone: me.gone, kids };
  }
  const want = Array.isArray(b.keys) && b.keys.length ? (b.keys as unknown[]).map(s).slice(0, 10) : [f.p.key];
  let first: Row | null = null, err: Row | null = null; const names: string[] = [];
  for (const k of want) { if (!fam.some((q) => q.key === k)) continue;
    const r = await evOutSelf(f.school, "e_" + f.e.key + "|" + k, b, "phone") as Row;
    if (r.ok) { first = first ?? r; names.push(s(r.name).split(" ")[0]); } else err = err ?? r; }
  if (!first) return err ?? { ok: false, error: "Please see a member of staff." };
  return { ...first, names, failed: err ? s(err.error) : "" };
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
  if (op === "stay") { await sql`update ama_os.event_attend set stay = ${b.stay === true ? true : b.stay === false ? false : null}, stay_at = now() where ev_key = ${ev} and person_key = ${person}`; return { ok: true }; }
  if (op === "unout") { await sql`update ama_os.event_attend set out_at = null, out_by = null, picked_by = null where ev_key = ${ev} and person_key = ${person}`; return { ok: true }; }
  if (op === "unin") { await sql`delete from ama_os.event_attend where ev_key = ${ev} and person_key = ${person} and out_at is null`; return { ok: true }; }
  return { ok: false, error: "Unknown action" };
}

/** 21 Dec 2026 (Tate: "make it so it takes over the tablets at 2:30 till 3:30 to sign out"): during camp pick-up the tablet at the camp's
 * school shows only the camp kids still here, first name and last initial, so a parent taps their child and types who is picking up. */
export const CAMP_OUT_FROM = 14 * 60 + 30, CAMP_OUT_TO = 15 * 60 + 30;
export async function campOutNow(school: string) {
  const now = minsNow(); if (now < CAMP_OUT_FROM || now >= CAMP_OUT_TO) return { on: false, kids: [] as { id: string; name: string }[] };
  const RR = await evRules(); if (!RR.camp || !RR.selfOut || (!RR.anySchool && school !== CAMP_SCHOOL)) return { on: false, kids: [] };
  const camp = (await eventsToday(CAMP_SCHOOL)).find((e) => e.kind === "camp"); if (!camp) return { on: false, kids: [] };
  const att = await sql`select person_key from ama_os.event_attend where ev_key = ${camp.key} and in_at is not null and out_at is null`, here = new Set(att.map((a) => s(a.person_key)));
  const kids = camp.people.filter((p) => here.has(p.key)).map((p) => { const w = s(p.name).trim().split(/\s+/); return { id: "e_" + camp.key + "|" + p.key, name: w[0] + (w.length > 1 ? " " + w[w.length - 1][0].toUpperCase() + "." : "") }; })
    .sort((x, y) => x.name.localeCompare(y.name));
  return { on: true, kids, total: camp.people.length, ev: camp.key };
}

/** 21 Dec 2026: "Camp only" is on and an event at this school (or any school, with anySchool) is open for sign-in right now. */
export async function evOnlyNow(school: string) {
  const RR = await evRules(); if (!RR.onlyEvent) return false;
  const now = minsNow(), evs = (await eventsToday(RR.anySchool ? "" : school)).filter((e) => RR[e.kind]);
  return evs.some((e) => now >= hm(e.start) - RR.opensBefore && now <= hm(e.end) + RR.closesAfter && !campInClosed(e.kind, now));
}

/* 21 Dec 2026 (Tate: "make it easy for Hakan to add someone, mark them as paid or add any details"): staff in AMA OS add a child to today's
   camp at the door, mark a booking paid and change a child's or parent's details. Saved to the hub's Camp bookings through the outbox
   (the hub copies it within minutes); nothing is texted or emailed. A child added at the door is "Not paid yet (added at the door)" until
   it's marked paid, so the hub's held-booking payment checks and reminders leave it alone. */
const PAY = ["Cash", "Card", "Bank transfer", "Square link"];
const CHILD_F = ["Child", "Age", "Member", "Medical", "Allergies", "Medication", "Pickup people", "Emergency contact", "Photo OK", "Notes"], PARENT_F = ["Parent first", "Parent last", "Mobile", "Email"];
const txt = (v: unknown, n = 500) => s(v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const dmy = () => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(new Date());
function checkVals(v: Record<string, string>) {
  if ("Mobile" in v) { v.Mobile = mob(v.Mobile); if (!/^04\d{8}$/.test(v.Mobile)) return "Type the parent's mobile, like 0412 345 678."; }
  if ("Email" in v) { v.Email = v.Email.toLowerCase(); if (v.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.Email)) return "That email doesn't look right."; }
  if ("Child" in v && !v.Child) return "The child needs a name.";
  if ("Parent first" in v && !v["Parent first"]) return "The parent needs a first name.";
  if ("Age" in v && v.Age && !(/^\d{1,2}$/.test(v.Age) && +v.Age >= 3 && +v.Age <= 16)) return "Age is a number, like 7.";
  if ("Member" in v && !["Yes", "No", "Not sure", ""].includes(v.Member)) return "Member is Yes, No or Not sure.";
  if ("Photo OK" in v && !["Yes", "No", ""].includes(v["Photo OK"])) return "Photos OK is Yes or No.";
  return "";
}
const outbox = async (id: string, keyCol: string, op: string, f: Row, by: string) => {
  const C = await import("./camp.ts"); if (await C.campOn()) return await C.campApply(id, keyCol, op, f, by); // 22 Dec 2026: AMA OS's own table once it runs the camp
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${CAMP_TAB}, ${id}, ${keyCol}, ${op}, ${sql.json(f as never)}, ${by})`; };
export async function evManage(op: string, b: Row, by: string) {
  const ymd = ymdNow();
  if (op === "add") {
    const v: Record<string, string> = {}; for (const k of [...CHILD_F, ...PARENT_F]) if (b[k] != null) v[k] = txt(b[k]);
    v.Mobile = v.Mobile ?? ""; v["Parent first"] = v["Parent first"] ?? ""; v.Child = v.Child ?? "";
    const bad = checkVals(v); if (bad) return { ok: false, error: bad };
    const pay = txt(b.pay, 30), total = Math.round(Number(b.total ?? 80)); if (pay && !PAY.includes(pay)) return { ok: false, error: "Pick how they paid." };
    if (!(total >= 0 && total <= 2000)) return { ok: false, error: "The amount doesn't look right." };
    const rows = await campRows(), dup = rows.find((r) => !GONE.test(s(r["Status"])) && nameKey(r["Child"]) === nameKey(v.Child) && s(r["Days"]).includes(ymd));
    if (dup && !b.again) return { ok: false, dup: true, error: v.Child + " is already booked for today's camp." };
    const id = "HCD" + ymd.slice(5).replace("-", "") + [...crypto.getRandomValues(new Uint8Array(5))].map((x) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("");
    const more = (Array.isArray(b.more) ? b.more : []).map(s).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d > ymd).slice(0, 25), days = [ymd, ...new Set(more)].sort();
    const per = days.length > 1 ? (days.length >= 5 ? CAMP_CFG.fivePlus : CAMP_CFG.day) : total;
    const f: Row = { ...v, Mobile: "'" + v.Mobile, At: { $date: new Date().toISOString() }, Days: days.join(", "), "Day count": days.length, "Price per day": per, Total: per * days.length,
      Status: pay ? "paid" : b.tablet ? "Not paid yet (signed in on the tablet)" : "Not paid yet (added at the door)", Source: b.tablet ? "Signed in on the check-in tablet (camp at the door)" : "Added at the door (AMA OS event check-in)",
      Notes: ((v.Notes ? v.Notes + " " : "") + "[" + (b.tablet ? "Signed in on the check-in tablet" : "Added at the door by " + by) + ", " + dmy() + "]").trim() };
    if (pay) { f["Paid at"] = { $date: new Date().toISOString() }; f["Payment ref"] = pay + ", taken by " + by + " at the door"; }
    await outbox(id, "Booking ID", "add", f, by);
    if (b.signIn) await sql`insert into ama_os.event_attend (ymd, school, ev_key, ev_title, person_key, name, in_at, in_by, in_device)
      values (${ymd}, ${CAMP_SCHOOL}, ${"camp:" + ymd}, 'Holiday camp', ${"cb:" + id}, ${v.Child}, now(), ${by}, ${s(b.device) || "AMA OS"}) on conflict (ev_key, person_key) do nothing`;
    if (b.signIn && typeof b.stay === "boolean") await sql`update ama_os.event_attend set stay = ${b.stay}, stay_at = now() where ev_key = ${"camp:" + ymd} and person_key = ${"cb:" + id}`;
    return { ok: true, id, person: "cb:" + id, days: days.length, total: per * days.length };
  }
  const rows = await campRows(), keys = campKeys(rows), row = rows.find((r) => keys.get(r) === s(b.person)); if (!row) return { ok: false, error: "That booking wasn't found. Refresh and try again." };
  const id = s(row["Booking ID"]), fam = rows.filter((r) => s(r["Booking ID"]) === id), where = (r: Row & { _row: number }) => fam.length > 1 && r._row ? ["_row", String(r._row)] : ["Booking ID", id];
  if (op === "paid") {
    const pay = txt(b.pay, 30); if (!PAY.includes(pay)) return { ok: false, error: "Pick how they paid." };
    const todo = fam.filter((r) => !/^(paid|refund|cancel)/i.test(s(r["Status"]).trim())); if (!todo.length) return { ok: false, error: "That booking is already " + s(fam[0]["Status"]) + "." };
    for (const r of todo) { const [kc, rid] = where(r); await outbox(rid, kc, "set", { Status: "paid", "Paid at": { $date: new Date().toISOString() }, "Payment ref": pay + ", taken by " + by + " at the door" }, by); }
    return { ok: true, children: todo.length };
  }
  if (op === "edit") {
    const set = (b.set ?? {}) as Row, v: Record<string, string> = {};
    for (const k of [...CHILD_F, ...PARENT_F]) if (k in set) v[k] = txt(set[k], k === "Notes" ? 1000 : 500);
    const bad = checkVals(v); if (bad) return { ok: false, error: bad };
    const ch: Row = {}, pa: Row = {}, changed: string[] = [];
    for (const [k, x] of Object.entries(v)) { const old = k === "Mobile" ? mob(row[k]) : s(row[k]).trim(); if (old === x) continue; changed.push(k);
      if (PARENT_F.includes(k)) pa[k] = k === "Mobile" ? "'" + x : x; else ch[k] = x; }
    if (!changed.length) return { ok: true, changed: [] };
    const stamp = " [Edited by " + by + " " + dmy() + ": " + changed.join(", ") + "]";
    if (Object.keys(ch).length) { const [kc, rid] = where(row); await outbox(rid, kc, "set", ch, by); }
    if (Object.keys(pa).length) for (const r of fam) { const [kc, rid] = where(r); await outbox(rid, kc, "set", pa, by); }
    { const [kc, rid] = where(row); await outbox(rid, kc, "append", { Notes: stamp }, by); }
    return { ok: true, changed };
  }
  return { ok: false, error: "Unknown action" };
}

/** The dashboard: each event today with everyone booked, here, gone home or not here yet. */
export async function evDash(school = "") {
  const evs = await eventsToday(school), keys = evs.map((e) => e.key);
  const att = keys.length ? await sql`select ev_key, person_key, in_at, in_by, out_at, out_by, picked_by, stay from ama_os.event_attend where ev_key = any(${keys})` : [];
  const by = new Map(att.map((a) => [s(a.ev_key) + "|" + s(a.person_key), a]));
  const t = (v: unknown) => v ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit" }).format(new Date(v as string)).replace(/\s/g, "").toLowerCase() : "";
  return { ok: true, ymd: ymdNow(), rules: await evRules(), events: evs.map((e) => {
    const people = e.people.map((p) => { const a = by.get(e.key + "|" + p.key);
      return { ...p, state: !a ? "due" : a.out_at ? "gone" : "here", in: t(a?.in_at), inBy: s(a?.in_by), out: t(a?.out_at), outBy: s(a?.out_by), picked: s(a?.picked_by), stay: a?.stay ?? null }; });
    const n = (st: string) => people.filter((p) => p.state === st).length;
    return { key: e.key, kind: e.kind, title: e.title, school: e.school, start: e.start, end: e.end, booked: people.length, here: n("here"), gone: n("gone"), due: n("due"), people };
  }) };
}
