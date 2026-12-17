// 17 Dec 2026: camp bookings that are not paid, and the bookings Hakan named (ids, statuses, days, amounts only; no family details).
import { tab } from "../supabase/functions/_shared/wave1.ts";
const s = (x: unknown) => String(x ?? "");
const rows = await tab("Camp bookings", "Booking ID");
const named = ["HC1201XLCP2", "HC1214TFD56", "HC1216W7FEQ", "HC1201K5Y85", "HC1201KKZKJ", "HC12022DSP4", "HC11274KJ8T", "HC1204CPCDX", "HC1204YXRYK", "HC1206SMFMW"];
const st: Record<string, number> = {}; for (const r of rows) { const k = s(r["Status"]).slice(0, 30); st[k] = (st[k] || 0) + 1; }
console.log("ROWS " + rows.length + " " + JSON.stringify(st));
const line = (r: Record<string, unknown>) => [s(r["Booking ID"]), s(r["Status"]), s(r["At"]).slice(0, 16), "days=" + s(r["Days"]), "n=" + s(r["Day count"]), "per=" + s(r["Price per day"]), "total=" + s(r["Total"]), "paidAt=" + s(r["Paid at"]).slice(0, 16), "ref=" + (r["Payment ref"] ? (/^cash/i.test(s(r["Payment ref"])) ? "cash" : "sq") : "-"), "topRef=" + (r["Top-up ref"] ? "y" : "-"), "topPaid=" + s(r["Top-up paid at"]).slice(0, 16), "topOwe=" + s(r["Top-up owing"]), "texts=" + s(r["Texts"]).slice(0, 40), "row=" + s(r._row)].join(" | ");
console.log("UNPAID (not paid/cancelled/refunded/test):");
for (const r of rows) if (!/^(paid|cancel|refund|test)/i.test(s(r["Status"]))) console.log("  " + line(r));
console.log("NAMED:");
for (const id of named) for (const r of rows.filter((x) => s(x["Booking ID"]) === id)) console.log("  " + line(r));
// same mobile (last 9) on more than one booking id: pairs of ids only
const by: Record<string, Set<string>> = {}; for (const r of rows) { const m = s(r["Mobile"]).replace(/\D/g, "").slice(-9); if (m.length === 9) (by[m] ??= new Set()).add(s(r["Booking ID"]) + ":" + s(r["Status"]).slice(0, 6)); }
console.log("SAME FAMILY, MORE THAN ONE BOOKING: " + JSON.stringify(Object.values(by).filter((x) => x.size > 1).map((x) => [...x].join(" "))));
Deno.exit(0);
