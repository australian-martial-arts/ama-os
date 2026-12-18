// 18 Dec 2026 (Mark: "yes"): also the leftover "Buddy Day | Marrickville | Little Dragons (3-5 years)" calendar, which was still offering 2 Jan.
// 16 Dec 2026 (Mark: "open day should be off" and "The AI needs to pick up the actual booking calendars not the Open Day calendars"):
// switch off (not delete) every GHL calendar named "Open Day | ...". Buddy Day calendars are left alone. Prints calendar names only.
import { ghl } from "../supabase/functions/_shared/ghl.ts";
import { key as secretKey } from "../supabase/functions/_shared/keys.ts";
const LOC = "mJHWOMMUzCTf7U6UVESA";
const cals = ((await ghl("/calendars/", { locationId: LOC })).calendars ?? []) as Record<string, unknown>[];
const tok = await secretKey("GHL_TOKEN");
for (const c of cals) {
  const name = String(c.name ?? ""); if (!/^open day\s*\|/i.test(name) && !/^buddy day\s*\|\s*marrickville/i.test(name)) continue;
  if (c.isActive === false) { console.log("OFF already: " + name); continue; }
  const r = await fetch("https://services.leadconnectorhq.com/calendars/" + c.id, { method: "PUT", headers: { Authorization: "Bearer " + tok, Version: "2021-04-15", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ isActive: false }) });
  console.log("OFF " + (r.ok ? "switched off: " : "FAILED " + r.status + " " + (await r.text()).slice(0, 160) + ": ") + name);
}
const after = ((await ghl("/calendars/", { locationId: LOC })).calendars ?? []) as Record<string, unknown>[];
console.log("OFF still on: " + (after.filter((c) => (/^open day\s*\|/i.test(String(c.name)) || /^buddy day\s*\|\s*marrickville/i.test(String(c.name))) && c.isActive !== false).map((c) => c.name).join(", ") || "none"));
Deno.exit(0);
