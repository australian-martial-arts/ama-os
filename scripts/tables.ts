// 15 Dec 2026: read-only: Toolkit tables AMA OS can read (names, columns and row counts only, no data).
import { sql } from "../supabase/functions/_shared/amaos.ts";
const t = await sql`select table_schema s, table_name n from information_schema.tables where table_schema in ('public','ama_ms') and (table_name ilike '%grad%' or table_name ilike '%day%' or table_name ilike '%prep%' or table_name ilike 'cb_%') order by 1,2`;
for (const r of t) { const c = await sql`select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns where table_schema = ${r.s} and table_name = ${r.n}`;
  let n = "?"; try { n = String((await sql.unsafe(`select count(*)::int n from "${r.s}"."${r.n}"`))[0].n); } catch (_) { n = "no access"; }
  console.log(r.s + "." + r.n + " [" + n + "] " + String(c[0].c).slice(0, 300)); }
Deno.exit(0);
