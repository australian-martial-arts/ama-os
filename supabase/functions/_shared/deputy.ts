// 8 Dec 2026 (Mark): Deputy for AMA OS, using the project's DEPUTY_TOKEN secret (a permanent token, the same one the Toolkit can use).
// AMA OS never refreshes the Toolkit's own Deputy sign-in (public.cb_deputy_auth): two systems renewing one sign-in would break it.
import { key } from "./keys.ts";

const DEFAULT_HOST = "748e6a11114707.au.deputy.com";

export async function deputyConnected() { return !!(await key("DEPUTY_TOKEN")); }

/** One Deputy API call (path after /api/v1/). Tries "Bearer" then "OAuth" (Deputy accepts one or the other depending on the install). 20-second limit. */
export async function dep(path: string, init: RequestInit = {}): Promise<unknown> {
  const tok = (await key("DEPUTY_TOKEN")).replace(/^(Bearer|OAuth)\s+/i, "");
  if (!tok) throw new Error("Deputy isn't connected to AMA OS (no DEPUTY_TOKEN secret).");
  const host = ((await key("DEPUTY_HOST")) || DEFAULT_HOST).replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const go = (scheme: string) => fetch("https://" + host + "/api/v1/" + path, { ...init, signal: AbortSignal.timeout(20000),
    headers: { Authorization: scheme + " " + tok, "Content-Type": "application/json", Accept: "application/json", ...(init.headers ?? {}) } });
  let r = await go("Bearer");
  if (r.status === 401 || r.status === 403) r = await go("OAuth");
  const t = await r.text(); let j: unknown = t; try { j = JSON.parse(t); } catch (_) { /* text */ }
  if (!r.ok) throw new Error("Deputy " + r.status + ": " + String(typeof j === "string" ? j : JSON.stringify(j)).slice(0, 160));
  return j;
}
/** Deputy QUERY on a resource (read only). */
export async function depQuery(resource: string, search: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  return await dep("resource/" + resource + "/QUERY", { method: "POST", body: JSON.stringify({ search, max: 500, ...extra }) }) as Record<string, unknown>[];
}

/** Every page of a Deputy QUERY (500 a page, like the hub's deputyQuery_). */
export async function depAll(resource: string, search: Record<string, unknown> = {}, max = 5000) {
  let out: Record<string, unknown>[] = [], start = 0;
  for (;;) { const page = await depQuery(resource, search, { start }); out = out.concat(page ?? []); if (!page || page.length < 500 || out.length >= max) break; start += 500; }
  return out;
}

// ---------------- Leave for Approvals (hub payLeave_ + the leave/cover part of myApprovals_) ----------------
const TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const fmtDay = (d: string) => d ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(d)).replace(",", "") : "";
const hm = (u: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const payFmt = (u: number) => fmtDay(new Date(u * 1000).toISOString()) + ", " + hm(u); // hub payFmt_ "EEE d MMM, h:mma"
let META: { at: number; names: Record<string, string>; school: Record<string, string>; rules: Record<string, string> } | null = null;
async function meta() { // hub payMeta_ + payLeaveRules_ (10 minutes)
  if (META && Date.now() - META.at < 600000) return META;
  const [cos, units, emps, rules] = await Promise.all([dep("resource/Company"), dep("resource/OperationalUnit"), depAll("Employee", { s1: { field: "Active", type: "eq", data: true } }), dep("resource/LeaveRules")]) as Record<string, unknown>[][];
  const co: Record<string, string> = {}; cos.forEach((c) => { if (c.Active !== false) co[String(c.Id)] = String(c.CompanyName).replace(/^Australian Martial Arts Academy\s*/, "") || String(c.CompanyName); });
  const school: Record<string, string> = {}; units.forEach((u) => { if (co[String(u.Company)] && u.Active !== false) school[String(u.Id)] = co[String(u.Company)]; });
  const names: Record<string, string> = {}; emps.forEach((e) => { names[String(e.Id)] = String(e.DisplayName); });
  const rl: Record<string, string> = {}; rules.forEach((r) => { rl[String(r.Id)] = String(r.Name).replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+-\s+Leave$/, "").trim(); });
  META = { at: Date.now(), names, school, rules: rl }; return META;
}
let LEAVE: { at: number; items: Record<string, unknown>[] } | null = null;
/** The leave and cover items the hub's Approvals shows (Deputy leave ending today or later: awaiting approval, or approved with rostered shifts to cover). 2 minutes. */
export async function leaveApprovalItems(): Promise<Record<string, unknown>[]> {
  if (LEAVE && Date.now() - LEAVE.at < 120000) return LEAVE.items;
  const now = new Date(), today = ymd(now), to = ymd(new Date(now.getTime() + 150 * 864e5));
  const [m, lv, ro] = await Promise.all([meta(), depAll("Leave", { s1: { field: "DateEnd", type: "ge", data: today } }), depAll("Roster", { s1: { field: "Date", type: "ge", data: today }, s2: { field: "Date", type: "le", data: to } })]);
  const rows = lv.filter((l) => String(l.DateStart).slice(0, 10) <= to).map((l) => {
    const sD = new Date(String(l.DateStart || l.Start)), eD = new Date(String(l.DateEnd || l.End)), sU = sD.getTime() / 1000, eU = eD.getTime() / 1000 + 86399;
    const clash = ro.filter((r) => r.Employee === l.Employee && Number(r.StartTime) <= eU && Number(r.EndTime) >= sU).map((r) => ({ when: payFmt(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), school: m.school[String(r.OperationalUnit)] ?? "" }));
    return { id: String(l.Id), who: m.names[String(l.Employee)] || String(l.EmployeeName ?? "") || "Employee " + l.Employee, status: Number(l.Status), type: m.rules[String(l.LeaveRule)] || "Leave type " + l.LeaveRule,
      start: ymd(sD), end: ymd(eD), comment: String(l.Comment ?? ""), clash };
  }).sort((a, b) => (a.status === 0 ? 0 : 1) - (b.status === 0 ? 0 : 1) || a.start.localeCompare(b.start));
  const out: Record<string, unknown>[] = [];
  for (const l of rows) {
    if (l.end < today) continue;
    if (l.status === 0) out.push({ kind: "leave", id: l.id, area: "Leave", title: l.who + ": " + l.type, school: "", detail: fmtDay(l.start) + (l.end && l.end !== l.start ? " to " + fmtDay(l.end) : "") + (l.comment ? '. "' + l.comment.slice(0, 160) + '"' : "") + (l.clash.length ? ". " + l.clash.length + " shift(s) to cover." : ""), age: null, open: "Open leave" });
    else if (l.status === 1 && l.clash.length) out.push({ kind: "cover", id: l.id, area: "Cover", title: l.who + " is on leave", school: l.clash[0]?.school ?? "", detail: l.clash.map((c) => c.when + (c.school ? " at " + c.school : "")).join("; ") + " still need cover.", age: null, open: "Find cover" });
  }
  LEAVE = { at: Date.now(), items: out }; return out;
}
