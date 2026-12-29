// 16 Dec 2026 (Tate: "a backup key for Claude"): every Claude call in AMA OS goes through claudeFetch. It sends the request with the
// key the caller gave (ANTHROPIC_API_KEY); if Claude turns that key down (bad or revoked key, no credit, rate limit, overloaded), it sends
// the same request once more with the backup key, ANTHROPIC_API_KEY_BACKUP (a Supabase secret, or saved on AMA OS's Connections screen).
// A batch made with the backup key is looked up with the backup key too (a key from another Claude account can't see it).
import { key } from "./keys.ts";
import { aiWho } from "./aictx.ts";

// 22 Dec 2026 (bill review): only a key that's turned down (401/403) moves to the backup key. A rate limit (429), overload (529) or
// empty credit no longer does: that would let the second account's spend run on top of the first's limit.
const RETRY = new Set([401, 403]);

// 22 Dec 2026 (Tate: "cost tracking for Kate"): what each Messages request used is kept in ama_os.ai_usage (tokens only, no content).
// A caller can label it with the headers x-ama-use (what it was for, e.g. kate:read) and x-ama-ref (e.g. the call id); both are taken
// off before the request goes to Claude.
async function logUse(url: string, init: RequestInit, r: Response, use: string, ref: string, who = "") {
  try {
    if (!/\/v1\/messages$/.test(url) || !r.ok) return;
    const b = JSON.parse(String(init.body ?? "{}")) as { model?: string; stream?: boolean }; if (b.stream) return;
    const j = await r.clone().json() as { model?: string; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } };
    const u = j.usage ?? {}; const { sql } = await import("./amaos.ts");
    await sql`insert into ama_os.ai_usage (model, purpose, ref, in_tok, out_tok, cache_read, cache_write, who) values (${String(j.model || b.model || "")}, ${use}, ${ref}, ${u.input_tokens ?? 0}, ${u.output_tokens ?? 0}, ${u.cache_read_input_tokens ?? 0}, ${u.cache_creation_input_tokens ?? 0}, ${who})`;
  } catch (_) { /* logging never stops the request */ }
}
export async function claudeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const h0 = new Headers(init.headers ?? {}), use = (h0.get("x-ama-use") ?? "").slice(0, 60), ref = (h0.get("x-ama-ref") ?? "").slice(0, 80);
  if (h0.has("x-ama-use") || h0.has("x-ama-ref")) { h0.delete("x-ama-use"); h0.delete("x-ama-ref"); init = { ...init, headers: h0 }; }
  // 22 Dec 2026 (bill review): the app's and the staff member's AI limits (costguard.ts) before anything is sent or charged
  const who = aiWho();
  if (/\/v1\/messages(\/batches)?$/.test(url) && String(init.method ?? "POST").toUpperCase() === "POST") {
    let stop: string | null = null;
    try { const { aiAllowed } = await import("./costguard.ts"); stop = await aiAllowed(who); } catch (e) { console.log("costguard " + String(e).slice(0, 120)); }
    if (stop) { console.log("claude: held by the AI limit (" + (who || "timer") + ", " + use + ")");
      return new Response(JSON.stringify({ type: "error", error: { type: "ama_limit", message: stop } }), { status: 429, headers: { "content-type": "application/json" } }); }
  }
  const r0 = await claudeSend(url, init); await logUse(url, init, r0, use, ref, who); return r0;
}
async function claudeSend(url: string, init: RequestInit): Promise<Response> {
  const r = await fetch(url, init);
  if (r.ok) return r;
  let swap = RETRY.has(r.status) || (r.status === 404 && /\/batches\//.test(url));
  // 23 Dec 2026 (Tate: calls stuck on "Being read"): the main key ran out of credit and nothing moved to the backup, so call reading stopped.
  // Empty credit moves to the backup key again; AMA OS's own daily AI limits (costguard.ts) count both keys, so spend stays capped.
  // 29 Dec 2026 (Tate: "the backup key has space"): the main account's monthly spend limit ("You have reached your specified API usage limits")
  // moves to the backup key too, until the main one is back. A plain rate limit (too many at once) still doesn't.
  if (!swap && (r.status === 400 || r.status === 429)) { try { swap = /credit balance|billing|specified (workspace )?API usage limits/i.test(await r.clone().text()); } catch (_) { /* keep the first answer */ } }
  if (!swap) return r;
  const backup = await key("ANTHROPIC_API_KEY_BACKUP");
  const h = new Headers(init.headers ?? {});
  if (!backup || backup === h.get("x-api-key")) return r;
  h.set("x-api-key", backup);
  console.log("claude: main key turned down (" + r.status + "), trying the backup key");
  try { return await fetch(url, { ...init, headers: h }); } catch (_) { return r; }
}
