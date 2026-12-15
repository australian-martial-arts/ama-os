// 15 Dec 2026: read-only: the shared My Day part and the background warm-up (times only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select key, at, (data->>'ok') ok from ama_os.cache where key in ('mydayparts:all','mdwarm','bgjobs_at') or key like 'mydayparts:%' order by at desc limit 12`;
for (const x of r) console.log("KEY " + x.key + " " + new Date(String(x.at)).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney" }) + " ok=" + x.ok);
const m = await sql`select to_char(at at time zone 'Australia/Sydney','HH24:MI') t, ms, who from ama_os.slow_log where tag = 'hub:myday' and at > now() - interval '4 hours' order by at desc limit 25`;
for (const x of m) console.log("MYDAY " + x.t + " " + x.ms + "ms " + x.who);
const tr = await sql`select to_char(at at time zone 'Australia/Sydney','HH24:MI') t, ms, who from ama_os.slow_log where tag = 'myday trace' order by at desc limit 8`;
for (const x of tr) console.log("TRACE " + x.t + " " + x.ms + "ms " + x.who);
Deno.exit(0);
