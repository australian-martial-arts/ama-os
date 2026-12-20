// 18 Dec 2026 (Tate: "i got all the music files, use that rather than spotify"): AMA's own music for the Double class page.
// The files sit in a PRIVATE storage bucket (never public: they are bought songs, played only on AMA's tablets).
// One folder per playlist: p/<slug>/<key>.mp3 plus p/<slug>/list.m3u8 (the playlist file from the music app: order and names).
// Keys are the file name squashed to plain letters and digits, so "Ariana Grande - yes, and？.mp3" from the playlist matches
// "Ariana_Grande_-_yes_and.mp3" however the file was renamed on the way.
type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v));
const SB = Deno.env.get("SUPABASE_URL") ?? "", SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", BUCKET = "amaos-music";
const H = { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "application/json" };
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus)$/i;

export const keyOf = (name: string) => { const m = s(name).match(/\.([A-Za-z0-9]{2,5})$/), ext = m ? m[1].toLowerCase() : "";
  const base = s(name).replace(/\.[A-Za-z0-9]{2,5}$/, "").normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").toLowerCase().slice(0, 120);
  return base ? base + (ext ? "." + ext : "") : ""; };
const slugOf = (name: string) => s(name).normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "music";

let bucketOk = false;
async function ensureBucket() {
  if (bucketOk) return;
  const r = await fetch(SB + "/storage/v1/bucket/" + BUCKET, { headers: H }); await r.body?.cancel();
  if (r.status !== 200) {
    const c = await fetch(SB + "/storage/v1/bucket", { method: "POST", headers: H, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: 52428800 }) });
    const t = await c.text(); if (!c.ok && !/already exists/i.test(t)) throw new Error("Could not make the music store: " + t.slice(0, 120));
  }
  bucketOk = true;
}
async function listDir(prefix: string) {
  const r = await fetch(SB + "/storage/v1/object/list/" + BUCKET, { method: "POST", headers: H, body: JSON.stringify({ prefix, limit: 1000, sortBy: { column: "name", order: "asc" } }) });
  return r.ok ? (await r.json() as Row[]) : [];
}
async function readText(path: string) { const r = await fetch(SB + "/storage/v1/object/" + BUCKET + "/" + path, { headers: H }); return r.ok ? await r.text() : ""; }

function parseM3u(t: string) {
  const out: { key: string; title: string; artist: string; file: string }[] = []; let name = "", info = "";
  for (const raw of t.split(/\r?\n/)) { const l = raw.trim(); if (!l) continue;
    if (l.startsWith("#EXTPLAYLIST:")) { name = l.slice(13).trim(); continue; }
    if (l.startsWith("#EXTINF:")) { info = l.replace(/^#EXTINF:[^,]*,/, "").trim(); continue; }
    if (l.startsWith("#")) continue;
    const file = l.split(/[\\/]/).pop() ?? l, txt = info || file.replace(/\.[A-Za-z0-9]{2,5}$/, ""), i = txt.indexOf(" - ");
    out.push({ key: keyOf(file), file, artist: i > 0 ? txt.slice(0, i) : "", title: i > 0 ? txt.slice(i + 3) : txt }); info = ""; }
  return { name, tracks: out };
}
const fromFile = (key: string) => ({ key, file: key, artist: "", title: key.replace(/\.[a-z0-9]+$/, "") });

// every playlist: its tracks in order, which files are there and which are still missing
async function lists() {
  await ensureBucket();
  const dirs = (await listDir("p/")).filter((x) => !x.id).map((x) => s(x.name));
  const out = [];
  for (const d of dirs) {
    const files = (await listDir("p/" + d + "/")).filter((x) => x.id), have = new Map(files.filter((f) => AUDIO.test(s(f.name))).map((f) => [s(f.name), Number((f.metadata as Row | null)?.size ?? 0)]));
    const m = files.some((f) => f.name === "list.m3u8") ? parseM3u(await readText("p/" + d + "/list.m3u8")) : { name: "", tracks: [] };
    const seen = new Set<string>(), tracks = [] as { key: string; file: string; artist: string; title: string; here: boolean; size: number; extra?: boolean }[];
    for (const t of m.tracks) { if (!t.key || seen.has(t.key)) continue; seen.add(t.key); tracks.push({ ...t, here: have.has(t.key), size: have.get(t.key) ?? 0 }); }
    for (const [k, size] of have) if (!seen.has(k)) tracks.push({ ...fromFile(k), here: true, size, extra: m.tracks.length > 0 }); // extra: a song that isn't in the playlist file
    out.push({ id: d, name: m.name || d, tracks });
  }
  return out;
}

// ---------- AMA OS (Mark or Tate): see, add and remove ----------
export async function musList() { return { ok: true, lists: await lists() }; }
export async function musUp(b: Row) {
  await ensureBucket();
  const id = b.list ? slugOf(s(b.list)) : "", file = s(b.file);
  if (!id) return { ok: false, error: "Name the playlist first." };
  let path = "";
  if (/\.m3u8?$/i.test(file)) path = "p/" + id + "/list.m3u8";
  else if (AUDIO.test(file)) { const k = keyOf(file); if (!k) return { ok: false, error: "That file name has no letters in it." }; path = "p/" + id + "/" + k; }
  else return { ok: false, error: file + " isn't a music file (mp3, m4a, ogg, wav, flac) or a playlist (m3u8)." };
  const r = await fetch(SB + "/storage/v1/object/upload/sign/" + BUCKET + "/" + path, { method: "POST", headers: { ...H, "x-upsert": "true" }, body: "{}" });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) return { ok: false, error: "Could not start the upload: " + s(j.message || j.error).slice(0, 120) };
  return { ok: true, path, url: SB + "/storage/v1" + s(j.url) };
}
export async function musDel(b: Row) {
  const paths = ((b.paths ?? []) as unknown[]).map(s).filter((p) => /^p\/[a-z0-9-]+\/[a-z0-9.]+$/.test(p));
  if (b.list) { const id = slugOf(s(b.list)); for (const f of await listDir("p/" + id + "/")) if (f.id) paths.push("p/" + id + "/" + s(f.name)); }
  if (!paths.length) return { ok: true, removed: 0 };
  const r = await fetch(SB + "/storage/v1/object/" + BUCKET, { method: "DELETE", headers: H, body: JSON.stringify({ prefixes: paths }) }); await r.body?.cancel();
  return { ok: r.ok, removed: r.ok ? paths.length : 0, error: r.ok ? undefined : "Not removed." };
}

// ---------- the Double class page: the playlists with a link to each song (good for 12 hours) ----------
export async function musPlay() {
  const L = (await lists()).map((l) => ({ ...l, tracks: l.tracks.filter((t) => t.here) })).filter((l) => l.tracks.length);
  if (!L.length) return { ok: true, lists: [] };
  const all = L.flatMap((l) => l.tracks.map((t) => "p/" + l.id + "/" + t.key));
  const r = await fetch(SB + "/storage/v1/object/sign/" + BUCKET, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 43200, paths: all }) });
  const j = r.ok ? await r.json() as Row[] : [], url = new Map(j.map((x) => [s(x.path), x.signedURL ? SB + "/storage/v1" + s(x.signedURL) : ""]));
  return { ok: true, lists: L.map((l) => ({ id: l.id, name: l.name, tracks: l.tracks.map((t) => ({ id: l.id + "/" + t.key, size: t.size ?? 0, title: t.title, artist: t.artist, url: url.get("p/" + l.id + "/" + t.key) ?? "" })).filter((t) => t.url) })) };
}
