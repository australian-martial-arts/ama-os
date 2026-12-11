// 12 Dec 2026 (Mark: "build this entire system and component in the OS so its native to the OS"): the management dashboard's
// "Money waiting right now" and requests numbers (hub mgmtExtra_) worked out by AMA OS from its own lists. Grading and team activity
// still come from the hub's result until those lists are AMA OS's own.
import { tab } from "./wave1.ts";
type Row = Record<string, any>;
const s = (v: unknown) => String(v ?? "");
const bySchool = (a: Row[], f: (x: Row) => unknown) => { const c: Record<string, number> = {}; for (const x of a) { const k = s(f(x)) || "Unknown"; c[k] = (c[k] || 0) + 1; } return c; };

export async function mgmtExtraNative(): Promise<Row> {
  const W = await import("./wave1.ts"), H = await import("./holds.ts"), S = { name: "My day", first: "my" };
  const part = async <T>(f: () => Promise<T>) => { try { return { v: await f() }; } catch (e) { return { e: String(e) }; } };
  const [ch, ab, nm, ho, rq] = await Promise.all([
    part(() => W.chaseList(S, async () => ({ ok: false }))), part(() => W.absentList(S, { dry: true })), part(() => W.newMemberList(S)), part(() => H.holdList()), part(() => tab("Requests received", "ID"))]);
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
  return o;
}
