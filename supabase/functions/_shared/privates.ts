// 10 Dec 2026 (Tate): private lessons, run by AMA OS from its own tables (ama_os.pv_instructors, pv_avail, pv_bookings).
// Same rules as the hub's PV (Code.gs "PRIVATE LESSONS", 1 Nov 2026, Mark): instructors give their availability a month ahead,
// the office books 1:1 lessons into it (24 hours' notice, 15-minute steps, no clashes), cash to the instructor and $10 of every
// lesson in the AMA till. The hub's rows are copied in once (pvImport); after that the hub's sheets are not read or written.
// Nothing is texted: the hub never switched its private-lesson texts on, and they stay off until Mark approves the wording.
import { sha256, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { sydMidnight } from "./ghl.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const PV = {
  send: false,
  schools: ["Marrickville", "Sydenham"],
  minNoticeHours: 24,
  till: 10,
  stepMins: 15,
  types: [{ k: "grading", t: "Grading prep", mins: 30 }, { k: "standard", t: "Standard private", mins: 45 }, { k: "extended", t: "Extended (black belt, competition, catch-up)", mins: 60 }],
  levels: { head: "Head instructor", senior: "Senior instructor", instructor: "Instructor" } as Record<string, string>,
  prices: { head: { 30: 85, 45: 120, 60: 155 }, senior: { 30: 70, 45: 100, 60: 130 }, instructor: { 30: 55, 45: 75, 60: 100 } } as Record<string, Record<number, number>>,
};
const hm = (v: unknown) => { const m = /(\d{1,2}):(\d{2})/.exec(s(v)); return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : ""; };
const mn = (t: string) => { const m = /(\d{1,2}):(\d{2})/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
const hmOf = (n: number) => ("0" + Math.floor(n / 60)).slice(-2) + ":" + ("0" + (n % 60)).slice(-2);
const ymdOf = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t)); return t.slice(0, 10); };
const first = (n: unknown) => s(n).split(" ")[0].toLowerCase();
const price = (level: string, mins: number) => { const t = PV.prices[level] ?? PV.prices.instructor; return t[mins] ?? t[45]; };
const mobileOk = (m: unknown) => s(m).replace(/\D/g, "").length >= 9;
const atOf = (v: unknown) => { const t = s(v); if (!t) return null; const d = new Date(t); return isNaN(d.getTime()) ? null : d.toISOString(); };
const months = () => { const ym = today().slice(0, 7), [y, m] = ym.split("-").map(Number); return [ym, m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`]; };
const fmtAt = (v: unknown) => { if (!v) return ""; const d = new Date(v as string); return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(d); };

type Inst = { name: string; mobile: string; level: string; schools: string[]; active: boolean };
type Av = { inst: string; month: string; date: string; from: string; to: string; school: string };
type Bk = { id: string; inst: string; date: string; time: string; start: number; end: number; mins: number; school: string; type: string; family: string; mobile: string; student: string; price: number; till: number; status: string; doneAt: string; doneBy: string; notes: string; bookedBy: string };

/** Copies the hub's private-lesson rows into AMA OS, adding only what is missing: instructors not yet here, each instructor's month of
 * availability that AMA OS has nothing for, and bookings by ID. Safe to run again. Runs by itself the first time the list is opened. */
export async function pvImport(actor: string) {
  const [ins, av, bk] = await Promise.all([tab("Private instructors", "_none"), tab("Private availability", "_none"), tab("Private bookings", "ID")]);
  const n = { instructors: 0, avail: 0, bookings: 0, refreshed: 0 };
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(84023)`;
    for (const r of ins) { const name = s(r["Name"]); if (!name) continue;
      const schools = (s(r["Schools"]) || PV.schools.join(", ")).split(",").map((x) => x.trim()).filter((x) => PV.schools.includes(x));
      const x = await tx`insert into ama_os.pv_instructors (name, mobile, level, schools, active, added_by, added_at)
        values (${name}, ${s(r["Mobile"]).replace(/[^\d+]/g, "")}, ${(s(r["Level"]) || "instructor").toLowerCase()}, ${schools}, ${!/^(no|n|false|0)$/i.test(s(r["Active"]) || "yes")}, ${s(r["Added by"]) || "hub"}, ${atOf(r["Added at"]) ?? new Date().toISOString()})
        on conflict (name) do nothing returning name`; n.instructors += x.length; }
    // an instructor's month comes from the hub when AMA OS has none, or the hub's copy was saved after AMA OS's
    const have = new Map((await tx`select inst || '|' || month as k, max(updated_at) as at from ama_os.pv_avail group by 1`).map((x) => [s(x.k), new Date(x.at as string).getTime()]));
    const hubAt = new Map<string, number>(); for (const r of av) { const k = s(r["Instructor"]) + "|" + (s(r["Month"]).slice(0, 7) || ymdOf(r["Date"]).slice(0, 7)), t = new Date(s(r["Updated at"])).getTime() || 0; hubAt.set(k, Math.max(hubAt.get(k) ?? 0, t)); }
    const take = new Set([...hubAt.keys()].filter((k) => !have.has(k) || (hubAt.get(k) ?? 0) > (have.get(k) ?? 0)));
    for (const k of take) { const [inst, month] = k.split("|"); if (have.has(k)) await tx`delete from ama_os.pv_avail where inst = ${inst} and month = ${month}`; }
    for (const r of av) { const inst = s(r["Instructor"]), date = ymdOf(r["Date"]), month = s(r["Month"]).slice(0, 7) || date.slice(0, 7), from = hm(r["From"]), to = hm(r["To"]);
      if (!inst || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !from || !to || !take.has(inst + "|" + month)) continue;
      await tx`insert into ama_os.pv_avail (inst, month, d, from_t, to_t, school, updated_by, updated_at) values (${inst}, ${month}, ${date}, ${from}, ${to}, ${s(r["School"])}, ${s(r["Updated by"]) || "hub"}, ${atOf(r["Updated at"]) ?? new Date().toISOString()})`;
      n.avail++; }
    for (const r of bk) { const id = s(r["ID"]), date = ymdOf(r["Date"]); if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const x = await tx`insert into ama_os.pv_bookings (id, booked_at, booked_by, inst, d, start_t, mins, school, type, family, mobile, student, price, till, status, done_at, done_by, notes, reminded, source)
        values (${id}, ${atOf(r["Booked at"])}, ${s(r["Booked by"])}, ${s(r["Instructor"])}, ${date}, ${hm(r["Start"])}, ${Number(r["Minutes"] || 45)}, ${s(r["School"])}, ${s(r["Type"])}, ${s(r["Family"])},
          ${s(r["Mobile"])}, ${s(r["Student"])}, ${Number(r["Price"] || 0)}, ${Number(r["Till"] || 0)}, ${s(r["Status"]) || "booked"}, ${atOf(r["Done at"])}, ${s(r["Done by"])}, ${s(r["Notes"])}, ${s(r["Reminded"])}, 'hub')
        on conflict (id) do update set status = excluded.status, done_at = excluded.done_at, done_by = excluded.done_by, notes = excluded.notes, inst = excluded.inst, d = excluded.d, start_t = excluded.start_t,
          mins = excluded.mins, school = excluded.school, family = excluded.family, mobile = excluded.mobile, student = excluded.student, price = excluded.price
          where ama_os.pv_bookings.source = 'hub' and not ama_os.pv_bookings.touched
        returning (xmax = 0) as added`; if (x.length && x[0].added) n.bookings++; else if (x.length) n.refreshed++; }
    await tx`insert into ama_os.cache (key, data, at) values ('pv:imported', ${tx.json({ by: actor, ...n } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    await tx`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${actor}, '', '', 'privates copied from the hub', ${tx.json(n as never)})`;
  });
  return { ok: true, ...n };
}
async function ensureImported(actor: string) { if (!(await sql`select 1 from ama_os.cache where key = 'pv:imported'`).length) await pvImport(actor); }

async function load(from: string) {
  const insts: Inst[] = (await sql`select name, mobile, level, schools, active from ama_os.pv_instructors order by added_at, name`).map((r) => ({ name: s(r.name), mobile: s(r.mobile), level: s(r.level) || "instructor", schools: (r.schools as string[]) ?? [], active: !!r.active }));
  const avail: Av[] = (await sql`select inst, month, to_char(d, 'YYYY-MM-DD') as d, from_t, to_t, school from ama_os.pv_avail where d >= ${from} order by d, from_t`).map((r) => ({ inst: s(r.inst), month: s(r.month), date: s(r.d), from: s(r.from_t), to: s(r.to_t), school: s(r.school) }));
  const books: Bk[] = (await sql`select *, to_char(d, 'YYYY-MM-DD') as ds from ama_os.pv_bookings where d >= ${from}::date - 62 order by d, start_t`).map((r) => { const st = mn(s(r.start_t)), mins = Number(r.mins) || 45;
    return { id: s(r.id), inst: s(r.inst), date: s(r.ds), time: s(r.start_t), start: st, end: st + mins, mins, school: s(r.school), type: s(r.type), family: s(r.family), mobile: s(r.mobile), student: s(r.student), price: Number(r.price) || 0, till: Number(r.till) || 0,
      status: s(r.status) || "booked", doneAt: fmtAt(r.done_at), doneBy: s(r.done_by), notes: s(r.notes), bookedBy: s(r.booked_by) }; });
  return { insts, avail, books };
}
/** Free start times for one instructor on one day for a lesson length (hub pvOpen_). */
function openTimes(inst: string, date: string, mins: number, avail: Av[], books: Bk[], now: number) {
  const out: { time: string; school: string }[] = [];
  for (const a of avail.filter((x) => x.inst === inst && x.date === date)) for (let m = mn(a.from); m + mins <= mn(a.to); m += PV.stepMins) {
    if (sydMidnight(date) + m * 60000 - now < PV.minNoticeHours * 3600000) continue;
    if (books.some((b) => b.inst === inst && b.date === date && b.status !== "cancelled" && m < b.end && m + mins > b.start)) continue;
    out.push({ time: hmOf(m), school: a.school }); }
  return out;
}

/** The Private lessons screen (hub pvList_): instructors, availability, free times, bookings from 62 days ago, and monthly totals. */
export async function pvList(me: { name: string }) {
  await ensureImported(me.name);
  const t = today(), mo = months(), { insts, avail, books } = await load(mo[0] + "-01"), now = Date.now();
  const [ly, lm] = mo[1].split("-").map(Number), endYmd = `${mo[1]}-${String(new Date(Date.UTC(ly, lm, 0)).getUTCDate()).padStart(2, "0")}`;
  const mine = insts.find((i) => first(i.name) === first(me.name));
  const open: Record<string, Record<string, Record<string, { time: string; school: string }[]>>> = {};
  for (const i of insts.filter((x) => x.active)) { open[i.name] = {};
    for (const d of [...new Set(avail.filter((a) => a.inst === i.name && a.date >= t && a.date <= endYmd).map((a) => a.date))].sort()) {
      open[i.name][d] = {}; for (const ty of PV.types) open[i.name][d][ty.mins] = openTimes(i.name, d, ty.mins, avail, books, now); } }
  const sum: Record<string, Record<string, { lessons: number; done: number; value: number; till: number; tillIn: number }>> = {};
  for (const b of books) { if (b.status === "cancelled") continue; const m = b.date.slice(0, 7); sum[m] ??= {}; const x = sum[m][b.inst] ??= { lessons: 0, done: 0, value: 0, till: 0, tillIn: 0 };
    x.lessons++; x.value += b.price; x.till += b.till; if (b.status === "paid") { x.done++; x.tillIn += b.till; } }
  return { ok: true, me: mine ? mine.name : "", months: mo, today: t, endYmd, schools: PV.schools, types: PV.types, levels: PV.levels, prices: PV.prices, till: PV.till, instructors: insts,
    avail, books, open, summary: sum, sending: PV.send, native: true, db: true };
}

/** Saves one instructor's whole month of availability (hub pvSaveAvail_). */
export async function pvSaveAvail(who: { name: string }, b: Row) {
  await ensureImported(who.name);
  const inst = s(b.instructor), month = s(b.month);
  if (!inst || !/^\d{4}-\d{2}$/.test(month)) return { ok: false, error: "Pick an instructor and a month." };
  if (!(await sql`select 1 from ama_os.pv_instructors where name = ${inst}`).length) return { ok: false, error: "Not on the instructor list." };
  const slots = (Array.isArray(b.slots) ? b.slots as Row[] : []).slice(0, 400).map((x) => ({ date: s(x.date), from: hm(x.from), to: hm(x.to), school: s(x.school) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date.slice(0, 7) === month && x.from && x.to && mn(x.to) > mn(x.from) && PV.schools.includes(x.school));
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(84023)`;
    await tx`delete from ama_os.pv_avail where inst = ${inst} and month = ${month}`;
    for (const x of slots) await tx`insert into ama_os.pv_avail (inst, month, d, from_t, to_t, school, updated_by) values (${inst}, ${month}, ${x.date}, ${x.from}, ${x.to}, ${x.school}, ${who.name})`;
  });
  return { ok: true, saved: slots.length };
}

