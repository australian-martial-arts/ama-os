// amaos-me: who is signed in, and what can they see in AMA OS?
// Owners, full-access admins and admins must also confirm with a passkey or an authenticator app.
// Uses the ama_os_app database login only (never the service-role key), so it cannot see Toolkit tables.
import { cors } from "../_shared/amaos.ts";
import { whoAmI } from "../_shared/me.ts";

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    return await whoAmI(req, json);
  } catch (_e) {
    return json({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
});
