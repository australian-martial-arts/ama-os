// amaos-mail (14 Dec 2026, Mark: Mailchimp-style reports): the links inside Family emails. Public (deployed with --no-verify-jwt) because a
// family's mail app calls it without a sign-in. It only acts on the signed code that AMA OS put in that family's email (which send, which
// family on it), so nothing else can be read or changed through it.
//   GET  ?k=o&t=..        the open pixel (a 1x1 GIF)
//   GET  ?k=c&t=..&l=N    a link click: counted, then on to link N of that email (only links that were in it; else the AMA website)
//   POST {op, t}          the unsubscribe page (site/unsub/): look, unsub, undo
//   POST ?k=u&t=..        one-click unsubscribe from Gmail's or Apple Mail's own Unsubscribe button
import { cors } from "../_shared/amaos.ts";
import { track, unsubscribe } from "../_shared/fammail.ts";

const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));
const HOME = "https://www.australianmartialarts.com.au";
const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime;

Deno.serve(async (req) => {
  const u = new URL(req.url), ua = req.headers.get("user-agent") ?? "";
  if (req.method === "GET") {
    const k = u.searchParams.get("k") ?? "", t = u.searchParams.get("t") ?? "";
    if (k === "o") { const p = track(t, "o", 0, ua).catch((e) => { console.log("mail open " + String(e).slice(0, 120)); return null; }); if (rt) rt.waitUntil(p); else await p;
      return new Response(GIF, { headers: { "content-type": "image/gif", "cache-control": "no-store, no-cache, must-revalidate, max-age=0" } }); }
    if (k === "c") { const to = await track(t, "c", Number(u.searchParams.get("l") ?? -1), ua).catch(() => null);
      return new Response(null, { status: 302, headers: { location: to ?? HOME, "cache-control": "no-store" } }); }
    return new Response(null, { status: 302, headers: { location: HOME } });
  }
  if (req.method === "POST" && u.searchParams.get("k") === "u") { // one-click unsubscribe from the mail app's own button (List-Unsubscribe-Post)
    const r = await unsubscribe(u.searchParams.get("t") ?? "", ua, "unsub").catch(() => ({ ok: false }));
    return new Response(r.ok ? "Unsubscribed" : "Not found", { status: r.ok ? 200 : 400, headers: { "content-type": "text/plain" } });
  }
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Record<string, unknown>, op = String(b.op ?? "look");
    if (!["look", "unsub", "undo"].includes(op)) return json({ ok: false, error: "Unknown." });
    return json(await unsubscribe(String(b.t ?? ""), ua, op as "look" | "unsub" | "undo"));
  } catch (e) { console.log("mail " + String(e).slice(0, 200)); return json({ ok: false, error: "Something went wrong. Reply to the email and we'll take you off the list." }); }
});
