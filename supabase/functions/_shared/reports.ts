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
/** 12 Dec 2026: EFC live from AMA OS's own EFC copy (every school refreshed about every 10 minutes), same flags and summary as the hub. */
export async function efcMembers(): Promise<{ at: string; rows: Row[] } | null> {
  const { membersSaved } = await import("./efc.ts");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), hold: Record<string, string> = {};
  const ymdOf = (v: unknown) => { const t = s(v).trim(); let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0].length === 10 && /T/.test(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t)) : m[0]; m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : ""; };
  (await tab("Holds", "Request ID")).forEach((r) => { const a = ymdOf(r["Freeze starts"]), b = ymdOf(r["Freeze ends"]);
    if (a && b && a <= today && today <= b && !/reject|declin|cancel|withdr/i.test(s(r["Status"]))) hold[s(r["Mobile"]).replace(/\D/g, "").slice(-9)] = "On hold until " + b; });
  return await membersSaved(hold) as { at: string; rows: Row[] } | null;
}
export async function efcLiveNative(): Promise<Row> {
  const M = await efcMembers(); if (!M || !M.rows.length) return { ok: false, error: "not here yet" };
  if (Date.now() - new Date(M.at).getTime() > 3 * 36e5) return { ok: false, error: "copy too old" };
  const SCH = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"], by: Record<string, Row & { overdueAmt: number }> = {};
  for (const r of M.rows) { const sc = s(r["School"]), c = by[sc] ??= { school: sc, enrolled: 0, trained30: 0, billing: 0, ghost: 0, notTraining: 0, overdue: 0, overdueAmt: 0 } as Row & { overdueAmt: number };
    (c.enrolled as number)++; const f = s(r["Flags"]), d = r["Days since"];
    if (/Possible ghost/.test(f)) (c.ghost as number)++; if (/Billing, not training/.test(f)) (c.notTraining as number)++; if (/Overdue/.test(f)) { (c.overdue as number)++; c.overdueAmt += Number(r["Overdue"]) || 0; }
    if (d !== "" && d != null && Number(d) <= 30) (c.trained30 as number)++; if (r["Next invoice"]) (c.billing as number)++; }
  Object.values(by).forEach((c) => { c.overdueAmt = Math.round(c.overdueAmt * 100) / 100; });
  const at = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(M.at)).replace(",", "");
  const rows = M.rows.slice().sort((a, b) => SCH.indexOf(s(a["School"])) - SCH.indexOf(s(b["School"])));
  const flagged = rows.filter((r) => s(r["Flags"])).map((r) => ({ school: r["School"] ?? "", name: r["Student"] ?? "", parent: r["Parent"] ?? "", mobile: s(r["Mobile"]), groups: r["Groups"] ?? "", last: cut10(r["Last attended"]), days: r["Days since"] ?? "", next: cut10(r["Next invoice"]), overdue: r["Overdue"] ?? "", flags: r["Flags"] ?? "" }));
  const dn = (x: Row) => x.days === "" || x.days == null ? 9999 : Number(x.days);
  flagged.sort((a, b) => dn(b) - dn(a));
  return { ok: true, summary: { at, schools: SCH.filter((x) => by[x]).map((x) => by[x]) }, flagged, native: true };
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
  return { ok: true, at, stats: meta.stats ?? {}, list: rows.filter((r) => s(r["Student"])).map((r) => ({ school: s(r["School"]), student: s(r["Student"]), age: r["Age"] ?? "", parent: s(r["Parent"]), groups: s(r["Groups"]), photo: s(r["Photo"]), since: (() => { const v = s(r["Ticked on"]), d = new Date(v); return v && !isNaN(d.getTime()) ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d) : v; })(), form: s(r["Form"]) })), native: true };
}
export async function retentionNative(): Promise<Row> { const r = J(await setting("retention")) as Row | null; return r && r.ok !== false && Object.keys(r).length ? { ...r, ...(await (await import("./efcuse.ts")).usage().then((u) => u ? { usage: u } : {}).catch(() => ({}))), native: true } : { ok: false, error: "not here yet" }; }

