// 8 Dec 2026 (Mark): small staff actions done by AMA OS: training access requests (ask, see mine, Mark's decision) and family notes.
// Training requests are saved on the hub's "Training requests" tab through the outbox; family notes go straight onto the GHL contact.
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const PROGRAMS: Record<string, string> = { academy: "Instructor Academy", saleslab: "Sales Lab", ldcurr: "Little Dragons Curriculum", ldres: "Little Dragons Instructor Resources", onboard: "Staff Onboarding 2026" };

/** The Training requests tab plus requests made in AMA OS not yet copied across. */
async function trainRows(tab: Tab) {
  const rows: Row[] = await tab("Training requests", "Request ID");
  const have = new Set(rows.map((r) => s(r["Request ID"])));
  for (const p of await sql`select record_id, fields from ama_os.hub_outbox where tab = 'Training requests' and op = 'add' and done_at is null order by id`) if (!have.has(s(p.record_id))) rows.push(p.fields as Row);
  return rows;
}
export async function trainMine(who: { name: string }, tab: Tab) {
  const out: Record<string, string> = {}; (await trainRows(tab)).forEach((r) => { if (s(r["Name"]) === s(who.name)) out[s(r["Program"])] = s(r["Status"]); });
  return { ok: true, status: out };
}
export async function trainReq(who: { name: string; role?: string }, b: Row, tab: Tab) {
  const prog = PROGRAMS[s(b.program)]; if (!prog) return { ok: false, error: "Choose a program." };
  const mine = (await trainRows(tab)).find((r) => s(r["Name"]) === s(who.name) && r["Program"] === prog && r["Status"] !== "not now");
  if (mine) return { ok: true, already: true, status: mine["Status"] };
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const id = "TR" + p.year + p.month + p.day + p.hour + p.minute + p.second;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Training requests', ${id}, 'Request ID', 'add',
    ${sql.json({ "Requested at": { $date: new Date().toISOString() }, "Request ID": id, Name: who.name, Role: s(who.role), Program: prog, Status: "requested", "Decided by": "", "Decided at": "" } as never)}, ${who.name})`;
  return { ok: true, id, status: "requested" };
}
export async function trainDecide(who: { name: string }, b: Row, tab: Tab) {
  if (s(who.name).trim().split(" ")[0].toLowerCase() !== "mark") return { ok: false, error: "Only Mark gives training access." };
  const r = (await trainRows(tab)).find((x) => s(x["Request ID"]) === s(b.id)); if (!r) return { ok: false, error: "Request not found." };
  const pendingAdd = !(r as Row)._row;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Training requests', ${s(b.id)}, 'Request ID', 'set',
    ${sql.json({ Status: b.yes === false || b.yes === "no" ? "not now" : "given", "Decided by": who.name, "Decided at": { $date: new Date().toISOString() } } as never)}, ${who.name})`;
  if (pendingAdd) { /* the request itself is still queued: the decision is queued after it, so the hub applies both in order */ }
  return { ok: true };
}
/** A note on the family's GHL contact (hub famNote_). */
export async function famNote(who: { name: string }, b: Row) {
  const cid = s(b.cid).replace(/[^A-Za-z0-9]/g, ""), text = s(b.text).trim().slice(0, 2000);
  if (!cid) return { ok: false, error: "This family is not linked to a GHL contact yet." };
  if (!text) return { ok: false, error: "Write a note first." };
  const r = await fetch("https://services.leadconnectorhq.com/contacts/" + cid + "/notes", { method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ body: text + "\n\n(" + who.name + ", AMA OS)" }) });
  return r.ok ? { ok: true } : { ok: false, error: "GHL did not save the note." };
}
