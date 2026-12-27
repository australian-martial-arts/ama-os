// 27 Dec 2026 (Tate, "Retiring the hub" item 7): the public events calendar without the hub (hub evcalPub_, evcalRef_, evcalBook_) and the
// staff changes to it (hub evcal_: save, copy, move, make lists). Served to the pages by amaos-hook. Same checks and words as the hub.
// Still in test, as it was in the hub: until ama_os.cache 'evcal_live' says {"live": true}, bookings are marked TEST, no GHL contact is
// made and nothing is sent. Confirmation texts are not here: their wording was never approved.
import { sql } from "./amaos.ts";
import { hitLimit } from "./seclimit.ts";
import { tab } from "./wave1.ts";
import { evcalThemes, EVCAL } from "./wave3.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney", PHONE = "(02) 9569 1943";
const clean = (v: unknown, n = 200) => s(v).replace(/[<>]/g, "").trim().slice(0, n);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const J = (v: unknown): Row => { try { const o = JSON.parse(s(v) || "{}"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
const day = (v: unknown) => s(v).replace(/^'/, "").slice(0, 10), isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const SCHOOLS = EVCAL.schools as string[], KINDS = EVCAL.kinds as Record<string, string[]>;
export type Ev = { id: string; on: boolean; title: string; kind: string; job: string; look: string; schools: string; start: string; end: string; times: string; ages: string; price: string; cap: number; booking: string; link: string; blurb: string; owners: Row; data: Row; row: number };
export const toEv = (r: Row): Ev => ({ row: Number(r._row) || 0, id: s(r["Id"]), on: s(r["On"]) !== "No", title: s(r["Title"]), kind: s(r["Kind"]), job: s(r["Job"]), look: s(r["Look"]), schools: s(r["Schools"]) || "All", start: day(r["Start"]), end: day(r["End"]) || day(r["Start"]),
  times: s(r["Times"]), ages: s(r["Ages"]), price: s(r["Price"]), cap: Number(r["Cap"]) || 0, booking: s(r["Booking"]), link: s(r["Link"]), blurb: s(r["Blurb"]), owners: J(r["Owners"]), data: J(r["Data"]) });
export const schoolsOf = (e: Ev) => /^all$/i.test(e.schools.trim()) || !e.schools.trim() ? [...SCHOOLS] : e.schools.split(/\s*,\s*/).filter((x) => SCHOOLS.includes(x));
async function world() {
  const [ev, lists, people] = await Promise.all([tab("Events calendar", "Id", true), tab("Community Growth Days", "Id", true), tab("CGD people", "Id", true)]);
  if (!ev.length) throw new Error("no events calendar");
  return { evs: ev.map(toEv).filter((e) => e.id), lists, people };
}
/** Places taken per calendar event (cancelled and test bookings don't count). */
export function counts(lists: Row[], people: Row[]) {
  const cal: Record<string, string> = {}, out: Record<string, number> = {};
  for (const r of lists) { const c = s(J(r["Data"]).cal); if (c) cal[s(r["Id"])] = c.split("|")[0]; }
  for (const r of people) { const c = cal[s(r["Event id"])]; if (c && !/^(cancelled|test)/i.test(s(r["Status"]))) out[c] = (out[c] ?? 0) + 1; }
  return out;
}
async function mode() { const d = (await sql`select data from ama_os.cache where key = 'evcal_live'`)[0]?.data as { live?: boolean; ghl?: boolean } | undefined; return { live: d?.live === true, ghl: d?.live === true && d?.ghl === true }; }
/** Public: every event that is on. No counts, owners or staff notes. */
export async function evPub(): Promise<Row> {
  const [{ evs, lists, people }, themes, m] = await Promise.all([world(), evcalThemes() as Promise<string[][]>, mode()]), n = counts(lists, people);
  return { ok: true, live: m.live, year: EVCAL.year, themes, schools: SCHOOLS, events: evs.filter((e) => e.on).map((e) => {
    const k = n[e.id] ?? 0, full = e.cap > 0 && k >= e.cap, th = themes[Number(e.start.slice(5, 7)) - 1] ?? ["", ""];
    return { id: e.id, title: e.title, kind: e.kind, kindLabel: (KINDS[e.kind] ?? [""])[0], job: e.job, look: e.look, schools: schoolsOf(e), start: e.start, end: e.end, times: e.times, ages: e.ages, price: e.price, booking: e.booking, link: e.link, blurb: e.blurb,
      img: s(e.data.img), theme: th[0], colour: th[1], draft: !!e.data.draft, open: e.booking === "Free booking" && !full, full, urgency: !e.cap ? "" : full ? "Full" : k >= e.cap * 0.85 ? "Last few spots" : k >= e.cap * 0.5 ? "Filling up" : "" };
  }).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0) };
}
const refOf = (v: unknown) => s(v).replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12);
/** Public: who invited them, first names only. (Family codes, F......, came from the hub's Member Hub, which never went live.) */
export async function evRef(v: unknown): Promise<Row> {
  const ref = refOf(v); if (!/^EV[A-Z0-9]{6}$/.test(ref)) return { ok: true };
  const p = (await tab("CGD people", "Id", true)).find((r) => J(r["Data"]).bookingId === ref); if (!p) return { ok: true };
  return { ok: true, by: s(p["Name"]).trim().split(/\s+/)[0], parent: s(J(p["Data"]).parent).trim().split(/\s+/)[0] };
}
type Prog = { k: string; name: string; lo: number; hi: number; re: RegExp; not?: RegExp };
const PROGS: Prog[] = [{ k: "mini", name: "Mini Dragons", lo: 1, hi: 2, re: /mini/i }, { k: "little", name: "Little Dragons", lo: 3, hi: 5, re: /little/i }, { k: "dragons", name: "Dragons", lo: 6, hi: 8, re: /dragon/i, not: /little|mini/i },
  { k: "ninjas", name: "Ninjas", lo: 9, hi: 12, re: /ninja/i }, { k: "teens", name: "Teens", lo: 13, hi: 17, re: /teen/i }, { k: "adults", name: "Adults", lo: 18, hi: 120, re: /adult/i }];
export const progOf = (age: unknown): Prog | null => { const a = parseInt(s(age), 10); return isNaN(a) ? null : PROGS.find((p) => a >= p.lo && a <= p.hi) ?? (a < 1 ? PROGS[0] : null); };
/** The program's first class time at a school on a day, for events held in class ("" when GHL can't say; kept 6 hours). */
async function classTime(school: string, p: Prog, d: string): Promise<string> {
  const T = await import("./trials.ts"), all = (await T.calendars()).filter((c) => c.loc === school && p.re.test(c.cls) && !p.not?.test(c.cls) && !/bjj|kick|trick|recovery|women/i.test(c.cls)), own = all.filter((c) => !c.open);
  const ids = (own.length ? own : all).flatMap((c) => c.ids); if (!ids.length) return "";
  return ((await T.slotsFor(ids)).days.find((x) => x.ymd === d)?.slots[0]?.t ?? "").replace(/\s/g, "");
}
const rid = (n: number) => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return [...crypto.getRandomValues(new Uint8Array(n))].map((x) => A[x % 32]).join(""); };
type Q = (tab: string, id: string, op: string, f: Row, by: string) => Promise<unknown>;
const queue: Q = (t, id, op, f, by) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, 'Id', ${op}, ${sql.json(f as never)}, ${by})`;
const now = () => ({ $date: new Date().toISOString() });
/** The staff list an event books into, one per school; made the first time it is needed (hub evcalLink_). */
async function listFor(e: Ev, school: string, lists: Row[], q: Q): Promise<string> {
  const key = e.id + "|" + school, have = lists.find((r) => J(r["Data"]).cal === key); if (have) return s(have["Id"]);
  const id = "CG" + Date.now().toString(36).toUpperCase() + rid(2), lead = /lead/i.test(e.job);
  const data = { cal: key, start: e.times, end: e.end !== e.start ? e.end : "", price: e.price, cap: e.cap || "", ages: e.ages, friends: lead ? "Yes" : "Members", nonm: lead ? "Yes" : "No", obj: lead ? "New trials" : "Retention", growth: "Events calendar page: " + EVCAL.pageBase + "?e=" + e.id };
  const f = { Id: id, Date: "'" + e.start, School: school, Title: e.title, Data: JSON.stringify(data), "Updated by": "Events calendar", "Updated at": now() };
  await q("Community Growth Days", id, "add", f, "Events calendar"); lists.push(f); return id;
}
/** Public: a free booking, one row per person (hub evcalBook_). */
export async function evBook(b: Row, times: typeof classTime = classTime): Promise<Row> {
  if (s(b.website)) return { ok: false, error: "Please try again." }; // spam trap
  const mob = clean(b.mobile, 20).replace(/\D/g, "").replace(/^61(?=4)/, "0");
  const e = (await world()).evs.find((x) => x.id === clean(b.id, 20) && x.on);
  if (!e) return { ok: false, error: "That event is not taking bookings. Please call us on " + PHONE + "." };
  if (e.booking !== "Free booking") return { ok: false, error: "This event books on its own page." };
  if (e.end < today()) return { ok: false, error: "This event has finished." };
  const school = clean(b.school, 40); if (!schoolsOf(e).includes(school)) return { ok: false, error: "Please pick a school." };
  let d = clean(b.day, 10); if (!isDay(d) || d < e.start || d > e.end) d = e.start;
  const first = clean(b.first, 60), last = clean(b.last, 60), email = clean(b.email, 120).toLowerCase();
  if (!first || !last) return { ok: false, error: "Please add your first and last name." };
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Please enter an Australian mobile number, like 0412 345 678." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Please check your email." };
  const people = ((Array.isArray(b.people) ? b.people : []) as Row[]).slice(0, 8).map((k) => ({ name: clean(k?.name, 80), age: clean(k?.age, 3) })).filter((k) => k.name);
  if (!people.length) return { ok: false, error: "Please add who is coming." };
  if (!(await hitLimit(sql, "evbk_" + mob.slice(-9), 5, 600))) return { ok: false, error: "Too many bookings from this mobile in a short time. Please call us on " + PHONE + "." };
  const memo: Record<string, Promise<string>> = {}, plan = await Promise.all(people.map(async (k) => { const p = progOf(k.age); return { name: k.name, program: p?.name ?? "", classTime: p && /class/i.test(e.times) ? await (memo[p.k] ??= times(school, p, d).catch(() => "")) : "" }; }));
  const m = await mode(), ref = refOf(b.ref), utm = (b.utm && typeof b.utm === "object" ? b.utm : {}) as Row;
  const member = (await sql`select 1 from ama_os.mirror where source = 'EFC live' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${mob.slice(-9)} limit 1`).length > 0;
  const out = await sql.begin(async (tx) => { // one booking at a time, so an event can't be filled past its places
    await tx`select pg_advisory_xact_lock(hashtext('evbook'))`;
    const w = await world(); if (m.live && e.cap && (counts(w.lists, w.people)[e.id] ?? 0) + people.length > e.cap) return null;
    const q: Q = (t, id, op, f, by) => tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, 'Id', ${op}, ${sql.json(f as never)}, ${by})`;
    const list = await listFor(e, school, w.lists, q), used = new Set(w.people.map((r) => s(J(r["Data"]).bookingId))); let id = ""; do id = "EV" + rid(6); while (used.has(id));
    const rr = ref ? w.people.find((r) => J(r["Data"]).bookingId === ref) : undefined, refBy = rr ? s(J(rr["Data"]).parent || rr["Name"]).trim() + " (" + ref + ")" : "";
    for (const [i, k] of people.entries()) {
      const data = { age: k.age, program: plan[i].program, classTime: plan[i].classTime, parent: first + " " + last, email, day: d, bookingId: id, cal: e.id, broughtBy: refBy,
        source: refBy ? "Invited by a member" : utm.utm_source || utm.fbclid ? "Facebook or Instagram" : utm.gclid ? "Google" : "Events page", notes: clean(b.notes, 300), photos: b.photos ? "Yes" : "No", marketing: b.marketing ? "Yes" : "No" }, pid = "EP" + Date.now().toString(36).toUpperCase() + rid(3);
      await q("CGD people", pid, "add", { Id: pid, "Event id": list, Name: k.name, Mobile: mob, Type: refBy ? "Friend of a member" : member ? "Member" : "Non-member", Status: m.live ? "Booked" : "TEST (not live yet)", Data: JSON.stringify(data), "Updated by": "Events page", "Updated at": now() }, "Events page");
    }
    return { id, refBy };
  });
  if (!out) return { ok: false, full: true, error: "Sorry, there are not enough places left. Please call us on " + PHONE + "." };
  if (m.ghl) try { const { ghlPost } = await import("./send.ts"), { GHL_LOCATION } = await import("./ghl.ts");
    await ghlPost("/contacts/upsert", { locationId: GHL_LOCATION, firstName: first, lastName: last, email: email || undefined, phone: "+61" + mob.slice(1), source: "AMA events page", tags: ["ama event", "event booked", "event " + e.title.toLowerCase().slice(0, 40), out.refBy ? "event friend of member" : member ? "event member" : "event lead", "event " + school.toLowerCase()] });
  } catch (x) { console.log("event ghl " + s(x).slice(0, 160)); }
  return { ok: true, id: out.id, live: m.live, share: EVCAL.pageBase + "?e=" + e.id + "&ref=" + out.id, day: d, school, plan, message: m.live ? "" : "Bookings open soon. This was a test booking, so nothing was sent." };
}

