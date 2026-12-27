// 9 Dec 2026 (Mark): Upgrades and downgrades done by AMA OS (hub moves_): the list of membership changes spotted in EFC, the reason
// (Cost, Time or schedule ...) and "Checked", with notes. Saved on the hub's "Membership moves" tab through the outbox.
// "Check this family again" and the revenue view still go to the hub (they read EFC subscriptions there).
import { sql } from "./amaos.ts";
import { AU } from "./au.ts";
import { hubSetting } from "./deputy.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"];
const REASONS = ["Cost", "Time or schedule", "Too many activities", "Injury or health", "Losing interest", "Moving away", "Other"];
const SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const first = (n: unknown) => { const f = s(n).trim().split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };

export async function moves(who: { name: string }, b: Row, tab: Tab): Promise<Row | null> {
  if (!VIEW.includes(s(who.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Management only." };
  const act = s(b.act || "list");
  if (act === "recheck" || act === "revenue") return await (await import("./efcuse.ts")).movesScreen(act, b); // AMA OS once it owns efc_use (27 Dec 2026), else the hub
  const rows = await tab("Membership moves", "Move ID");
  if (act === "reason" || act === "checked") {
    const r = [...rows].reverse().find((x) => s(x["Move ID"]) === s(b.id)); if (!r) return { ok: false, error: "Not found." };
    const note = s(b.note).trim().slice(0, 300), now = { $date: new Date().toISOString() }, f: Row = {};
    if (act === "reason") { const why = s(b.reason).slice(0, 40); f["Reason"] = why; f["Reason by"] = who.name; f["Reason at"] = why ? now : ""; }
    else { f["Checked by"] = b.undo ? "" : who.name; f["Checked at"] = b.undo ? "" : now; }
    await sql.begin(async (tx) => {
      await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Membership moves', ${s(b.id)}, 'Move ID', 'set', ${tx.json(f as never)}, ${who.name})`;
      if (note) await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Membership moves', ${s(b.id)}, 'Move ID', 'append', ${tx.json({ Notes: (s(r["Notes"]) ? "\n" : "") + note + " (" + first(who.name) + ")" } as never)}, ${who.name})`;
    });
    return { ok: true };
  }
  const n = (v: unknown) => Number(v || 0);
  const items = rows.filter((r) => r["Move ID"]).map((r) => {
    const at = r["Spotted at"] ? new Date(s(r["Spotted at"])) : null;
    return { id: s(r["Move ID"]), at: at ? at.getTime() : 0, when: at ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(at).replace(",", "") : "", school: s(r["School"]), student: s(r["Student"]), parent: s(r["Parent"]),
      mobile: s(r["Mobile"]), type: s(r["Type"]), from: s(r["From"]), to: s(r["To"]), before: n(r["Weekly $ before"]), after: n(r["Weekly $ after"]),
      change: n(r["Weekly $ change"]), cb: s(r["Classes/wk before"]), ca: s(r["Classes/wk after"]), form: s(r["Form"]), agreement: s(r["Agreement"]),
      reason: s(r["Reason"]), reasonBy: s(r["Reason by"]), checkedBy: s(r["Checked by"]), notes: s(r["Notes"]) };
  }).reverse();
  const sv = s((await hubSetting(tab, "MOVES_SINCE")).v);
  const since = sv ? AU({ timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(+sv)) : "";
  return { ok: true, items, reasons: REASONS, schools: SCHOOLS, since };
}
export async function movesReady() { return (await sql`select 1 from ama_os.mirror_runs where source = 'Membership moves' limit 1`).length > 0; }
