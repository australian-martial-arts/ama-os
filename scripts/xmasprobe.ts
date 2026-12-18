// 18 Dec 2026: read-only. Replacements on/off and its message (staff-facing text, no names), counts of staff types.
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select value, set_by, set_at from ama_os.settings where key = 'replacements'`;
console.log("REPLCFG " + JSON.stringify(r[0] ?? null));
const t = await sql`select unnest(types) as t, count(*)::int as n from ama_os.staff_types group by 1`;
console.log("TYPES " + JSON.stringify(t));
const l = await sql`select count(*)::int as n, max(at) as last from ama_os.replacements`.catch(() => sql`select count(*)::int as n from ama_os.replacements`);
console.log("OFFERS " + JSON.stringify(l));
Deno.exit(0);
