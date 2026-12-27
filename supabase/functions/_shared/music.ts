// 18 Dec 2026 (Tate: "i got all the music files, use that rather than spotify"): AMA's own music for the Double class page.
// The files sit in a PRIVATE storage bucket (never public: they are bought songs, played only on AMA's tablets).
// One folder per playlist: p/<slug>/<key>.mp3 plus p/<slug>/list.m3u8 (the playlist file from the music app: order and names).
// Keys are the file name squashed to plain letters and digits, so "Ariana Grande - yes, and？.mp3" from the playlist matches
// "Ariana_Grande_-_yes_and.mp3" however the file was renamed on the way.
import { sql } from "./amaos.ts";
import { findCover } from "./covers.ts";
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

// ---------- 27 Dec 2026 (Tate: "i want to be able to control what songs, these are for our outside classes at like sydenham and marrickville") ----------
// Who gets each playlist, one ama_os.settings row per playlist (music_page:<playlist>): schools = { school: [songs switched off there] } for the
// music page (train-ama.com/music). A school that isn't in it doesn't get the playlist, so nothing shows there until it is switched on.
// dbl: false keeps a playlist off the Double class page (on unless switched off, as before).
export const MUS_SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
type Pick = { schools: Record<string, string[]>; dbl: boolean };
const cleanPick = (v: Row): Pick => { const src = (v.schools ?? {}) as Row, schools: Record<string, string[]> = {};
  for (const x of MUS_SCHOOLS) if (Array.isArray(src[x])) schools[x] = [...new Set((src[x] as unknown[]).map(s).filter((k) => /^[a-z0-9.]{1,130}$/.test(k)))].slice(0, 1000);
  return { schools, dbl: v.dbl !== false }; };
async function picks() { const r = await sql`select key, value from ama_os.settings where starts_with(key, 'music_page:')`, out = new Map<string, Pick>();
  for (const x of r) { let v: Row = {}; try { v = JSON.parse(s(x.value)) as Row; } catch { /* not readable: nothing is switched on */ } out.set(s(x.key).slice(11), cleanPick(v)); }
  return out; }
export async function musSet(b: Row, by: string) {
  const id = s(b.list); if (!/^[a-z0-9-]{1,60}$/.test(id)) return { ok: false, error: "Pick a playlist." };
  const v = cleanPick(b), key = "music_page:" + id;
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values (${key}, ${JSON.stringify(v)}, ${by}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  return { ok: true, ...v };
}

// ---------- AMA OS (Mark or Tate): see, add and remove ----------
export async function musList() { const [L, P] = await Promise.all([lists(), picks()]); return { ok: true, schools: MUS_SCHOOLS, lists: L.map((l) => ({ ...l, ...(P.get(l.id) ?? { schools: {}, dbl: true }) })) }; }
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
// 27 Dec 2026 (Tate: "a better way to upload, and faster", "if it's already there it can be in multiple playlists, no point uploading again"):
// each playlist keeps its own copy of a song, but the copy is made inside the store, so nothing is sent again.
type Have = { path: string; list: string; key: string; size: number };
async function library(): Promise<Have[]> {
  const dirs = (await listDir("p/")).filter((x) => !x.id).map((x) => s(x.name));
  return (await Promise.all(dirs.map(async (d) => (await listDir("p/" + d + "/")).filter((x) => x.id && AUDIO.test(s(x.name)))
    .map((x) => ({ path: "p/" + d + "/" + s(x.name), list: d, key: s(x.name), size: Number((x.metadata as Row | null)?.size ?? -1) }))))).flat();
}
async function copyTo(from: string, to: string) {
  const r = await fetch(SB + "/storage/v1/object/copy", { method: "POST", headers: { ...H, "x-upsert": "true" }, body: JSON.stringify({ bucketId: BUCKET, sourceKey: from, destinationKey: to }) }); await r.body?.cancel(); return r.ok; }
async function each<T, R>(L: T[], n: number, f: (x: T) => Promise<R>) { const out: R[] = new Array(L.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, L.length) }, async () => { while (i < L.length) { const k = i++; out[k] = await f(L[k]); } })); return out; }

