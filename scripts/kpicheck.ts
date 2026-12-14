// 15 Dec 2026: read-only check of the drafted KPI targets (prints role targets and how many people each role has; no names).
import { kpiDraft, kpiBoard } from "../supabase/functions/_shared/kpi.ts";
const d = await kpiDraft();
for (const [role, ms] of Object.entries(d.roles)) console.log(role + ": " + Object.entries(ms).map(([m, t]) => m + "=" + t.target + " [" + t.basis.replace(/\d+ people/, (x) => x) + "]").join(" | "));
const b = await kpiBoard();
const by: Record<string, number> = {}; for (const c of b.cards) by[c.role] = (by[c.role] ?? 0) + 1;
console.log("cards by role", JSON.stringify(by), "week", b.week, "hit counts", b.cards.map((c) => c.hit + "/" + c.of).join(" "));
Deno.exit(0);
