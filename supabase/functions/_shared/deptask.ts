// 22 Dec 2026 (Tate: "a task thing where we can assign it to a person, and like it shows when their next shift is from deputy and then also
// when that happens it adds the task to their shift on deputy"). A Team task with "Add to their next Deputy shift" on: the owner's next shift
// is shown on the task, and from 3 hours before it starts (or while it's on) the task is added to that shift's note in Deputy, which the
// person sees on the shift in the Deputy app. AMA doesn't use Deputy's own Tasks, so the shift note is where it shows. Done once per task.
import { sql } from "./amaos.ts";
import { depQuery, getRoster, putRoster, brkOf } from "./deputy.ts";
import { employeeOf } from "./clockin.ts";

const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const ymd = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(t);
const fmt = (sec: number, end: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(sec * 1000).replace(",", "") + ", " +
  [sec, end].map((x) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(x * 1000).replace(/\s/g, "").toLowerCase()).join("–");

export type Shift = { id: number; start: number; end: number; school: string; area: string; text: string };
/** The person's shift on now or next, up to 14 days ahead, from Deputy. */
export async function nextShift(name: string): Promise<Shift | null> {
  const e = await employeeOf(name); if (!e) return null;
  const now = Date.now() / 1000;
  const ro = (await depQuery("Roster", { s1: { field: "Employee", type: "eq", data: e.id }, s2: { field: "Date", type: "ge", data: ymd(Date.now() - 864e5) },
    s3: { field: "Date", type: "le", data: ymd(Date.now() + 14 * 864e5) } }) ?? []) as Record<string, unknown>[];
  const r = ro.filter((x) => Number(x.EndTime) > now && Number(x.StartTime) > 0).sort((a, b) => Number(a.StartTime) - Number(b.StartTime))[0]; if (!r) return null;
  const u = e.m.units.find((x) => x.id === Number(r.OperationalUnit));
  const sh = { id: Number(r.Id), start: Number(r.StartTime), end: Number(r.EndTime), school: u?.school ?? "", area: u?.name ?? "", text: "" };
  sh.text = fmt(sh.start, sh.end) + (sh.school ? " at " + sh.school : ""); return sh;
}

const LEAD = 3 * 3600; // added to the shift from 3 hours before it starts
/** Every 10 minutes: tasks waiting for their owner's next shift. */
export async function depTaskTick() {
  const due = await sql`select t.id, t.title, t.notes, t.owner, t.created_by, coalesce(st.name, '') as name, coalesce(cb.name, '') as by_name, c.name as proj
    from ama_os.team_tasks t join ama_os.team_channels c on c.id = t.channel_id
    left join ama_os.staff st on 's:' || lower(st.email) = t.owner left join ama_os.staff cb on 's:' || lower(cb.email) = t.created_by
    where t.dep_on and t.dep_roster is null and t.status <> 'done' and t.archived_at is null and c.archived_at is null and t.owner like 's:%' order by t.id limit 25`;
  const out: string[] = [];
  for (const t of due) {
    try {
      if (!s(t.name)) { await sql`update ama_os.team_tasks set dep_err = 'Not on the staff list' where id = ${t.id}`; continue; }
      const sh = await nextShift(s(t.name));
      if (!sh) { await sql`update ama_os.team_tasks set dep_shift = '', dep_err = ${"No shift for " + s(t.name).split(" ")[0] + " in Deputy in the next 2 weeks yet"} where id = ${t.id}`; continue; }
      if (sh.start - Date.now() / 1000 > LEAD) { await sql`update ama_os.team_tasks set dep_shift = ${sh.text}, dep_err = '' where id = ${t.id}`; continue; }
      const r = await getRoster(sh.id), was = s(r.Comment);
      const line = "Task from " + (s(t.by_name).split(" ")[0] || "AMA OS") + ": " + s(t.title).slice(0, 200) + (s(t.notes) ? " (" + s(t.notes).replace(/\s+/g, " ").slice(0, 200) + ")" : "");
      if (!was.includes(line)) await putRoster({ id: sh.id, start: Number(r.StartTime), end: Number(r.EndTime), emp: Number(r.Employee) || 0, unit: Number(r.OperationalUnit), brk: brkOf(r), note: (was ? was + "\n" : "") + line });
      const ok = s((await getRoster(sh.id)).Comment).includes(line);
      if (ok) await sql`update ama_os.team_tasks set dep_roster = ${sh.id}, dep_at = now(), dep_shift = ${sh.text}, dep_err = '' where id = ${t.id}`;
      else await sql`update ama_os.team_tasks set dep_err = 'Deputy did not save it on the shift. Trying again.' where id = ${t.id}`;
      out.push(t.id + (ok ? " added to shift " + sh.id : " not saved"));
    } catch (e) { const m = String((e as Error)?.message ?? e).slice(0, 150); await sql`update ama_os.team_tasks set dep_err = ${"Deputy: " + m} where id = ${t.id}`.catch(() => {}); out.push(t.id + " error " + m); }
  }
  return { ok: true, n: due.length, out };
}
