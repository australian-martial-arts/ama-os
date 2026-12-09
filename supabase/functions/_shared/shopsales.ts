// 9 Dec 2026 (Mark): the Sell screen's sales list done by AMA OS (hub shopSales_): the last 14 days of shop sales. While a recent sale
// is still waiting for payment the hub answers instead, because it checks Stripe and finishes the sale (stock, GHL note).
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const LOCS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
const ms = (v: unknown) => { if (!v) return 0; const t = new Date(s(v)).getTime(); return isNaN(t) ? 0 : t; };

export async function shopSales(who: { name: string }, tab: Tab): Promise<Row | null> {
  const st = (await tab("Hub staff", "Name")).find((x) => s(x["Name"]).trim().toLowerCase() === s(who.name).trim().toLowerCase());
  if (s(st?.["Role"]).trim().toLowerCase() === "instructor") return { ok: false, error: "Not available on the instructor view." };
  const all = await tab("Shop sales", "Sale ID"), cut = Date.now() - 14 * 864e5;
  const rows = all.filter((r) => r["Created"] && ms(r["Created"]) > cut);
  if (rows.some((r) => s(r["Status"]) === "Pending" && Date.now() - ms(r["Created"]) < 3 * 3600000)) return null; // the hub checks Stripe
  const out = rows.map((r) => { let lines: unknown[] = []; try { lines = JSON.parse(s(r["Lines"]) || "[]"); } catch { /* */ }
    return { id: s(r["Sale ID"]), t: ms(r["Created"]), staff: s(r["Staff"]), loc: s(r["Location"]), family: s(r["Family"]), mobile: s(r["Mobile"]), items: s(r["Items"]), lines,
      total: Number(r["Total"]) || 0, gst: Number(r["GST"]) || 0, status: s(r["Status"]), paidAt: ms(r["Paid at"]) }; }).sort((a, b) => b.t - a.t).slice(0, 60);
  return { ok: true, keyReady: all.some((r) => s(r["Session ID"])), isMark: s(who.name).trim().split(/\s+/)[0].toLowerCase() === "mark", locs: LOCS, sales: out };
}
export async function shopReady() { return (await sql`select 1 from ama_os.mirror_runs where source = 'Shop sales' limit 1`).length > 0; }
