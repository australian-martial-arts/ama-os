// 17 Dec 2026 (Tate): the AI receptionist finds a caller's coming trial by their mobile number, and moves or cancels it.
// The number alone only says that a booking exists: the details are read out, and changes made, once the caller has also given
// the student's or parent's name on it. Changes stay in test mode until ama_os.settings 'voice_change' = 'on' (Mark's OK).
import { ghl } from "./ghl.ts";
import { calendars, ghlSend } from "./trials.ts";
import { nameMatch } from "./voicepick.ts";
const LOCATION = "mJHWOMMUzCTf7U6UVESA";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export type MyTrial = { id: string; cid: string; iso: string; loc: string; cls: string; calId: string; student: string; parent: string; names: string[]; multi: boolean };

/** Coming trials on any GHL contact with this mobile number, soonest first. */
export async function comingTrials(mobile: unknown): Promise<MyTrial[]> {
  const d9 = s(mobile).replace(/\D/g, "").slice(-9); if (d9.length < 9) return [];
  const found = (((await ghl("/contacts/", { locationId: LOCATION, query: d9, limit: "20" })).contacts ?? []) as Row[]).filter((c) => s(c.phone).replace(/\D/g, "").slice(-9) === d9).slice(0, 10); // 20 Dec 2026: it stopped at 4, so a family with several contacts could have a trial she couldn't see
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
