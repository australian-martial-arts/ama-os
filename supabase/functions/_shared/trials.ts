// 8 Dec 2026 (Mark): booking-form reads built in AMA OS, straight from GHL (hub hubTrialOpts_, hubTrialSlots_, hubTrialInfo_, trialinfoev).
// Same answers as the hub. Booking, moving and texting still go through the hub until each is moved with its texts.
import { AU } from "./au.ts";
import { cached, cachedNow, ghl } from "./ghl.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const LOCATION = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney";
const LOCS: Record<string, string[]> = { Auburn: ["Trials - Auburn"], Concord: ["Trials - Concord"], Marrickville: ["Trials - Marrickville", "Open Days Marrickville"], Sydenham: ["Trials - Sydenham"], Sylvania: ["Trials - Sylvania"] };
const F = { trial_why: "WaejRkwZASyrAi1IViBR", trial_why_category: "x4bQocwMrMioke58tvOj", student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV" };
const DAYS = 42;
const s = (v: unknown) => String(v ?? "");
const className = (name: string) => { if (!name) return "Trial"; const p = name.split("|").map((x) => x.trim()); return p.length >= 3 ? p.slice(2).join(" ") : p.length === 2 ? p[1] : "Trial"; };
const pretty = (m: string) => { const d = m.replace(/\D/g, "").slice(-9); return d.length === 9 ? "0" + d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : m; };

/** hub tbCalendars_: one entry per school + class, with every GHL calendar id for that class (6 hours). */
export async function calendars() {
  return await cached("tb_cals3", 21600, async () => {
    const groups = ((await ghl("/calendars/groups", { locationId: LOCATION })).groups ?? []) as { id: string; name: string }[], gl: Record<string, string> = {};
    for (const loc of Object.keys(LOCS)) for (const gn of LOCS[loc]) { const g = groups.find((x) => x.name === gn); if (g) gl[g.id] = loc; }
    const cl = ((await ghl("/calendars/", { locationId: LOCATION })).calendars ?? []) as { id: string; name: string; groupId: string; isActive?: boolean }[];
    const out = cl.filter((c) => gl[c.groupId] && c.isActive !== false).map((c) => ({ id: c.id, loc: gl[c.groupId], cls: className(c.name), open: /open day/i.test(c.name) }))
      .sort((a, b) => a.loc < b.loc ? -1 : a.loc > b.loc ? 1 : (a.cls < b.cls ? -1 : 1));
    const merged: { id: string; ids: string[]; loc: string; cls: string; open: boolean }[] = [], byKey: Record<string, typeof merged[0]> = {};
    out.forEach((c) => { const k = c.loc + "|" + c.cls.toLowerCase(); if (!byKey[k]) { byKey[k] = { id: c.id, ids: [], loc: c.loc, cls: c.cls, open: c.open }; merged.push(byKey[k]); } byKey[k].ids.push(c.id); });
    return merged;
  });
}
/** 16 Dec 2026 (Mark): what the AI receptionist may book from. Only "Book a Trial | <school> | <class>" calendars in that school's
 *  "Trials - <school>" group: never Open Day or Buddy Day calendars, even when they are switched on. Ten minutes, so a calendar
 *  switched on or off in GHL is picked up quickly. Staff's Book a trial keeps its own list (calendars() above). */
export type GhlCal = { id: string; name: string; groupId: string; isActive?: boolean };
export function receptionistCals(groups: { id: string; name: string }[], cl: GhlCal[]) {
  const out: { id: string; ids: string[]; loc: string; cls: string; open: boolean }[] = [];
  for (const loc of Object.keys(LOCS)) {
    const g = groups.find((x) => x.name.trim().toLowerCase() === "trials - " + loc.toLowerCase()); if (!g) continue;
    for (const c of cl) {
      if (c.groupId !== g.id || c.isActive === false || /open\s*day|buddy/i.test(c.name)) continue;
      const p = c.name.split("|").map((x) => x.trim()); if (p.length < 3 || p[0].toLowerCase() !== "book a trial" || p[1].toLowerCase() !== loc.toLowerCase()) continue;
      const cls = className(c.name), had = out.find((x) => x.loc === loc && x.cls.toLowerCase() === cls.toLowerCase());
      if (had) had.ids.push(c.id); else out.push({ id: c.id, ids: [c.id], loc, cls, open: false });
    }
  }
  return out;
}
export async function receptionistCalendars() {
  return await cachedNow("voice_cals1", 600, async () => receptionistCals(
    ((await ghl("/calendars/groups", { locationId: LOCATION })).groups ?? []) as { id: string; name: string }[],
    ((await ghl("/calendars/", { locationId: LOCATION })).calendars ?? []) as GhlCal[]));
}
/** hub tbWhyOptions_ (6 hours). */
export async function whyOptions() {
  return await cached("tb_whyopts", 21600, async () => {
    try { const d = await ghl("/locations/" + LOCATION + "/customFields/" + F.trial_why_category); const f = (d.customField || d) as Row;
      return ((f.picklistOptions || f.options || []) as unknown[]).map((o) => typeof o === "string" ? o : s((o as Row).label || (o as Row).value)).filter(Boolean); } catch { return [] as string[]; }
  });
}
async function contact(cid: string) { const d = await ghl("/contacts/" + cid); const c = (d.contact || d) as Row, f: Row = {}; ((c.customFields || []) as Row[]).forEach((x) => { f[s(x.id)] = x.value; }); return { c, f }; }
async function eventContact(id: string) { try { const ev = await ghl("/calendars/events/appointments/" + encodeURIComponent(id)); return s(((ev.appointment || ev.event || ev) as Row).contactId); } catch { return ""; } }

export async function trialOpts(b: Row) {
  const out: Row = { ok: true, cals: await calendars(), why: await whyOptions(), pre: null };
  let cid = s(b.cid); if (!cid && b.eventId) cid = await eventContact(s(b.eventId));
  if (cid) { const { c, f } = await contact(cid);
    out.pre = { cid, first: s(c.firstName), last: s(c.lastName), phone: s(c.phone), email: s(c.email), kid1: s(f[F.student_1]), kid2: s(f[F.student_2]), why: s(f[F.trial_why]), whyCat: s(f[F.trial_why_category]) }; }
  return out;
}
export async function trialSlots(b: Row) {
  const cal = (await calendars()).find((c) => c.ids.includes(s(b.calendarId))); if (!cal) return { ok: false, error: "Choose a class." };
  return await slotsFor(cal.ids);
}
/** The GHL free slots of these calendars, by day. */
export async function slotsFor(ids: string[]) {
  const now = Date.now(), end = now + DAYS * 864e5, byDay: Record<string, { iso: string; cal: string; t: string }[]> = {};
  const tfmt = AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
  let failed = 0; // pieces GHL would not answer even after trying again: the list is then incomplete, not empty
  const ask = async (id: string, from: number, to: number) => { // 17 Dec 2026: GHL is often busy (429), and that read as "no free times"
    for (let i = 0; ; i++) { try { return await ghl("/calendars/" + id + "/free-slots", { startDate: from, endDate: to, timezone: TZ }) as Record<string, { slots?: string[] }>; }
      catch (e) { if (i >= 3 || !/ (429|5\d\d)$/.test(String((e as Error)?.message ?? e))) throw e; await new Promise((r) => setTimeout(r, 700 * (i + 1) + Math.random() * 400)); } } };
  const perCal = await Promise.all(ids.map(async (id) => {
    const data: Record<string, string[]> = {};
    for (let from = now; from < end; from += 28 * 864e5) {
      const to = Math.min(end, from + 28 * 864e5);
      try { const part = await ask(id, from, to);
        for (const k of Object.keys(part || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) data[k] = [...new Set([...(data[k] || []), ...((part[k] && part[k].slots) || [])])]; } catch (e) { failed++; console.log("free slots " + id + ": " + String((e as Error)?.message ?? e)); }
    }
    return { id, data };
  }));
  for (const { id, data } of perCal) for (const k of Object.keys(data)) for (const x of data[k]) if (new Date(x).getTime() > now) (byDay[k] = byDay[k] || []).push({ iso: x, cal: id, t: tfmt.format(new Date(x)).replace(/\s/g, " ").toLowerCase() }); // in calendar order, like the hub
  const label = (k: string) => AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(k + "T00:00:00Z")).replace(",", "");
  return { ok: true, failed, days: Object.keys(byDay).sort().map((k) => ({ ymd: k, label: label(k), slots: byDay[k].sort((a, c) => new Date(a.iso).getTime() - new Date(c.iso).getTime()) })) };
}
/** hub tbNotesFor_ + tbFf_: the newest hub booking row for this contact ("Hub trial bookings" tab). */
async function notesFor(tab: Tab, cid: string) {
  const rows = (await tab("Hub trial bookings", "Event ID")).filter((r) => s(r["Contact ID"]) === cid); const r = rows[rows.length - 1]; if (!r) return null;
  const g = (h: string) => { const v = s(r[h]); return /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(v)) : v; };
  const dob = g("Dates of birth").split(", "), mem = g("Rec membership").split(" + ");
  return { by: s(r["Booked by"]), whyCat: s(r["Why category"]), why: s(r["Why"]), rec: s(r["Recommendation notes"]), ff: { whyCat: g("Why category"), why: g("Why"), rec: g("Recommendation notes"), whyNow: g("Why now"), score: g("Importance"), tf: g("Timeframe"), dm: g("Decision maker"), dmAt: g("Decision maker at trial"),
    dob1: dob[0] || "", dob2: dob[1] || "", exp: g("Experience"), days: g("Days and times"), heard: g("How they heard"), ref: g("Referred by"), know: g("Good to know"), mem1: mem[0] || "", mem2: mem[1] || "", promo: g("Rec promotion") } };
}
export async function trialInfo(b: Row, tab: Tab) {
  let cid = s(b.cid);
  if (b.kind === "trialinfoev") { cid = await eventContact(s(b.id)); if (!cid) return { ok: false, error: "No contact on this trial." }; }
  if (!cid) return { ok: false, error: "No contact on this trial." };
  const [{ c, f }, nb, whyOpts] = await Promise.all([contact(cid), notesFor(tab, cid), whyOptions()]);
  return { ok: true, cid, parent: [c.firstName, c.lastName].filter(Boolean).join(" "), first: s(c.firstName), last: s(c.lastName), phone: c.phone ? pretty(s(c.phone)) : "", email: s(c.email),
    kids: [f[F.student_1], f[F.student_2]].filter(Boolean).join(" & "), kid1: s(f[F.student_1]), kid2: s(f[F.student_2]), why: [f[F.trial_why_category], f[F.trial_why]].filter(Boolean).join(" - "),
    rec: nb ? nb.rec : "", bookedBy: nb ? nb.by : "", ff: nb ? nb.ff : null, whyOpts, link: "https://app.gohighlevel.com/v2/location/" + LOCATION + "/contacts/detail/" + cid };
}