/** Books a lesson into a free time (hub pvBook_). Checks the time is still free inside a lock, so two people can't book the same slot. */
export async function pvBook(who: { name: string }, b: Row, source = "amaos") {
  await ensureImported(who.name);
  const type = PV.types.find((t) => t.k === s(b.type)); if (!type) return { ok: false, error: "Pick the lesson type." };
  const mins = Number(b.mins || type.mins), date = s(b.date), time = hm(b.time);
  if (!s(b.family) || !s(b.student) || !mobileOk(b.mobile)) return { ok: false, error: "Add the parent name, mobile and student." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !time || ![30, 45, 60].includes(mins)) return { ok: false, error: "That time is no longer free. Refresh and pick another." };
  let out: Row = { ok: false, error: "Pick an instructor." };
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(84023)`;
    const I = (await tx`select name, level from ama_os.pv_instructors where name = ${s(b.instructor)} and active`)[0]; if (!I) return;
    const avail: Av[] = (await tx`select inst, month, to_char(d, 'YYYY-MM-DD') as d, from_t, to_t, school from ama_os.pv_avail where inst = ${I.name} and d = ${date}`).map((r) => ({ inst: s(r.inst), month: s(r.month), date: s(r.d), from: s(r.from_t), to: s(r.to_t), school: s(r.school) }));
    const books = (await tx`select start_t, mins, status from ama_os.pv_bookings where inst = ${I.name} and d = ${date}`).map((r) => { const st = mn(s(r.start_t)); return { inst: s(I.name), date, start: st, end: st + (Number(r.mins) || 45), status: s(r.status) } as Bk; });
    const ok = openTimes(s(I.name), date, mins, avail, books, Date.now()).find((x) => x.time === time);
    if (!ok) { out = { ok: false, error: "That time is no longer free. Refresh and pick another." }; return; }
    const p = price(s(I.level), mins), stamp = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const g = (k: string) => stamp.find((x) => x.type === k)?.value ?? "00";
    let id = "PL" + g("year") + g("month") + g("day") + g("hour") + g("minute") + g("second");
    if ((await tx`select 1 from ama_os.pv_bookings where id = ${id}`).length) id += Math.random().toString(36).slice(2, 4).toUpperCase();
    await tx`insert into ama_os.pv_bookings (id, booked_at, booked_by, inst, d, start_t, mins, school, type, family, mobile, student, price, till, status, notes, source)
      values (${id}, now(), ${who.name}, ${I.name}, ${date}, ${time}, ${mins}, ${ok.school}, ${type.t}, ${s(b.family).slice(0, 100)}, ${s(b.mobile).slice(0, 20)}, ${s(b.student).slice(0, 100)}, ${p}, ${PV.till}, 'booked', ${s(b.notes).slice(0, 500)}, ${source})`;
    out = { ok: true, id, price: p, school: ok.school, sent: [], sending: PV.send };
  });
  return out;
}

/** Paid, cancelled, no show, or back to booked (hub pvStatus_). */
export async function pvStatus(who: { name: string }, b: Row) {
  const st = ({ paid: "paid", cancelled: "cancelled", booked: "booked", noshow: "no show" } as Record<string, string>)[s(b.status)]; if (!st) return { ok: false, error: "Unknown status." };
  const note = s(b.note).slice(0, 300);
  const r = await sql`update ama_os.pv_bookings set status = ${st}, done_at = ${st === "booked" ? null : new Date().toISOString()}, done_by = ${st === "booked" ? "" : who.name},
    touched = true, notes = case when ${note}::text = '' then notes when notes = '' then ${note}::text else notes || ' | ' || ${note}::text end, updated_at = now() where id = ${s(b.id)} returning id`;
  return r.length ? { ok: true } : { ok: false, error: "Booking not found." };
}

/** Adds an instructor or changes one (hub pvAddInstructor_; the same name, any capitals, is the same person). */
export async function pvAddInstructor(who: { name: string }, b: Row) {
  await ensureImported(who.name);
  const name = s(b.name).slice(0, 80), level = s(b.level) || "instructor";
  if (!name || !PV.levels[level]) return { ok: false, error: "Add a name and level." };
  const schools = (Array.isArray(b.schools) ? b.schools as string[] : []).filter((x) => PV.schools.includes(x)), mobile = s(b.mobile).slice(0, 20);
  const ex = (await sql`select name from ama_os.pv_instructors where lower(name) = lower(${name})`)[0] ?? (s(b.old) ? (await sql`select name from ama_os.pv_instructors where name = ${s(b.old)}`)[0] : undefined);
  if (ex) await sql.begin(async (tx) => {
    await tx`update ama_os.pv_instructors set name = ${name}, mobile = ${mobile}, level = ${level}, schools = ${schools.length ? schools : PV.schools}, active = ${b.active !== false}, updated_at = now() where name = ${ex.name}`;
    if (ex.name !== name) { await tx`update ama_os.pv_avail set inst = ${name} where inst = ${ex.name}`; await tx`update ama_os.pv_bookings set inst = ${name} where inst = ${ex.name}`; } });
  else await sql`insert into ama_os.pv_instructors (name, mobile, level, schools, active, added_by) values (${name}, ${mobile}, ${level}, ${schools.length ? schools : PV.schools}, ${b.active !== false}, ${who.name})`;
  return { ok: true, updated: !!ex };
}

/** My availability (Instructor Hub): the person's own private-lesson times, read and saved here instead of the hub. */
export async function pvMine(me: { name: string }) {
  await ensureImported(me.name);
  const I = (await sql`select name from ama_os.pv_instructors where active`).find((r) => first(r.name) === first(me.name));
  if (!I) return null;
  const mo = months(), av = (await sql`select to_char(d, 'YYYY-MM-DD') as d, from_t, to_t, school from ama_os.pv_avail where inst = ${I.name} and d >= ${mo[0] + "-01"} order by d, from_t`);
  return { name: s(I.name), months: mo, schools: PV.schools, avail: av.map((r) => ({ date: s(r.d), from: s(r.from_t), to: s(r.to_t), school: s(r.school) })) };
}
export async function pvSaveMine(me: { name: string }, b: Row) {
  const p = await pvMine(me); if (!p) return { ok: false, error: "You are not set up for private lessons yet." };
  return pvSaveAvail(me, { instructor: p.name, month: b.month, slots: b.slots });
}

// ---------- booking online (families): site/privates and the Member Hub's Book tab (10 Dec 2026, Tate) ----------
// Off until the hub's private lessons close (with PV_ALL in amaos-dash), so bookings have one owner: while it is off the page can be
// previewed but books nothing. Families pick a free time from the instructors' own availability (the same free times the office
// sees, 24 hours' notice), pay the instructor on the day (nothing is paid online), and the booking shows in AMA OS's Private lessons
// screen and the instructor's Matside. Nothing is texted or emailed (PV.send).
export const PV_ONLINE = false;
const instKey = async (name: string) => (await sha256("pv:" + name)).slice(0, 12);
const cap = (w: string) => w ? w.charAt(0).toUpperCase() + w.slice(1) : w;

/** Instructors (first names only) with their free start times per lesson length, today to the end of next month. */
export async function pvPublic() {
  const t = today(), mo = months(), { insts, avail, books } = await load(t), now = Date.now();
  const [ly, lm] = mo[1].split("-").map(Number), endYmd = `${mo[1]}-${String(new Date(Date.UTC(ly, lm, 0)).getUTCDate()).padStart(2, "0")}`;
  const act = insts.filter((x) => x.active), firsts = act.map((i) => first(i.name));
  const out = [];
  for (const i of act) {
    const parts = i.name.trim().split(/\s+/), dup = firsts.filter((f) => f === first(i.name)).length > 1;
    const days: Record<string, Record<string, { time: string; school: string }[]>> = {};
    for (const d of [...new Set(avail.filter((a) => a.inst === i.name && a.date >= t && a.date <= endYmd).map((a) => a.date))].sort()) {
      const per: Record<string, { time: string; school: string }[]> = {};
      for (const ty of PV.types) { const o = openTimes(i.name, d, ty.mins, avail, books, now); if (o.length) per[ty.mins] = o; }
      if (Object.keys(per).length) days[d] = per; }
    out.push({ k: await instKey(i.name), name: cap(parts[0]) + (dup && parts[1] ? " " + parts[1].charAt(0).toUpperCase() + "." : ""), level: i.level, levelT: PV.levels[i.level] ?? PV.levels.instructor,
      schools: i.schools, prices: PV.prices[i.level] ?? PV.prices.instructor, days }); }
  return { ok: true, online: PV_ONLINE, today: t, endYmd, schools: PV.schools, types: PV.types, notice: PV.minNoticeHours, instructors: out };
}

/** A family books a free time. Checked again inside the booking lock (pvBook), so two families can't take the same time. */
export async function pvPublicBook(b: Row, src: { by: string; source: string; allowOff?: boolean }) {
  if (!PV_ONLINE && !src.allowOff) return { ok: false, off: true, error: "Online booking opens soon. To book a private lesson now, ask at the front desk." };
  const mob = s(b.mobile).replace(/[\s()-]/g, "").replace(/^\+?61(?=4)/, "0");
  if (s(b.family).length < 2 || s(b.student).length < 2) return { ok: false, error: "Add your name and the student's name." };
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Add a mobile number starting with 04." };
  const email = s(b.email).slice(0, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Check the email address." };
  // a family can hold a few lessons a day online, and only so many online bookings come in an hour (stops a runaway script)
  const mine = await sql`select count(*)::int as n from ama_os.pv_bookings where source in ('online', 'memberhub') and status <> 'cancelled' and booked_at > now() - interval '1 day' and right(regexp_replace(mobile, '\D', '', 'g'), 9) = ${mob.slice(-9)}`;
  if ((mine[0]?.n ?? 0) >= 3) return { ok: false, error: "You've booked a few lessons today already. To book more, ask at the front desk." };
  const all = await sql`select count(*)::int as n from ama_os.pv_bookings where source in ('online', 'memberhub') and booked_at > now() - interval '1 hour'`;
  if ((all[0]?.n ?? 0) >= 30) return { ok: false, error: "Lots of bookings are coming in just now. Please try again in a little while." };
  const insts = await sql`select name from ama_os.pv_instructors where active`;
  let inst = ""; for (const r of insts) if (await instKey(s(r.name)) === s(b.k)) inst = s(r.name);
  if (!inst) return { ok: false, error: "That instructor isn't taking bookings just now. Pick another." };
  const notes = ["Booked online", s(b.notes).slice(0, 300), email ? "Email: " + email : ""].filter(Boolean).join(" | ");
  const r = await pvBook({ name: src.by }, { type: b.type, date: b.date, time: b.time, instructor: inst, family: s(b.family).slice(0, 100), mobile: mob, student: s(b.student).slice(0, 100), notes }, src.source);
  if (!r.ok) return r;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${src.by}, '', 'family', 'privates booked online', ${sql.json({ id: r.id, inst, date: s(b.date), time: s(b.time) } as never)})`;
  return { ok: true, id: r.id, price: r.price, school: r.school };
}
