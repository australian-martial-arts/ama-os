// 13 Dec 2026 (Mark): Approve / Decline buttons on AMA OS alerts (Android and computers; iPhone home-screen apps don't show them).
// Each alert carries its own short-lived code: which decision (hold or early stop), which request, which staff member, when it expires,
// and a one-off id. Signed with AMAOS_TOKEN_KEY (HMAC-SHA256), so it can't be made up or changed; amaos-act uses it once only.
const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function hmac(data: string) {
  const k = Deno.env.get("AMAOS_TOKEN_KEY") ?? ""; if (k.length < 32) throw new Error("token key missing");
  const key = await crypto.subtle.importKey("raw", enc.encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("act|" + data))));
}
export type Act = { k: "hold" | "cx"; id: string; n: string; e: number; j: string };
export async function actSign(k: Act["k"], id: string, first: string, hours = 24) {
  const a: Act = { k, id, n: first.toLowerCase(), e: Date.now() + hours * 3600000, j: crypto.randomUUID().replace(/-/g, "").slice(0, 16) };
  const p = b64u(enc.encode(JSON.stringify(a)));
  return p + "." + await hmac(p);
}
export async function actVerify(t: string): Promise<Act | null> {
  const [p, sig] = String(t ?? "").split("."); if (!p || !sig) return null;
  const want = await hmac(p); if (want.length !== sig.length) return null;
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return null;
  try { const a = JSON.parse(new TextDecoder().decode(unb64u(p))) as Act; return a.e > Date.now() ? a : null; } catch { return null; }
}
/** The button labels and where a tap (without a button) goes. */
export const ACT_LABELS = { hold: { yes: "Approve", no: "Decline" }, cx: { yes: "Approve early stop", no: "Keep 30 days" } };