/** Staff changes to the calendar (hub evcal_ save, dup, shift, setup). Returns null for anything else, which stays with the hub. */
export async function evSave(me: { name: string }, b: Row): Promise<Row | null> {
  const act = s(b.act), by = me.name; if (!["save", "dup", "shift", "setup"].includes(act)) return null;
  if (!(EVCAL.editors as string[]).includes(by.toLowerCase().split(" ")[0])) return { ok: false, error: "Only Mark, Sarah, Hakan, Ridvan, Busra and Laurie can change the events calendar." };
  const { evs, lists } = await world(), ex = b.id ? evs.find((x) => x.id === s(b.id)) : undefined; if ((act !== "save" || b.id) && !ex) return { ok: false, error: "Event not found." };
  if (act === "setup") { const L = schoolsOf(ex!); for (const x of L) await listFor(ex!, x, lists, queue); return { ok: true, lists: L.length }; }
  let e: Ev = ex ? { ...ex, data: { ...ex.data } } : { row: 0, id: "", on: true, title: "", kind: "", job: "", look: "", schools: "All", start: "", end: "", times: "", ages: "", price: "", cap: 0, booking: "", link: "", blurb: "", owners: {}, data: {} };
  if (act === "save") {
    const f = (b.ev ?? {}) as Row, set = e as unknown as Row;
    for (const k of ["title", "kind", "job", "look", "schools", "times", "ages", "price", "booking", "link", "blurb"]) if (f[k] != null) set[k] = clean(f[k], k === "blurb" ? 600 : k === "link" ? 300 : 120);
    if (f.kind != null && !KINDS[e.kind]) e.kind = "community";
    if (f.on != null) e.on = !!f.on; if (f.cap != null) e.cap = Math.max(0, Math.min(999, Math.round(Number(f.cap) || 0)));
    const dd = (v: unknown) => { const x = clean(v, 10); return isDay(x) ? x : ""; };
    if (f.start != null) e.start = dd(f.start); if (f.end != null) e.end = dd(f.end) || e.start;
    if (f.owners && typeof f.owners === "object") e.owners = Object.fromEntries(Object.entries(f.owners as Row).filter(([k, v]) => SCHOOLS.includes(k) && v).map(([k, v]) => [k, clean(v, 60)]));
    if (f.img != null) e.data.img = /^https:\/\//.test(s(f.img)) ? clean(f.img, 300) : ""; if (f.notes != null) e.data.notes = clean(f.notes, 600);
  } else if (act === "dup") e = { ...e, title: e.title + " (copy)", on: false };
  else { const n = Math.max(-366, Math.min(366, Math.round(Number(b.days) || 0))), mv = (x: string) => new Date(Date.parse(x + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10); e.start = mv(e.start); e.end = mv(e.end || e.start); }
  if (act !== "shift") delete e.data.draft;
  if (!e.title) return { ok: false, error: "Add a title." }; if (!e.start) return { ok: false, error: "Add a start date." }; if (!e.end || e.end < e.start) e.end = e.start;
  if (!e.job && KINDS[e.kind]) e.job = KINDS[e.kind][1]; if (!e.look) e.look = (KINDS[e.kind] ?? ["", "", "Grown-up"])[2];
  const fresh = act === "dup" || !ex; if (fresh) { let n = evs.length + 1; do e.id = "E" + e.start.slice(2, 4) + String(n++).padStart(2, "0"); while (evs.some((x) => x.id === e.id)); }
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(", ", " ");
  await queue("Events calendar", e.id, fresh ? "add" : "set", { Id: e.id, On: e.on ? "Yes" : "No", Title: e.title, Kind: e.kind, Job: e.job, Look: e.look, Schools: e.schools, Start: e.start, End: e.end, Times: e.times, Ages: e.ages, Price: e.price, Cap: e.cap ? String(e.cap) : "", Booking: e.booking, Link: e.link, Blurb: e.blurb,
    Owners: JSON.stringify(e.owners), Data: JSON.stringify(e.data), "Updated by": by, "Updated at": stamp }, by);
  if (!fresh) for (const r of lists) if (s(J(r["Data"]).cal).split("|")[0] === e.id) await queue("Community Growth Days", s(r["Id"]), "set", { Date: "'" + e.start, Title: e.title }, by); // the staff lists keep the new title and date
  return { ok: true, id: e.id };
}
