// amaos-conn: AMA OS's own keys for EFC and GHL (owners only), so AMA OS reads from the source systems directly.
// Keys are saved privately and never returned. "test" checks each key works with a read-only call.
// The hub can hand over the keys it already uses ("import"), when an owner taps the button in the hub's Connections box;
// that call is checked with the AMA OS sync key, not a sign-in.
import { cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";

const OWNERS = ["mark", "sarah", "hakan", "ridvan", "tate"]; // 8 Dec 2026 (Mark): Tate full access
const SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
const NAMES: Record<string, string> = {
  GHL_TOKEN: "GHL (GoHighLevel) private integration token",
  GMAIL_CLIENT_ID: "Email (info@): Google app Client ID",
  GMAIL_CLIENT_SECRET: "Email (info@): Google app Client secret",
  SPOTIFY_CLIENT_ID: "Spotify (Double class music): app Client ID",
  SPOTIFY_CLIENT_SECRET: "Spotify (Double class music): app Client secret",
  ...Object.fromEntries(SCHOOLS.map((s) => ["EFC_KEY_" + s.toUpperCase(), "EFC read key: " + s])),
};
const GHL = { base: "https://services.leadconnectorhq.com", version: "2021-04-15", location: "mJHWOMMUzCTf7U6UVESA" };
const EFC_BASES = ["https://api.efcaquila.com", "https://api.efcaquila.net"];

async function get(name: string) { const r = await sql`select value from ama_os.connections where name = ${name}`; return r.length ? String(r[0].value) : ""; }
async function test(name: string) {
  const v = await get(name); if (!v) return { ok: false, result: "Not set yet" };
  try {
    if (name === "GMAIL_CLIENT_ID") return /\.apps\.googleusercontent\.com$/.test(v) ? { ok: true, result: "Saved. Looks like a Google Client ID." } : { ok: false, result: "Saved, but a Client ID normally ends in .apps.googleusercontent.com" };
    if (name === "SPOTIFY_CLIENT_ID") return /^[0-9a-f]{32}$/i.test(v) ? { ok: true, result: "Saved. Looks like a Spotify Client ID." } : { ok: false, result: "Saved, but a Spotify Client ID is normally 32 letters and numbers" };
    if (name === "SPOTIFY_CLIENT_SECRET") { // 18 Dec 2026: check the pair with Spotify (an app-only token, no account access)
      const id = await get("SPOTIFY_CLIENT_ID"); if (!id) return { ok: true, result: "Saved. Add the Client ID too, then test." };
      const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(id + ":" + v) }, body: "grant_type=client_credentials" });
      return { ok: r.ok, result: r.ok ? "Spotify accepted the app. Now press Connect Spotify (Classes > Check-in tablets)." : "Spotify didn't accept the Client ID and secret (" + r.status + ")" }; }
    if (name === "GMAIL_CLIENT_SECRET") return { ok: true, result: "Saved. It is checked when you press Connect Gmail on My work > Email." };
    if (name === "GHL_TOKEN") {
      // Same call the hub makes (calendar groups), so it only needs the access the hub's key already has.
      const r = await fetch(`${GHL.base}/calendars/groups?locationId=${GHL.location}`, { headers: { Authorization: "Bearer " + v, Version: GHL.version, Accept: "application/json" } });
      const j = r.ok ? await r.json().catch(() => ({})) : {};
      return { ok: r.ok, result: r.ok ? "Connected to GHL (" + ((j as { groups?: unknown[] }).groups ?? []).length + " calendar groups)" : "GHL said " + r.status + (r.status === 401 ? " (key not accepted)" : "") };
    }
    // Try every EFC address the hub knows; the key only works on one of them.
    const tried: string[] = [];
    for (const base of EFC_BASES) {
      const r = await fetch(base + "/version/1/identity", { headers: { "X-API-KEY": v, Accept: "application/json" } });
      if (r.ok) { const j = await r.json().catch(() => ({})); const loc = j?.locations?.[0]?.name ?? j?.locations?.[0]?.id ?? ""; return { ok: true, result: "Connected to EFC" + (loc ? " (" + loc + ")" : "") }; }
      tried.push(base.replace("https://api.", "") + " " + r.status);
    }
    return { ok: false, result: "EFC did not accept the key (" + tried.join(", ") + ")" };
  } catch (_e) { return { ok: false, result: "Could not reach it" }; }
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const body = await req.json().catch(() => ({})) as { act?: string; name?: string; value?: string; keys?: Record<string, string>; by?: string; lists?: boolean; uris?: string[] };
    // From the hub, when an owner taps "Send to AMA OS" (checked with the sync key).
    const sk = req.headers.get("x-amaos-sync-key");
    if (sk) {
      const want = Deno.env.get("AMAOS_SYNC_KEY") ?? "";
      if (!want || (await sha256(sk)) !== (await sha256(want))) return json({ ok: false, error: "Not allowed." }, 401);
      if (body.act !== "import" || !body.keys) return json({ ok: false, error: "Nothing to import." }, 400);
      const by = String(body.by ?? "hub").slice(0, 60) + " (from the hub)"; let n = 0;
      for (const [k, v] of Object.entries(body.keys)) {
        if (!NAMES[k] || !String(v ?? "").trim()) continue;
        await sql`insert into ama_os.connections (name, value, set_by) values (${k}, ${String(v).trim()}, ${by}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
        n++;
      }
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, 'hub', 'owner', 'connections-import', ${sql.json({ count: n })})`;
      return json({ ok: true, imported: n });
    }
    const g = await requireStaff(req);
    if (!g.staff) return json({ ok: false, error: g.error }, g.status ?? 403);
    if (!OWNERS.includes(g.staff.first)) return json({ ok: false, error: "Owners only." }, 403);
    const act = String(body.act ?? "list");
    if (act === "set") {
      const name = String(body.name ?? ""), v = String(body.value ?? "").trim();
      if (!NAMES[name]) return json({ ok: false, error: "Unknown connection." }, 400);
      if (v.length < 10) return json({ ok: false, error: "That doesn't look like a full key." }, 400);
      await sql`insert into ama_os.connections (name, value, set_by) values (${name}, ${v}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${g.staff.name}, ${g.staff.login}, ${g.staff.role}, 'connection-set', ${sql.json({ name })})`;
      return json({ ok: true, ...(await test(name)) });
    }
    if (act === "spconnect") { // 18 Dec 2026: the Spotify sign-in link (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate connects Spotify." }, 403);
      const S = await import("../_shared/spotify.ts"); return json(await S.spConnectUrl(g.staff.name)); }
    if (act === "spstate") { const S = await import("../_shared/spotify.ts"); return json(await S.spState(body.lists ? "*" : "", !!body.lists)); }
    if (act === "spallow") { // 18 Dec 2026: the playlists the Double class tablet may play (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate chooses the playlists." }, 403);
      const S = await import("../_shared/spotify.ts"); return json(await S.spSetAllowed(body.uris, g.staff.name)); }
    if (act === "test") { const name = String(body.name ?? ""); if (!NAMES[name]) return json({ ok: false, error: "Unknown connection." }, 400); return json(await test(name)); }
    const rows = await sql`select name, set_by, set_at from ama_os.connections`;
    const have = Object.fromEntries(rows.map((r) => [r.name, { by: r.set_by, at: new Date(r.set_at as string).toISOString() }]));
    return json({ ok: true, list: Object.entries(NAMES).map(([name, label]) => ({ name, label, set: !!have[name], by: have[name]?.by ?? "", at: have[name]?.at ?? "" })) });
  } catch (e) {
    return json({ ok: false, error: "Something went wrong. Please try again.", detail: String((e as Error).message ?? e).slice(0, 200) }, 500);
  }
});
