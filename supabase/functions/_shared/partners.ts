// 9 Dec 2026 (Mark): Community partners done by AMA OS (hub partners_): the list of schools, clubs and businesses AMA works with,
// and adding or changing one. Saved on the hub's "Community partners" tab through the outbox.
import { sql } from "./amaos.ts";
import { day } from "./wave1.ts";
import { meta } from "./deputy.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"]; // hub MGMT.viewers
const TYPES = ["Primary school", "High school", "Childcare / preschool", "OSHC", "Sports club", "Local business", "Council / community", "Other"];
const STATUS = ["Idea", "Contacted", "Meeting booked", "Active partner", "Not now"];
const TAB = "Community partners";

async function rows(tab: Tab) {
  const t: Row[] = [...await tab(TAB, "Id")];
  const pend = await sql`select record_id, op, fields from ama_os.hub_outbox where tab = ${TAB} and done_at is null and op in ('add', 'set') order by id`;
  let next = t.reduce((m, r) => Math.max(m, Number(r._row) || 0), 1) + 1;
  for (const p of pend) {
    const f = p.fields as Row;
    if (p.op === "add") { if (!t.some((r) => s(r["Id"]) === s(f["Id"]))) t.push({ ...f, _row: next++ }); }
    else { const r = t.find((x) => s(x["Id"]) === s(p.record_id)); if (r) Object.assign(r, f); }
  }
  return t.map((r) => ({ row: Number(r._row), id: s(r["Id"]), name: s(r["Name"]), type: s(r["Type"]), school: s(r["School"]), contact: s(r["Contact"]), reach: s(r["Phone or email"]),
    last: day(r["Last touch"]), next: s(r["Next step"]), nextAt: day(r["Next date"]), status: s(r["Status"]) || "Idea", notes: s(r["Notes"]), by: s(r["Updated by"]) })).filter((x) => x.id);
}

export async function partners(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  if (!VIEW.includes(s(who.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Management and marketing only." };
  const act = s(b.act || "list");
  if (act === "list") {
    const [list, m] = await Promise.all([rows(tab), meta()]);
    return { ok: true, list, types: TYPES, status: STATUS, schools: m.units.map((u) => u.school).filter((x, i, a) => a.indexOf(x) === i) };
  }
  if (act === "save") {
    const name = s(b.name).trim().slice(0, 120); if (!name) return { ok: false, error: "Add the partner name." };
    const ok = (x: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(x)) ? s(x) : "";
    const f: Row = { "Name": name, "Type": s(b.type), "School": s(b.school), "Contact": s(b.contact).slice(0, 120), "Phone or email": s(b.reach).slice(0, 160), "Last touch": ok(b.last),
      "Next step": s(b.next).slice(0, 300), "Next date": ok(b.nextAt), "Status": STATUS.includes(s(b.status)) ? s(b.status) : "Idea", "Notes": s(b.notes).slice(0, 2000),
      "Updated by": s(who.name), "Updated at": { $date: new Date().toISOString() } };
    const ex = b.id ? (await rows(tab)).find((x) => x.id === s(b.id)) : null;
    if (ex) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${ex.id}, 'Id', 'set', ${sql.json(f as never)}, ${who.name})`;
    else { const id = "CP" + Date.now().toString(36).toUpperCase();
      await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${id}, 'Id', 'add', ${sql.json({ "Id": id, ...f } as never)}, ${who.name})`; }
    return { ok: true };
  }
  return { ok: false, error: "Unknown partners action." };
}
export async function partnersReady() { return (await sql`select 1 from ama_os.mirror_runs where source = ${TAB} limit 1`).length > 0; }
