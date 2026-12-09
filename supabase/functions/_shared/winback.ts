// 9 Dec 2026 (Mark): the win-back list done by AMA OS (hub winback_): families who plan to come back, adding one (from a cancellation
// card) and recording the outcome. Saved on the hub's "Win-back" tab through the outbox. The reminder text a week before still
// goes from the hub (it reads the same tab).
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney", TAB = "Win-back";
const OFFER = "Resume now and the joining fee is waived!";
const OUTCOMES = ["Booked back in", "Not yet - call again in a month", "Not coming back"];
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
/** The moment it is hh:00 on day `day` in Sydney. */
function syd(day: string, hh = 0) {
  const guess = new Date(day + "T" + String(hh).padStart(2, "0") + ":00:00Z");
  const off = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime(); };
  return new Date(guess.getTime() - off(new Date(guess.getTime() - off(guess))));
}
const addMonths = (day: string, n: number) => { const [y, m, d] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, d)).toISOString().slice(0, 10); };
const nice = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d).replace(/,/g, "");
const when = (v: unknown) => { const x = v && typeof v === "object" ? s((v as Row).$date) : s(v); const d = new Date(x); return isNaN(d.getTime()) ? null : d; };

async function rows(tab: Tab) {
  const t: Row[] = [...await tab(TAB, "ID")];
  for (const p of await sql`select record_id, op, fields from ama_os.hub_outbox where tab = ${TAB} and done_at is null and op in ('add', 'set') order by id`) {
    const f = p.fields as Row;
    if (p.op === "add") { if (!t.some((r) => s(r["ID"]) === s(f["ID"]))) t.push({ ...f }); }
    else { const r = t.find((x) => s(x["ID"]) === s(p.record_id)); if (r && !r._row) Object.assign(r, f); } // mirror rows already have pending sets laid on
  }
  return t.filter((r) => s(r["ID"]));
}
const out = (r: Row) => { const by = when(r["Back by"]);
  return { id: s(r["ID"]), family: s(r["Family"]), mobile: s(r["Mobile"]), students: s(r["Students"]), school: s(r["School"]), cx: s(r["Cancellation ID"]),
    by: by ? nice(by) : "", t: by ? by.getTime() : 0, sent: r["Reminder sent at"] ? "Reminder text sent" : "", addedBy: s(r["Added by"]), note: s(r["Notes"]).slice(-300), offer: OFFER }; };

export async function winback(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  const op = s(b.op || "list"), me = s(who.name || "Staff"), today = ymd(new Date()), sod = syd(today);
  const q = (o: string, id: string, f: Row) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${id}, 'ID', ${o}, ${sql.json(f as never)}, ${me})`;
  if (op === "add") {
    const family = s(b.family).trim().slice(0, 80); if (!family) return { ok: false, error: "No family name on this card." };
    let by: Date;
    if (b.date) by = syd(s(b.date).slice(0, 10), 9);
    else { const m = parseInt(s(b.months), 10); if (!(m > 0 && m <= 12)) return { ok: false, error: "Choose when they plan to come back." }; by = syd(addMonths(today, m)); }
    if (isNaN(by.getTime()) || by.getTime() < sod.getTime()) return { ok: false, error: "Choose a date in the future." };
    const note = s(b.note).trim().slice(0, 300), cx = s(b.cx).slice(0, 30);
    const open = cx ? (await rows(tab)).find((r) => !r["Outcome"] && s(r["Cancellation ID"]) === cx) : null;
    if (open) {
      const f: Row = { "Back by": { $date: by.toISOString() } }; if (note) f["Notes"] = (s(open["Notes"]) ? s(open["Notes"]) + "\n" : "") + me + ": " + note;
      await q("set", s(open["ID"]), f); return { ok: true, updated: true, by: nice(by) };
    }
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const id = "W" + p.year + p.month + p.day + p.hour + p.minute + p.second;
    await q("add", id, { "ID": id, "Added at": { $date: new Date().toISOString() }, "Added by": me, "Family": family, "Mobile": s(b.mobile).slice(0, 20), "Students": s(b.students).slice(0, 120),
      "School": s(b.school).slice(0, 30), "Cancellation ID": cx, "Back by": { $date: by.toISOString() }, "Reminder sent at": "", "Outcome": "", "Outcome by": "", "Outcome at": "", "Notes": note ? me + ": " + note : "" });
    return { ok: true, id, by: nice(by) };
  }
  if (op === "done") {
    const r = (await rows(tab)).find((x) => s(x["ID"]) === s(b.id)); if (!r) return { ok: false, error: "Not found." };
    const oc = s(b.outcome); if (!OUTCOMES.includes(oc)) return { ok: false, error: "Choose an outcome." };
    const [, mm, dd] = today.split("-").map(Number), note = s(b.note).trim().slice(0, 300);
    const notes = (s(r["Notes"]) ? s(r["Notes"]) + "\n" : "") + me + " " + dd + "/" + mm + ": " + oc + (note ? " - " + note : "");
    if (/call again/i.test(oc)) await q("set", s(r["ID"]), { "Back by": { $date: syd(addMonths(today, 1)).toISOString() }, "Notes": notes });
    else await q("set", s(r["ID"]), { "Outcome": oc, "Outcome by": me, "Outcome at": { $date: new Date().toISOString() }, "Notes": notes });
    return { ok: true };
  }
  const eod = sod.getTime() + 864e5;
  const items = (await rows(tab)).filter((r) => !r["Outcome"]).map(out).sort((a, c) => a.t - c.t).map((x) => ({ ...x, due: x.t && x.t < eod }));
  return { ok: true, items, sendOn: true, outcomes: OUTCOMES };
}
export async function winbackReady() { return (await sql`select 1 from ama_os.mirror_runs where source = ${TAB} limit 1`).length > 0; }
