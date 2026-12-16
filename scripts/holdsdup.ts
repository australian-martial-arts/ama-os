// 16 Dec 2026 (Mark: "there are duplicates appearing in the holds in the OS. please check holds and cancels for duplicates and fix it").
// Read-only: finds hold and cancel requests logged more than once for the same family and shows how each pair differs
// (ids, status, dates, who logged it, which fields differ). No names or numbers are printed.
import { sql } from "../supabase/functions/_shared/amaos.ts";
const s = (v: unknown) => String(v ?? "").trim();
for (const [t, a, b] of [["holds", "Freeze starts", "Freeze ends"], ["cancellations", "Last class", "Notice ends"]] as const) {
  const rows = await sql`select id, data from ama_os.${sql(t)}`;
  const fam = new Map<string, Record<string, unknown>[]>();
  for (const r of rows) { const d = r.data as Record<string, unknown>; const st = s(d.Status);
    if (/declin|withdrawn|test|^saved/i.test(st)) continue;
    const k = s(d["Account holder"]).toLowerCase() + "|" + s(d.Mobile).replace(/\D/g, "").slice(-9); (fam.get(k) ?? fam.set(k, []).get(k)!).push({ id: r.id, ...d }); }
  let n = 0;
  for (const list of fam.values()) { if (list.length < 2) continue; n++;
    const keys = [...new Set(list.flatMap((x) => Object.keys(x)))].filter((k) => k !== "id");
    const diff = keys.filter((k) => new Set(list.map((x) => s(x[k]))).size > 1);
    console.log("DUP " + t + " " + list.map((x) => s(x.id) + " [" + s(x.Status) + "] logged " + s(x["Logged at"]).slice(0, 16) + " by " + s(x["Taken by"]).split(" ")[0] + " " + a + " " + s(x[a]).slice(0, 10) + " " + b + " " + s(x[b]).slice(0, 10) + " students-same=" + (s(x.Students) === s(list[0].Students))).join("  ||  ") + "  differ: " + diff.join(", "));
  }
  console.log("DUP " + t + " families with more than one open request: " + n);
}
Deno.exit(0);