/** Links for up to 40 files at once. Already in this playlist (same name and size): skipped. In another playlist: copied from there. */
export async function musUps(b: Row) {
  const id = b.list ? slugOf(s(b.list)) : "", F = (Array.isArray(b.files) ? b.files : []).slice(0, 40) as Row[]; if (!id) return { ok: false, error: "Name the playlist first." };
  await ensureBucket(); const lib = await library();
  return { ok: true, files: await each(F, 10, async (f): Promise<Row> => { const n = s(f.name), k = keyOf(n), same = AUDIO.test(n) && Number(f.size) > 0 ? lib.filter((x) => x.key === k && x.size === Number(f.size)) : [];
    if (same.some((x) => x.list === id) || (same.length && await copyTo(same[0].path, "p/" + id + "/" + k))) return { skip: true };
    const r = await musUp({ list: id, file: n }) as Row; return r.ok ? { url: r.url } : { error: r.error }; }) };
}
/** After a playlist file goes in: any of its songs that are already in another playlist are copied across. */
export async function musFill(b: Row) {
  const id = b.list ? slugOf(s(b.list)) : ""; if (!id) return { ok: false, error: "Name the playlist first." };
  const lib = await library(), mine = new Set(lib.filter((x) => x.list === id).map((x) => x.key)), want = [...new Set(parseM3u(await readText("p/" + id + "/list.m3u8")).tracks.map((t) => t.key))].filter((k) => k && !mine.has(k));
  const from = want.map((k) => lib.find((x) => x.key === k)).filter((x): x is Have => !!x);
  return { ok: true, copied: (await each(from, 10, (x) => copyTo(x.path, "p/" + id + "/" + x.key))).filter(Boolean).length };
}
/** Adds songs to a playlist's file (so they have proper names and a place in the order) and copies the ones picked from other playlists. */
export async function musAdd(b: Row) {
  const id = b.list ? slugOf(s(b.list)) : ""; if (!id) return { ok: false, error: "Name the playlist first." };
  await ensureBucket(); const lib = await library(), one = (v: unknown) => s(v).replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  let S = ((Array.isArray(b.songs) ? b.songs : []).slice(0, 1000) as Row[]).map((x) => ({ name: one(x.name), key: x.from ? s(x.from).split("/").pop() ?? "" : keyOf(one(x.name)), from: s(x.from) })).filter((x) => x.key);
  const pick = S.filter((x) => x.from), mine = new Set(lib.filter((x) => x.list === id).map((x) => x.key));
  const done = await each(pick, 10, async (x) => { if (mine.has(x.key)) return true; const f = lib.find((y) => y.path === x.from && y.key === x.key); return f ? await copyTo(f.path, "p/" + id + "/" + x.key) : false; });
  const failed = new Set(pick.filter((_, i) => !done[i]).map((x) => x.key)); S = S.filter((x) => !failed.has(x.key));
  const was = await readText("p/" + id + "/list.m3u8"); // a file that's there but didn't read must not be written over: that would lose the order
  if (!was && (await listDir("p/" + id + "/")).some((x) => x.name === "list.m3u8")) return { ok: false, error: "The playlist file didn't open just now. Try again." };
  const seen = new Set(parseM3u(was).tracks.map((t) => t.key));
  let t = was ? was.replace(/\s*$/, "\n") : "#EXTM3U\n#EXTPLAYLIST:" + (one(b.list) || id) + "\n" + [...mine].map((k) => k + "\n").join(""); if (!was) for (const k of mine) seen.add(k);
  for (const x of S) if (!seen.has(x.key)) { seen.add(x.key); t += "#EXTINF:0," + (x.from ? x.name : x.name.replace(/\.[A-Za-z0-9]{2,5}$/, "")) + "\n" + x.key + "\n"; }
  const r = await fetch(SB + "/storage/v1/object/" + BUCKET + "/p/" + id + "/list.m3u8", { method: "POST", headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "text/plain", "x-upsert": "true" }, body: t }); await r.body?.cancel();
  if (!r.ok) return { ok: false, error: "The playlist didn't save. Try again." };
  return { ok: true, added: pick.length - failed.size, failed: failed.size };
}
// 27 Dec 2026 (Tate: "go through each song name and find the cover"): one picture per song name, c/<song>.jpg in the same private store, shared by every
// playlist with that song. Each call looks up the next few; songs with no sure match are remembered (ama_os.settings music_nocover) and tried again after 30 days.
const covKey = (key: string) => key.replace(/\.[a-z0-9]+$/, "");
async function covSet() { const out = new Set<string>(); for (let o = 0; o < 10000; o += 1000) {
    const r = await fetch(SB + "/storage/v1/object/list/" + BUCKET, { method: "POST", headers: H, body: JSON.stringify({ prefix: "c/", limit: 1000, offset: o, sortBy: { column: "name", order: "asc" } }) });
    if (!r.ok) { await r.body?.cancel(); throw new Error("The music store didn't answer."); } const L = await r.json() as Row[]; for (const x of L) if (x.id) out.add(s(x.name).replace(/\.jpg$/, "")); if (L.length < 1000) break; }
  return out; }
