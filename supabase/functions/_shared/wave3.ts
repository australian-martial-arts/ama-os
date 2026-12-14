// Wave 3 (14 Dec 2026, Mark: "a large build overnight"): more hub screens that only show information, built by AMA OS itself.
// Each one goes live on its own only after AMA OS's answer matches the hub's answer, checked side by side as Mark (w3Check, run by the
// scheduled refresh). While they differ, or if the native read fails, the hub keeps doing it. The check stores only where the answers
// differ (the path and the kind of value), never the values themselves. Anything that texts or emails stays with the hub.
import { sql } from "./amaos.ts";
import { absentList, ABSC } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export type Me = { name: string; first: string; hubRole: string };

// ---------- absentee videos (hub absVideoList_): the instructor-video stage of the absent list, with the script in the viewer's name
export async function absVideo(me: Me) {
  const r = await absentList({ name: me.name }, { dry: true, noReplies: true }) as unknown as { items: Row[] };
  const items = r.items.filter((x) => x.group === "instructor").sort((a, b) => (Number(b.days) || 0) - (Number(a.days) || 0) || (Number((a as { _ord?: number })._ord) - Number((b as { _ord?: number })._ord)));
  for (const x of items) {
    delete x.rank; delete x.replied; delete x.replyOpen; delete x.email;
    x.note = s(x.stageText);
    const M = x.members as Row[];
    x.script = ABSC.videoScript.replace("{parent}", x.adult ? s(M[0].first) : (s(x.parent).split(" ")[0] || "there")).replace("{instructor}", me.name.split(" ")[0]).replace("{school}", s(x.school)).replace("{student}", M.map((m) => s(m.first)).join(" and "));
  }
  return { ok: true, items };
}

// ---------- the registry: which kinds, how to run them natively, and the bodies to check them with
type Entry = { run: (me: Me, b: Row) => Promise<Row>; read: (b: Row) => boolean; checks: Row[]; skip?: (me: Me) => boolean; strip?: string[] };
export const W3: Record<string, Entry> = {
  absvideo: { run: (me) => absVideo(me), read: () => true, checks: [{ kind: "absvideo" }], skip: (me) => me.hubRole === "instructor" },
};

// ---------- side-by-side check
const IGN = new Set(["native", "cachedAt", "_swr", "copyAge", "fresh", "timing", "at_", "_ms"]);
function kindOf(v: unknown) { return v === null || v === undefined ? "null" : Array.isArray(v) ? "array(" + v.length + ")" : typeof v === "string" ? "text(" + v.length + ")" : typeof v; }
function diff(a: unknown, b: unknown, path: string, out: string[], strip: Set<string>) {
  if (out.length >= 25) return;
  if (a === b) return;
  if (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9) return;
  if ((a === null || a === undefined || a === "") && (b === null || b === undefined || b === "")) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b)); }
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], path + "[" + i + "]", out, strip);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const A = a as Row, B = b as Row;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (IGN.has(k) || strip.has(k)) continue; diff(A[k], B[k], path + "." + k, out, strip); }
    return;
  }
  out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b) + (typeof a === typeof b && typeof a !== "object" ? " (different)" : ""));
}
export function compare(os: unknown, hub: unknown, strip: string[] = []) { const out: string[] = []; diff(os, hub, "", out, new Set(strip)); return out; }

/** Runs every check as Mark (the hub as Mark at the same moment). A kind goes live once a check matches; a later mismatch takes it off again. */
export async function w3Check(hubAs: (b: Row) => Promise<Row>, me: Me, only?: string) {
  const log: string[] = [];
  for (const [kind, e] of Object.entries(W3)) {
    if (only && only !== kind) continue;
    let same = true; const diffs: string[] = [];
    for (const b of e.checks) {
      try {
        const [os, hub] = await Promise.all([e.run(me, b), hubAs(b)]);
        if (!hub || (hub as Row).ok === false) { same = false; diffs.push("hub answered " + s((hub as Row)?.error).slice(0, 80)); continue; }
        const d = compare(os, hub, e.strip); if (d.length) { same = false; diffs.push(...d.map((x) => JSON.stringify(b).slice(0, 60) + " " + x)); }
      } catch (err) { same = false; diffs.push("native failed: " + String((err as Error).message ?? err).slice(0, 160)); }
    }
    await sql`insert into ama_os.cache (key, data, at) values (${"w3chk:" + kind}, ${sql.json({ same, diffs: diffs.slice(0, 25), at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    log.push(kind + ": " + (same ? "same" : diffs.length + " differences"));
  }
  OK = null;
  return log;
}
let OK: { t: number; m: Record<string, boolean> } | null = null;
/** Is this kind live natively (its last check matched)? Cached for a minute per function instance. */
export async function w3Ok(kind: string) {
  if (!W3[kind]) return false;
  if (!OK || Date.now() - OK.t > 60000) { const r = await sql`select key, data from ama_os.cache where key like 'w3chk:%'`; const m: Record<string, boolean> = {}; for (const x of r) m[s(x.key).slice(6)] = (x.data as Row).same === true; OK = { t: Date.now(), m }; }
  return !!OK.m[kind];
}
