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
// 27 Dec 2026 (Tate: "Build code copy"): reading the hub's code (Apps Script API), asked for but not required, so a sign-in without it still works
export const SCRIPT_SCOPE = "https://www.googleapis.com/auth/script.projects.readonly";
const SCOPES = GOOGLE_SCOPES.join(" ") + " " + SCRIPT_SCOPE + " openid email";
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
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'google connected', ${sql.json({ box: GMAIL_BOX, scopes: GOOGLE_SCOPES, script: got.includes(SCRIPT_SCOPE) } as never)})`.catch(() => {});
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

// ---------- A copy of the hub's live code (27 Dec 2026, Tate: "Build code copy")
// The repo's apps-script/ copy is only as good as the last backup, and the old way needed a backup code nobody has. This reads the live
// code with info@'s Google access and saves it to ama_os.hub_backup, where the "Hub backup" workflow commits it to the repo.
// Read only: nothing in the hub is changed. Mark or Tate, from the Connections screen.
const KEEP = ["Code.gs", "HubUi.html", "CalendarAdmin.gs", "appsscript.json"];
// The Toolkit's pieces (CLAUDE.md): a copy without them is the wrong project or a broken hub, so it isn't saved
export const TK_MARKERS = { "Code.gs": ["amaSso_", "Black-belt-prep-system", "cbSkipSync", "'cbreply'", "'bbcalls'", "'bbcallout'", "AMA_SSO_SECRET", "CB_SKIP_KEY", "CB_REPLY_KEY", "PREP_HUB_KEY"], "HubUi.html": ["bbCallsRender", "hbAmaTkPick"] } as Record<string, string[]>;
/** Apps Script's own file list ({name, type, source}) as the repo names its files. */
export function scriptFiles(files: { name?: string; type?: string; source?: string }[]) {
  const ext: Record<string, string> = { server_js: ".gs", html: ".html", json: ".json" };
  return files.map((f) => ({ name: s(f.name) + (ext[s(f.type).toLowerCase()] ?? ""), content: s(f.source) })).filter((f) => KEEP.includes(f.name));
}
export function markersMissing(files: { name: string; content: string }[]) {
  const out: string[] = [];
  for (const [n, want] of Object.entries(TK_MARKERS)) { const f = files.find((x) => x.name === n); if (!f) { out.push(n); continue; } for (const w of want) if (!f.content.includes(w)) out.push(n + ": " + w); }
  return out;
}
export async function hubCodeCopy(by: string, b: Row) {
  let id = s(b.script).trim(); const m = /\/(?:projects|d)\/([A-Za-z0-9_-]{20,})/.exec(id); if (m) id = m[1];
  if (id && !/^[A-Za-z0-9_-]{20,}$/.test(id)) return { ok: false, error: "That isn't a script ID. Copy it from the Apps Script editor: Project settings, Script ID." };
  if (!id) id = s((await sql`select value from ama_os.settings where key = 'hub_script_id'`)[0]?.value);
  if (!id) return { ok: false, needId: true, error: "Paste the hub's Script ID (Apps Script editor: Project settings, Script ID)." };
  const version = s(b.version).trim().slice(0, 60) || "live " + new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric" }).format(new Date());
  let files: { name: string; content: string }[] = [], how = "", why: string[] = [];
  try { // a standalone script: Drive can export it with the access AMA OS already has
    const r = await fetch("https://www.googleapis.com/drive/v3/files/" + id + "/export?mimeType=" + encodeURIComponent("application/vnd.google-apps.script+json"), { headers: { Authorization: "Bearer " + await googleAccess() } });
    if (r.ok) { files = scriptFiles(((await r.json()) as { files?: [] }).files ?? []); how = "Drive"; } else why.push("Drive " + r.status);
  } catch (e) { why.push("Drive: " + s((e as Error).message).slice(0, 80)); }
  if (!files.length) try { // attached to the spreadsheet: only the Apps Script API can read it
    const j = await gapi("https://script.googleapis.com/v1/projects/" + id + "/content") as { files?: [] };
    files = scriptFiles(j.files ?? []); how = "Apps Script API";
  } catch (e) { why.push("Apps Script API: " + s((e as Error).message).slice(0, 160)); }
  if (!files.length) return { ok: false, error: "Couldn't read the hub's code. " + why.join("; "), help: [
    "In Google Cloud (project 856592344591) turn on the Apps Script API.",
    "Signed in as info@, open script.google.com/home/usersettings and turn on Google Apps Script API.",
    "Then press Connect Google again and tick every box, including \"View your Google Apps Script projects\".",
    "info@ needs at least view access to the hub's Apps Script project."] };
  const miss = markersMissing(files);
  if (miss.length) return { ok: false, error: "That copy is missing the Toolkit's pieces (" + miss.slice(0, 6).join(", ") + "), so it wasn't saved. Check the Script ID is the hub's." };
  for (const f of files) await sql`insert into ama_os.hub_backup (name, content, version) values (${f.name}, ${f.content}, ${version}) on conflict (name) do update set content = excluded.content, version = excluded.version, at = now()`;
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('hub_script_id', ${id}, ${by}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'hub code copied', ${sql.json({ version, how, files: files.map((f) => f.name + " " + f.content.length) } as never)})`.catch(() => {});
  return { ok: true, version, how, files: files.map((f) => ({ name: f.name, chars: f.content.length })) };
}
