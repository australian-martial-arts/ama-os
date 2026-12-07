// 7 Dec 2026: read-only check that AMA OS's own lists match the hub's (run by the "Wave check" GitHub job). Prints counts and ids only.
import { absentList, cancelList, chaseList, privateList, stockList, cancelSent, newMemberList, referralList, requestList } from "../supabase/functions/_shared/wave1.ts";
import { sql } from "../supabase/functions/_shared/amaos.ts";
const nm = await newMemberList({ name: "Mark Loughran" });
const g: Record<string, number> = {}; for (const x of nm.items as { group: string }[]) g[x.group] = (g[x.group] ?? 0) + 1;
console.log("NM", nm.items.length, JSON.stringify(g), "copy age", nm.copyAge, "min");
console.log("NM auto", (nm.items as { key: string; group: string; stage: string; days: number }[]).filter((x) => x.group === "auto").map((x) => x.key + ":" + x.stage + ":" + x.days).join(" "));
console.log("NM office keys", (nm.items as { key: string; group: string; stage: string }[]).filter((x) => x.group === "office").map((x) => x.key + ":" + x.stage).join(" "));
const rq = await requestList({}); console.log("REQ open", rq.open.length, "recent", rq.recent.length, "open ids", rq.open.map((x) => x.id).join(" "));
const rf = await referralList(); const st: Record<string, number> = {}; for (const x of rf.items as { stage: string }[]) st[x.stage] = (st[x.stage] ?? 0) + 1;
console.log("REF", rf.items.length, JSON.stringify(st), "rows", (rf.items as { row: number }[]).map((x) => x.row).join(" "));

const cl = await cancelList(), cs = await cancelSent();
console.log("CX list", cl.items.length, (cl.items as { id: string; status: string }[]).map((x) => x.id).join(" "));
console.log("CX sent", cs.items.length, "first", (cs.items as unknown as { id: string; sent: string; signed: string }[]).slice(0, 5).map((x) => x.id + "|" + x.sent + "|" + x.signed).join(" ; "));
const ab = await absentList({ name: "Mark Loughran" }, { dry: true }); const ag: Record<string, number> = {}; for (const x of ab.items as { group: string }[]) ag[x.group] = (ag[x.group] ?? 0) + 1;
console.log("ABS", ab.items.length, JSON.stringify(ag), "replyOpen", (ab.items as { replyOpen?: boolean }[]).filter((x) => x.replyOpen).length, "fixes", ab.fixes.length, "back", ab.recentBack.length, "copy", ab.copyAge);
console.log("ABS top", (ab.items as { key: string; group: string; days: number; rank: number }[]).slice(0, 15).map((x) => x.key.slice(0, 5) + ":" + x.group + ":" + x.days + ":" + x.rank).join(" "));
const ch = await chaseList({ name: "Zz Check", first: "zz" }, async () => ({ wd: null }));
console.log("CHASE items", ch.items.length, "setup", ch.setup.length, "replied", [...ch.items, ...ch.setup].filter((x) => (x as { replied?: unknown }).replied).length, "due", (ch.items as { group: string }[]).filter((x) => x.group === "due").length);
console.log("CHASE top", (ch.items as { opp: string; late: number; age: number; replied?: unknown; backlog: boolean }[]).slice(0, 15).map((x) => x.opp.slice(0, 5) + ":" + x.late + ":" + x.age + ":" + (x.replied ? "R" : "") + (x.backlog ? "B" : "")).join(" "));
console.log("CHASE setup", (ch.setup as { opp: string; days: number; due: boolean; efc?: string }[]).map((x) => x.opp.slice(0, 5) + ":" + x.days + ":" + (x.due ? "D" : "") + ":" + (x.efc ? "E" : "")).join(" "));
const sk = await stockList("owner"); const tot = (sk.items as { q: Record<string, number> }[]).reduce((a, x) => a + (x.q.Marrickville || 0) + (x.q.Sydenham || 0), 0);
console.log("STOCK items", sk.items.length, "total", tot, "log", sk.log.length, "first log", JSON.stringify(sk.log[0] ?? {}).slice(0, 160));
const pvl = await privateList({ name: "Mark Loughran" }); const slots = Object.values(pvl.open).reduce((a, d) => a + Object.values(d).reduce((b, x) => b + Object.values(x).reduce((c2, y) => c2 + y.length, 0), 0), 0);
console.log("PV me", pvl.me, "insts", pvl.instructors.length, "avail", pvl.avail.length, "books", pvl.books.length, "slots", slots, "summary", JSON.stringify(pvl.summary).slice(0, 200));
{
  const { sql: q } = await import("../supabase/functions/_shared/amaos.ts");
  const n = await q`select count(*)::int n, max(synced_at) at from ama_os.mirror where source = 'Enrolments'`;
  const e = await q`select data->>'Enrolled date' d, data->>'Student name' ~* '^\s*zz\b|\btest\b' as test from ama_os.mirror where source = 'Enrolments' and right(regexp_replace(coalesce(data->>'Mobile',''), '\D', '', 'g'), 9) = '478122782'`;
  console.log("ENROL rows", n[0].n, "at", n[0].at, "| family m478122782 enrolments:", JSON.stringify(e));
  
}
{
  const { lastMessages } = await import("../supabase/functions/_shared/ghl.ts");
  const { sql: q } = await import("../supabase/functions/_shared/amaos.ts");
  const tok = await q`select count(*)::int n from ama_os.connections where name = 'GHL_TOKEN'`;
  const rows = await q`select data->>'Mobile' m, data->>'Notes' n from ama_os.mirror where source = 'Absentees' and data->>'Notes' ~ 'System: (Day 9|Day 30|No-answer|Booking confirmation) text sent' and coalesce(data->>'Status','') !~* '^closed'`;
  const e = [...new Set(rows.map((r) => "+61" + String(r.m ?? "").replace(/\D/g, "").slice(-9)).filter((x) => x.length === 12))];
  const t0 = Date.now(), lm = await lastMessages(e, Date.now() + 60000);
  const vals = Object.values(lm); console.log("REPLY token", tok[0].n, "want", e.length, "answered", vals.length, "null", vals.filter((x) => !x).length, "inbound", vals.filter((x) => x && x.dir === "inbound").length, "grading", vals.filter((x) => x && x.grading).length, "secs", Math.round((Date.now() - t0) / 1000));
  await q.end();
}
