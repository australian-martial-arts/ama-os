// 9 Dec 2026 (Mark): Hub links and the hub help, done by AMA OS (hub hubLinks_ and helpDocs_). Read only.
import { HELP_DOCS } from "./helpdocs.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "").trim();
const MG = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"];

export async function hubLinks(tab: Tab): Promise<Row> {
  const rows = (await tab("Hub links", "_row")).slice().sort((a, b) => a._row - b._row);
  const links = rows.filter((r) => s(r["Section"]) && s(r["Title"]) && s(r["Show"]).toUpperCase() !== "FALSE").map((r) => {
    const url = s(r["Link"]);
    return { s: s(r["Section"]), t: s(r["Type"]), title: s(r["Title"]), url: /^https?:\/\//i.test(url) ? url : "", note: s(r["Note"]), o: Number(r["Order"]) || 999 };
  }).sort((a, b) => a.o - b.o);
  return { ok: true, links };
}
export function helpDocs(who: { name: string }): Row {
  const mg = MG.includes(s(who.name).toLowerCase().split(" ")[0]);
  return { ok: true, docs: HELP_DOCS.filter((x) => x.d === "hub" || mg) };
}
