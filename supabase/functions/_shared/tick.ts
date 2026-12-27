// 27 Dec 2026 (Tate: "do the 13 hub timers"): the few things every timer moved from the hub needs: kept notes, one run at a time, and a
// row for the hub's sheets.
import { sql } from "./amaos.ts";

export type Row = Record<string, unknown>;
export const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney", DAY = 864e5;
export const HUB_LINK = "https://train.australianmartialarts.com.au/admin";
export const err = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 160);
export const ymd = (d: Date | number = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
export const clockOf = (d: Date | number = Date.now()) => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(d), g = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0); return { h: g("hour"), m: g("minute") }; };
export const dowOf = (d: string) => new Date(d + "T12:00:00Z").getUTCDay() || 7; // 1 Monday to 7 Sunday
export const shift = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
export const gap = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / DAY);
export const m9 = (v: unknown) => { const d = s(v).replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
export const cap = (n: unknown) => { const f = s(n).split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };
/** A sheet date: a Sydney day from a date-time, a $date stamp, or the text as it is. */
export const at = (v: unknown) => Date.parse(s((v as Row)?.$date ?? v)) || 0;

export async function load<T>(key: string): Promise<T | null> { return ((await sql`select data from ama_os.cache where key = ${key}`)[0]?.data as T) ?? null; }
export const save = (key: string, v: unknown) => sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
/** True for one run at a time, and not again for this many minutes. */
export async function claim(key: string, mins: number) {
  return !!(await sql`insert into ama_os.cache (key, data, at) values (${key}, '{}'::jsonb, now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - ${mins} * interval '1 minute' returning 1`).length;
}
/** A change for one of the hub's sheets (shown in AMA OS at once, copied by the hub). */
export const queue = (tab: string, col: string, id: string, op: "add" | "set", f: Row, by = "AMA OS") => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${col}, ${op}, ${sql.json(f as never)}, ${by})`;
export const now$ = () => ({ $date: new Date().toISOString() });
/** When Mark or Tate handed this automation to AMA OS. */
export async function movedAt(automation: string) { const r = (await sql`select moved_at from ama_os.automations where key = ${automation}`)[0]?.moved_at; return r ? new Date(r as string).getTime() : Date.now(); }
