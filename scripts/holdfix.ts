// 16 Dec 2026 (Mark OK'd in chat: "H8796, dup of H3164"): set H8796 aside as a duplicate of H3164, the same way the hub set aside
// earlier duplicates (status "declined - duplicate of ...", nothing deleted). Goes through the outbox so the hub's Holds sheet matches.
import { sql } from "../supabase/functions/_shared/amaos.ts";
import { appendRecord, writeRecord } from "../supabase/functions/_shared/holds.ts";
const r = (await sql`select data from ama_os.holds where id = 'H8796'`)[0]; const st = String((r?.data as Record<string, unknown>)?.Status ?? "");
if (!r || /^declined/.test(st)) { console.log("FIX nothing to do: " + (r ? st : "not found")); Deno.exit(0); }
await writeRecord("Holds", "holds", "H8796", { Status: "declined - duplicate of H3164 (logged twice; Mark, 16 Dec 2026)" }, "Mark (via Claude)");
await appendRecord("Holds", "holds", "H8796", "Notes", " | 16 Dec 2026: duplicate of H3164 (same family and student, already signed and done in EFC). Set aside, not deleted.", "Mark (via Claude)");
console.log("FIX H8796 set aside as a duplicate of H3164 (was " + st + ")");
Deno.exit(0);