// ---- 12 Dec 2026: Failed payments (hub failPay_) done by AMA OS: families with an overdue EFC balance (AMA OS's own EFC copy), each one's
// last failed payment from EFC (kept 3 hours), and the call log ("Failed payments" tab plus AMA OS's waiting changes).
const FP = { outcomes: ["No answer", "Left a message", "Spoke: updating their card or bank details", "Spoke: will pay by a date", "Paid or sorted in EFC", "Needs Mark or Sarah"], totals: ["mark", "sarah", "hakan", "ridvan"] };
async function fpLog(): Promise<Row[]> {
  const { sql } = await import("./amaos.ts");
  const rows: Row[] = [...await tab("Failed payments", "_none")];
  for (const p of await sql`select fields from ama_os.hub_outbox where tab = 'Failed payments' and op = 'add' and done_at is null order by id`) rows.push(p.fields as Row);
  return rows;
}
async function lastFail(school: string, ids: string[]): Promise<Record<string, Row | null>> {
  const { sql } = await import("./amaos.ts"), { efcGet, efcLoc } = await import("./efc.ts");
  const out: Record<string, Row | null> = {}, keys = ids.map((i) => "fp_" + i);
  for (const h of await sql`select key, data from ama_os.cache where key = any(${keys}) and at > now() - interval '3 hours'`) out[s(h.key).slice(3)] = (h.data as Row).f as Row | null;
  const need = ids.filter((i) => !(i in out)); if (!need.length) return out;
  const loc = await efcLoc(school);
  for (let i = 0; i < need.length; i += 6) await Promise.all(need.slice(i, i + 6).map(async (id) => {
    try { const r = await efcGet(school, `/version/1/locations/${loc}/members/${id}/payments?limit=6`); const b = r.body as Row | Row[];
      const arr = (Array.isArray(b) ? b : ((b as Row)?.records ?? (b as Row)?.items ?? [])) as Row[];
      const f = arr.find((p) => s(p.status) === "failed");
      const o = f ? { why: s(f.statusDescription) || "Failed", at: s(f.dateFailed || f.dateProcessed).slice(0, 10), amt: Number(f.amount) || 0, how: f.paymentMethod === "eft" ? "Bank account" : f.paymentMethod === "creditCard" ? "Card" : s(f.paymentMethod) } : null;
      out[id] = o; await sql`insert into ama_os.cache (key, data, at) values (${"fp_" + id}, ${sql.json({ f: o } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    } catch (_) { /* left without a failed-payment line, as the hub does */ } }));
  return out;
}
export async function failPayNative(first: string): Promise<Row> {
  const M = await efcMembers(); if (!M || !M.rows.length || Date.now() - new Date(M.at).getTime() > 3 * 36e5) return { ok: false, error: "not here yet" };
  const fam: Record<string, Row & { students: string[]; ids: string[]; overdue: number }> = {}; let pulled = "";
  for (const r of M.rows) {
    const od = Number(r["Overdue"]) || 0; if (od <= 0) continue;
    const m9 = s(r["Mobile"]).replace(/\D/g, "").slice(-9), key = s(r["School"]) + "|" + (m9 || s(r["Member ID"]));
    const f = fam[key] ??= { key, school: s(r["School"]), parent: s(r["Parent"]), mobile: s(r["Mobile"]), email: s(r["Email"]), students: [], ids: [], overdue: 0, hold: "" } as Row & { students: string[]; ids: string[]; overdue: number };
    f.students.push(s(r["Student"])); f.ids.push(s(r["Member ID"])); f.overdue += od; if (r["Hub hold"]) f.hold = s(r["Hub hold"]);
  }
  pulled = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(M.at)).replace(/,/g, "").replace(/ (am|pm)$/i, (x) => " " + x.trim().toUpperCase());
  const list = Object.values(fam), bySchool: Record<string, typeof list> = {}; list.forEach((f) => { (bySchool[s(f.school)] ??= []).push(f); });
  await Promise.all(Object.keys(bySchool).map(async (sc) => { const lf = await lastFail(sc, bySchool[sc].flatMap((f) => f.ids)).catch(() => ({} as Record<string, Row | null>));
    bySchool[sc].forEach((f) => { f.fail = f.ids.map((id) => lf[id]).filter(Boolean).sort((a, b) => s(a!.at) < s(b!.at) ? 1 : -1)[0] ?? null; }); }));
  const last: Record<string, Row> = {}, n: Record<string, number> = {};
  for (const r of await fpLog()) { const k = s(r["Key"]); n[k] = (n[k] || 0) + 1; const at = r["At"] && typeof r["At"] === "object" ? s((r["At"] as Row).$date) : s(r["At"]);
    last[k] = { at: at && !isNaN(new Date(at).getTime()) ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(at)).replace(/,/g, "") : at, outcome: s(r["Outcome"]), note: s(r["Note"]), by: s(r["By"]) }; }
  const out = list.map((f) => { const o: Row = { ...f, last: last[s(f.key)] ?? null, tries: n[s(f.key)] || 0, overdue: Math.round(f.overdue * 100) / 100 }; delete o.ids; return o; });
  out.sort((a, b) => Number(b.overdue) - Number(a.overdue));
  return { ok: true, list: out, outcomes: FP.outcomes, pulled, total: FP.totals.includes(first) ? Math.round(out.reduce((a, f) => a + Number(f.overdue), 0)) : null, native: true };
}
export async function failPayLog(who: { name: string }, b: Row): Promise<Row> {
  const { sql } = await import("./amaos.ts"); const key = s(b.key), oc = s(b.outcome);
  if (!key || !FP.outcomes.includes(oc)) return { ok: false, error: "Pick what happened." };
  const f = { "At": { $date: new Date().toISOString() }, "Key": key, "School": s(b.school).slice(0, 40), "Family": s(b.family).slice(0, 120), "Outcome": oc, "Note": s(b.note).slice(0, 1000), "By": who.name };
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Failed payments', ${key + "|" + Date.now()}, '-', 'add', ${sql.json(f as never)}, ${who.name})`;
  return { ok: true };
}
