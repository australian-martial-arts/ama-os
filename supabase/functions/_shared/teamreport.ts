// 24 Dec 2026 (Mark: "do everything you can"): the 7pm daily team report (hub staffDailyReport): a short text and the full email to
// Mark, Sarah and Busra, built by AMA OS from its copy of the Activity log, the working-hours roster and its own My day queues, holds,
// cancellations and Close the sale lists. Same wording and layout as the hub. Sent once "Daily team report" (staff_reports) is switched
// to AMA OS in Automations; the hub then stops sending it but keeps its own nightly checks and EFC sync (AMAOS_OWNS staffreport).
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { deliver, owns, sendSms, sendEmailHtml, contactByPhone } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
export const ACT = { reportTo: ["mark", "sarah", "busra"], perHourBefore: 10, perHourAfter: 3 };
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const eee = (y: string) => { const [a, b, c] = y.split("-").map(Number); return DOW[new Date(Date.UTC(a, b - 1, c)).getUTCDay()] + " " + c + " " + MON[b - 1]; };
const hm = (v: unknown) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(s(v))).replace(/\s/g, "").toLowerCase();

export async function reportData(day = ymd(new Date())) {
  const by: Record<string, { n: number; rows: Row[] }> = {};
  for (const r of (await tab("Activity log", "_none")).sort((a, b) => a._row - b._row)) {
    const at = s(r["When"]); if (!/^\d{4}-\d{2}-\d{2}T/.test(at) || ymd(new Date(at)) !== day) continue;
    const n = s(r["Staff"]); if (/^zz|test/i.test(n) || s(r["Action"]) === "Signed in") continue;
    (by[n] = by[n] || { n: 0, rows: [] }).rows.push(r); by[n].n++;
  }
  const waiting: string[] = [];
  try { const { holdList } = await import("./holds.ts"); const h = ((await holdList()) as { items?: Row[] }).items ?? []; const c = (st: string) => h.filter((x) => x.stage === st).length;
    if (c("waiting")) waiting.push(c("waiting") + " hold" + (c("waiting") === 1 ? "" : "s") + " waiting on Mark or Sarah");
    if (c("efc")) waiting.push(c("efc") + " hold" + (c("efc") === 1 ? "" : "s") + " to put on in EFC");
    if (c("resume")) waiting.push(c("resume") + " hold" + (c("resume") === 1 ? "" : "s") + " ending - restart billing");
    if (c("cert")) waiting.push(c("cert") + " medical certificate" + (c("cert") === 1 ? "" : "s") + " still to come"); } catch (e) { console.log("report holds " + e); }
  try { const { cancelList } = await import("./wave1.ts"); const x = (((await cancelList()) as { items?: Row[] }).items ?? []).filter((i) => i.signedAt && !i.efcDone).length; if (x) waiting.push(x + " signed cancellation" + (x === 1 ? "" : "s") + " to action in EFC"); } catch (e) { console.log("report cx " + e); }
  try { const { chaseList } = await import("./wave1.ts"); const r = await chaseList({ name: "daily", first: "daily" }, async () => ({ ok: false })) as { items?: Row[] }; const due = (r.items ?? []).filter((i) => i.group === "due").length; if (due) waiting.push(due + " Close the sale call" + (due === 1 ? "" : "s") + " still due"); } catch (e) { console.log("report chase " + e); }
  return { day: eee(day), by, waiting };
}
type Team = { name: string; shift: { text: string; pre: number; post: number }; targets: { calls: number; reached: number; wins: number }; done: { calls: number; reached: number; wins: number; admin: number; winList: string[] } }[];
type Q = { k: string; title: string; n: number; names: string[] }[];
export function shortText(R: { day: string }, team: Team, q: Q) {
  const left = q.reduce((a, x) => a + x.n, 0);
  return "AMA today (" + R.day + "): " + (team.length ? team.map((p) => p.name.split(" ")[0] + " " + p.done.calls + "/" + p.targets.calls + " calls, " + p.done.wins + "/" + p.targets.wins + " wins").join(". ") : "nobody on the shift roster") + ". Still on the call list: " + left + ". Full report in your email.";
}
export function targetEmail(R: { day: string }, team: Team, q: Q) {
  const pct = (a: number, b: number) => b ? Math.round(a / b * 100) + "%" : "-", mark = (a: number, b: number) => a >= b ? "MET" : "missed";
  const L = ["TARGETS (" + R.day + ")", "Calls: " + ACT.perHourBefore + " an hour before 4pm, " + ACT.perHourAfter + " an hour from 4pm. Reached: half of calls. Wins: trials booked, enrolments, return classes, second classes and saves."];
  if (!team.length) L.push("", "Nobody was on the shift roster today.");
  for (const p of team) { L.push("", p.name + " (shift " + p.shift.text + ": " + p.shift.pre + " hrs before 4pm, " + p.shift.post + " from 4pm)", "  Calls: " + p.done.calls + " of " + p.targets.calls + " (" + pct(p.done.calls, p.targets.calls) + ") " + mark(p.done.calls, p.targets.calls),
    "  Reached a person: " + p.done.reached + " of " + p.targets.reached + " " + mark(p.done.reached, p.targets.reached), "  Wins: " + p.done.wins + " of " + p.targets.wins + " " + mark(p.done.wins, p.targets.wins), "  Other admin actions: " + p.done.admin);
    for (const w of p.done.winList ?? []) L.push("    Win: " + w); }
  L.push("", "STILL ON THE CALL LIST"); if (!q.length) L.push("Nothing. Every queue is clear.");
  for (const x of q) L.push("- " + x.title + ": " + x.n + ((x.names ?? []).length ? " (" + (x.names ?? []).slice(0, 5).join(", ") + (x.n > 5 ? " and more" : "") + ")" : ""));
  return L.join("\n");
}
export function reportEmail(R: Awaited<ReturnType<typeof reportData>>) {
  const rows: string[] = [];
  for (const n of Object.keys(R.by).sort()) { const p = R.by[n]; rows.push("", n); if (!p.rows.length) rows.push("  No actions.");
    for (const r of p.rows) rows.push("  " + hm(r["When"]) + "  " + s(r["Action"]) + (s(r["Family / ref"]) ? " - " + s(r["Family / ref"]) : "") + (s(r["Detail"]) ? ' ("' + s(r["Detail"]).slice(0, 120) + '")' : "")); }
  return ["AMA staff activity for " + R.day, "", "STILL WAITING", R.waiting.length ? R.waiting.map((w) => "- " + w).join("\n") : "Nothing waiting.", "", "BY STAFF MEMBER"].concat(rows).concat(["", "Every action is on the Activity log tab of the AMA sheet."]).join("\n");
}
export async function buildReport() {
  const R = await reportData(), pr = await sql`select data from ama_os.cache where key like 'mydayparts:%' order by at desc limit 1`;
  const parts = (pr[0]?.data ?? {}) as Row, { myday } = await import("./myday.ts"); let my: Row = {}, err = "";
  try { my = await myday("Mark Loughran", { roster: [], acts: {}, groups: [], spam: [], ...parts } as never) as Row; } catch (e) { err = String(e).slice(0, 200); console.log("team report myday: " + err + " " + String((e as Error).stack ?? "").slice(0, 400)); }
  const team = ((my.team ?? []) as Team).filter((p) => p && p.done && p.targets), q = ((my.queues ?? []) as Q).filter((g) => g && g.k !== "__desk").map((g) => ({ ...g, n: Number(g.n) || 0, names: g.names ?? [] }));
  return { R, team, q, err, partsKeys: Object.keys(parts), txt: shortText(R, team, q), mail: targetEmail(R, team, q) + "\n\n" + reportEmail(R) };
}
export async function teamReportTick(force = false) {
  if (!(await owns("staffreport"))) return { ok: true, skipped: "the hub sends this" };
  const now = new Date(), h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now)); if (!force && (h < 19 || h >= 21)) return { ok: true, skipped: "7pm" };
  // 27 Dec 2026 (CPU limit): this runs every 5 minutes from 7pm to 9pm, and building the report is heavy. Once today's have all gone it isn't built again.
  const day = ymd(now); if (!force && (await sql`select 1 from ama_os.cache where key = 'teamreport_done' and data->>'day' = ${day}`).length) return { ok: true, skipped: "sent" };
  const B = await buildReport(), out: string[] = []; let people = 0;
  const staff = await sql`select name, coalesce(phone, '') as phone from ama_os.staff where lower(split_part(name, ' ', 1)) = any(${ACT.reportTo})`;
  for (const p of staff) {
    const to = s(p.phone); if (!to) continue; people++; const first = s(p.name).split(" ")[0].toLowerCase();
    out.push("sms " + await deliver("report:" + day + ":" + first, { flow: "staffreport", record: day, kind: "sms", channel: "sms", to, body: B.txt }, () => sendSms(to, B.txt)));
    const cid = await contactByPhone(to).catch(() => ""), c = cid ? ((((await (await import("./ghl.ts")).ghl("/contacts/" + cid).catch(() => null)) as Row | null)?.contact ?? {}) as Row) : {}, email = s(c.email);
    if (cid && email) { const html = B.mail.split("\n").map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/^ {2}/, "&nbsp;&nbsp;&nbsp;&nbsp;")).join("<br>");
      out.push("email " + await deliver("reportmail:" + day + ":" + first, { flow: "staffreport", record: day, kind: "email", channel: "email", to: email, subject: "AMA daily team report - " + B.R.day, body: "AMA daily team report - " + B.R.day }, () => sendEmailHtml(cid, email, "AMA daily team report - " + B.R.day, html, B.mail))); }
  }
  if (reportsDone(out, people)) await sql`insert into ama_os.cache (key, data, at) values ('teamreport_done', ${sql.json({ day } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, n: out.length, out };
}
/** Everyone's text and email has gone (or is finished with). A failed one, one switched off in Messages, or an email whose GHL contact couldn't be read is tried again. */
export const reportsDone = (out: string[], people: number) => people > 0 && out.length === people * 2 && out.every((x) => /^(sms|email) (already: |sent|queued)/.test(x));
/** Builds today's report and returns counts only (nothing sent). */
export async function teamReportPreview() { const B = await buildReport(); return { ok: true, staffWithActions: Object.keys(B.R.by).length, waiting: B.R.waiting.length, team: B.team.length, queues: B.q.length, textLen: B.txt.length, mailLines: B.mail.split("\n").length, err: B.err, partsKeys: B.partsKeys }; }
