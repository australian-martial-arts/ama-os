// 15 Dec 2026: read-only: does Sarah's account have My Day, and does her priorities list build? (yes/no and counts only)
import { sql } from "../supabase/functions/_shared/amaos.ts";
const r = (await sql`select name, email, role, coalesce(hub_role,'') hub_role, array(select perm from ama_os.permissions p where p.email = staff.email) as perms, active from ama_os.staff where lower(name) like 'sarah%'`) as unknown as { name: string; email: string; role: string; hub_role: string; perms: string[]; active: boolean }[];
for (const x of r) {
  const p = x.perms ?? [];
  console.log(JSON.stringify({ name: x.name.split(" ")[0], active: x.active, role: x.role, hubRole: x.hub_role, admin: p.includes("admin"), myday: p.includes("admin") || p.includes("s.myday") }));
  try {
    const CO = await import("../supabase/functions/_shared/coach.ts");
    const c = await CO.coach({ name: x.name, first: x.name.split(" ")[0], email: x.email, role: x.role, hub_role: x.hub_role }, {}) as Record<string, unknown>;
    console.log("coach ok=" + c.ok + " off=" + !!c.off + " items=" + (Array.isArray(c.items) ? c.items.length : "-") + " err=" + String(c.error ?? "").slice(0, 80));
  } catch (e) { console.log("coach failed: " + String(e).slice(0, 160)); }
}
Deno.exit(0);
