// amaos-trial (30 Dec 2026, Tate): the public Book a free trial page (site/trial/) posts here. No sign-in (deployed with
// --no-verify-jwt). info: schools and classes; times: one class's free times; book: makes the booking. See _shared/webtrial.ts.
import { sql } from "../_shared/amaos.ts";
import { clientIp, hitLimit } from "../_shared/seclimit.ts";
import { friendInfo } from "../_shared/friendlink.ts";
import { wpBook, wpDone, wpInfo } from "../_shared/webpass.ts";
import { wtBook, wtInfo, wtTimes } from "../_shared/webtrial.ts";

const HEAD = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEAD });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...HEAD, "content-type": "application/json", "cache-control": "no-store" } });
  try {
    const text = await req.text(); if (text.length > 20000) return json({ ok: false, error: "Please try again." });
    let b: Record<string, unknown> = {}; try { const j = JSON.parse(text || "{}"); if (j && typeof j === "object" && !Array.isArray(j)) b = j; } catch { /* not JSON */ }
    if (b.act === "info") return json(await wtInfo());
    if (b.act === "times") return json(await hitLimit(sql, "wtrial_t_" + clientIp(req), 90, 600) ? await wtTimes(b) : { ok: false, error: "Please wait a few minutes, then try again." });
    if (b.act === "book") return json(await wtBook(b, clientIp(req)));
    // 30 Dec 2026: the class pass page (site/class-pass/): 2 classes and a t-shirt, paid through Stripe Checkout. See _shared/webpass.ts.
    if (b.act === "friend") return json(await hitLimit(sql, "wfriend_" + clientIp(req), 40, 600) ? await friendInfo(b.code) : { ok: false }); // a bring-a-friend link
    if (b.act === "passinfo") return json(await wpInfo());
    if (b.act === "passbook") return json(await wpBook(b, clientIp(req)));
    if (b.act === "passdone") return json(await hitLimit(sql, "wpass_d_" + clientIp(req), 60, 600) ? await wpDone(b) : { ok: false, error: "Please wait a few minutes, then reload this page." });
    return json({ ok: false, error: "Unknown request" });
  } catch (e) {
    console.log("amaos-trial " + String((e as Error).stack ?? e).slice(0, 400));
    return json({ ok: false, error: "Something went wrong. Please call us on (02) 9569 1943." });
  }
});
