// 22 Dec 2026 (Mark: "keep moving across"): "Message instructor" (hub gcWho_): who was rostered at the student's school on the
// day they last trained, from EFC's last attended date and Deputy's roster. Same rules and answer as the hub. It answers in place of the
// hub only once the side-by-side check (refresh step 'gccheck') found it identical (cache 'gcwho_native').
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { depAll, meta } from "./deputy.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const stuKey = (x: unknown) => s(x).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim();
const ymdOf = (v: unknown): string => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) { const d = new Date(t); return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); } const m = t.match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : ""; };
const hm = (sec: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(sec * 1000)).replace(/\s/g, "").toLowerCase();
const roleFor = (n: string) => /head/i.test(n) ? "Head Instructor" : /senior/i.test(n) ? "Senior Instructor" : /reception/i.test(n) ? "Reception" : /admin|sales|manager/i.test(n) ? "Administrator" : "Instructor";

export async function gcWho(b: Row) {
  const rows = await tab("EFC students", "_none"), want = stuKey(b.student);
  let best: { d: string; school: string; usual: string } | null = null;
  for (const r of rows) {
    const k = stuKey((s(r["First name"]) + " " + s(r["Last name"])).trim()); if (!k || k !== want) continue;
    const d = ymdOf(r["Last attended"]);
    if (!best || (d && (!best.d || d > best.d))) best = { d, school: s(r["School"]), usual: s(r["Usual classes"]) };
  }
  if (!best || !best.d) return { ok: false, error: "EFC has no last-trained date for " + s(b.student) + "." };
  const ymd = best.d, school = s(best.school || b.school), sch = school.toLowerCase(), M = await meta();
  const U: Record<string, { name: string; school: string }> = {}; M.units.forEach((u) => { U[String(u.id)] = u; });
  const ro = await depAll("Roster", { s1: { field: "Date", type: "ge", data: ymd }, s2: { field: "Date", type: "le", data: ymd } }) as Row[];
  const at: Record<string, 1> = {}, list: { name: string; role: string; from: string; to: string; teach: boolean }[] = [];
  for (const r of ro) {
    const u = U[String(r.OperationalUnit)] ?? { name: "", school: "" }, us = s(u.school).toLowerCase();
    if (!r.Employee || !us || !sch || (!us.includes(sch) && !sch.includes(us))) continue;
    const nm = M.names[String(r.Employee)] ?? ""; if (!nm) continue;
    const k = String(r.Employee); if (at[k]) continue; at[k] = 1;
    const role = roleFor(s(u.name)) || s(u.name);
    list.push({ name: nm, role, from: hm(Number(r.StartTime)), to: hm(Number(r.EndTime)), teach: /instruct|coach|head|master|teach/i.test(role) });
  }
  const teach = list.filter((x) => x.teach), [y, mo, da] = ymd.split("-").map(Number);
  const trained = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(Date.UTC(y, mo - 1, da))).replace(/,/g, "");
  return { ok: true, trained, school, usual: best.usual, instructors: teach.length ? teach : list, on: false }; // on: the hub's GC.on (grading check texts, off)
}

/** Side by side with the hub for a few students who trained lately (counts only, no names). Switches AMA OS's answer on once all match. */
export async function gcCheck(hub: (b: Row) => Promise<Row>) {
  const rows = (await tab("EFC students", "_none")).filter((r) => ymdOf(r["Last attended"]) >= new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() - 10 * 864e5)));
  const pick = rows.sort(() => Math.random() - 0.5).slice(0, 6), out: { same: boolean; why?: string }[] = [];
  for (const r of pick) {
    const b = { kind: "gcwho", student: (s(r["First name"]) + " " + s(r["Last name"])).trim(), school: s(r["School"]) };
    const [a, h] = await Promise.all([gcWho(b), hub(b).catch((e) => ({ ok: false, error: String(e) }))]);
    const norm = (x: Row) => JSON.stringify({ ok: x.ok, trained: x.trained, school: x.school, usual: x.usual, n: ((x.instructors ?? []) as Row[]).map((i) => [i.name, i.role, i.from, i.to].join("|")).sort() });
    const same = norm(a as Row) === norm(h as Row);
    out.push(same ? { same } : { same, why: ["ok", "trained", "school", "usual", "n"].filter((k) => JSON.stringify((JSON.parse(norm(a as Row)) as Row)[k]) !== JSON.stringify((JSON.parse(norm(h as Row)) as Row)[k])).join(",") });
  }
  const all = out.length >= 3 && out.every((x) => x.same);
  if (all) await sql`insert into ama_os.cache (key, data, at) values ('gcwho_native', ${sql.json({ on: true, at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, n: out.length, same: out.filter((x) => x.same).length, diffs: out.filter((x) => !x.same).map((x) => x.why), switchedOn: all };
}
export async function gcNative() { const r = await sql`select data from ama_os.cache where key = 'gcwho_native'`; return !!(r[0]?.data as Row | undefined)?.on; }
