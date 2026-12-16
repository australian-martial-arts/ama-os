// 16 Dec 2026 (Mark: the GHL AI said "a class on Saturday for an 8 year old at 8 or 8:30am ... dragons age group at Marrickville").
// Read-only: every GHL calendar (name, group, active), and the Saturday slots each Marrickville or Dragons calendar offers in the next 3 weeks.
import { ghl } from "../supabase/functions/_shared/ghl.ts";
const LOC = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney";
const groups = ((await ghl("/calendars/groups", { locationId: LOC })).groups ?? []) as { id: string; name: string; isActive?: boolean }[];
const gn: Record<string, string> = {}; for (const g of groups) gn[g.id] = g.name + (g.isActive === false ? " (group off)" : "");
const cals = ((await ghl("/calendars/", { locationId: LOC })).calendars ?? []) as Record<string, unknown>[];
console.log("CAL groups: " + groups.map((g) => g.name + (g.isActive === false ? " (off)" : "")).join(" | "));
const tf = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
for (const c of cals) {
  const name = String(c.name ?? ""), grp = gn[String(c.groupId ?? "")] ?? "(no group)";
  const hit = /marrick/i.test(name + grp) || /dragon/i.test(name);
  if (!hit) continue;
  let sat: string[] = [];
  try { const now = Date.now(); const part = await ghl("/calendars/" + c.id + "/free-slots", { startDate: now, endDate: now + 21 * 864e5, timezone: TZ }) as Record<string, { slots?: string[] }>;
    for (const k of Object.keys(part || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) for (const x of part[k].slots ?? []) { const d = new Date(x); if (d.toLocaleDateString("en-AU", { timeZone: TZ, weekday: "short" }) === "Sat") sat.push(tf.format(d)); } } catch (e) { sat = ["(slots error " + String((e as Error).message).slice(0, 60) + ")"]; }
  console.log("CAL " + JSON.stringify({ name, group: grp, active: c.isActive !== false, type: c.calendarType, widget: c.widgetSlug ?? c.slug ?? "", saturday: sat.slice(0, 8) }));
}
Deno.exit(0);
