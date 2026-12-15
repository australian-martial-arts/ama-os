// 15 Dec 2026: read-only: how far the GHL text import has got (counts only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const t = (await sql`select count(*)::int convs, count(*) filter (where n > 0)::int with_texts, count(*) filter (where synced_at is null or conv_at > synced_at)::int to_read,
  count(*) filter (where n > 0 and status = 'open' and last_in)::int waiting, min(last_at) oldest, max(last_at) newest from ama_os.sms_threads`)[0];
const m = (await sql`select count(*)::int msgs, count(*) filter (where dir = 'in')::int inbound, count(*) filter (where auto)::int auto, count(*) filter (where dir = 'out' and not auto)::int by_people from ama_os.sms_messages`)[0];
const c = await sql`select key, at, data from ama_os.cache where key in ('sms_sync','sms_hist','sms_head','sms_lock')`;
console.log("TX threads " + JSON.stringify(t));
console.log("TX messages " + JSON.stringify(m));
for (const x of c) console.log("TX " + x.key + " " + new Date(String(x.at)).toLocaleTimeString("en-AU", { timeZone: "Australia/Sydney" }) + " " + JSON.stringify(x.data).slice(0, 200));
Deno.exit(0);
