// 27 Dec 2026 (Tate: "what if i dont need an answer for them"): questions Kate couldn't answer that don't need an answer. "Not needed" on the weekly
// report takes one off the list, in every week; it can be put back. Kept in ama_os.settings 'voice_gaps_skip'. Kate herself is not changed by this.
export type Skip = { q: string; keys: string[]; by: string; at: string };
export type Gap = { q: string; ids: string[]; keys?: string[] };
export const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Same words, or the same calls' questions put under new words when the week was grouped again. A new call asking it differently still shows. */
export function skipFor(g: Gap, skips: Skip[]): Skip | undefined {
  const same = skips.find((x) => norm(x.q) === norm(g.q)); if (same) return same;
  if (!g.keys?.length) return undefined;
  const by = skips.find((x) => x.keys.includes(g.keys![0])), all = new Set(skips.flatMap((x) => x.keys));
  return by && g.keys.every((k) => all.has(k)) ? by : undefined;
}
/** The list after "Not needed" or "Put back". Null when there is nothing to change. */
export function skipEdit(list: Skip[], b: Record<string, unknown>, by: string, at: string): Skip[] | null {
  const q = String(b.q ?? "").replace(/\s+/g, " ").trim().slice(0, 200); if (!norm(q)) return null;
  const rest = list.filter((x) => norm(x.q) !== norm(q));
  if (b.op === "back") return rest.length === list.length ? null : rest;
  if (b.op !== "skip") return null;
  const keys = (Array.isArray(b.keys) ? b.keys : []).map((k) => String(k).slice(0, 220)).slice(0, 150);
  return [...rest, { q, keys, by, at }].slice(-500);
}
