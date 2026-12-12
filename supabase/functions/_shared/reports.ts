// 12 Dec 2026 (Mark: "we need to get all 80 over to the OS"): read-only report screens done by AMA OS itself, from the tabs the hub sends.
import { tab } from "./wave1.ts";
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
