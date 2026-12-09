// 9 Dec 2026 (Mark): "Last recommendation for this family" done by AMA OS (hub recLast_), from the Recommendations tab AMA OS keeps.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const key = (m: unknown) => s(m).replace(/\D/g, "").slice(-9);
const at = (v: unknown) => { const d = new Date(s(v)); if (!v || isNaN(d.getTime())) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}, ${p.hour}:${p.minute}${s(p.dayPeriod).toUpperCase()}`; };

export async function recLast(b: Row, tab: Tab): Promise<Row> {
  const m = key(b.mobile); if (m.length < 9) return { ok: false, error: "This family has no mobile in the hub." };
  const rows: Row[] = [...await tab("Recommendations", "Ref")];
  for (const p of await sql`select fields from ama_os.hub_outbox where tab = 'Recommendations' and op = 'add' and done_at is null order by id`) rows.push(p.fields as Row);
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i]; if (key(r["Mobile"]) !== m) continue;
    let snap = null; try { const x = s(r["Snapshot"]); snap = x ? JSON.parse(x) : null; } catch { /* */ }
    const la = r["Logged at"] && typeof r["Logged at"] === "object" ? (r["Logged at"] as Row).$date : r["Logged at"];
    return { ok: true, found: true, snap, at: at(la), by: s(r["Staff member"] || r["Logged by"]), first: s(r["Parent first"]), last: s(r["Parent last"]), email: s(r["Email"]), loc: s(r["Location"]), mobile: s(r["Mobile"]) };
  }
  return { ok: true, found: false };
}
export async function reclastReady() { return (await sql`select 1 from ama_os.mirror_runs where source = 'Recommendations' limit 1`).length > 0; }
