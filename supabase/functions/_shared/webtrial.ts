// 30 Dec 2026 (Tate): the public Book a free trial page (site/trial/), served by the amaos-trial function.
// The classes and free times are the ones the AI receptionist books from: "Book a Trial | school | class" calendars in GHL, less AMA's
// closed days and each school's Christmas days, with an hour's notice. A booking is made by trialBook, the same as a staff booking, so
// GHL and AMA OS send the usual trial texts and email; this file sends nothing.
// The booking is NOT added to "Hub trial bookings": as with GHL's own booking page, that is what puts it on My Day's "Online bookings
// to confirm" until a staff member rings and does the fact finding.
// Test mode until ama_os.settings 'trial_page' = 'on' (Mark's OK first): everything is checked and nothing is booked.
import { sql } from "./amaos.ts";
import { ghl } from "./ghl.ts";
import { closedMap } from "./deputy.ts";
import { friendBooked, makeLink, readLink } from "./friendlink.ts";
import { hitLimit } from "./seclimit.ts";
import { ghlSend, receptionistCalendars, slotsFor, trialBook, whyOptions } from "./trials.ts";
import { ADDRESS, PARKING } from "./trialmsg.ts";
import { BREAK_EXTRA, breakOn } from "./voicebreak.ts";
import { tab } from "./wave1.ts";
import { agesFor, type Ask, knowLine, readAsk } from "./webtrialck.ts";

type Row = Record<string, unknown>;
type Slots = { ok: boolean; failed?: number; days?: { ymd: string; slots: { iso: string; cal: string }[] }[] };
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney", WHO = "the website trial page", WEB = "Website trial page", SOURCE = WEB;
const CALL = "Please call us on (02) 9569 1943.";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hour = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date(iso))) % 24;
export const pageOn = async (key: string) => (await sql`select value from ama_os.settings where key = ${key}`)[0]?.value === "on";
const isOn = () => pageOn("trial_page");

