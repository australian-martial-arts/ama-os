// 16 Dec 2026: undo setting H8960 aside. It had been approved and its agreement sent to the family after the duplicate check, so it
// goes back to "approved - agreement sent" until Mark chooses which of H8960 and H6140 stays. Prints both statuses (no names).
import { sql } from "../supabase/functions/_shared/amaos.ts";
import { appendRecord, writeRecord } from "../supabase/functions/_shared/holds.ts";
const r = (await sql`select data from ama_os.holds where id = 'H8960'`)[0]; const st = String((r?.data as Record<string, unknown>)?.Status ?? "");
if (/^declined - duplicate of H6140/.test(st)) { await writeRecord("Holds", "holds", "H8960", { Status: "approved - agreement sent" }, "Mark (via Claude)");
  await appendRecord("Holds", "holds", "H8960", "Notes", " | 16 Dec 2026: put back (it had been approved and the agreement sent before it was set aside).", "Mark (via Claude)"); console.log("FIX H8960 put back to approved - agreement sent"); }
else console.log("FIX H8960 not changed: " + st);
for (const id of ["H8960", "H6140"]) { const x = (await sql`select data from ama_os.holds where id = ${id}`)[0]?.data as Record<string, unknown>; const p = (await sql`select fields, done_at from ama_os.hub_outbox where record_id = ${id} order by id desc limit 3`);
  console.log("FIX " + id + " " + JSON.stringify({ status: x?.Status, approvedBy: x?.["Approved by"] ?? x?.["Decided by"], approvedAt: String(x?.["Approved at"] ?? x?.["Decided at"] ?? "").slice(0, 16), sent: String(x?.["Agreement sent at"] ?? "").slice(0, 16), signed: String(x?.["Signed at"] ?? "").slice(0, 16), outbox: p.map((y) => JSON.stringify(y.fields).slice(0, 80) + (y.done_at ? " done" : " pending")) })); }
Deno.exit(0);
