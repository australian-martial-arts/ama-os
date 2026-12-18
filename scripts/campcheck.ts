// 18 Dec 2026: read-only. Two paid camp bookings on the same mobile (HC1216XD6ZS, HC12168XBQR): same children? same days? both paid in Square?
// Prints ids, statuses, days, amounts and yes/no comparisons only (no names).
import { tab } from "../supabase/functions/_shared/wave1.ts";
const s = (x: unknown) => String(x ?? "");
const rows = await tab("Camp bookings", "Booking ID"), ids = ["HC1216XD6ZS", "HC12168XBQR"];
const R = ids.map((id) => rows.filter((r) => s(r["Booking ID"]) === id));
for (const [i, rs] of R.entries()) for (const r of rs) console.log("B " + ids[i] + " | " + s(r.Status) + " | at " + s(r.At).slice(0, 16) + " | days " + s(r.Days) + " | total " + s(r.Total) + " | paid " + s(r["Paid at"]).slice(0, 16) + " | ref " + (r["Payment ref"] ? (/^cash/i.test(s(r["Payment ref"])) ? "cash" : "sq") : "-") + " | texts " + s(r.Texts).slice(0, 60));
const kids = (rs: Record<string, unknown>[]) => rs.map((r) => s(r.Child).trim().toLowerCase()).sort();
const k0 = kids(R[0]), k1 = kids(R[1]);
console.log("SAME CHILDREN: " + (JSON.stringify(k0) === JSON.stringify(k1)) + " | overlap " + k0.filter((k) => k1.includes(k)).length + " of " + k0.length + "/" + k1.length);
const days = (rs: Record<string, unknown>[]) => new Set(rs.flatMap((r) => s(r.Days).split(",").map((x) => x.trim()).filter(Boolean)));
const d0 = days(R[0]), d1 = days(R[1]); console.log("DAY OVERLAP: " + [...d0].filter((d) => d1.has(d)).join(","));
console.log("SAME PARENT EMAIL: " + (s(R[0][0]?.Email).toLowerCase() === s(R[1][0]?.Email).toLowerCase()));
Deno.exit(0);