export async function musCovers(b: Row) {
  const [L, have, row] = await Promise.all([lists(), covSet(), sql`select value from ama_os.settings where key = 'music_nocover'`]);
  const all = new Map<string, { title: string; artist: string }>(); for (const l of L) for (const t of l.tracks) { const k = covKey(t.key); if (t.here && k && !all.get(k)?.artist) all.set(k, { title: t.title, artist: t.artist }); }
  let none: Record<string, number> = {}; try { none = JSON.parse(s(row[0]?.value) || "{}"); } catch { /* starts again */ }
  if (b.again) none = {}; for (const k of Object.keys(none)) if (!all.has(k) || have.has(k) || Date.now() - none[k] > 30 * 864e5) delete none[k];
  const todo = [...all].filter(([k]) => !have.has(k) && !(k in none)), now = todo.slice(0, 12); let found = 0, busy = 0;
  await each(now, 3, async ([k, t]) => { try {
      const c = t.artist ? await findCover(t.title, t.artist) : { url: "", as: "" }; if (!c) { busy++; return; } if (!c.url) { none[k] = Date.now(); return; }
      if (!/^https:\/\/[a-z0-9-]+\.dzcdn\.net\//.test(c.url)) { none[k] = Date.now(); return; }
      const p = await fetch(c.url, { signal: AbortSignal.timeout(10000) }), pic = p.ok ? new Uint8Array(await p.arrayBuffer()) : null; if (!pic || pic.length < 500 || pic.length > 2e6 || pic[0] !== 0xFF || pic[1] !== 0xD8) { busy++; return; }
      const r = await fetch(SB + "/storage/v1/object/" + BUCKET + "/c/" + k + ".jpg", { method: "POST", headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "image/jpeg", "x-upsert": "true" }, body: pic }); await r.body?.cancel(); if (r.ok) found++; else busy++;
    } catch { busy++; } });
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('music_nocover', ${JSON.stringify(none)}, 'covers', now()) on conflict (key) do update set value = excluded.value, set_at = now()`;
  const got = [...all.keys()].filter((k) => have.has(k)).length + found;
  return { ok: true, total: all.size, got, left: all.size - got - Object.keys(none).length, busy, none: Object.keys(none).map((k) => { const t = all.get(k)!; return (t.artist ? t.artist + " - " : "") + t.title; }).sort() };
}
export async function musDel(b: Row) {
  const paths = ((b.paths ?? []) as unknown[]).map(s).filter((p) => /^p\/[a-z0-9-]+\/[a-z0-9.]+$/.test(p));
  if (b.list) { const id = slugOf(s(b.list)); for (const f of await listDir("p/" + id + "/")) if (f.id) paths.push("p/" + id + "/" + s(f.name)); }
  if (!paths.length) return { ok: true, removed: 0 };
  const r = await fetch(SB + "/storage/v1/object/" + BUCKET, { method: "DELETE", headers: H, body: JSON.stringify({ prefixes: paths }) }); await r.body?.cancel();
  if (r.ok && b.list) await sql`delete from ama_os.settings where key = ${"music_page:" + slugOf(s(b.list))}`; // the playlist is gone: so are its choices
  return { ok: r.ok, removed: r.ok ? paths.length : 0, error: r.ok ? undefined : "Not removed." };
}

// ---------- the Double class page: the playlists with a link to each song (good for 12 hours) ----------
// page "music": the playlists switched on for any school, each with its schools and the songs switched off there (the page shows the school picked on it,
// so a phone used at two schools keeps both schools' downloads)
export async function musPlay(page: "double" | "music" = "double") {
  const music = page === "music", P = await picks().catch((e) => { if (music) throw e; return new Map<string, Pick>(); });
  const everyone = await lists(), on = (id: string) => Object.values(P.get(id)?.schools ?? {});
  if (music && !everyone.length && [...P.values()].some((p) => Object.keys(p.schools).length)) return { ok: false, lists: [], error: "The music store didn't answer. Try again." };
  const L = everyone.filter((l) => music ? on(l.id).length : P.get(l.id)?.dbl !== false)
    .map((l) => ({ ...l, tracks: l.tracks.filter((t) => t.here && (!music || on(l.id).some((off) => !off.includes(t.key)))) })).filter((l) => l.tracks.length);
  if (!L.length) return { ok: true, page, lists: [] };
  const covs = music ? await covSet().catch(() => new Set<string>()) : new Set<string>(), covOf = (k: string) => "c/" + covKey(k) + ".jpg", songs = L.flatMap((l) => l.tracks);
  const all = [...L.flatMap((l) => l.tracks.map((t) => "p/" + l.id + "/" + t.key)), ...new Set(songs.filter((t) => covs.has(covKey(t.key))).map((t) => covOf(t.key)))];
  const r = await fetch(SB + "/storage/v1/object/sign/" + BUCKET, { method: "POST", headers: H, body: JSON.stringify({ expiresIn: 43200, paths: all }) });
  const j = r.ok ? await r.json() as Row[] : [], url = new Map(j.map((x) => [s(x.path), x.signedURL ? SB + "/storage/v1" + s(x.signedURL) : ""]));
  if (music && !r.ok) return { ok: false, lists: [], error: "The music store didn't answer. Try again." };
  return { ok: true, page, lists: L.map((l) => ({ id: l.id, name: l.name, ...(music ? { schools: P.get(l.id)?.schools ?? {} } : {}), tracks: l.tracks.map((t) => ({ id: l.id + "/" + t.key, size: t.size ?? 0, title: t.title, artist: t.artist, url: url.get("p/" + l.id + "/" + t.key) ?? "", ...(music && url.get(covOf(t.key)) ? { cov: url.get(covOf(t.key)) } : {}) })).filter((t) => t.url) })) };
}