/** The schools, their classes and who each is for. */
export async function wtInfo() {
  const [cals, why, on, pass] = await Promise.all([receptionistCalendars(), whyOptions(), isOn(), pageOn("class_pass")]);
  return { ok: true, test: !on, pass, why, schools: Object.keys(ADDRESS).map((name) => ({ name, address: ADDRESS[name], parking: PARKING[name] ?? "",
    classes: cals.filter((c) => c.loc === name).map((c) => ({ id: c.id, name: c.cls, ...agesFor(c.cls) })) })).filter((x) => x.classes.length) };
}
async function closed(loc: string): Promise<Record<string, string>> {
  const own = Object.fromEntries((BREAK_EXTRA[loc] ?? []).map((d) => [d, "Closed"]));
  try { return { ...own, ...await closedMap(tab, (v) => ymd(new Date(s(v)))) }; } catch (e) { console.log("trial page closed dates: " + e); return own; }
}
async function free(cal: { ids: string[]; loc: string }, fresh: boolean) {
  const k = "voice_slots_" + [...cal.ids].sort().join(",").slice(0, 180); // shared with the AI receptionist (60 seconds)
  const get = async (): Promise<Slots> => {
    if (!fresh) { const hit = (await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '60 seconds'`)[0]; if (hit) return hit.data as Slots; }
    const r = await slotsFor(cal.ids) as Slots;
    if (r.ok && !r.failed) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
    return r;
  };
  const [r, off] = await Promise.all([get(), closed(cal.loc)]), soonest = Date.now() + 3600000, seen = new Set<number>();
  const days = (r.days ?? []).filter((d) => !off[d.ymd]).map((d) => ({ d: d.ymd, slots: d.slots.filter((x) => { const t = new Date(x.iso).getTime(); if (t < soonest || seen.has(t) || !breakOn(cal.loc, d.ymd, hour(x.iso))) return false; seen.add(t); return true; }) })).filter((d) => d.slots.length);
  return { failed: !!r.failed, days };
}
export async function wtTimes(b: Row) {
  const cal = (await receptionistCalendars()).find((c) => c.id === s(b.calendarId)); if (!cal) return { ok: false, error: "That class isn't open for trials just now. Please choose another." };
  const r = await free(cal, false);
  if (r.failed && !r.days.length) return { ok: false, error: "We couldn't load the times just now. Please try again." };
  return { ok: true, days: r.days.map((d) => ({ d: d.d, slots: d.slots.map((x) => x.iso) })) };
}

/** The GHL contact with this mobile, if there is one. Throws if GHL can't say: a booking must never write over a family by accident. */
export async function known(m: string): Promise<Row | null> {
  const r = await ghlSend("GET", "/contacts/search/duplicate?locationId=mJHWOMMUzCTf7U6UVESA&number=" + encodeURIComponent("+61" + m.slice(1)), undefined); if (r.code !== 200) throw new Error("GHL contact check " + r.code);
  const c = JSON.parse(r.body).contact as Row | null; if (!c || !s(c.id)) return null;
  const d = await ghl("/contacts/" + s(c.id)); return (d.contact ?? d) as Row;
}
/** On My Day, under Calls to return, when the page couldn't finish: nobody is left thinking they are booked. */
export async function callBack(a: Omit<Ask, "students"> & { students: { first: string; last: string }[] }, school: string, why: string, SOURCE = WEB) {
  const who = a.first + " " + a.last, d9 = a.mobile.slice(-9);
  await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details, source) select ${who}, ${a.mobile}, ${school}, 'trial', ${a.students.map((x) => x.first + " " + x.last).join(", ").slice(0, 120)}, ${why.slice(0, 600)}, ${SOURCE}
    where not exists (select 1 from ama_os.callbacks where status = 'open' and source = ${SOURCE} and right(regexp_replace(mobile, '\\D', '', 'g'), 9) = ${d9} and at > now() - interval '1 day')`.catch((e) => console.log("trial page callback: " + e));
}

type Cals = Awaited<ReturnType<typeof receptionistCalendars>>;
export type Pick2 = { cal: Cals[0]; slots: { iso: string; cal: string }[] };
/** Every class, age and time the page sent, checked again against GHL's live calendar. slot2: the class pass's second class. */
export async function picksFor(students: (Ask["students"][0] & { slot2?: string })[], cals: Cals): Promise<{ picks: Pick2[]; no?: undefined } | { picks?: undefined; no: Row }> {
  const picks: Pick2[] = [], lists = new Map<string, Awaited<ReturnType<typeof free>>>(), no = (error: string, x: Row = {}) => ({ no: { ok: false, ...x, error } });
  for (const st of students) {
    const cal = cals.find((c) => c.id === st.calendarId); if (!cal) return no("That class isn't open for trials just now. Please choose another.", { gone: true });
    const g = agesFor(cal.cls); if (!st.dob && !g.adult) return no("Please add " + st.first + "'s date of birth."); if (st.dob && !(g.adult ? st.age === "18 or over" : g.ages.includes(st.age))) return no(cal.cls + " doesn't suit " + st.first + "'s date of birth. Please choose another class.");
    if (/women/i.test(cal.cls) && st.gender !== "Female") return no("This class is for women. Please choose another class for " + st.first + ".");
    if (!lists.has(cal.id)) lists.set(cal.id, await free(cal, true));
    const l = lists.get(cal.id)!, all = l.days.flatMap((d) => d.slots), slots: Pick2["slots"] = [];
    for (const want of [st.slot, st.slot2].filter(Boolean) as string[]) { const t = new Date(want).getTime(), hit = all.find((x) => new Date(x.iso).getTime() === t);
      if (!hit) return l.failed ? no("We couldn't check the calendar just now. Please try again in a minute.") : no("Sorry, that time has just gone. Please choose another.", { gone: true, calendarId: cal.id }); slots.push(hit); }
    picks.push({ cal, slots });
  }
  return { picks };
}

export async function wtBook(b: Row, ip: string): Promise<Row> {
  if (s(b.website)) return { ok: false, error: "Please try again." }; // spam trap
  const got = readAsk(b); if ("error" in got) return { ok: false, error: got.error };
  const a = got.ask, on = await isOn(), cals = await receptionistCalendars();
  if (!await hitLimit(sql, "wtrial_ip_" + ip, 12, 3600) || !await hitLimit(sql, "wtrial_m_" + a.mobile, 6, 86400) || !await hitLimit(sql, "wtrial_all", 80, 3600)) return { ok: false, error: "We've had a few tries from you already. " + CALL };
  const ck = await picksFor(a.students, cals); if (!ck.picks) return ck.no; const picks = ck.picks.map((x) => ({ cal: x.cal, slot: x.slots[0] }));
  const links = async (cid = "", booked: Row[] = [], full = "") => { const out: { cls: string; url: string }[] = [], seen = new Set<string>(); // one bring-a-friend link for each class and time booked
    for (const [i, x] of a.students.entries()) { const k = picks[i].cal.id + picks[i].slot.iso; const ev = booked.find((y) => s(y.kids).toLowerCase() === (x.first + " " + x.last).toLowerCase()); if (booked.length && !ev) continue;
      const url = await makeLink({ kind: "trial", calendarId: picks[i].cal.id, slot: picks[i].slot.iso, first: a.first, name: full, cid, eventId: s(ev?.eventId), web: !!ev }); if (url && !seen.has(k)) { seen.add(k); out.push({ cls: picks[i].cal.cls, url }); } } return out; };
  if (!on) return { ok: true, test: true, friends: await links() };
  const from = await readLink(b.friend); if (from) a.friend = s(from.name) || s(from.first);

  // a double tap, or a retry after the phone dropped out, gets the first booking's answer, never a second booking
  const key = "wtrial_once_" + (a.key || crypto.randomUUID());
  if (!(await sql`insert into ama_os.cache (key, data, at) values (${key}, '{"wait": true}'::jsonb, now()) on conflict (key) do nothing returning key`).length) {
    const was = (await sql`select data from ama_os.cache where key = ${key}`)[0]?.data as Row | undefined;
    return was && !was.wait ? was : { ok: false, error: "We're still saving your booking. Give it a few seconds, then try again." };
  }
  const school = picks[0].cal.loc, again = async () => { await sql`delete from ama_os.cache where key = ${key}`.catch(() => {}); };
  let r: Row;
  try {
    // A family we already know keeps its own name, email and source: anyone can type a mobile into a public page.
    const c = await known(a.mobile), typed = a.first + " " + a.last, had = c ? [s(c.firstName), s(c.lastName)].filter(Boolean).join(" ") : "";
    const typedAs = c ? [had && had.toLowerCase() !== typed.toLowerCase() ? "Name typed: " + typed + "." : "", s(c.email) && s(c.email).toLowerCase() !== a.email ? "Email typed: " + a.email + "." : ""].filter(Boolean).join(" ") : "";
    r = await trialBook({ name: WHO }, {
      first: s(c?.firstName) || a.first, last: s(c?.firstName) ? s(c?.lastName) : a.last, email: s(c?.email) || a.email, phone: a.mobile, source: s(c?.source) || SOURCE,
      whyCat: (await whyOptions()).includes(a.why) ? a.why : "",
      students: a.students.map((x, i) => ({ name: x.first + " " + x.last, dob: x.dob, calendarId: picks[i].slot.cal, slot: picks[i].slot.iso })),
      ff: { know: knowLine(a, typedAs), heard: a.heard || (from ? "Friend or family" : ""), ref: a.friend ?? "" },
    }, () => Promise.resolve()) as Row;
  } catch (e) { r = { ok: false, error: String((e as Error)?.message ?? e) }; }
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${SOURCE}, 'website', 'public', 'trialbook (website)', ${sql.json({ ok: !!r.ok, dup: !!r.dup, n: ((r.bookings as unknown[]) ?? []).length, warn: s(r.warn).slice(0, 200), error: r.ok ? "" : s(r.error).slice(0, 200) } as never)})`.catch((e) => console.log("trial page audit: " + e));
  if (r.dup) { await again(); await callBack(a, school, "Tried to book a trial online, but already has one booked. They may want to change it."); return { ok: false, dup: true, error: "There's already a trial booked with this mobile number, so we haven't booked another. We'll call you to sort it out, or call us on (02) 9569 1943." }; }
  if (!r.ok) { console.log("trial page not booked: " + s(r.error).slice(0, 300)); // the key is kept: GHL may have saved it before it dropped out
    const wanted = a.students.map((x, i) => x.first + ": " + picks[i].cal.cls + ", " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(picks[i].slot.iso))).join("; ");
    await callBack(a, school, "Online trial booking didn't finish. Check GHL first in case it saved. They wanted " + wanted + ".");
    const no = { ok: false, call: true, error: "We couldn't finish your booking. We have your details and will call you to book it in." };
    await sql`update ama_os.cache set data = ${sql.json(no as never)} where key = ${key}`.catch(() => {}); return no; }
  // some booked and some not: say exactly who
  const booked = new Set(((r.bookings as Row[]) ?? []).map((x) => s(x.kids).toLowerCase())), missed = a.students.filter((x) => !booked.has((x.first + " " + x.last).toLowerCase())).map((x) => x.first);
  if (missed.length) await callBack(a, school, "Online trial booking: booked, except for " + missed.join(" and ") + ". Please book them in.");
  if (from) await friendBooked(from.code, a.first + " " + a.last, s(r.cid));
  const done = { ok: true, missed, friends: await links(s(r.cid), (r.bookings as Row[]) ?? [], a.first + " " + a.last) }; await sql`update ama_os.cache set data = ${sql.json(done as never)} where key = ${key}`.catch(() => {});
  return done;
}
