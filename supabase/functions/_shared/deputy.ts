// 8 Dec 2026 (Mark): Deputy for AMA OS, using the project's DEPUTY_TOKEN secret (a permanent token, the same one the Toolkit can use).
// AMA OS never refreshes the Toolkit's own Deputy sign-in (public.cb_deputy_auth): two systems renewing one sign-in would break it.
import { key } from "./keys.ts";

const DEFAULT_HOST = "748e6a11114707.au.deputy.com";

export async function deputyConnected() { return !!(await key("DEPUTY_TOKEN")); }

/** One Deputy API call (path after /api/v1/). Tries "Bearer" then "OAuth" (Deputy accepts one or the other depending on the install). 20-second limit. */
export async function dep(path: string, init: RequestInit = {}): Promise<unknown> {
  const tok = (await key("DEPUTY_TOKEN")).replace(/^(Bearer|OAuth)\s+/i, "");
  if (!tok) throw new Error("Deputy isn't connected to AMA OS (no DEPUTY_TOKEN secret).");
  const host = ((await key("DEPUTY_HOST")) || DEFAULT_HOST).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const go = (scheme: string) => fetch("https://" + host + "/api/v1/" + path, { ...init, signal: AbortSignal.timeout(20000),
    headers: { Authorization: scheme + " " + tok, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) } });
  let r = await go("Bearer");
  if (r.status === 401 || r.status === 403) r = await go("OAuth");
  const t = await r.text(); let j: unknown = t; try { j = JSON.parse(t); } catch (_) { /* text */ }
  if (!r.ok) throw new Error("Deputy " + r.status + ": " + String(typeof j === "string" ? j : JSON.stringify(j)).slice(0, 160));
  return j;
}
/** Deputy QUERY on a resource (read only). */
export async function depQuery(resource: string, search: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return await dep("resource/" + resource + "/QUERY", { method: "POST", body: JSON.stringify({ search, max: 500, ...extra }) }) as Record<string, unknown>[];
}
