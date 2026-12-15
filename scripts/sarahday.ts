// 15 Dec 2026: read-only: Sarah's imported email templates (names and sizes only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select name, status, length(text) n from ama_os.email_templates where section = 'Sarah''s templates' order by ord`;
console.log("TPL count " + r.length);
for (const x of r) console.log("TPL " + x.name + " | " + x.status + " | " + x.n + " chars");
Deno.exit(0);
