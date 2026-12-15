// 15 Dec 2026: read-only: the field names in the grading feeds (no values), to show who is in a grading from the shift card
import { sql } from "../supabase/functions/_shared/amaos.ts";
const g = (await sql`select ama_os.grading_money() as m`)[0]?.m as Record<string, unknown>;
const col = ((g?.colour ?? []) as Record<string, unknown>[]);
console.log("GP colour rows " + col.length + " keys " + Object.keys(col[0] ?? {}).join(","));
console.log("GP top keys " + Object.keys(g ?? {}).join(","));
const d = await sql`select * from ama_os.grading_days limit 1`; console.log("GP days keys " + Object.keys(d[0] ?? {}).join(","));
const sg = (await sql`select ama_os.shift_gradings('Marrickville', (now() at time zone 'Australia/Sydney')::date + 1) as g`.catch((e) => [{ g: String(e) }]))[0]?.g;
console.log("GP shift_gradings " + (Array.isArray(sg) ? "keys " + Object.keys(sg[0] ?? {}).join(",") + " n " + sg.length : String(sg).slice(0, 200)));
const fn = await sql`select pg_get_function_arguments(p.oid) a, left(pg_get_functiondef(p.oid), 1500) d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'ama_os' and p.proname = 'shift_gradings'`.catch(() => []);
for (const x of fn) console.log("GP def " + String(x.d).replace(/\s+/g, " ").slice(0, 1500));
Deno.exit(0);
