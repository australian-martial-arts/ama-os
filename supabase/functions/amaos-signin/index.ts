// amaos-signin (12 Dec 2026, Mark: "yes move pins"): AMA OS's staff sign-in. Stage 1: the Toolkit's "hub" function still checks the
// mobile + PIN (the hub's lockouts and Active status) and makes the session, exactly as before; this passes the request and the answer
// through unchanged. When the PIN was right, AMA OS keeps its own hashed copy (ama_os.staff_pins, never the PIN), so stage 2 (with Tate)
// can check PINs here and switch the hub's check off. Public (deployed with --no-verify-jwt), like the Toolkit function it fronts.
// The PIN is never logged, stored as text or sent anywhere but the Toolkit's sign-in.
import { cors } from "../_shared/amaos.ts";
import { pinConfirmed } from "../_shared/pinstore.ts";

const TOOLKIT = (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/hub";
function bg(p: Promise<unknown>) { const q = p.catch((e) => console.error("signin bg", String(e).slice(0, 120)));
  try { (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(q); } catch (_) { /* runs anyway */ } }

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const out = (status: number, body: string) => new Response(body, { status, headers: { ...c.headers, "content-type": "application/json" } });
  if (req.method !== "POST") return out(405, JSON.stringify({ ok: false, error: "Use POST." }));
  const raw = await req.text();
  let b: Record<string, unknown> = {}; try { b = JSON.parse(raw); } catch (_) { return out(400, JSON.stringify({ ok: false, error: "Bad request." })); }
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "", fwd = req.headers.get("x-forwarded-for") ?? "";
  const r = await fetch(TOOLKIT, { method: "POST", body: raw, signal: AbortSignal.timeout(40000),
    headers: { "content-type": "application/json", apikey: anon, Authorization: "Bearer " + anon, ...(fwd ? { "x-forwarded-for": fwd } : {}) } }).catch(() => null);
  if (!r) return out(502, JSON.stringify({ ok: false, error: "Could not reach the sign-in service. Please try again." }));
  const text = await r.text();
  if (r.ok && typeof b.pin === "string" && b.mobile) {
    let j: { ok?: boolean; session?: unknown } | null = null; try { j = JSON.parse(text); } catch (_) { /* not JSON: pass through */ }
    if (j && j.ok && j.session) bg(pinConfirmed(String(b.mobile), String(b.pin).replace(/\D/g, "")));
  }
  return out(r.status, text);
});
