// 22 Dec 2026 (Tate: "have these autoconfirm from call transcript"): an online trial booking shows "To confirm" until someone confirms it.
// After AMA OS reads a call (callai.ts), if that family has an upcoming online trial still to confirm, a short AI check asks whether the
// family confirmed it on the call. If yes, it is marked confirmed exactly as the Confirm button does: a "(confirmed: …)" row in the hub's
// Hub trial bookings tab (through the outbox) and a note on their contact in GHL. Nothing is sent to the family.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";
import { trialEventsRecent } from "./ghl.ts";
import { ghlSend } from "./trials.ts";
import { tab } from "./wave1.ts";

type Line = { ch?: number; text: string; w?: string };
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const when = (t: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(t).replace(",", "") + ", " +
  new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(t).replace(/\s/g, "").toLowerCase();

const ASK = "You read the transcript of a phone call between AMA (Australian Martial Arts, a martial arts school in Sydney) and a family. " +
  "Lines marked A are AMA (staff or the AI receptionist Kate), C the caller, R a recorded message. The family has a free trial class booked (details below). " +
  "Decide whether, on this call, the family confirmed they are coming to that trial: they said yes, they'll be there, see you then, or they booked it on this call. " +
  "Not confirmed: voicemail or no real conversation, they only asked questions, they were unsure, they wanted to move it to another day or time, or they cancelled. " +
  "Reply with JSON only: {\"confirmed\": true or false, \"why\": \"a few words\"}.";

export async function trialConfirmFromCall(c: { callId: string; at: unknown; contactId: string; staff: string }, lines: Line[]): Promise<string> {
  if (!c.contactId || !lines.length) return "";
  const callAt = new Date(s(c.at)).getTime(); if (!callAt) return "";
  const evs = (await trialEventsRecent()).filter(({ e }) => { const t = new Date(e.startTime).getTime(); return e.contactId === c.contactId && t > callAt && t < callAt + 8 * 864e5 && t > Date.now(); });
  if (!evs.length) return "";
  const book = await tab("Hub trial bookings", "Event ID").catch(() => [] as Record<string, unknown>[]);
  const have = new Set(book.map((r) => s(r["Event ID"])));
  const todo = evs.filter(({ e }) => !have.has(e.id)); // only online bookings still "To confirm" (no row in the hub's bookings tab)
  if (!todo.length) return "";
  const k = await key("ANTHROPIC_API_KEY"); if (!k) return "";
  const trialTxt = todo.map(({ loc, e }) => "- " + s(e.title) + " at AMA " + loc + ", " + when(new Date(e.startTime).getTime())).join("\n");
  const text = "Call on " + when(callAt) + ".\nTrial booked:\n" + trialTxt + "\n\nTranscript:\n" + lines.map((l) => (l.w === "s" ? "A" : l.w === "c" ? "C" : l.w === "x" ? "R" : "?") + ": " + l.text).join("\n").slice(0, 20000);
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(60000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json", "x-ama-use": "calls:trial", "x-ama-ref": c.callId },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1500, system: ASK, messages: [{ role: "user", content: text }] }) });
  const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[] };
  if (!r.ok) return "trial check AI " + r.status;
  const out = (j.content ?? []).filter((x) => x.type === "text").map((x) => s(x.text)).join("");
  let v: { confirmed?: boolean; why?: string } = {}; try { const m = out.match(/\{[\s\S]*\}/); v = JSON.parse(m ? m[0] : out); } catch { return "trial check unreadable"; }
  if (v.confirmed !== true) return "trial not confirmed (" + s(v.why).slice(0, 60) + ")";
  const by = (s(c.staff) || "Staff") + " on a call";
  for (const { loc, e } of todo) {
    const w = when(new Date(e.startTime).getTime()), kids = s(e.title).replace(/ - .+ trial$/i, "");
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Hub trial bookings', ${e.id}, 'Event ID', 'add',
      ${sql.json({ "Booked at": { $date: new Date().toISOString() }, "Booked by": by + " (confirmed: phone call)", "Contact ID": c.contactId, Child: kids, School: loc, Trial: w } as never)}, 'AMA OS (call)')`;
    await ghlSend("POST", "/contacts/" + c.contactId + "/notes", { body: "Trial confirmed on a phone call (" + loc + ", " + w + "). AMA OS read the call and marked it confirmed" + (s(c.staff) ? " (" + s(c.staff) + " on the call)" : "") + "." }).catch(() => {});
  }
  return "trial confirmed x" + todo.length;
}
