// 8 Dec 2026 (Mark: "all the connections should be in secrets in Supabase already"): one place AMA OS gets its keys.
// First the keys AMA OS already saved and uses (ama_os.connections, set on its Connections screen or handed over by the hub),
// then the project's Supabase secrets, which the Toolkit also uses (same Supabase project). Values are never logged or returned.
import { sql } from "./amaos.ts";

// AMA OS name -> the Supabase secret name the Toolkit uses for the same thing
const SECRET: Record<string, string> = {
  GHL_TOKEN: "GHL_TOKEN",
  EFC_KEY_MARRICKVILLE: "EFC_API_KEY_MARRICKVILLE", EFC_KEY_CONCORD: "EFC_API_KEY_CONCORD", EFC_KEY_SYDENHAM: "EFC_API_KEY_SYDENHAM",
  EFC_KEY_SYLVANIA: "EFC_API_KEY_SYLVANIA", EFC_KEY_AUBURN: "EFC_API_KEY_WEST", // West is Auburn
  DEPUTY_TOKEN: "DEPUTY_TOKEN", DEPUTY_HOST: "DEPUTY_HOST",
  ANTHROPIC_API_KEY: "ANTHROPIC_API_KEY", // 9 Dec 2026: the Member Hub move check (Claude), as the hub used
  ANTHROPIC_API_KEY_BACKUP: "ANTHROPIC_API_KEY_BACKUP", // 16 Dec 2026 (Tate): used when Claude turns the main key down (claude.ts)
  GHL_NEWMEMBER_HOOK: "GHL_NEWMEMBER_HOOK", // 27 Dec 2026 (Tate): GHL's inbound webhook for new EFC members (efcnew.ts), in place of the 5 Zapier Zaps
  STRIPE_SECRET_KEY: "STRIPE_SECRET_KEY", // 27 Dec 2026: shop card sales (shoptick.ts); everything except camp and Parents Night Out is Stripe
  GMAIL_CLIENT_ID: "GMAIL_CLIENT_ID", GMAIL_CLIENT_SECRET: "GMAIL_CLIENT_SECRET",
  SPOTIFY_CLIENT_ID: "SPOTIFY_CLIENT_ID", SPOTIFY_CLIENT_SECRET: "SPOTIFY_CLIENT_SECRET", // 18 Dec 2026: the Double class page's Spotify remote (AMA's Spotify developer app) // 10 Dec 2026: AMA OS email (info@), AMA's internal Google app
};
const memo: Record<string, { v: string; at: number }> = {};

/** A key by AMA OS's name. Saved AMA OS key first, then the Supabase secret. "" if neither is set. */
export async function key(name: string): Promise<string> {
  const m = memo[name]; if (m && Date.now() - m.at < 300000) return m.v;
  let v = "";
  try { const r = await sql`select value from ama_os.connections where name = ${name}`; v = r.length ? String(r[0].value ?? "").trim() : ""; } catch (_) { /* fall through to the secret */ }
  if (!v && SECRET[name]) v = (Deno.env.get(SECRET[name]) ?? "").trim();
  if (!v && name === "ANTHROPIC_API_KEY") v = await key("ANTHROPIC_API_KEY_BACKUP"); // no main Claude key at all: use the backup
  memo[name] = { v, at: Date.now() };
  return v;
}

/** Where a key would come from (for the Connections screen and checks): "saved", "secret" or "missing". Never the value. */
export async function source(name: string): Promise<string> {
  try { const r = await sql`select 1 from ama_os.connections where name = ${name} and coalesce(value, '') <> ''`; if (r.length) return "saved"; } catch (_) { /* ignore */ }
  return SECRET[name] && (Deno.env.get(SECRET[name]) ?? "").trim() ? "secret" : "missing";
}
export const KEY_NAMES = Object.keys(SECRET);
