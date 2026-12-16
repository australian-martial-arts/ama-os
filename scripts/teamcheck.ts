// 16 Dec 2026: Team and Incidents check, read-only apart from Team's first-use setup (#general and the 45 year anniversary project,
// made as Mark). Prints counts and names of channels only (no messages, no family details).
import { sql } from "../supabase/functions/_shared/amaos.ts";
import { teamApi, staffKey, isTeamMgmt } from "../supabase/functions/_shared/team.ts";
import { incidentsApi } from "../supabase/functions/_shared/incidents.ts";
const m = (await sql`select email, name, role from ama_os.staff where active and lower(name) like 'mark %' order by name limit 1`)[0];
if (!m) { console.log("TEAM no Mark"); Deno.exit(1); }
const first = String(m.name).split(" ")[0].toLowerCase();
const who = { key: staffKey(String(m.email)), name: String(m.name), first, guest: false, mgmt: isTeamMgmt(first, String(m.role)) };
const ok = (r: Record<string, unknown>, k: string) => { console.log("TEAM " + k + " " + (r.ok === false ? "ERROR " + r.error : "ok")); return r; };
const b = ok(await teamApi(who, { op: "boot" }), "boot") as Record<string, unknown>;
for (const c of (b.chans as Record<string, unknown>[])) console.log("TEAM chan " + c.kind + " " + (c.kind === "dm" ? "(dm)" : c.name) + " members=" + c.n + " tasks=" + c.tasks + " unread=" + c.unread);
console.log("TEAM people " + (b.people as unknown[]).length + " myTasks=" + b.myTasks);
const p = (b.chans as Record<string, unknown>[]).find((c) => c.kind === "project");
if (p) { const r = ok(await teamApi(who, { op: "msgs", ch: p.id, peek: 1 }), "msgs"); console.log("TEAM project msgs " + (r.msgs as unknown[]).length + " members " + (r.members as unknown[]).length);
  ok(await teamApi(who, { op: "tasks", ch: p.id }), "tasks"); ok(await teamApi(who, { op: "files", ch: p.id }), "files"); ok(await teamApi(who, { op: "pins", ch: p.id }), "pins"); }
ok(await teamApi(who, { op: "browse" }), "browse"); ok(await teamApi(who, { op: "mytasks" }), "mytasks"); ok(await teamApi(who, { op: "activity", peek: 1 }), "activity");
ok(await teamApi(who, { op: "saved" }), "saved"); ok(await teamApi(who, { op: "search", q: "anniversary" }), "search"); ok(await teamApi(who, { op: "guests" }), "guests");
const inc = await incidentsApi({ name: String(m.name), first, email: String(m.email), mgmt: true }, { op: "list" }); console.log("TEAM incidents " + (inc.ok === false ? "ERROR " + inc.error : (inc.list as unknown[]).length));
Deno.exit(0);