// ---------------- Confirm and fact find (hub hubTrialFfRaw_), written by AMA OS. Sends no message. ----------------
const DOB1 = "UUs0AXBey0dweoqtL6bq";
import { key as secretKey } from "./keys.ts";
export async function ghlSend(method: string, path: string, body: unknown) {
  const r = await fetch("https://services.leadconnectorhq.com" + path, { method, signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body) });
  return { code: r.status, body: await r.text() };
}
type Queue = (tab: string, keyCol: string, id: string, fields: Row) => Promise<void>;
export async function trialFf(who: { name: string }, b: Row, q: Queue) {
  const t = (x: unknown, n = 200) => s(x).trim().slice(0, n);
  const cid = t(b.cid, 60); if (!cid) return { ok: false, error: "No contact on this trial." };
  const why = t(b.why, 1000), whyCat = t(b.whyCat, 100), rec = t(b.recNotes, 2000), status = t(b.status, 60), fin = (b.ff || {}) as Row, ff: Record<string, string> = {};
  for (const k of ["whyNow", "score", "tf", "dm", "dmAt", "exp", "days", "heard", "ref", "know", "mem1", "mem2", "promo"]) ff[k] = t(fin[k], k === "know" || k === "whyNow" ? 600 : 120);
  const kids = (Array.isArray(b.kids) ? b.kids as Row[] : []).map((x) => ({ name: t(x.name, 80), dob: t(x.dob, 10) })).filter((x) => x.name);
  const cf: Row[] = []; if (why) cf.push({ id: F.trial_why, field_value: why }); if (whyCat) cf.push({ id: F.trial_why_category, field_value: whyCat });
  if (cf.length) { try { await ghlSend("PUT", "/contacts/" + cid, { customFields: cf }); } catch (e) { console.log("trialff why: " + e); } }
  if (kids[0] && kids[0].dob) { try { await ghlSend("PUT", "/contacts/" + cid, { customFields: [{ id: DOB1, field_value: kids[0].dob }] }); } catch (e) { console.log("trialff dob: " + e); } }
  const dobs = kids.filter((x) => x.dob).map((x) => x.name.split(" ")[0] + " " + x.dob).join(", ");
  const ffText = ([["Confirmation", status], ["Main reason", whyCat], ["Why", why], ["Why now", ff.whyNow], ["Importance (out of 10)", ff.score], ["Wants a change within", ff.tf], ["Decision maker", ff.dm], ["Decision maker at the trial", ff.dmAt],
    ["Date of birth", dobs], ["Martial arts before", ff.exp], ["Days and times that suit", ff.days], ["Heard about AMA", ff.heard], ["Referred by", ff.ref], ["Good to know", ff.know], ["Recommended membership", [ff.mem1, ff.mem2].filter(Boolean).join(" + ")], ["Promotion", ff.promo], ["Notes for the recommendation", rec]] as [string, string][])
    .filter((x) => x[1]).map((x) => x[0] + ": " + x[1]).join("\n");
  try { await ghlSend("POST", "/contacts/" + cid + "/notes", { body: "Trial confirmed in the hub by " + who.name + " (" + t(b.loc, 40) + ", " + t(b.cls, 60) + ", " + t(b.when, 40) + ")." + (ffText ? "\n\nFact finding\n" + ffText : "") }); } catch (e) { console.log("trialff note: " + e); }
  const eventId = t(b.eventId, 60), now = { $date: new Date().toISOString() };
  await q("Hub trial bookings", "Event ID", eventId, { "Booked at": now, "Booked by": who.name + " (confirmed: " + (status || "fact find") + ")", "Contact ID": cid, Parent: t(b.parent, 120), Mobile: t(b.phone, 30), Child: kids.map((x) => x.name).join(" & "), School: t(b.loc, 40), Class: t(b.cls, 60), Trial: t(b.when, 40),
    "Why category": whyCat, Why: why, "Recommendation notes": rec, "Why now": ff.whyNow, Importance: ff.score, Timeframe: ff.tf, "Decision maker": ff.dm, "Decision maker at trial": ff.dmAt, "Dates of birth": kids.map((x) => x.dob).filter(Boolean).join(", "),
    Experience: ff.exp, "Days and times": ff.days, "How they heard": ff.heard, "Referred by": ff.ref, "Good to know": ff.know, "Rec membership": [ff.mem1, ff.mem2].filter(Boolean).join(" + "), "Rec promotion": ff.promo }).catch((e) => console.log("trialff log: " + e));
  if (eventId && !/left a message|no answer/i.test(status)) { const fk = ("t:" + eventId).replace(/[^\w:.\-]/g, "").slice(0, 90); await q("Contact log", "Key", fk, { At: now, Family: t(b.parent, 80), By: who.name, Type: "Fact-finding completed", Note: "Saved in the fact-finding form" }).catch(() => {}); }
  return { ok: true, native: true };
}

