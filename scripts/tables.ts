// 15 Dec 2026: read-only: Toolkit tables AMA OS can read (names, columns and row counts only, no data).
import { sql } from "../supabase/functions/_shared/amaos.ts";
const t = await sql`select schemaname s, tablename n from pg_tables where schemaname in ('public','ama_ms') and (tablename ilike '%grad%' or tablename ilike '%day%' or tablename ilike '%prep%' or tablename ilike 'cb_%') order by 1,2`;
console.log('TABLES ' + t.length);
for (const r of t) { const c = await sql`select string_agg(attname, ',' order by attnum) c from pg_attribute where attrelid = (${r.s + '.' + r.n})::regclass and attnum > 0 and not attisdropped`;
  let n = "?"; try { n = String((await sql.unsafe(`select count(*)::int n from "${r.s}"."${r.n}"`))[0].n); } catch (_) { n = "no access"; }
  console.log(r.s + "." + r.n + " [" + n + "] " + String(c[0].c).slice(0, 300)); }
Deno.exit(0);
