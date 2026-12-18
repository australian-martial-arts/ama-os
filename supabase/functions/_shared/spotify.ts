// 18 Dec 2026 (Tate: "integrate Spotify into the double class page"): the Double class page (an Android tablet locked to it with FreeKiosk)
// controls the Spotify app playing on that tablet, through Spotify Connect, on AMA's Spotify Premium account. Connected once by Mark or
// Tate through Spotify's own sign-in (OAuth, AMA's Spotify developer app; its Client ID and secret are saved on Settings > Connections).
// The refresh token is kept in ama_os.connections (SPOTIFY_REFRESH) and never shown. The page can only play, pause, skip, change the
// volume and pick one of the account's playlists: it never sees the login.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const SP_REDIRECT = "https://ptdrcxngaptcgswfbjhg.supabase.co/functions/v1/amaos-sync?spotify=cb";
const SCOPES = "user-read-playback-state user-modify-playback-state user-read-currently-playing playlist-read-private playlist-read-collaborative";
const API = "https://api.spotify.com/v1";
let tok = { v: "", exp: 0 };

async function hmac(msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode((await key("SPOTIFY_CLIENT_SECRET")) + ":amaos-spotify"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
const basic = async () => "Basic " + btoa((await key("SPOTIFY_CLIENT_ID")) + ":" + (await key("SPOTIFY_CLIENT_SECRET")));

/** The Spotify sign-in link Mark or Tate opens to connect AMA's account (state is signed and expires in 15 minutes). */
export async function spConnectUrl(by: string) {
  const id = await key("SPOTIFY_CLIENT_ID"); if (!id || !(await key("SPOTIFY_CLIENT_SECRET"))) return { ok: false, error: "The Spotify app's Client ID and secret aren't saved yet (Settings > Connections)." };
  const st = Date.now().toString(36) + "." + encodeURIComponent(by.split(" ")[0]), sig = await hmac(st);
  const u = new URL("https://accounts.spotify.com/authorize");
  Object.entries({ client_id: id, redirect_uri: SP_REDIRECT, response_type: "code", scope: SCOPES, show_dialog: "true", state: st + "." + sig }).forEach(([k, v]) => u.searchParams.set(k, v));
  return { ok: true, url: u.toString() };
}

/** Spotify sends the person back here after they allow access. Saves the refresh token, then goes back to AMA OS. */
export async function spCallback(url: URL): Promise<Response> {
  const page = (msg: string) => new Response(null, { status: 302, headers: { location: "https://ama-os.train-ama.com/?sp=" + encodeURIComponent(msg) + "#/ckadmin" } });
  const code = url.searchParams.get("code") ?? "", state = url.searchParams.get("state") ?? "";
  if (!code) return page("Spotify didn't connect (" + (url.searchParams.get("error") ?? "no code") + ").");
  const p = state.split("."); if (p.length !== 3 || (await hmac(p[0] + "." + p[1])) !== p[2] || Date.now() - parseInt(p[0], 36) > 900000) return page("That link has expired. Press Connect Spotify again.");
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Authorization: await basic() },
    body: new URLSearchParams({ code, redirect_uri: SP_REDIRECT, grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({})) as Row;
  if (!r.ok || !j.refresh_token) return page("Spotify didn't hand over access (" + s(j.error_description || j.error || "no refresh token") + ").");
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 };
  const me = await (await fetch(API + "/me", { headers: { Authorization: "Bearer " + tok.v } })).json().catch(() => ({})) as Row;
  const by = decodeURIComponent(p[1]);
  await sql`insert into ama_os.connections (name, value, set_by) values ('SPOTIFY_REFRESH', ${s(j.refresh_token)}, ${by + " (Spotify sign-in: " + s(me.display_name || me.id).slice(0, 40) + ")"})
    on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'spotify connected', ${sql.json({ account: s(me.display_name || me.id), product: s(me.product) } as never)})`.catch(() => {});
  return page("Connected to Spotify (" + s(me.display_name || me.id) + (s(me.product) && s(me.product) !== "premium" ? ": this account isn't Premium, so the page can't control playback" : "") + ").");
}

async function access(): Promise<string> {
  if (tok.v && Date.now() < tok.exp) return tok.v;
  const rt = (await sql`select value from ama_os.connections where name = 'SPOTIFY_REFRESH'`)[0]?.value; if (!rt) throw new Error("NOTCONNECTED");
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Authorization: await basic() },
    body: new URLSearchParams({ refresh_token: s(rt), grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error("The Spotify sign-in needs renewing (" + s(j.error) + "). Mark or Tate can press Connect Spotify again.");
  if (j.refresh_token) await sql`update ama_os.connections set value = ${s(j.refresh_token)}, set_at = now() where name = 'SPOTIFY_REFRESH'`; // Spotify sometimes hands out a new one
  tok = { v: s(j.access_token), exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 - 60000 }; return tok.v;
}
async function sp(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, signal: AbortSignal.timeout(10000), headers: { Authorization: "Bearer " + await access(), "content-type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 204 || r.status === 202) return {};
  const j = await r.json().catch(() => ({})) as Row;
  if (!r.ok) { const m = s((j.error as Row)?.message || j.error); throw new Error(r.status === 404 ? "NODEVICE" : r.status === 403 && /premium/i.test(m) ? "Spotify needs a Premium account to be controlled." : "Spotify said " + r.status + (m ? ": " + m : "")); }
  return j;
}

/** The tablet's own Spotify: the device whose name the page was told, else the one playing, else the only phone/tablet/computer. */
async function pick(dev: string) {
  const d = ((await sp("/me/player/devices")).devices ?? []) as Row[], want = dev.toLowerCase();
  return d.find((x) => want && s(x.name).toLowerCase() === want) ?? d.find((x) => x.is_active) ?? (d.length === 1 ? d[0] : null) ?? null;
}

/** 18 Dec 2026 (Tate: "can i lock it down to certain playlists"): the playlists the tablet may play, chosen by Mark or Tate. None chosen: every playlist. */
export async function spAllowed(): Promise<string[]> {
  const r = await sql`select value from ama_os.connections where name = 'SPOTIFY_PLAYLISTS'`;
  try { const a = JSON.parse(s(r[0]?.value || "[]")); return Array.isArray(a) ? a.map(s).filter((u) => /^spotify:playlist:[A-Za-z0-9]+$/.test(u)) : []; } catch { return []; }
}
export async function spSetAllowed(uris: unknown, by: string) {
  const list = (Array.isArray(uris) ? uris : []).map(s).filter((u) => /^spotify:playlist:[A-Za-z0-9]+$/.test(u)).slice(0, 100);
  await sql`insert into ama_os.connections (name, value, set_by) values ('SPOTIFY_PLAYLISTS', ${JSON.stringify(list)}, ${by})
    on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', '', 'spotify playlists', ${sql.json({ n: list.length } as never)})`.catch(() => {});
  return { ok: true, allowed: list };
}

/** What the page shows: connected?, the device, what's playing, volume, the account's playlists (once). */
export async function spState(dev: string, lists: boolean) {
  try {
    const [pl, d] = await Promise.all([sp("/me/player").catch(() => ({} as Row)), sp("/me/player/devices")]);
    const devices = ((d.devices ?? []) as Row[]).map((x) => ({ id: s(x.id), name: s(x.name), type: s(x.type), active: !!x.is_active, volume: x.volume_percent }));
    const it = (pl.item ?? null) as Row | null, ctx = (pl.context ?? null) as Row | null;
    const out: Row = { ok: true, connected: true, devices, playing: !!pl.is_playing, device: pl.device ? s((pl.device as Row).name) : "", volume: pl.device ? (pl.device as Row).volume_percent : null,
      track: it ? { name: s(it.name), artist: ((it.artists ?? []) as Row[]).map((a) => s(a.name)).join(", "), art: s((((it.album as Row)?.images ?? []) as Row[]).slice(-1)[0]?.url || (((it.album as Row)?.images ?? []) as Row[])[0]?.url || "") } : null,
      context: ctx ? s(ctx.uri) : "" };
    if (lists) { const ok = await spAllowed();
      const all = (((await sp("/me/playlists?limit=50")).items ?? []) as Row[]).filter(Boolean).map((p) => ({ uri: s(p.uri), name: s(p.name), n: (p.tracks as Row)?.total ?? null, allowed: !ok.length || ok.includes(s(p.uri)) }));
      out.playlists = dev === "*" ? all : all.filter((p) => p.allowed); out.locked = ok.length > 0; }
    void dev; return out;
  } catch (e) { const m = String((e as Error).message ?? e); return m === "NOTCONNECTED" ? { ok: true, connected: false } : { ok: false, error: m === "NODEVICE" ? "Spotify isn't open on the tablet. Open the Spotify app there and play something." : m }; }
}

/** One button press from the page. */
export async function spDo(op: string, b: Row) {
  try {
    const d = await pick(s(b.dev)); if (!d) return { ok: false, error: "Spotify isn't open on the tablet. Open the Spotify app there and play something, then try again." };
    const q = "?device_id=" + encodeURIComponent(s(d.id));
    if (op === "play" && b.uri) { const ok = await spAllowed(); if (ok.length && !ok.includes(s(b.uri))) return { ok: false, error: "That playlist isn't one of the tablet's playlists." }; }
    if (op === "play") await sp("/me/player/play" + q, { method: "PUT", body: b.uri && /^spotify:playlist:[A-Za-z0-9]+$/.test(s(b.uri)) ? JSON.stringify({ context_uri: s(b.uri) }) : undefined });
    else if (op === "pause") await sp("/me/player/pause" + q, { method: "PUT" });
    else if (op === "next") await sp("/me/player/next" + q, { method: "POST" });
    else if (op === "prev") await sp("/me/player/previous" + q, { method: "POST" });
    else if (op === "vol") await sp("/me/player/volume?volume_percent=" + Math.max(0, Math.min(100, Math.round(Number(b.v) || 0))) + "&device_id=" + encodeURIComponent(s(d.id)), { method: "PUT" });
    else if (op === "shuffle") await sp("/me/player/shuffle?state=" + (b.on ? "true" : "false") + "&device_id=" + encodeURIComponent(s(d.id)), { method: "PUT" });
    else return { ok: false, error: "Unknown button" };
    return { ok: true };
  } catch (e) { const m = String((e as Error).message ?? e); return { ok: false, error: m === "NOTCONNECTED" ? "Spotify isn't connected to AMA OS yet." : m === "NODEVICE" ? "Spotify isn't open on the tablet. Open the Spotify app there and play something." : m }; }
}
