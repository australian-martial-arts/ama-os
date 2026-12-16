// 16 Dec 2026 (Mark: "there are duplicates appearing in the holds in the OS. please check holds and cancels for duplicates and fix it").
// Read-only: counts and record ids only (no names or numbers).
import { sql } from "../supabase/functions/_shared/amaos.ts";
for (const [t, src, d1] of [["holds", "Holds", "freeze_starts"], ["cancellations", "Cancellations", "last_class"]] as const) {
  const all = await sql`select count(*)::int n, count(*) filter (where id like 'hub-row:%')::int rowkeys, count(*) filter (where source = 'hub')::int hub, count(*) filter (where source <> 'hub')::int own from ama_os.${sql(t)}`;
  console.log("DUP " + t + " " + JSON.stringify(all[0]));
  const mir = await sql`select count(*)::int n, count(distinct nullif(data->>'Request ID',''))::int ids, count(*) filter (where coalesce(data->>'Request ID','') = '')::int noid from ama_os.mirror where source = ${src}`;
  console.log("DUP " + t + " mirror " + JSON.stringify(mir[0]));
  const stale = await sql`select h.id, h.source, h.status from ama_os.${sql(t)} h where h.source = 'hub' and not exists (select 1 from ama_os.mirror m where m.source = ${src} and coalesce(nullif(m.data->>'Request ID',''), 'hub-row:' || m.key) = h.id)`;
  console.log("DUP " + t + " not on the hub sheet any more: " + stale.length + " " + JSON.stringify(stale.slice(0, 40).map((x) => x.id + "/" + x.source + "/" + x.status)));
  const groups = await sql`select mobile9, ${sql(d1)}::text d, array_agg(id || '/' || source || '/' || coalesce(status,'') order by id) ids from ama_os.${sql(t)} where coalesce(mobile9,'') <> '' group by mobile9, ${sql(d1)} having count(*) > 1`;
  console.log("DUP " + t + " same family and date: " + groups.length);
  for (const g of groups.slice(0, 40)) console.log("DUP   " + t + " " + g.d + " " + JSON.stringify(g.ids));
  const mg = await sql`select data->>'Request ID' rid, count(*)::int n, array_agg(key) keys from ama_os.mirror where source = ${src} and coalesce(data->>'Request ID','') <> '' group by 1 having count(*) > 1`;
  console.log("DUP " + t + " same Request ID on several hub rows: " + mg.length + " " + JSON.stringify(mg.slice(0, 20)));
}
Deno.exit(0);
