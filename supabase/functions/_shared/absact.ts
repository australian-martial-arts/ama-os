// 12 Dec 2026 (Mark: "keep going"): Absent follow-up actions done by AMA OS (hub absActionRaw_), written to the Absentees tab through the
// outbox by sheet row. The family texts these actions used to send (no answer, return class booked) are switched off in the hub (ABS.sendOn
// false since 7 Dec, Mark: "we miss you" texts stay off), so AMA OS sends none either and notes it the same way the hub does.
import { sql } from "./amaos.ts";
import { ABSC, tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const dateOf = (v: unknown) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00+11:00`) : null; };
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(d).replace(/,/g, "");
const INSTR = (role: string) => role.trim().toLowerCase() === "instructor";
const OUT = [...(ABSC as unknown as { outcomes: { k: string; t: string }[] }).outcomes];
const REASONS = (ABSC as unknown as { reasons: { k: string; t: string }[] }).reasons, SAVES = (ABSC as unknown as { saves: string[] }).saves;

export async function absActionNative(me: { name: string; role?: string }, b: Row) {
  const all = await tab("Absentees", "_row"), byRow = new Map(all.map((r) => [r._row, r]));
  const rows = s(b.rows).split(",").map(Number).filter((n) => n > 1 && byRow.has(n));
  if (!rows.length) return { ok: false, error: "Nothing to update. Refresh and try again." };
  const act = s(b.act), note = s(b.note).slice(0, 300), stampD = fmt(new Date(), { day: "numeric", month: "short" });
  const reason = REASONS.find((x) => x.k === b.reason), save = SAVES.includes(s(b.save)) ? s(b.save) : "";
  const stage = (ABSC as unknown as { stages: { k: string }[] }).stages.find((x) => x.k === b.stage);
  if (INSTR(s(me.role)) && !["video", "seen"].includes(act)) return { ok: false, error: "Not available on the instructor view." };
  const q = (row: number, f: Row) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Absentees', ${String(row)}, '_row', 'set', ${sql.json(f as never)}, ${me.name})`;
  let st: string | null = null, out = "", logText = "", stageDone = stage ? stage.k : "", retDate = "";
  if (act === "noanswer") { st = ""; logText = "No answer"; }
  else if (act === "video") { st = ""; logText = "Video sent"; stageDone = "video"; }
  else if (act === "seen") { st = "Closed"; out = "Back (seen in class)"; logText = "Seen back in class"; }
  else if (act === "callback") { const d = dateOf(b.date); if (!d) return { ok: false, error: "Pick the call-back date first." }; st = "Call back " + ymdOf(d); logText = "Call back " + fmt(d, { day: "numeric", month: "short" }); stageDone = ""; }
  else if (act === "booked") {
    const d = dateOf(b.date); if (!d) return { ok: false, error: "Pick the day of their return class first." };
    if (!reason) return { ok: false, error: "Pick why they stopped coming first." };
    st = "Return booked " + ymdOf(d); retDate = ymdOf(d); logText = "Return class booked " + fmt(d, { weekday: "short", day: "numeric", month: "short" });
  } else if (act === "came") { st = "Closed"; out = "Back (return class)"; logText = "Came to their return class"; }
  else if (act === "nocame") { st = "Call back " + ymdOf(new Date()); logText = "Did not come to the return class"; stageDone = ""; }
  else if (act === "close") { st = "Closed"; out = "No response"; logText = "Closed: no response"; }
  else if (act === "fixed") { for (const r of rows) await q(r, { Status: "EFC fixed " + ymdOf(new Date()) + " by " + me.name }); return { ok: true }; }
  else {
    const o = OUT.find((x) => x.k === act); if (!o) return { ok: false, error: "Unknown action" };
    if (o.k === "other" && !note) return { ok: false, error: "Write what happened in the notes box first." };
    if ((o.k === "hold" || o.k === "cancel") && !reason) return { ok: false, error: "Pick why they stopped coming first." };
    st = "Closed"; out = o.k === "efc" ? "EFC record wrong" : o.t; logText = o.t;
  }
  let line = stampD + " " + me.name + ": " + logText + (reason ? " (" + reason.t + ")" : "") + (save ? " [offered: " + save + "]" : "") + (note ? " - " + note : "");
  if (act === "noanswer" || act === "booked") line += " | " + stampD + " System: " + (act === "noanswer" ? "No-answer" : "Booking confirmation") + " text texts switched off"; // as the hub notes it
  for (const r of rows) {
    const v = byRow.get(r)!, f: Row = { Notes: s(v["Notes"]) + " | " + line, "Handled by": me.name };
    if (st !== null) f.Status = st; if (out) f.Outcome = out; if (stageDone) f["Stage done"] = stageDone; if (reason) f.Reason = reason.t; if (retDate) f["Return date"] = retDate;
    await q(r, f);
  }
  return { ok: true };
}
