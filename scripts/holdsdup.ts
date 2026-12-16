// 16 Dec 2026 (Mark: "there are duplicates appearing in the holds ... check holds and cancels for duplicates and fix it").
// Read-only detail on the pairs: students (counted, and how many are the same), dates, stages, links between them. No names printed.
import { sql } from "../supabase/functions/_shared/amaos.ts";
const s = (v: unknown) => String(v ?? "").trim();
const kids = (v: unknown) => s(v).split(/,|&|\band\b|\//i).map((x) => x.trim().toLowerCase().split(/\s+/)[0]).filter(Boolean);
const PAIRS: [string, string, string][] = [["holds", "H8960", "H6140"], ["holds", "H3916", "H6646"], ["holds", "H4420", "H4726"], ["holds", "H9270", "H4556"], ["cancellations", "C1361", "C7001"], ["holds", "H8796", "H3164"]];
for (const [t, a, b] of PAIRS) {
  const r = await sql`select id, data from ama_os.${sql(t)} where id in (${a}, ${b})`; const A = r.find((x) => x.id === a)?.data as Record<string, unknown>, B = r.find((x) => x.id === b)?.data as Record<string, unknown>;
  if (!A || !B) { console.log("PAIR " + a + " " + b + " missing"); continue; }
  const ka = kids(A.Students), kb = kids(B.Students), same = ka.filter((k) => kb.includes(k)).length;
  const f = (d: Record<string, unknown>) => JSON.stringify({ st: s(d.Status), logged: s(d["Logged at"]).slice(0, 10), by: s(d["Taken by"]).split(" ")[0], from: s(d["Freeze starts"] || d["Last class"]).slice(0, 10), to: s(d["Freeze ends"] || d["Notice ends"]).slice(0, 10),
    weeks: s(d.Weeks), signed: s(d["Signed at"]).slice(0, 10), efc: s(d["EFC actioned at"]).slice(0, 10), extends: s(d.Extends), extBy: s(d["Extended by"]), reason: s(d.Reason), school: s(d["Trains at"]), kids: kids(d.Students).length, wanted: s(d["Wanted last class"]).slice(0, 10), notice: s(d["Notice email received"]).slice(0, 10), email_same: s(A.Email).toLowerCase() === s(B.Email).toLowerCase() });
  console.log("PAIR " + a + " " + f(A) + " | " + b + " " + f(B) + " | students the same: " + same + " of " + ka.length + "/" + kb.length);
}
Deno.exit(0);
