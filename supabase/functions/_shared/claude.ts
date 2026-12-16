// 16 Dec 2026 (Tate: "a backup key for Claude"): every Claude call in AMA OS goes through claudeFetch. It sends the request with the
// key the caller gave (ANTHROPIC_API_KEY); if Claude turns that key down (bad or revoked key, no credit, rate limit, overloaded), it sends
// the same request once more with the backup key, ANTHROPIC_API_KEY_BACKUP (a Supabase secret, or saved on AMA OS's Connections screen).
// A batch made with the backup key is looked up with the backup key too (a key from another Claude account can't see it).
import { key } from "./keys.ts";

const RETRY = new Set([401, 403, 429, 529]);

export async function claudeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, init);
  if (r.ok) return r;
  let swap = RETRY.has(r.status) || (r.status === 404 && /\/batches\//.test(url));
  if (!swap && r.status === 400) { try { swap = /credit balance|billing/i.test(await r.clone().text()); } catch (_) { /* keep the first answer */ } }
  if (!swap) return r;
  const backup = await key("ANTHROPIC_API_KEY_BACKUP");
  const h = new Headers(init.headers ?? {});
  if (!backup || backup === h.get("x-api-key")) return r;
  h.set("x-api-key", backup);
  console.log("claude: main key turned down (" + r.status + "), trying the backup key");
  try { return await fetch(url, { ...init, headers: h }); } catch (_) { return r; }
}
