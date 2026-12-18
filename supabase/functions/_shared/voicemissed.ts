// 17 Dec 2026 (Tate): "a phone AI for if they miss a trial, to rebook". Who the AI may ring, and what it needs on the call.
// The hub still owns the same-evening "sorry we missed you" text and staff still have the Absent, rebook cards. The AI only rings a
// family who has not rebooked, has not been followed up by staff, and has not asked us to stop. One call per missed trial.
// Nothing rings unless ama_os.settings 'voice_missed_calls' = 'on' (Mark's OK); rebooking on the call is in test mode until
// 'voice_rebook' = 'on'. Calls are placed by a GHL workflow that starts from the tag below; AMA OS only adds the tag.
import { sql } from "./amaos.ts";
import { ghl } from "./ghl.ts";
import { ghlSend } from "./trials.ts";
import { rows as recRows } from "./holds.ts";
import { tab } from "./wave1.ts";
import { closedMap } from "./deputy.ts";
import { comingTrials } from "./voicetrial.ts";
import { callTime, d9, missedState } from "./voicepick.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const day = (v: unknown) => { const t = s(v); return /^\d{4}-\d{2}-\d{2}T/.test(t) ? ymd(new Date(t)) : t.slice(0, 10); };
export const CALL_TAG = "ai missed trial call", LOOKBACK = 14;

export type Missed = { id: string; cid: string; child: string; parent: string; mobile: string; school: string; cls: string; date: string; time: string; followed: boolean };
/** Trials marked Absent in the last two weeks, newest first. */
export async function missedRows(): Promise<Missed[]> {
  const from = ymd(new Date(Date.now() - LOOKBACK * 864e5));
  return (await recRows("trial_followups", "Trial follow-up") as Row[]).filter((r) => s(r["Attended"]) === "Absent" && day(r["Trial date"]) >= from)
    .map((r) => ({ id: s(r["Event ID"]), cid: s(r["Contact ID"]), child: s(r["Child"]), parent: s(r["Parent"]), mobile: s(r["Mobile"]), school: s(r["Location"]), cls: s(r["Class"]), date: day(r["Trial date"]), time: s(r["Trial time"]), followed: !!s(r["Followed up at"]) }))
    .sort((a, b) => a.date < b.date ? 1 : -1);
}
/** What the AI calls have already done: by trial (rung, result) and by mobile (asked us to stop). */
async function history() {
  const log = await sql`select act, input, result, at from ama_os.voice_calls where act in ('missedcall', 'missedresult') order by id` as Row[];
  const rung = new Set<string>(), result: Record<string, string> = {}, stop = new Set<string>();
  for (const x of log) { const i = (x.input ?? {}) as Row, r = (x.result ?? {}) as Row, ev = s(i.trial || r.trial);
    if (x.act === "missedcall" && r.ok) rung.add(ev); if (x.act === "missedresult") { if (ev) result[ev] = s(r.outcome); if (s(r.outcome) === "stop") stop.add(d9(i.mobile)); } }
  return { rung, result, stop };
}
/** The list for Mark and Tate: every missed trial and whether the AI may ring, with the reason when it may not. */
export async function missedList() {
  const [list, h, off, set] = await Promise.all([missedRows(), history(), closedMap(tab, (v) => ymd(new Date(s(v)))).catch(() => ({} as Record<string, string>)), sql`select key, value from ama_os.settings where key in ('voice_missed_calls', 'voice_rebook')`]);
  const enr = new Set((await sql`select data->>'Contact ID' as c from ama_os.mirror where source = 'Enrolments'` as Row[]).map((r) => s(r.c)).filter(Boolean)), out: Row[] = [];
  for (const m of list) {
    let coming = false, dnd = false, unsure = false; const pre = missedState({ ...m, today: ymd(new Date()), rung: h.rung.has(m.id), result: h.result[m.id] ?? "", stop: h.stop.has(d9(m.mobile)), enrolled: enr.has(m.cid), coming: false, dnd: false, unsure: false });
    if (pre.ok) { try { coming = (await comingTrials(m.mobile)).length > 0; const c = (await ghl("/contacts/" + m.cid)).contact as Row ?? {}; const ds = (c.dndSettings ?? {}) as Record<string, Row>; dnd = !!c.dnd || s(ds.Call?.status).toLowerCase() === "active"; } catch { unsure = true; } }
    const st = pre.ok ? missedState({ ...m, today: ymd(new Date()), rung: false, result: "", stop: false, enrolled: false, coming, dnd, unsure }) : pre;
    out.push({ ...m, can: st.ok, why: st.why });
  }
  const v = Object.fromEntries((set as Row[]).map((x) => [s(x.key), s(x.value)])), t = callTime(new Date(), off);
  return { ok: true, calls: v.voice_missed_calls === "on", rebook: v.voice_rebook === "on", timeOk: t.ok, timeWhy: t.why, list: out };
}
/** Start one call (Mark or Tate pressed the button): checks everything again, then adds the tag the GHL workflow starts from. */
export async function missedCall(who: string, id: string) {
  const L = await missedList(), m = L.list.find((x) => x.id === id); if (!m) return { ok: false, error: "That missed trial is no longer on the list." };
  if (!L.calls) return { ok: false, error: "AI calls are switched off." }; if (!L.timeOk) return { ok: false, error: L.timeWhy }; if (!m.can) return { ok: false, error: s(m.why) };
  // Recorded before the tag goes on, so a double press can never ring a family twice
  const won = await sql`insert into ama_os.voice_calls (act, input, result) select 'missedcall', ${sql.json({ trial: id, mobile: m.mobile, by: who } as never)}, ${sql.json({ ok: true, trial: id } as never)} where not exists (select 1 from ama_os.voice_calls where act = 'missedcall' and input->>'trial' = ${id} and result->>'ok' = 'true') returning id`;
  if (!won.length) return { ok: false, error: "Already rung about this trial." };
  const r = await ghlSend("POST", "/contacts/" + s(m.cid) + "/tags", { tags: [CALL_TAG] });
  if (r.code < 200 || r.code >= 300) { await sql`update ama_os.voice_calls set result = ${sql.json({ ok: false, trial: id, error: r.code } as never)} where id = ${won[0].id}`; return { ok: false, error: "GHL would not start the call (" + r.code + ")." }; }
  return { ok: true };
}