// ---------------- Called back (hub hubTrialCallbackRaw_) and move without a text (hubTrialMoveRaw_), written by AMA OS ----------------
export async function trialCallback(who: { name: string }, b: Row) {
  const cid = s(b.cid), note = s(b.note).trim().slice(0, 300); if (!cid) return { ok: false, error: "No contact on this trial." };
  const r = await ghlSend("POST", "/contacts/" + cid + "/notes", { body: "Family called back and confirmed the trial (" + s(b.loc).slice(0, 40) + ", " + s(b.when).slice(0, 60) + "). Logged in the hub by " + (who.name || "staff") + "." + (note ? "\n" + note : "") });
  if (r.code >= 300) return { ok: false, error: "Could not save the note: GHL " + r.code };
  return { ok: true, status: "", native: true };
}
/** Only when no text is asked for (b.notify): a move that texts the family still goes through the hub. */
export async function trialMove(who: { name: string }, b: Row, q: Queue) {
  const id = s(b.eventId); if (!id) return { ok: false, error: "No booking on this trial." };
  const cal = (await calendars()).find((c) => c.ids.includes(s(b.calendarId))); if (!cal) return { ok: false, error: "Choose a class." };
  const start = new Date(s(b.slot)); if (isNaN(start.getTime()) || start.getTime() < Date.now()) return { ok: false, error: "Choose a time." };
  let ev: Row = {}; try { const d = await ghl("/calendars/events/appointments/" + id); ev = (d.appointment || d.event || d || {}) as Row; } catch { /* keep going */ }
  const m = /^(.+?) - .+ trial$/i.exec(s(ev.title).trim()), kids = m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : [];
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "longOffset" }).formatToParts(start).map((x) => [x.type, x.value]));
  const off = s(p.timeZoneName).replace("GMT", "") || "+00:00", startTime = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${off}`;
  const body: Row = { calendarId: s(b.calendarId), startTime, toNotify: false }; if (kids.length) body.title = kids.join(" & ") + " - " + cal.cls + " trial";
  const r = await ghlSend("PUT", "/calendars/events/appointments/" + id, body);
  if (r.code < 200 || r.code >= 300) return { ok: false, error: "GHL would not move it (" + r.code + "): " + r.body.slice(0, 160) };
  const when = AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(start).replace(",", "") + ", " + AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(start).replace(/\s/g, " ").replace(/am|pm/i, (x) => x.toUpperCase());
  const was = s(b.was).slice(0, 120);
  if (ev.contactId) { try { await ghlSend("POST", "/contacts/" + s(ev.contactId) + "/notes", { body: "Trial moved in the hub by " + who.name + (was ? " from " + was : "") + " to " + cal.loc + ", " + cal.cls + ", " + when + "." }); } catch { /* note only */ } }
  await q("Hub trial bookings", "Event ID", id, { School: cal.loc, Class: cal.cls, Trial: when }).catch(() => {});
  let texted = "";
  if (b.notify && ev.contactId) { // 16 Dec 2026 (Mark: "do the trials"): the hub's move text (tbMoveText_), word for word, now sent by AMA OS
    try { const c = ((await ghl("/contacts/" + s(ev.contactId))).contact ?? {}) as Row;
      if (!s(c.phone)) texted = "no mobile"; else {
        const student = kids.length ? kids.map((k) => k.split(" ")[0]).join(" and ") : "your";
        const day = AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(start).replace(",", ""), time = AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(start).replace(/\s/g, "").toLowerCase();
        let txt = "Hi " + (s(c.firstName).trim() || "there") + ", quick update: " + student + "'s free trial at AMA " + cal.loc + " is now in our " + cal.cls + " on " + day + " at " + time + ". See you then! Any questions, just reply here.";
        const { promoCids } = await import("./ghl.ts"); if ((await promoCids().catch(() => [] as string[])).includes(s(ev.contactId))) txt = txt.replace("'s free trial at AMA", "'s first class at AMA"); // promotions: no 'free trial'
        const { sendSms } = await import("./send.ts"); texted = await sendSms(s(c.phone), txt);
        try { await ghlSend("POST", "/contacts/" + s(ev.contactId) + "/notes", { body: "Trial move text " + (/^sent/.test(texted) ? "sent" : "NOT sent") + ": " + txt }); } catch { /* note only */ } } }
    catch (e) { texted = "not sent (" + String((e as Error).message ?? e).slice(0, 80) + ")"; }
  }
  return { ok: true, loc: cal.loc, cls: cal.cls, when, texted, native: true };
}

// ---------------- Book a trial (hub hubTrialBookRaw_), done by AMA OS in GHL ----------------
// GHL sends the usual confirmation texts itself when the first booking is made (toNotify), exactly as when the hub books: the hub
// sends nothing of its own here, so ownership of any message does not change.
import { sql } from "./amaos.ts";
import { rows as recRows, writeRecord } from "./holds.ts";
const STUDENT_COUNT = "Pqc0EEkq5i0G973sSVdB";
const normPhone = (raw: unknown) => { const d = s(raw).replace(/[^\d]/g, ""); if (!d) return ""; if (d.startsWith("61") && d.length === 11) return "+" + d; if (d.length === 10 && d.startsWith("0")) return "+61" + d.slice(1); if (d.length === 9) return "+61" + d; return "+" + d; };
function sydIso(d: Date) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZoneName: "longOffset" }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${s(p.timeZoneName).replace("GMT", "") || "+00:00"}`; }
function whenText(d: Date) { return AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d).replace(",", "") + ", " + AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, " ").replace(/am|pm/i, (x) => x.toUpperCase()); }
export async function trialBook(who: { name: string }, b: Row, q: Queue) {
  const t = (x: unknown, n = 200) => s(x).trim().slice(0, n);
  const first = t(b.first, 60), last = t(b.last, 60), email = t(b.email, 120).toLowerCase(), phone = normPhone(b.phone);
  if (!first) return { ok: false, error: "Add the parent's first name." };
  if (!phone) return { ok: false, error: "Add a valid mobile number." };
  type Stud = { name: string; dob: string; calendarId: string; slot: string; more: { calendarId: string; slot: string }[]; cal?: Awaited<ReturnType<typeof calendars>>[0]; start?: Date };
  let raw = (Array.isArray(b.students) && (b.students as Row[]).length ? (b.students as Row[]).slice(0, 4) : [{ name: b.kid1, calendarId: b.calendarId, slot: b.slot } as Row].concat(b.kid2 ? [{ name: b.kid2, calendarId: b.calendarId, slot: b.slot }] : []));
  const studs: Stud[] = raw.map((x) => ({ name: t(x.name, 80), dob: t(x.dob, 10), calendarId: s(x.calendarId), slot: s(x.slot), more: (Array.isArray(x.more) ? (x.more as Row[]).slice(0, 11) : []).map((m) => ({ calendarId: s(m?.calendarId), slot: s(m?.slot) })) }));
  raw = [];
  const cals = await calendars(), nowMs = Date.now();
  for (let i = 0; i < studs.length; i++) {
    const x = studs[i];
    if (!x.name) return { ok: false, error: "Add student " + (i + 1) + "'s name (the parent's name if the adult is training)." };
    x.cal = cals.find((c) => c.ids.includes(x.calendarId)); if (!x.cal) return { ok: false, error: "Choose a class for " + x.name + "." };
    x.start = new Date(x.slot); if (isNaN(x.start.getTime()) || x.start.getTime() < nowMs) return { ok: false, error: "Choose a time for " + x.name + "." };
  }
  type G = { cal: NonNullable<Stud["cal"]>; calId: string; start: Date; kids: string[]; of?: number; weeks?: number; lbl?: string; extra?: boolean };
  const groups: G[] = [], byKey: Record<string, G> = {};
  studs.forEach((x, i) => { const k = x.calendarId + "|" + x.start!.getTime() + "|" + i; if (!byKey[k]) { byKey[k] = { cal: x.cal!, calId: x.calendarId, start: x.start!, kids: [] }; groups.push(byKey[k]); } byKey[k].kids.push(x.name); });
  const weeks = Math.max(1, Math.min(10, parseInt(s(b.weeks), 10) || 1)), blockLbl = t(b.blockLabel, 40) || "Block";
  if (weeks > 1) groups.slice().forEach((g) => { g.of = 1; g.weeks = weeks; for (let k = 1; k < weeks; k++) groups.push({ cal: g.cal, calId: g.calId, start: new Date(g.start.getTime() + 7 * k * 864e5), kids: g.kids, of: k + 1, weeks, extra: true }); });
  const prog = t(b.program, 50) || "Trial program", progBad: string[] = [];
  // 15 Dec 2026 (Tate): a program is numbered against its full size ("1-month trial 3 of 8"); programFrom = classes already booked
  // on it (booking the rest of a program later), so the numbering carries on.
  const progOf = Math.max(0, Math.min(20, parseInt(s(b.programOf), 10) || 0)), progFrom = Math.max(0, Math.min(19, parseInt(s(b.programFrom), 10) || 0));
  studs.forEach((x) => {
    if (!x.more.length && !(b.program && progOf > 1)) return; const n = progOf > 1 ? Math.max(progOf, progFrom + x.more.length + 1) : x.more.length + 1;
    const g0 = groups.find((g) => g.kids.length === 1 && g.kids[0] === x.name && g.start.getTime() === x.start!.getTime()); if (g0) { g0.of = 1 + progFrom; g0.weeks = n; g0.lbl = prog; }
    x.more.forEach((m, k) => { const cal = cals.find((c) => c.ids.includes(m.calendarId)), st = new Date(m.slot); if (!cal || isNaN(st.getTime()) || st.getTime() < Date.now()) { progBad.push(x.name + " class " + (k + 2)); return; } groups.push({ cal, calId: m.calendarId, start: st, kids: [x.name], of: k + 2 + progFrom, weeks: n, lbl: prog, extra: true }); });
  });
  if (progBad.length) return { ok: false, error: "Check these classes, the time is missing or has passed: " + progBad.join(", ") + ". Nothing was booked." };
  const kid1 = studs[0].name, kid2 = studs[1] ? studs[1].name : "", why = t(b.why, 1000), whyCat = t(b.whyCat, 100), rec = t(b.recNotes, 2000), fin = (b.ff || {}) as Row, ff: Record<string, string> = {};
  for (const k of ["whyNow", "score", "tf", "dm", "dmAt", "exp", "days", "heard", "ref", "know", "mem1", "mem2", "promo"]) ff[k] = t(fin[k], k === "know" || k === "whyNow" ? 600 : 120);
  ff.dob1 = studs[0].dob; ff.dob2 = studs[1] ? studs[1].dob : "";
  const dobs = studs.filter((x) => x.dob).map((x) => x.name.split(" ")[0] + " " + x.dob).join(", ");
  const ffText = ([["Why now", ff.whyNow], ["Importance (out of 10)", ff.score], ["Wants a change within", ff.tf], ["Decision maker", ff.dm], ["Decision maker at the trial", ff.dmAt], ["Date of birth", dobs], ["Martial arts before", ff.exp], ["Days and times that suit", ff.days], ["Heard about AMA", ff.heard], ["Referred by", ff.ref],
    ["Good to know", ff.know], ["Recommended membership", [ff.mem1, ff.mem2].filter(Boolean).join(" + ")], ["Promotion", ff.promo]] as [string, string][]).filter((x) => x[1]).map((x) => x[0] + ": " + x[1]).join("\n");
  const cf: Row[] = [{ id: F.student_1, field_value: kid1 }, { id: STUDENT_COUNT, field_value: String(studs.length) }];
  if (kid2) cf.push({ id: F.student_2, field_value: kid2 }); if (why) cf.push({ id: F.trial_why, field_value: why }); if (whyCat) cf.push({ id: F.trial_why_category, field_value: whyCat });
  const body: Row = { locationId: LOCATION, firstName: first, lastName: last, phone, customFields: cf, source: t(b.source, 40) || "Hub - staff booking" }; if (email) body.email = email;
  const up = await ghlSend("POST", "/contacts/upsert", body);
  if (up.code < 200 || up.code >= 300) return { ok: false, error: "GHL would not save the contact (" + up.code + "): " + up.body.slice(0, 160) };
  let cid = ""; try { cid = s((JSON.parse(up.body).contact || {}).id); } catch { /* none */ }
  if (!cid) return { ok: false, error: "GHL did not return a contact." };
  const isBlock = (parseInt(s(b.weeks), 10) || 1) > 1 || studs.some((x) => x.more.length) || (!!b.program && progOf > 1);
  if (!b.allowDouble && !isBlock) {
    try {
      const ex = (((await ghl("/contacts/" + cid + "/appointments")).events || []) as Row[]).filter((e) => { const st = s(e.appointmentStatus).toLowerCase(); return !e.deleted && !/cancel|noshow|no-show|invalid/.test(st) && s(e.id) !== s(b.rebookOf) && new Date(s(e.startTime).replace(" ", "T") + "+11:00").getTime() > Date.now() - 3600000; });
      if (ex.length) {
        const names: Record<string, string> = {}; try { (((await ghl("/calendars/", { locationId: LOCATION })).calendars || []) as Row[]).forEach((c) => { names[s(c.id)] = s(c.name); }); } catch { /* names only */ }
        const when = ex.map((e) => whenText(new Date(s(e.startTime).replace(" ", "T") + "+11:00")) + " (" + (names[s(e.calendarId)] || "trial") + ")").join(" and ");
        return { ok: false, dup: true, error: "This family already has a trial booked: " + when + ". Nothing new was booked. To change it, use Change class or time on that booking." };
      }
    } catch (e) { console.log("trial double check: " + e); }
  }
  if (ff.dob1) { try { await ghlSend("POST", "/contacts/upsert", { locationId: LOCATION, phone, customFields: [{ id: DOB1, field_value: ff.dob1 }] }); } catch { /* dob only */ } }
  const done: { kids: string; loc: string; cls: string; when: string; eventId: string }[] = [], failed: string[] = [];
  for (const g of groups) { // one at a time, in the hub's order (the first booking is the one GHL texts about)
    const names = g.kids.join(" & ");
    const ap = await ghlSend("POST", "/calendars/events/appointments", { calendarId: g.calId, locationId: LOCATION, contactId: cid, startTime: sydIso(g.start), title: names + " - " + g.cal.cls + (g.weeks ? " (" + (g.lbl || blockLbl) + " " + g.of + " of " + g.weeks + ")" : "") + " trial", appointmentStatus: "confirmed", toNotify: !g.extra && !b.quiet });
    if (ap.code < 200 || ap.code >= 300) { failed.push(names + " (" + g.cal.cls + "): GHL said " + ap.code + " " + ap.body.slice(0, 120)); continue; }
    let eid = ""; try { eid = s(JSON.parse(ap.body).id); } catch { /* none */ }
    done.push({ kids: names, loc: g.cal.loc, cls: g.cal.cls, when: whenText(g.start), eventId: eid });
  }
  if (!done.length) return { ok: false, error: "GHL would not book: " + failed.join(" | ") };
  const note = "Trial booked in the hub by " + who.name + ":\n" + done.map((d) => d.kids + ": " + d.loc + ", " + d.cls + ", " + d.when).join("\n") + (b.rebookOf ? "\nRebooked (earlier trial " + t(b.rebookOf, 60) + ")." : "") + (why ? "\nWhy they are coming: " + why : "") + (rec ? "\nNotes for the enrolment recommendation: " + rec : "") + (ffText ? "\n\nFact finding\n" + ffText : "");
  try { await ghlSend("POST", "/contacts/" + cid + "/notes", { body: note }); } catch { /* note only */ }
  const now = { $date: new Date().toISOString() };
  for (const d of done) await q("Hub trial bookings", "Event ID", d.eventId, { "Booked at": now, "Booked by": who.name, "Contact ID": cid, Parent: (first + " " + last).trim(), Mobile: phone, Child: d.kids, School: d.loc, Class: d.cls, Trial: d.when, "Why category": whyCat, Why: why, "Recommendation notes": rec, "Rebook of": t(b.rebookOf, 60),
    "Why now": ff.whyNow, Importance: ff.score, Timeframe: ff.tf, "Decision maker": ff.dm, "Decision maker at trial": ff.dmAt, "Dates of birth": studs.map((x) => x.dob).filter(Boolean).join(", "), Experience: ff.exp, "Days and times": ff.days, "How they heard": ff.heard, "Referred by": ff.ref, "Good to know": ff.know, "Rec membership": [ff.mem1, ff.mem2].filter(Boolean).join(" + "), "Rec promotion": ff.promo }).catch(() => {});
  if (b.rebookOf) { // hub tcMarkRebooked_: the earlier trial's after-trial row becomes "Rebooked"
    try { const rb = s(b.rebookOf); const have = (await recRows("trial_followups", "Trial follow-up")).find((r) => s(r["Event ID"]) === rb);
      if (have) await writeRecord("Trial follow-up", "trial_followups", rb, { Attended: "Rebooked", Notes: s(have["Notes"]) + (s(have["Notes"]) ? " | " : "") + "Rebooked for " + done[0].when + " by " + who.name }, who.name, "set", "Event ID"); } catch (e) { console.log("rebook mark: " + e); }
  }
  await sql`delete from ama_os.cache where key like 'ghl_trial_events%'`.catch(() => {});
  return { ok: true, bookings: done, warn: failed.length ? "Not booked: " + failed.join(" | ") : "", when: done[0].when, loc: done[0].loc, cls: done[0].cls, eventId: done[0].eventId, cid, native: true };
}

