// 27 Dec 2026 (Mark, via Tate: "everything except camp off the hub"): AMA OS's own Google access for the jobs the hub did with Google:
// Sheets, Drive and Calendar. Google's org policy blocks service-account keys, so Mark signs in once as info@ with Google's own sign-in
// (OAuth, the same internal Google app and return address as Connect Gmail). The refresh token is kept in ama_os.connections
// (GOOGLE_REFRESH) and is never shown or logged. gapi() is how every Google job calls Google.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { GMAIL_BOX, GMAIL_REDIRECT } from "./gmail.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const GOOGLE_SCOPES = ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive", "https://www.googleapis.com/auth/calendar"];
const SCOPES = GOOGLE_SCOPES.join(" ") + " openid email";
const BACK = "https://ama-os.train-ama.com/";
export const HUB_SHEET = "1niFP6iyjEbWINasYw2S3mMBy6j-uV_s2vEFgCsbyq6s"; // the hub's main spreadsheet (HOLD.sheetId in Code.gs)
let tok = { v: "", exp: 0 };

async function hmac(msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode((await key("GMAIL_CLIENT_SECRET")) + ":amaos-google"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
/** Google's answer comes back to the Gmail return address; a state starting "g" is a Connect Google one. */
export const isGoogleState = (state: string) => /^g[0-9a-z]+\./.test(state);

/** The Google sign-in link (state signed, 15 minutes). */
export async function googleConnectUrl(by: string) {
  const id = await key("GMAIL_CLIENT_ID"); if (!id || !(await key("GMAIL_CLIENT_SECRET"))) return { ok: false, error: "AMA's Google app client ID and secret aren't saved yet." };
  const st = "g" + Date.now().toString(36) + "." + encodeURIComponent(by.split(" ")[0]), sig = await hmac(st);
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  Object.entries({ client_id: id, redirect_uri: GMAIL_REDIRECT, response_type: "code", scope: SCOPES, access_type: "offline", prompt: "consent", login_hint: GMAIL_BOX, state: st + "." + sig })
    .forEach(([k, v]) => u.searchParams.set(k, v));
  return { ok: true, url: u.toString() };
}

export async function googleCallback(url: URL): Promise<Response> {
  const page = (msg: string) => new Response(null, { status: 302, headers: { location: BACK + "?gg=" + encodeURIComponent(msg) + "#/conns" } });
  const code = url.searchParams.get("code") ?? "", state = url.searchParams.get("state") ?? "";
  if (!code) return page("Google didn't connect (" + (url.searchParams.get("error") ?? "no code") + ").");
  const p = state.split("."); if (p.length !== 3 || (await hmac(p[0] + "." + p[1])) !== p[2] || Date.now() - parseInt(p[0].slice(1), 36) > 900000) return page("That link has expired. Press Connect Google again.");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: await key("GMAIL_CLIENT_ID"), client_secret: await key("GMAIL_CLIENT_SECRET"), redirect_uri: GMAIL_REDIRECT, grant_type: "authorization_code" }) });
  const j = await r.json() as Row;
  if (!r.ok || !j.refresh_token) return page("Google didn't hand over access (" + s(j.error_description || j.error || "no refresh token") + ").");
  const who = await (await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + s(j.access_token) } })).json() as Row;
  if (s(who.email).toLowerCase() !== GMAIL_BOX) return page("That was " + s(who.email) + ". Please sign in as " + GMAIL_BOX + ".");
  const got = s(j.scope).split(" "), missing = GOOGLE_SCOPES.filter((x) => !got.includes(x));
  if (missing.length) return page("Google left out " + missing.map((x) => x.split("/").pop()).join(", ") + ". Press Connect Google again and tick every box.");
  const by = decodeURIComponent(p[1]);
  await sql`insert into ama_os.connections (name, value, set_by) values ('GOOGLE_REFRESH', ${s(j.refresh_token)}, ${by + " (Google sign-in)"}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'google connected', ${sql.json({ box: GMAIL_BOX, scopes: GOOGLE_SCOPES } as never)})`.catch(() => {});
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 };
  return page("Connected. AMA OS can now use info@'s Sheets, Drive and Calendar.");
}

export async function googleAccess(): Promise<string> {
  if (tok.v && Date.now() < tok.exp) return tok.v;
  const rt = (await sql`select value from ama_os.connections where name = 'GOOGLE_REFRESH'`)[0]?.value; if (!rt) throw new Error("GOOGLE_NOT_CONNECTED");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: s(rt), client_id: await key("GMAIL_CLIENT_ID"), client_secret: await key("GMAIL_CLIENT_SECRET"), grant_type: "refresh_token" }) });
  const j = await r.json() as Row; if (!r.ok) throw new Error("Google sign-in needs renewing (" + s(j.error) + "). Mark can press Connect Google again.");
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 }; return tok.v;
}

/** Call a Google API with info@'s access, e.g. gapi("https://sheets.googleapis.com/v4/spreadsheets/<id>/values/A1:B2"). */
export async function gapi(url: string, init: RequestInit = {}): Promise<Row> {
  const r = await fetch(url, { ...init, headers: { Authorization: "Bearer " + await googleAccess(), "content-type": "application/json", ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error(s((j.error as Row)?.message) || "Google said no (" + r.status + ")."); return j;
}

/** For the Connections screen: connected or not, by whom, and a live check of each of the three. */
export async function googleStatus() {
  const r = (await sql`select set_by, set_at from ama_os.connections where name = 'GOOGLE_REFRESH'`)[0];
  if (!r) return { ok: true, connected: false, box: GMAIL_BOX };
  const check = async (name: string, url: string) => { try { await gapi(url); return { name, ok: true }; } catch (e) { return { name, ok: false, error: s((e as Error).message).slice(0, 160) }; } };
  const checks = await Promise.all([check("Drive", "https://www.googleapis.com/drive/v3/about?fields=user"),
    check("Calendar", "https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=1"),
    check("Sheets", "https://sheets.googleapis.com/v4/spreadsheets/" + HUB_SHEET + "?fields=properties.title")]);
  return { ok: true, connected: true, box: GMAIL_BOX, by: s(r.set_by), at: r.set_at, checks };
}
