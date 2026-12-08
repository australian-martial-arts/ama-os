// 8 Dec 2026 (Mark): booking-form reads built in AMA OS, straight from GHL (hub hubTrialOpts_, hubTrialSlots_, hubTrialInfo_, trialinfoev).
// Same answers as the hub. Booking, moving and texting still go through the hub until each is moved with its texts.
import { cached, ghl } from "./ghl.ts";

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
  const now = Date.now(), end = now + DAYS * 864e5, byDay: Record<string, { iso: string; cal: string; t: string }[]> = {};
  const tfmt = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
  const perCal = await Promise.all(cal.ids.map(async (id) => {
    const data: Record<string, string[]> = {};
    for (let from = now; from < end; from += 28 * 864e5) {
      const to = Math.min(end, from + 28 * 864e5);
      try { const part = await ghl("/calendars/" + id + "/free-slots", { startDate: from, endDate: to, timezone: TZ }) as Record<string, { slots?: string[] }>;
        for (const k of Object.keys(part || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) data[k] = [...new Set([...(data[k] || []), ...((part[k] && part[k].slots) || [])])]; } catch { /* that piece failed */ }
    }
    return { id, data };
  }));
  for (const { id, data } of perCal) for (const k of Object.keys(data)) for (const x of data[k]) if (new Date(x).getTime() > now) (byDay[k] = byDay[k] || []).push({ iso: x, cal: id, t: tfmt.format(new Date(x)).replace(/\s/g, " ").toLowerCase() }); // in calendar order, like the hub
  const label = (k: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(k + "T00:00:00Z")).replace(",", "");
  return { ok: true, days: Object.keys(byDay).sort().map((k) => ({ ymd: k, label: label(k), slots: byDay[k].sort((a, c) => new Date(a.iso).getTime() - new Date(c.iso).getTime()) })) };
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
