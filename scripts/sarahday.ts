// 15 Dec 2026: read-only: has Sarah's My Day priorities list been built today? (times and counts only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select key, at, jsonb_array_length(coalesce(data->'items','[]'::jsonb)) n, data ? 'error' e from ama_os.cache where key like 'coach_sarah_%' or key like 'coach_bianca_%' order by at desc limit 6`;
for (const x of r) console.log("LIST " + String(x.key).split("_")[1] + " " + String(x.key).split("_").pop() + " built " + new Date(String(x.at)).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney" }) + ", " + x.n + " priorities" + (x.e ? " (error)" : ""));
if (!r.length) console.log("COACH none built yet");
Deno.exit(0);
