// 16 Dec 2026 (Mark: "keep the recommended ones from holds and cancels"): set H8960 aside as a duplicate of H6140 (both waiting on
// approval for the same family and student; H6140 logged first). Same way as H8796: status "declined - duplicate of ...", nothing deleted.
// Also read-only: what the GHL "Buddy Day" calendar is set to (Mark: "why is that there?").
import { sql } from "../supabase/functions/_shared/amaos.ts";
import { appendRecord, writeRecord } from "../supabase/functions/_shared/holds.ts";
import { ghl } from "../supabase/functions/_shared/ghl.ts";
const r = (await sql`select data from ama_os.holds where id = 'H8960'`)[0]; const st = String((r?.data as Record<string, unknown>)?.Status ?? "");
if (!r || /^declined/.test(st)) console.log("FIX nothing to do: " + (r ? st : "not found"));
else { await writeRecord("Holds", "holds", "H8960", { Status: "declined - duplicate of H6140 (logged twice; Mark, 16 Dec 2026)" }, "Mark (via Claude)");
  await appendRecord("Holds", "holds", "H8960", "Notes", " | 16 Dec 2026: duplicate of H6140 (same family and student, logged first, still waiting on approval). Set aside, not deleted.", "Mark (via Claude)");
  console.log("FIX H8960 set aside as a duplicate of H6140 (was " + st + ")"); }
const cals = ((await ghl("/calendars/", { locationId: "mJHWOMMUzCTf7U6UVESA" })).calendars ?? []) as Record<string, unknown>[];
for (const c of cals) if (/buddy/i.test(String(c.name))) { const d = await ghl("/calendars/" + c.id); const x = (d.calendar ?? d) as Record<string, unknown>;
  console.log("BUDDY " + JSON.stringify({ name: x.name, active: x.isActive, created: x.dateAdded ?? x.createdAt, updated: x.dateUpdated ?? x.updatedAt, desc: String(x.description ?? "").slice(0, 200), openHours: x.openHours, availabilities: x.availabilities, rrule: x.recurring, slotInterval: x.slotInterval, allowBookingAfter: x.allowBookingAfter, allowBookingFor: x.allowBookingFor, availType: x.availabilityType }).slice(0, 1500)); }
Deno.exit(0);
