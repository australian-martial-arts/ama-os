// 27 Dec 2026 (Tate: "go through each song name and find the cover"): the cover for a song, looked up by name and artist in Deezer's public
// music catalogue (api.deezer.com, no key needed, 50 searches per 5 seconds). Apple's refuses searches from servers. Only a match on BOTH the song's name and one of its
// artists counts: a wrong cover is worse than none.
const strip = (v: string) => v.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’`]/g, "");
const sq = (v: string) => strip(v).replace(/[^\p{L}\p{N}]/gu, "");
const EXTRA = /\b(feat|ft|featuring|with|from|cover of|radio edit|glee cast version|soundtrack|original mix|full vocal mix|vocal edit)\b/i;
/** The song's own name: without "(feat. ...)", "- Radio Edit", "from the film" and so on. A remix keeps its name in `mix`. */
export function songName(title: string) {
  let t = title.trim(), mix = ""; const bits: string[] = [];
  t = t.replace(/[([]([^()[\]]*)[)\]]/g, (m, x: string, at: number) => { if (at === 0) return m; bits.push(x); return " "; });
  const p = t.split(/\s+[-–—|]\s+/); t = p.shift() ?? ""; bits.push(...p);
  for (const b of bits) if (/remix|\bmix\b|version|edit/i.test(b) && !EXTRA.test(b)) mix = b;
  return { main: t.replace(/\s+(feat\.?|ft\.?)\s.*$/i, "").replace(/\s+/g, " ").trim() || title.trim(), mix };
}
export const artistsOf = (a: string) => a.split(/\s*(?:,|;|&|\/|\bfeat\.?|\bft\.?|\bx\b|\band\b)\s+/i).map((x) => x.trim()).filter(Boolean);
export type Hit = { trackName?: string; artistName?: string; collectionName?: string; collectionArtistName?: string; artworkUrl100?: string };
/** The best hit's picture (300 x 300), or "". */
export function best(title: string, artist: string, hits: Hit[]) {
  const { main, mix } = songName(title), want = sq(main), whole = sq(artist), who = artistsOf(artist).map(sq).filter((x) => x.length > 1); let top = 0, out: Hit | null = null; if (!want) return null;
  for (const h of hits) { if (!h.artworkUrl100 || !h.trackName) continue; const n = songName(h.trackName), got = sq(n.main), by = sq(h.artistName ?? ""), also = sq(h.trackName); // "8-Bit Arcade" and karaoke releases name the real artist in the title, so the release itself must be BY one of them
    if (/\b(8-bit|emulation|karaoke|tribute|made famous|originally performed|instrumental)\b/i.test(h.trackName + " " + (h.artistName ?? "")) && !/\b(karaoke|instrumental|tribute)\b/i.test(title)) continue;
    if (got !== want && !(want.length > 7 && got.length > 7 && (got.startsWith(want) || want.startsWith(got)))) continue;
    const own = (w: string) => by === w || (w.length > 3 && by.includes(w)) || (by.length > 3 && w.includes(by)); if (!who.some(own) && !(by.length > 1 && own(whole))) continue; const names = who.filter((w) => by.includes(w) || also.includes(w)).length + (who[0] && own(who[0]) ? 1 : 0);
    let p = 10 + (got === want ? 5 : 0) + Math.min(names, 4) * 2; const m = sq(mix), hm = sq(n.mix); if (m && hm && (hm.includes(m) || m.includes(hm))) p += 6; else if (!m && hm) p -= 5;
    const c = (h.collectionName ?? "").toLowerCase(); if (/various artists/i.test(h.collectionArtistName ?? "") || /\b(hits|now that|party|workout|playlist|best of|ministry of sound|anthems|dj mix|karaoke|tribute)\b/.test(c)) p -= 4; if (/slowed|sped up|re-?recorded|\blive\b/i.test(h.trackName) && !/slowed|sped up|re-?recorded|\blive\b/i.test(title)) p -= 4; // the song's own release, not a compilation
    if (p > top) { top = p; out = h; } }
  return out;
}
type Dz = { title?: string; artist?: { name?: string }; album?: { title?: string; cover_medium?: string; cover_big?: string } };
/** null: no answer (try again later). "": no sure match. */
export async function findCover(title: string, artist: string): Promise<{ url: string; as: string } | null> {
  const { main, mix } = songName(title), A = artistsOf(artist), terms = [...new Set([[A[0], main, mix], [A[0], main], [A[1], main], [main, A[A.length - 1]], [main]].map((x) => x.filter(Boolean).join(" ")))];
  for (const t of terms) {
    const r = await fetch("https://api.deezer.com/search?" + new URLSearchParams({ q: t.slice(0, 180), limit: "40" }), { signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!r || !r.ok) { await r?.body?.cancel(); return null; } const j = await r.json().catch(() => null) as { data?: Dz[]; error?: unknown } | null; if (!j || j.error) return null; // error: too many searches just now
    const h = best(title, artist, (j.data ?? []).map((x) => ({ trackName: x.title, artistName: x.artist?.name, collectionName: x.album?.title, artworkUrl100: x.album?.cover_big })));
    if (h) return { url: h.artworkUrl100!, as: [h.trackName, h.artistName, h.collectionName].join(" | ") }; }
  return { url: "", as: "" };
}
