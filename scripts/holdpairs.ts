// 18 Dec 2026: read-only. The hold and cancellation pairs Mark asked about, with what EFC shows (ids, dates, statuses only).
import { tab } from "../supabase/functions/_shared/wave1.ts";
const s = (x: unknown) => String(x ?? "");
const holds = await tab("Holds", "Hold ID"), cx = await tab("Cancellations", "Cancel ID").catch(() => [] as Record<string, unknown>[]);
const pick = (rs: Record<string, unknown>[], key: string, id: string) => rs.find((r) => s(r[key]) === id || Object.values(r).some((v) => s(v) === id));
for (const [a, b] of [["H4420", "H4726"], ["H3916", "H6646"]]) for (const id of [a, b]) { const r = pick(holds, "Hold ID", id);
  console.log("H " + id + " | " + (r ? Object.entries(r).filter(([k]) => /status|start|end|from|to|efc|approved|sent|signed|weeks|created|at$/i.test(k)).map(([k, v]) => k + "=" + s(v).slice(0, 25)).join(" ; ") : "not found")); }
for (const id of ["C1361", "C7001"]) { const r = pick(cx, "Cancel ID", id);
  console.log("C " + id + " | " + (r ? Object.entries(r).filter(([k]) => /status|last|date|efc|done|sent|notice|created|at$/i.test(k)).map(([k, v]) => k + "=" + s(v).slice(0, 25)).join(" ; ") : "not found")); }
Deno.exit(0);
