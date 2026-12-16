// 16 Dec 2026: the AI receptionist's key for amaos-voice. Made from AMAOS_TOKEN_KEY (HMAC), so nothing new is stored; Mark and Tate
// see it in AMA OS (amaos-dash hub kind "voicekey") to paste into the GHL agent's custom actions.
const enc = new TextEncoder();
export async function voiceKey() {
  const k = Deno.env.get("AMAOS_TOKEN_KEY") ?? ""; if (k.length < 32) throw new Error("token key missing");
  const key = await crypto.subtle.importKey("raw", enc.encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("voice-agent|v1")))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
