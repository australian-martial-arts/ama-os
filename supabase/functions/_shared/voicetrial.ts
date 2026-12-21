// 17 Dec 2026 (Tate): the AI receptionist finds a caller's coming trial by their mobile number, and moves or cancels it.
// The number alone only says that a booking exists: the details are read out, and changes made, once the caller has also given
// the student's or parent's name on it. Changes stay in test mode until ama_os.settings 'voice_change' = 'on' (Mark's OK).
import { ghl } from "./ghl.ts";
import { calendars, ghlSend } from "./trials.ts";
import { nameMatch } from "./voicepick.ts";
import { key as secretKey } from "./keys.ts";
import { sql } from "./amaos.ts";
const LOCATION = "mJHWOMMUzCTf7U6UVESA";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export type MyTrial = { id: string; cid: string; iso: string; loc: string; cls: string; calId: string; student: string; parent: string; names: string[]; multi: boolean };

/** 21 Dec 2026 (Tate: "can't get the change a trial to work, it can't find it"): GHL's old GET /contacts/?query= returns nothing for
 *  AMA's location, so no trial was ever found. Now: POST /contacts/search, the duplicate check by number, and the contacts on AMA OS's own
 *  trial bookings for this mobile, put together. Up to 10 contacts with this number. */
async function contactsFor(d9: string): Promise<Row[]> {
  const tok = await secretKey("GHL_TOKEN"), H = { Authorization: "Bearer " + tok, Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, byId = new Map<string, Row>();
  const add = (c: Row | undefined) => { const id = s(c?.id); if (id && !byId.has(id) && (!s(c!.phone) || s(c!.phone).replace(/\D/g, "").slice(-9) === d9)) byId.set(id, c!); };
  await Promise.all([
    fetch("https://services.leadconnectorhq.com/contacts/search", { method: "POST", headers: H, signal: AbortSignal.timeout(8000), body: JSON.stringify({ locationId: LOCATION, pageLimit: 20, query: d9 }) })
      .then(async (r) => { if (!r.ok) throw new Error("search " + r.status); ((await r.json()).contacts ?? []).forEach((c: Row) => { if (s(c.phone)) add(c); }); }),
    fetch("https://services.leadconnectorhq.com/contacts/search/duplicate?locationId=" + LOCATION + "&number=" + encodeURIComponent("+61" + d9), { headers: H, signal: AbortSignal.timeout(8000) })
      .then(async (r) => { if (!r.ok) throw new Error("duplicate " + r.status); add((await r.json()).contact); }),
    sql`select distinct data->>'Contact ID' as id from ama_os.mirror where source = 'Hub trial bookings' and not archived and right(regexp_replace(data->>'Mobile', '\D', '', 'g'), 9) = ${d9} and coalesce(data->>'Contact ID', '') <> '' limit 10`
      .then((rs) => rs.forEach((x) => { if (!byId.has(s(x.id))) byId.set(s(x.id), { id: s(x.id) }); })),
  ].map((p) => p.catch((e) => console.log("my trial contacts: " + String(e).slice(0, 120)))));
  const out = [...byId.values()].slice(0, 10);
  await Promise.all(out.map(async (c, i) => { if (s(c.firstName || c.lastName)) return; try { const d = await ghl("/contacts/" + s(c.id)); out[i] = { ...(d.contact ?? d), id: s(c.id) }; } catch { /* the trial's own title still names the student */ } }));
  return out;
}
/** Coming trials on any GHL contact with this mobile number, soonest first. */
export async function comingTrials(mobile: unknown): Promise<MyTrial[]> {
  const d9 = s(mobile).replace(/\D/g, "").slice(-9); if (d9.length < 9) return [];
  const found = await contactsFor(d9);
  const byId: Record<string, { loc: string; cls: string }> = {}; (await calendars()).forEach((c) => c.ids.forEach((id) => { byId[id] = { loc: c.loc, cls: c.cls }; }));
  const out: MyTrial[] = [], now = Date.now();
  for (const c of found) {
    const cid = s(c.id), first = s(c.firstName || c.firstNameRaw), last = s(c.lastName || c.lastNameRaw);
    for (const e of ((await ghl("/contacts/" + cid + "/appointments")).events ?? []) as Row[]) {
      const cal = byId[s(e.calendarId)]; if (!cal || e.deleted || /cancel|invalid|no-?show/i.test(s(e.appointmentStatus))) continue;
      const raw = s(e.startTime), st = new Date(raw.replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? "" : "+11:00")); if (isNaN(st.getTime()) || st.getTime() < now) continue;
      const title = s(e.title), student = title.includes(" - ") ? title.split(" - ")[0].trim() : "";
      out.push({ id: s(e.id), cid, iso: st.toISOString(), loc: cal.loc, cls: cal.cls, calId: s(e.calendarId), student, parent: first, names: [first, last, ...student.split(/\s*&\s*/)].filter(Boolean), multi: /\(([^()]+?) \d+ of \d+\)/.test(title) });
    }
  }
  return out.sort((a, b) => a.iso < b.iso ? -1 : 1);
}
/** Those the caller has named: the student's or parent's name matches (allowing for a misheard letter). */
export const named = (ts: MyTrial[], name: unknown) => ts.filter((t) => nameMatch(name, t.names));
/** Marks the appointment cancelled in GHL (it stays on the calendar as cancelled) with a note on the contact. */
export async function cancelTrial(t: MyTrial, when: string, why: string) {
  const r = await ghlSend("PUT", "/calendars/events/appointments/" + encodeURIComponent(t.id), { appointmentStatus: "cancelled", toNotify: false });
  if (r.code < 200 || r.code >= 300) return { ok: false, error: "GHL would not cancel it (" + r.code + "): " + r.body.slice(0, 160) };
  try { await ghlSend("POST", "/contacts/" + t.cid + "/notes", { body: "Trial cancelled by the family on the phone (AI receptionist): " + [t.student, t.loc, t.cls, when].filter(Boolean).join(", ") + "." + (why ? " Reason given: " + why : "") }); } catch { /* note only */ }
  return { ok: true };
}
