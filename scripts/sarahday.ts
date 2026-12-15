// 15 Dec 2026: read-only: the shared My Day part and the background warm-up (times only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select key, at, (data->>'ok') ok from ama_os.cache where key in ('mydayparts:all','mdwarm','bgjobs_at') or key like 'mydayparts:%' order by at desc limit 12`;
for (const x of r) console.log("KEY " + x.key + " " + new Date(String(x.at)).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney" }) + " ok=" + x.ok);
const m = await sql`select to_char(at at time zone 'Australia/Sydney','HH24:MI') t, ms, who from ama_os.slow_log where tag = 'hub:myday' and at > now() - interval '4 hours' order by at desc limit 25`;
for (const x of m) console.log("MYDAY " + x.t + " " + x.ms + "ms " + x.who);
const tr = await sql`select to_char(at at time zone 'Australia/Sydney','HH24:MI') t, ms, who from ama_os.slow_log where tag = 'myday trace' order by at desc limit 8`;
for (const x of tr) console.log("TRACE " + x.t + " " + x.ms + "ms " + x.who);
try { const B = await import("../supabase/functions/_shared/bbcgen.ts"); const st = await B.bbcStatus(); const by: Record<string, number[]> = {};
  const S = await sql`select key, data->>'st' st from ama_os.cache where key like 'bbcg:%'`; const m = new Map(S.map((x) => [String(x.key).slice(5), String(x.st)]));
  for (const it of B.bbcItems()) { const p = String(it.programme); by[p] = by[p] ?? [0, 0, 0]; by[p][0]++; if (m.get(it.key) === "done") by[p][1]++; if (m.get(it.key) === "run" || m.get(it.key) === "batch") by[p][2]++; }
  const nb = await sql`select count(*)::int n, count(distinct data->>'batch')::int b from ama_os.cache where key like 'bbcg:%' and data->>'st' = 'batch'`; console.log("BBC with the batch service " + nb[0].n + " pieces in " + nb[0].b + " batch(es)");
  console.log("BBC errkeys " + Object.keys(st.errors).join(","));
  const cj = await sql`select key, at from ama_os.cache where key in ('coursejobs_at','bgjobs_at','bbcspecver')`; for (const x of cj) console.log("BBC " + x.key + " " + new Date(String(x.at)).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney" }));
  const sz = await sql`select programme, max(length(body)) mx, round(avg(length(body))) av from ama_os.instr_course where source = 'bbcgen' group by 1`; for (const x of sz) console.log("BBC size " + x.programme + " max " + x.mx + " avg " + x.av);
  console.log("BBC total " + st.total + " done " + st.done + " running " + st.running.length + " errors " + Object.keys(st.errors).length + " " + JSON.stringify(Object.values(st.errors)).slice(0, 200));
  for (const [p, v] of Object.entries(by)) console.log("BBC " + p + ": " + v[1] + "/" + v[0] + " done, " + v[2] + " being written");
  const l = await sql`select count(*)::int n from ama_os.cache where key like 'bbclay:%'`; console.log("BBC designed pages " + l[0].n);
} catch (e) { console.log("BBC check " + String(e).slice(0, 200)); }
Deno.exit(0);
