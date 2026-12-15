// 15 Dec 2026: read-only: how GHL labels outgoing texts (source, user, counts; no message text, no family names)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = await sql`select source, auto, (user_id <> '') has_user, (by_name <> '') has_name, count(*)::int n from ama_os.sms_messages where dir = 'out' group by 1,2,3,4 order by n desc limit 20`;
for (const x of r) console.log("TX src=" + x.source + " auto=" + x.auto + " user=" + x.has_user + " named=" + x.has_name + " n=" + x.n);
const u = await sql`select by_name, count(*)::int n from ama_os.sms_messages where dir = 'out' and by_name <> '' group by 1 order by 2 desc limit 12`;
for (const x of u) console.log("TX by " + String(x.by_name).split(" ")[0] + " " + x.n);
const t = (await sql`select count(*) filter (where n > 0)::int with_texts, count(*) filter (where synced_at is null or conv_at > synced_at)::int to_read, count(*)::int convs from ama_os.sms_threads`)[0];
console.log("TX threads " + JSON.stringify(t));
Deno.exit(0);
