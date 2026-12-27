// 27 Dec 2026 (Tate: AMA OS's own tables become the master): how the hub's copy of a tab differs from ours once AMA OS owns it.
// Any difference means something in the hub still writes to that tab. Keeps counts, row keys and column names only, never values.
type R = { key: string; data: Record<string, unknown> };
export type Drift = { waiting?: boolean; n: number; hubOnly?: number; oursOnly?: number; changed?: number; cols?: string[]; rows?: string[] };

/** The same cell written two ways is the same: a date with or without its time zone, 5 and "5", "Yes" and "yes ", a phone that lost its 0 in the sheet. */
export function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  const t = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(t)) {
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(t) ? t + "T00:00:00" + sydOffset(t) : t); return isNaN(d.getTime()) ? t : "d" + Math.floor(d.getTime() / 1000);
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase();
  if (/^\+?[\d ]+(\.\d+)?$/.test(t)) { const x = t.replace(/[ +]/g, ""); return x.includes(".") ? String(Number(x)) : x.replace(/^0+(?=\d)/, ""); }
  return t.replace(/\r\n/g, "\n");
}
const HOUR = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }), OFF = new Map<string, string>(); // made once: making one per date used up the function's CPU time (27 Dec 2026)
export function sydOffset(day: string) { let o = OFF.get(day); if (!o) { const d = new Date(day + "T00:00:00Z"); o = isNaN(d.getTime()) ? "+10:00" : "+" + String(Number(HOUR.format(d))).padStart(2, "0") + ":00"; if (OFF.size > 20000) OFF.clear(); OFF.set(day, o); } return o; }

export function tabDrift(mine: R[], hub: R[]): Drift {
  const M = new Map(mine.map((r) => [r.key, r.data])), H = new Map(hub.map((r) => [r.key, r.data])), cols = new Set<string>(), rows: string[] = [];
  let hubOnly = 0, oursOnly = 0, changed = 0;
  for (const [k, d] of H) {
    const m = M.get(k); if (!m) { hubOnly++; rows.push(k); continue; }
    let c = false;
    for (const f of new Set([...Object.keys(d), ...Object.keys(m)])) if (cell(d[f]) !== cell(m[f])) { c = true; cols.add(f); }
    if (c) { changed++; rows.push(k); }
  }
  for (const k of M.keys()) if (!H.has(k)) { oursOnly++; rows.push(k); }
  return { n: hubOnly + oursOnly + changed, hubOnly, oursOnly, changed, cols: [...cols].slice(0, 20), rows: rows.slice(0, 20) };
}
