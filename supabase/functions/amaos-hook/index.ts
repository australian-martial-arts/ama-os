// amaos-hook (27 Dec 2026, Tate): what other systems used to call the hub for. Public (no sign-in; deployed with --no-verify-jwt).
//  joinref  the old join page asks if its link is the family's newest. Says only current, replaced or unknown.
//  cbreply  GHL's "Grading replies -> AMA Toolkit" workflow sends each family's reply, passed on to the Toolkit. Needs the hook key
//           (ama_os.connections GHL_REPLY_HOOK, made by migration 0201) as ?k= in the address, so only GHL can use it.
//  evpub, evref, evbook  the public events calendar pages: the events, who invited them, and a free booking (evpub.ts).
import { sql } from "../_shared/amaos.ts";
import { refState } from "../_shared/reclog.ts";
import { tkReply } from "../_shared/toolkit.ts";

const H = { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: H });
const same = (a: string, b: string) => { if (!b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    const raw = await req.text(); if (raw.length > 20000) return json({ ok: false }, 413);
    let b: Record<string, unknown> = {}; try { b = JSON.parse(raw); } catch (_) { /* a form post */ b = Object.fromEntries(new URLSearchParams(raw)); }
    if (b.kind === "joinref") return json({ ok: true, state: await refState(b.r) });
    if (b.kind === "evpub" || b.kind === "evref" || b.kind === "evbook") { const E = await import("../_shared/evpub.ts"); return json(await (b.kind === "evpub" ? E.evPub() : b.kind === "evref" ? E.evRef(b.ref) : E.evBook(b))); }
    if (b.kind === "cbreply") {
      const want = String((await sql`select value from ama_os.connections where name = 'GHL_REPLY_HOOK'`)[0]?.value ?? "");
      if (!same(new URL(req.url).searchParams.get("k") ?? "", want)) return json({ ok: false, error: "Not allowed." }, 403);
      return json(await tkReply(b));
    }
    return json({ ok: false, error: "Unknown." }, 400);
  } catch (e) { console.log("hook " + String((e as Error).message ?? e).slice(0, 200)); return json({ ok: false, error: "Try again." }, 500); }
});
