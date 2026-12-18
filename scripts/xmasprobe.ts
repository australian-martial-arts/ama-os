// 18 Dec 2026: read-only probe for the Christmas roster view. Counts and labels only.
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r1 = await sql`select coalesce(role,'') as role, coalesce(hub_role,'') as hub_role, count(*)::int as n from ama_os.staff where coalesce(active,true) group by 1,2 order by 3 desc`;
console.log("ROLES " + JSON.stringify(r1));
const r2 = await sql`select rules->>'clockApp' as a from ama_os.checkin_settings where school = '*'`.catch(() => []);
console.log("CLOCKAPP " + JSON.stringify(r2));
const cols = await sql`select column_name from information_schema.columns where table_schema='ama_os' and table_name='staff'`;
console.log("STAFFCOLS " + cols.map((c) => c.column_name).join(","));
Deno.exit(0);