/* 8 Dec 2026 (Mark): remove a trial booking (duplicate, test or spam, booked by mistake), done by AMA OS (was the hub's trialRemove_).
   Deletes the GHL calendar event, removes its after-trial report (AMA OS table + hub row through the outbox 'delete'), and logs it on
   the hub's "Trials removed" tab. Sends nothing. Never throws after GHL has removed the event. */
// 11 Dec 2026 (Tate): anyone with the "Remove trials" permission (checked by amaos-dash) can remove a trial, from Today's trials or
// the Trials list. In the calendar (last 60 days or coming up): the GHL event is deleted. Older trials still on the Trials list: only
// taken off the list (the GHL event is left alone). Either way it is logged on 'Trials removed'. GHL sends nothing when an event is deleted.
export const TRIALRM_REASONS = ["Duplicate booking", "Test or spam", "Booked by mistake", "Family cancelled", "Other"];
export async function trialRemove(who: { name: string }, b: Row) {
  const { trialEventsRecent, contactBasic, contactPhone } = await import("./ghl.ts"), { sql } = await import("./amaos.ts");
  let reason = TRIALRM_REASONS.includes(s(b.reason)) ? s(b.reason) : ""; if (!reason) return { ok: false, error: "Choose why it is being removed." };
  const note = s(b.note).slice(0, 200); if (reason === "Other" && note.length < 3) return { ok: false, error: "Add a short note saying why." };
  if (note) reason += ": " + note;
  const id = s(b.id); if (!/^[A-Za-z0-9_-]{8,60}$/.test(id)) return { ok: false, error: "Missing details." };
  const fu = await sql`select data from ama_os.trial_followups where id = ${id}`, fr = (fu[0]?.data ?? {}) as Row, had = s(fr["Attended"]);
  const ev = (await trialEventsRecent()).find((x) => x.e.id === id);
  if (!ev && !fu.length) return { ok: false, error: "That trial is no longer in the calendar or on the Trials list. Reload the page." };
  if (ev) { const r = await ghlSend("DELETE", "/calendars/events/" + encodeURIComponent(id), undefined);
    if (r.code < 200 || r.code >= 300) return { ok: false, error: "GHL did not remove it (" + r.code + "). Nothing was changed." }; }
  try {
    const e = (ev?.e ?? {}) as Row, cid = s(e.contactId) || s(fr["Contact ID"]), loc = ev?.loc ?? s(fr["Location"] ?? b.loc);
    const t = e.startTime ? new Date(s(e.startTime)) : null;
    const m = /^(.+?) - .+ trial$/i.exec(s(e.title).trim()), child = m ? m[1].trim() : s(fr["Child"]);
    const c = cid ? await contactBasic(cid).catch(() => ({} as Row)) : {} as Row, parent = [c.firstName, c.lastName].filter(Boolean).map(String).join(" ") || s(c.name) || s(fr["Parent"]);
    const mobile = cid ? await contactPhone(cid).catch(() => "") : s(fr["Mobile"]);
    const day = t ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(t) : (s(fr["Trial date"]).slice(0, 10) || s(b.date)), time = t ? AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(t).toLowerCase().replace(/\s/g, " ") : s(fr["Trial time"]);
    await sql.begin(async (tx) => {
      if (fu.length) { await tx`delete from ama_os.trial_followups where id = ${id}`; await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Trial follow-up', ${id}, 'Event ID', 'delete', ${tx.json({} as never)}, ${who.name})`; }
      await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Trials removed', ${id}, 'GHL event ID', 'add', ${tx.json({ "Removed at": { $date: new Date().toISOString() }, "Removed by": who.name, Reason: reason + (ev ? "" : " (taken off the Trials list only)"), School: loc, "Trial date": day ? { $day: day } : "", "Trial time": time, Child: child, Class: s((e as Row).cls ?? fr["Class"]), Parent: parent, Mobile: mobile, "Was marked": had } as never)}, ${who.name})`;
    });
  } catch (e) { console.log("trialRemove log: " + String((e as Error).message ?? e)); }
  await sql`delete from ama_os.cache where key like 'ghl_trial_events%'`.catch(() => {});
  return { ok: true, ghl: !!ev };
}

/* 8 Dec 2026 (Mark): record a 24-hour confirmation call (hub hubTrialCall24_), done by AMA OS: logged on the hub's "24h confirm calls"
   tab (outbox) and as a note on the family's GHL contact. Sends nothing to the family. */
export async function trialCall24(who: { name: string }, b: Row) {
  const { sql } = await import("./amaos.ts");
  const id = s(b.eventId), cid = s(b.cid), oc = ({ confirmed: "Confirmed", rescheduled: "Rescheduled", noanswer: "No answer" } as Record<string, string>)[s(b.outcome)];
  if (!id || !oc) return { ok: false, error: "Choose Confirmed, Rescheduled or No answer." };
  const note = s(b.note).trim().slice(0, 300), trial = [b.loc, b.cls, b.when].map(s).filter(Boolean).join(", ").slice(0, 160);
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('24h confirm calls', ${id}, 'Event ID', 'add',
    ${sql.json({ When: { $date: new Date().toISOString() }, Staff: who.name, "Contact ID": cid, Family: s(b.who).slice(0, 120), Trial: trial, Outcome: oc, Note: note } as never)}, ${who.name})`;
  if (cid) await ghlSend("POST", "/contacts/" + encodeURIComponent(cid) + "/notes", { body: "24-hour trial confirmation call (" + trial + "): " + oc + ". Logged in AMA OS by " + who.name + "." + (note ? "\n" + note : "") }).catch(() => null);
  return { ok: true, outcome: oc };
}

/* 15 Dec 2026 (Tate: "a search for trials where you can see how many trials they have done, how many are booked in and how many are
   left (credit)"). Finds families in GHL by name, mobile or email and lists every trial appointment (from GHL) per student, with
   the trial programs AMA OS recorded (ama_os.trial_programs) and what is left on each. */
type Prog = { id: number; cid: string; student: string; program: string; size: number; created_at: string };
export async function trialFind(b: Row, progs: (cids: string[]) => Promise<Prog[]>) {
  const qy = s(b.q).trim().slice(0, 80); if (qy.length < 2) return { ok: true, people: [] };
  const digits = qy.replace(/\D/g, ""), term = digits.length >= 6 ? (digits.startsWith("0") ? digits.slice(1) : digits.replace(/^61/, "")) : qy;
  const found = ((await ghl("/contacts/", { locationId: LOCATION, query: term, limit: "8" })).contacts ?? []) as Row[];
  const cals = await calendars(), byId: Record<string, { loc: string; cls: string }> = {}; cals.forEach((c) => c.ids.forEach((id) => { byId[id] = { loc: c.loc, cls: c.cls }; }));
  const list = found.slice(0, 6), now = Date.now();
  const P = await progs(list.map((c) => s(c.id))).catch(() => [] as Prog[]);
  const people = await Promise.all(list.map(async (c) => {
    const cid = s(c.id); let evs: Row[] = [];
    try { evs = ((await ghl("/contacts/" + cid + "/appointments")).events || []) as Row[]; } catch { /* none */ }
    const trials = evs.filter((e) => byId[s(e.calendarId)] && !e.deleted).map((e) => {
      const st = new Date(s(e.startTime).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s(e.startTime)) ? "" : "+11:00")), raw = s(e.appointmentStatus).toLowerCase(), title = s(e.title);
      const status = /cancel|invalid/.test(raw) ? "cancelled" : /noshow|no-show/.test(raw) ? "noshow" : st.getTime() < now ? "done" : "booked";
      const pm = title.match(/\(([^()]+?) (\d+) of (\d+)\)/), who = title.split(" - ")[0].trim();
      return { eventId: s(e.id), iso: st.toISOString(), when: isNaN(st.getTime()) ? s(e.startTime) : whenText(st), loc: byId[s(e.calendarId)].loc, cls: byId[s(e.calendarId)].cls, student: who, status, program: pm ? pm[1] : "", of: pm ? +pm[2] : 0, size: pm ? +pm[3] : 0 };
    }).sort((x, y) => x.iso < y.iso ? -1 : 1);
    const programs = P.filter((p) => p.cid === cid).map((p) => {
      const mine = trials.filter((t) => t.program === p.program && t.status !== "cancelled" && t.student.toLowerCase().split(/\s*&\s*/).includes(p.student.toLowerCase()) && t.iso >= new Date(new Date(p.created_at).getTime() - 864e5).toISOString());
      return { id: p.id, student: p.student, program: p.program, size: p.size, done: mine.filter((t) => t.status === "done").length, noshow: mine.filter((t) => t.status === "noshow").length, booked: mine.filter((t) => t.status === "booked").length, used: mine.length, left: Math.max(0, p.size - mine.length) };
    });
    // programs booked before AMA OS kept a record (hub bookings): worked out from the GHL titles "(<program> 2 of 6)"
    const seen = new Set(programs.map((p) => p.student.toLowerCase() + "|" + p.program));
    trials.filter((t) => t.program && t.status !== "cancelled").forEach((t) => { const k = t.student.toLowerCase() + "|" + t.program; if (seen.has(k)) return; seen.add(k);
      const mine = trials.filter((u) => u.program === t.program && u.student === t.student && u.status !== "cancelled"), size = Math.max(...mine.map((u) => u.size));
      programs.push({ id: 0, student: t.student, program: t.program, size, done: mine.filter((u) => u.status === "done").length, noshow: mine.filter((u) => u.status === "noshow").length, booked: mine.filter((u) => u.status === "booked").length, used: mine.length, left: Math.max(0, size - mine.length) }); });
    const f: Row = {}; ((c.customFields || []) as Row[]).forEach((x) => { f[s(x.id)] = x.value ?? x.field_value; });
    return { cid, first: s(c.firstName || c.firstNameRaw), last: s(c.lastName || c.lastNameRaw), phone: pretty(s(c.phone)), email: s(c.email), kid1: s(f[F.student_1]), kid2: s(f[F.student_2]), trials, programs,
      counts: { done: trials.filter((t) => t.status === "done").length, booked: trials.filter((t) => t.status === "booked").length, noshow: trials.filter((t) => t.status === "noshow").length, cancelled: trials.filter((t) => t.status === "cancelled").length } };
  }));
  return { ok: true, people };
}
