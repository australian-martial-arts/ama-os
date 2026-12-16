// amaos-team (16 Dec 2026, Mark: "the ability to add and remove people both staff and not staff"): Team for guests who aren't AMA staff.
// Public (deployed with --no-verify-jwt): the guest's private link carries a key; only its sha-256 is kept (ama_os.team_guests).
// A guest sees only the channels and projects they were added to, and can't add people, make channels or manage guests.
// Mark, Hakan, Sarah or Tate make the link in Team > People and send it to the guest themselves; turning a guest off ends the link.
import { cors } from "../_shared/amaos.ts";
import { guestFor, teamApi } from "../_shared/team.ts";

const GUEST_OPS = new Set(["boot", "msgs", "thread", "post", "edit", "del", "react", "pin", "pins", "save", "saved", "activity", "search", "files", "file", "leave", "prefs", "tasks", "mytasks", "taskadd", "taskupd", "task", "sub"]);
Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    const who = await guestFor(String(b.key ?? ""));
    if (!who) return json({ ok: false, gone: true, error: "This link has ended. Ask the person at AMA who sent it for a new one." }, 401);
    if (!GUEST_OPS.has(String(b.op ?? ""))) return json({ ok: false, error: "Guests can't do that." }, 403);
    return json(await teamApi(who, b));
  } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }); }
});
