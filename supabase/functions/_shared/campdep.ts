// 23 Dec 2026 (Mark): camp staff and Deputy. Approving someone for a camp day still only puts them on the camp roster. A manager
// (Mark, Hakan, Busra or Sarah) can then press "Add shift to Deputy": a published shift, 8:30am to 3:00pm Sydney, no break, at
// Marrickville in the Instructor area (Mark, 23 Dec: published, 8:30 to 3:00, no break). Each one is recorded so it is never added twice.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { depAll, meta, putRoster } from "./deputy.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const CAMPDEP = { who: ["mark", "hakan", "busra", "sarah"], from: "08:30", to: "15:00", brk: 0, school: "Marrickville", area: "Instructor" };
const first = (n: string) => s(n).split(" ")[0].toLowerCase();
/** Unix seconds for a Sydney wall-clock time on a day (handles daylight saving). */
function sydney(day: string, hm: string) {
  const [y, m, d] = day.split("-").map(Number), [H, M] = hm.split(":").map(Number);
  let t = Date.UTC(y, m - 1, d, H, M) - 11 * 3600e3;
  for (let i = 0; i < 2; i++) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    const got = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); t += Date.UTC(y, m - 1, d, H, M) - got; }
  return Math.round(t / 1000);
}
export const campDepCan = (me: { name: string }) => CAMPDEP.who.includes(first(me.name));
async function approved(emp: number, day: string) {
  const n = await sql`select value from ama_os.settings where key = 'camp_native'`.catch(() => [] as Row[]);
  let on = false; try { on = !!JSON.parse(s(n[0]?.value) || "{}").on; } catch { /* */ }
  if (on) return (await sql`select 1 from ama_os.camp_roster where emp_id = ${emp} and ymd = ${day} limit 1`).length > 0;
  const dayOf = (v: unknown) => { const t = s(v); return /^\d{4}-\d{2}-\d{2}T/.test(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)) : t.slice(0, 10); };
  return (await tab("Camp roster", "_none")).some((r) => Number(r["Emp ID"]) === emp && dayOf(r["Day"]) === day);
}
/** Which approved camp shifts are already in Deputy: { "emp|day": "8:30am to 3:00pm, added by Mark" } */
export async function campDepList() {
  const r = await sql`select key, data from ama_os.cache where key like 'campdep:%'`;
  return Object.fromEntries(r.map((x) => [String(x.key).slice(8), x.data]));
}
export async function campDepAdd(me: { name: string }, b: Row) {
  if (!campDepCan(me)) return { ok: false, error: "Only Mark, Hakan, Busra and Sarah can add camp shifts to Deputy." };
  const emp = Number(b.emp), day = s(b.day);
  if (!emp || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, error: "Pick a staff member and a camp day." };
  const key = "campdep:" + emp + "|" + day;
  if ((await sql`select 1 from ama_os.cache where key = ${key}`).length) return { ok: false, error: "Already added to Deputy." };
  if (!(await approved(emp, day))) return { ok: false, error: "Approve them for this camp day first." };
  const M = await meta(), p = M.people.find((x) => x.id === emp); if (!p) return { ok: false, error: "They are not an active staff member in Deputy." };
  const unit = M.units.find((u) => u.school === CAMPDEP.school && u.name === CAMPDEP.area); if (!unit) return { ok: false, error: "Deputy has no " + CAMPDEP.area + " area at " + CAMPDEP.school + "." };
  const start = sydney(day, CAMPDEP.from), end = sydney(day, CAMPDEP.to);
  if (!b.force) { // a shift they already have that day
    const have = (await depAll("Roster", { s1: { field: "Date", type: "eq", data: day }, s2: { field: "Employee", type: "eq", data: emp } }) as Row[]).filter((r) => Number(r.StartTime) < end && Number(r.EndTime) > start);
    if (have.length) return { ok: false, clash: true, error: p.name + " already has a Deputy shift that overlaps camp hours that day. Add the camp shift anyway?" };
  }
  const r = await putRoster({ id: 0, start, end, emp, unit: unit.id, brk: CAMPDEP.brk, note: "Holiday camp (added from AMA OS by " + s(me.name).split(" ")[0] + ")" });
  const id = Number(r && (r.Id ?? (r as Row).RosterId)); if (!id) return { ok: false, error: "Deputy did not confirm the shift. Check Deputy before trying again." };
  const data = { id, by: s(me.name).split(" ")[0], at: new Date().toISOString(), t: "8:30am to 3:00pm" };
  await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await sql`insert into ama_os.audit (actor, role, action, detail) values (${me.name}, 'staff', 'camp shift to Deputy', ${sql.json({ emp, day, roster: id } as never)})`.catch(() => {});
  return { ok: true, ...data };
}

/** 23 Dec 2026 (Mark: "where is Blake?"): who can be put on a camp day, as the hub's partyStaff_: everyone active in Deputy whose
 *  Staff levels give them an Instructor role at Marrickville or Sydenham, plus anyone on AMA OS's own party team. */
export async function campPool() {
  const { staffLevels } = await import("./deputy.ts"), M = await meta(), lv = await staffLevels(tab), out = new Map<number, { id: number; name: string; host: boolean; schools: string[] }>();
  const SCH = ["Marrickville", "Sydenham"], HOST = ["Head Instructor", "Senior Instructor", "Instructor"];
  for (const p of M.people) { const l = lv[String(p.id)]; if (!l) continue; const sc = (l.schools || []).filter((x) => SCH.includes(x));
    if (!sc.length || !(l.roles || []).some((r) => /Instructor/.test(r))) continue; out.set(p.id, { id: p.id, name: p.name, host: (l.roles || []).some((r) => HOST.includes(r)), schools: sc }); }
  try { const { staffList } = await import("./party.ts"); for (const x of await staffList()) if (!out.has(x.id)) out.set(x.id, x); } catch { /* */ }
  return [...out.values()];
}
