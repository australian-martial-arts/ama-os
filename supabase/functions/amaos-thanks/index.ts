// amaos-thanks (12 Dec 2026, Mark): the referral thank-you page (site/thanks/). Public (no sign-in; deployed with --no-verify-jwt): the link
// carries a random token made for that one referral (ama_os.ref_rewards), nothing else. Shows the $50 VISA gift card and the classes where it
// can be presented; the member confirms one, or says none suit (a call task for the team).
import { cors } from "../_shared/amaos.ts";
import { pageBook, pageGet, pageOther } from "../_shared/refreward.ts";

const s = (v: unknown) => String(v ?? "").trim();
Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Record<string, unknown>, t = s(b.t);
    if (!/^[0-9a-f]{32}$/.test(t)) return json({ ok: false, error: "This link isn't right. Please call us on 02 9569 1943." });
    if (b.act === "book") return json(await pageBook(t, s(b.pick)));
    if (b.act === "other") return json(await pageOther(t, s(b.note)));
    return json(await pageGet(t));
  } catch (e) { console.log("thanks " + String(e).slice(0, 200)); return json({ ok: false, error: "Something went wrong. Please try again, or call us on 02 9569 1943." }); }
});
