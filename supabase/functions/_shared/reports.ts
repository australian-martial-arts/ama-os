// 12 Dec 2026 (Mark: "we need to get all 80 over to the OS"): read-only report screens done by AMA OS itself, from the tabs the hub sends.
import { tab, freshness } from "./wave1.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";

/** Year to date (hub ytdByYear_): starts and stops from 1 January against the same point in every past year, from the Targets grid. */
export async function ytdNative(): Promise<Row> {
  const tw = (await tab("My work ticks", "Name")).find((x) => s(x["Name"]) === "setting:targets_grid");
  const v = tw ? ((JSON.parse(s(tw["Ticks"]) || "{}") as { v?: unknown[][] }).v ?? []) : [];
  if (v.length < 3) return { ok: false, error: "The Targets tab hasn't reached AMA OS yet." };
  const now = new Date(), p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now).map((x) => [x.type, x.value]));
  const yr = Number(p.year), mi = Number(p.month) - 1, day = Number(p.day), dim = new Date(Date.UTC(yr, mi + 1, 0)).getUTCDate(), frac = day / dim;
  const out: Record<string, Record<string, Record<number, number>>> = {};
  for (let i = 0; i < v.length - 13; i++) {
    const m = s(v[i][0]).trim().match(/^(.+?)\s*-\s*(start|stop)$/i); if (!m) continue;
    const school = m[1].trim(), kind = m[2].toLowerCase(), h = (v[i + 1] ?? []).map((x) => s(x).trim());
    h.forEach((x, c) => {
      if (!/^20\d\d$/.test(x)) return; const y = Number(x); let sum = 0, any = false;
      for (let r = 0; r <= mi; r++) { const val = (v[i + 2 + r] ?? [])[c]; if (val === "" || val === null || val === undefined || isNaN(Number(val))) continue; any = true; sum += r < mi ? Number(val) : Number(val) * frac; }
      if (!any) return;
      ((out[school] ??= {})[kind] ??= {})[y] = Math.round(sum);
    });
  }
  const lab = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(now);
  return { ok: true, month: mi, day, daysInMonth: dim, label: "1 Jan to " + lab, schools: out, native: true };
}

// ---- 12 Dec 2026: EFC live, EFC checks, media opt-outs and the retention report. The hub still builds them (overnight and on demand);
// it now sends the tabs and summaries to AMA OS, which shows them itself.
async function setting(name: string): Promise<string> { const r = (await tab("My work ticks", "Name")).find((x) => s(x["Name"]) === "setting:" + name); return r ? s(r["Ticks"]) : ""; }
const J = (t: string) => { try { return JSON.parse(t); } catch (_) { return null; } };
const cut10 = (v: unknown) => s(v) ? s(v).slice(0, 10) : "";
export async function efcLiveNative(): Promise<Row> {
  const S = J(await setting("efc_summaries")); if (!S) return { ok: false, error: "not here yet" };
  const fr = await freshness("EFC live"); if (fr == null || fr > 30) return { ok: false, error: "copy too old" }; // 12 Dec 2026: only a copy from the last 30 minutes
  const rows = await tab("EFC live", "_row"); if (!rows.length) return { ok: false, error: "not here yet" };
  const flagged = rows.filter((r) => s(r["Flags"])).map((r) => ({ school: r["School"] ?? "", name: r["Student"] ?? "", parent: r["Parent"] ?? "", mobile: s(r["Mobile"]), groups: r["Groups"] ?? "", last: cut10(r["Last attended"]), days: r["Days since"] ?? "", next: cut10(r["Next invoice"]), overdue: r["Overdue"] ?? "", flags: r["Flags"] ?? "" }));
  const dn = (x: Row) => x.days === "" || x.days == null ? 9999 : Number(x.days);
  flagged.sort((a, b) => dn(b) - dn(a));
  return { ok: true, summary: J(s(S.efc)), flagged, native: true };
}
export async function efcChecksNative(first: string): Promise<Row> {
  const S = J(await setting("efc_summaries")); if (!S) return { ok: false, error: "not here yet" };
  const fr = await freshness("EFC checks"); if (fr == null || fr > 30) return { ok: false, error: "copy too old" };
  let sum = J(s(S.checks)) as Row | null; const rows = await tab("EFC checks", "_row");
  let list = rows.map((r) => ({ type: r["Type"] ?? "", school: r["School"] ?? "", family: r["Family"] ?? "", mobile: s(r["Mobile"]), ref: r["Hub ref"] ?? "", dates: r["Hub dates"] ?? "", members: r["EFC members"] ?? "", billing: r["EFC billing"] ?? "", result: r["Result"] ?? "", problem: r["Problem"] ?? "", would: r["Would do in EFC"] ?? "" }));
  if (!["mark", "sarah", "hakan", "ridvan"].includes(first)) { list = list.filter((x) => x.type !== "Overdue"); if (sum) { sum = { ...sum }; delete sum.Overdue; } } // overdue money: Mark, Sarah, Hakan and Ridvan only
  return { ok: true, summary: sum, list, native: true };
}
export async function mediaoptNative(): Promise<Row> {
  const S = J(await setting("efc_summaries")); const meta = S ? (J(s(S.media)) ?? {}) as Row : null;
  if (!meta || !meta.at || Date.now() - Number(meta.at) > 6 * 36e5) return { ok: false, error: "stale" }; // the hub refreshes it when it's over 6 hours old
  const fr = await freshness("Media opt-out"); if (fr == null || fr > 30) return { ok: false, error: "copy too old" };
  const rows = await tab("Media opt-out", "_row");
  const at = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(Number(meta.at))).replace(/ (am|pm)$/i, (m) => " " + m.trim().toUpperCase()).replace(",", ",");
  return { ok: true, at, stats: meta.stats ?? {}, list: rows.filter((r) => s(r["Student"])).map((r) => ({ school: s(r["School"]), student: s(r["Student"]), age: r["Age"] ?? "", parent: s(r["Parent"]), groups: s(r["Groups"]), photo: s(r["Photo"]), since: s(r["Ticked on"]), form: s(r["Form"]) })), native: true };
}
export async function retentionNative(): Promise<Row> { const r = J(await setting("retention")) as Row | null; return r && r.ok !== false && Object.keys(r).length ? { ...r, native: true } : { ok: false, error: "not here yet" }; }
