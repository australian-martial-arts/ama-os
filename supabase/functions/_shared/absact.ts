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

// 23 Dec 2026 (Mark: "keep moving across"): "Training, not signing in" pause and its undo (hub absNsiAction_), done by AMA OS: the pause list
// is the hub's ABS_NSI setting (queued as a setting change), and a line is added to each row's notes. No texts.
export async function absNsiNative(me: { name: string }, b: Row) {
  const W = await import("./wave1.ts"), H = await import("./hubset.ts");
  if (!(await H.hubSetReady("ABS_NSI"))) return null;
  const L = await W.absentList(me, { dry: true, noReplies: true }) as { items?: Row[] }, fam = (L.items ?? []).find((x) => s(x.rows) === s(b.rows));
  if (!fam) return { ok: false, error: "Could not find this family. Refresh and try again." };
  const NSI = { ...(((await H.hubSetting("ABS_NSI")) ?? {}) as Record<string, Row>) }, by = s(me.name).split(" ")[0], t = ymdOf(new Date());
  let line: string, until = "";
  if (b.undo) { delete NSI[s(fam.key)]; line = "Training, not signing in: pause removed by " + by; }
  else { until = ymdOf(new Date(Date.now() + 30 * 864e5)); NSI[s(fam.key)] = { until, by, at: new Date().toISOString().slice(0, 10), school: s(fam.school), names: ((fam.members as Row[]) ?? []).map((m) => s(m.name)) };
    line = "Training, not signing in: no texts or calls until " + until + ", flagged for Live attendance (by " + by + ")"; }
  for (const k of Object.keys(NSI)) if (s(NSI[k].until) < t) delete NSI[k];
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'ABS_NSI', '', 'prop', ${sql.json(NSI as never)}, ${me.name})`;
  const stampD = fmt(new Date(), { day: "numeric", month: "short" });
  for (const r of s(fam.rows).split(",").map(Number).filter((n) => n > 1)) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Absentees', ${String(r)}, '_row', 'append', ${sql.json({ Notes: " | " + stampD + " System: " + line } as never)}, ${me.name})`;
  return b.undo ? { ok: true } : { ok: true, until };
}

// 23 Dec 2026 (Mark: staff text buttons): the Absentees "Text" reply (staff type the words) and "Login reminder" (wording Mark approved
// 30 Oct 2026), sent by AMA OS through GHL as the hub did, each with its own switch in Messages.
const ABSLOGIN = {
  self: "Hi {first}, great to see you back at training. Just a reminder to check in when you arrive for each class so your attendance is recorded. If you have any trouble checking in, please let us know. AMA",
  parent: "Hi {parent}, great to see {child} back at training. Just a reminder for {child} to check in when arriving for each class so their attendance is recorded. If you have any trouble checking in, please let us know. AMA" };
async function absFam(me: { name: string }, rowsKey: unknown) {
  const W = await import("./wave1.ts"), L = await W.absentList(me, { dry: true, noReplies: true }) as { items?: Row[] };
  return (L.items ?? []).find((x) => s(x.rows) === s(rowsKey)) ?? null;
}
export async function absTextNative(me: { name: string }, b: Row, key = "abs:reply") {
  const text = s(b.text);
  if (!text) return { ok: false, error: "Type a message first." };
  if (text.length > 600) return { ok: false, error: "Keep it under 600 characters." };
  const fam = await absFam(me, b.rows); if (!fam || !s(fam.mobile)) return { ok: false, error: "Could not find this family. Refresh and try again." };
  const MC = await import("./msgcat.ts"); if (!(await MC.msgOn(key))) return { ok: false, error: "This text is switched off in Messages." };
  const S = await import("./send.ts"), r = await S.sendSms(fam.mobile, text);
  if (/no GHL contact/.test(r)) return { ok: false, error: "This family is not in GHL yet, so the text could not be sent." };
  if (r !== "sent") return { ok: false, error: "Not sent: " + r.slice(0, 120) };
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, body, status) values (${key + ":" + s(fam.key) + ":" + Date.now()}, 'abs', ${s(fam.key)}, ${key.split(":")[1]}, 'sms', ${s(fam.mobile)}, ${text}, 'sent')`.catch(() => {});
  return { ok: true };
}
export async function absLoginNative(me: { name: string }, b: Row) {
  const fam = await absFam(me, b.rows); if (!fam || !s(fam.mobile)) return { ok: false, error: "Could not find this family. Refresh and try again." };
  const kids = ((fam.members as Row[]) ?? []).map((m) => s(m.first) || s(m.name).split(" ")[0]);
  const child = kids.length > 1 ? kids.slice(0, -1).join(", ") + " and " + kids[kids.length - 1] : kids[0];
  const text = fam.adult ? ABSLOGIN.self.replace("{first}", kids[0]) : ABSLOGIN.parent.replace("{parent}", s(fam.parent).split(" ")[0]).split("{child}").join(child);
  return await absTextNative(me, { rows: b.rows, text }, "abs:login");
}
