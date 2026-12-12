// 12 Dec 2026 (Mark: "build this entire system and component in the OS so its native to the OS"): the management dashboard's
// "Money waiting right now" and requests numbers (hub mgmtExtra_) worked out by AMA OS from its own lists. Grading and team activity
// still come from the hub's result until those lists are AMA OS's own.
import { tab } from "./wave1.ts";
import { sql } from "./amaos.ts";
type Row = Record<string, any>;
const s = (v: unknown) => String(v ?? "");
const bySchool = (a: Row[], f: (x: Row) => unknown) => { const c: Record<string, number> = {}; for (const x of a) { const k = s(f(x)) || "Unknown"; c[k] = (c[k] || 0) + 1; } return c; };

export async function mgmtExtraNative(): Promise<Row> {
  const W = await import("./wave1.ts"), H = await import("./holds.ts"), S = { name: "My day", first: "my" };
  const part = async <T>(f: () => Promise<T>) => { try { return { v: await f() }; } catch (e) { return { e: String(e) }; } };
  const [ch, ab, nm, ho, rq] = await Promise.all([
    part(async () => { const c = (await sql`select data from ama_os.cache where key = 'myday_close' and at > now() - interval '30 minutes'`)[0]?.data; return c ?? await W.chaseList(S, async () => ({ ok: false })); }) /* 12 Dec 2026: Close the sale's last list if under 30 minutes old (building it asks GHL for every family) */, part(() => W.absentList(S, { dry: true })), part(() => W.newMemberList(S)), part(() => H.holdList()), part(() => tab("Requests received", "ID"))]);
  const o: Row = { ok: true };
  if ("v" in ch) { const it = (ch.v as Row).items as Row[] ?? []; o.close = { families: it.length, due: it.filter((x) => x.group === "due").length, weekly: Math.round(it.reduce((a, x) => a + (Number(x.weekly) || 0), 0)), schools: bySchool(it, (x) => x.school) }; } else o.closeErr = ch.e;
  if ("v" in ab) { const af = (ab.v as Row).items as Row[] ?? []; o.absent = { families: af.length, students: af.reduce((a, x) => a + (x.members || []).length, 0), replied: af.filter((x) => x.replyOpen).length, recent: af.filter((x) => Number(x.days) <= 28).length, schools: bySchool(af, (x) => x.school) }; } else o.absentErr = ab.e;
  if ("v" in nm) { const n = (nm.v as Row).items as Row[] ?? []; o.newmem = { families: n.length, office: n.filter((x) => x.group === "office").length, concerns: n.filter((x) => x.group === "concern").length }; } else o.newmemErr = nm.e;
  if ("v" in ho) { const it = (ho.v as Row).items as Row[] ?? [], wk = (v: unknown) => v !== "" && v !== null && v !== undefined && Number(v) >= 0 && Number(v) <= 7;
    o.holds = { open: it.length, starting: it.filter((x) => wk(x.startsIn)).length, ending: it.filter((x) => wk(x.endsIn)).length, stages: bySchool(it, (x) => x.stage) }; } else o.holdsErr = ho.e;
  if ("v" in rq) { // hub reqStats_
    const out: Row = { hold: {}, cancel: {} }, now = Date.now();
    for (const r of rq.v as Row[]) { const t = r["Type"] === "hold" ? "hold" : r["Type"] === "cancel" ? "cancel" : null; if (!t) continue; const st = s(r["Status"]) || "received";
      out[t][st] = (out[t][st] || 0) + 1; out[t].total = (out[t].total || 0) + 1;
      const at = new Date(s(r["Received at"])).getTime(); if (st === "received" && s(r["Received at"]) && !isNaN(at) && now - at > 86400000) out[t].overdue = (out[t].overdue || 0) + 1; }
    o.req = out; }
  try { const t = await teamNative(); if (t) o.team = t; } catch (e) { o.teamErr = String(e); }
  return o;
}

// Team activity, last 7 days (hub actKind_/actScore_ over the Activity log, which the hub sends: its newest 4000 rows every 15 minutes)
function actKind(a: string) {
  if (/not saved/i.test(a)) return "none";
  if (/no answer|left a message/i.test(a)) return "attempt";
  if (/enrolled|joining now|recommendation sent|trial booked|return class booked|second class confirmed|saved - family stayed|came back to class|reward booked/i.test(a)) return "win";
  if (/^call:|absentee call|trial follow-up|trial confirmed|new member call|member thanked|enquiry marked replied|already joined|not going ahead|concern raised|did not come/i.test(a)) return "reached";
  return "admin";
}
export async function teamNative(): Promise<Row[] | null> {
  const rows = await tab("Activity log", "_none"); if (!rows.length) return null;
  const day = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t));
  const now = Date.now(), days = new Set(Array.from({ length: 7 }, (_, i) => day(now - i * 864e5)));
  const agg: Record<string, Row> = {}, seen: Record<string, Set<string>> = {};
  for (const r of rows) {
    const t = new Date(s(r["When"])).getTime(); if (!s(r["When"]) || isNaN(t)) continue; const d = day(t); if (!days.has(d)) continue;
    const act = s(r["Action"]); if (act === "Signed in") continue; const k = actKind(act); if (k === "none") continue;
    const n = s(r["Staff"]), a = agg[n] ??= { name: n, calls: 0, reached: 0, wins: 0, admin: 0, days: 0 };
    if (k === "admin") a.admin++; else { a.calls++; if (k !== "attempt") a.reached++; if (k === "win") a.wins++; }
    (seen[n] ??= new Set()).add(d);
  }
  for (const n of Object.keys(agg)) agg[n].days = seen[n].size;
  return Object.values(agg).filter((a) => a.calls || a.admin).sort((a, b) => b.calls - a.calls);
}
