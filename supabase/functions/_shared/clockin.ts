// 9 Dec 2026 (Tate): staff clock in and out of Deputy on the check-in tablet.
// A staff member types their name on the tablet; if Deputy has them rostered today (or they are clocked in), a button shows at the
// top. They enter their own AMA OS PIN (the hub mobile + PIN sign-in, checked by the hub with its lockouts, the same check as the
// AMA OS sign-in page), and AMA OS starts or ends their Deputy timesheet with the project's DEPUTY_TOKEN.
// On for every active staff member (9 Dec 2026, Tate); with the check-in rule clockAll off, only Mark and Tate see the button.
import { sql } from "./amaos.ts";
import { AU } from "./au.ts";
import { dep, depQuery, meta } from "./deputy.ts";

const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "");
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm = (u: number) => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const nk = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const HUB_EXEC = "https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec";

const TESTERS = ["mark", "tate"]; // until Mark turns on clockAll in AMA OS (Check-in tablets)
type Staff = { key: string; name: string; phone: string };
type Shift = { roster: number; start: number; end: number; unit: number; school: string; area: string };
export type Clock = { key: string; name: string; can: "in" | "out"; when: string; school: string; since?: string; here: boolean };

/** Active staff whose name matches what was typed (every word starts a word of their name; the first word 3+ letters). */
async function staffMatches(q: string, all: boolean): Promise<Staff[]> {
  const words = nk(q).split(" ").filter(Boolean); if (!words.length || words[0].length < 3) return [];
  const rows = await sql`select email, name, phone from ama_os.staff where active and coalesce(phone, '') <> ''`;
  // AMA OS mostly keeps first names ("Tate"), so the first word must start their first name; more words count only if AMA OS has a surname
  return rows.filter((r) => all || TESTERS.includes(nk(r.name).split(" ")[0])).filter((r) => { const n = nk(r.name).split(" ");
    return n[0].startsWith(words[0]) && (n.length < 2 || words.slice(1).every((w) => n.slice(1).some((x) => x.startsWith(w)))); })
    .slice(0, 3).map((r) => ({ key: s(r.email), name: s(r.name), phone: s(r.phone) }));
}

/** The Deputy employee for a staff member: the same full name, else the only one with that first name and last-name start. */
async function employeeOf(name: string) {
  const m = await meta(), n = nk(name), [f, ...rest] = n.split(" "), l = rest.join(" ");
  let e = m.people.find((x) => nk(x.name) === n);
  if (!e) { const c = m.people.filter((x) => { const p = nk(x.name).split(" "); return p[0] === f && (!l || p.slice(1).join(" ").startsWith(l[0])); }); if (c.length === 1) e = c[0]; }
  return e ? { id: e.id, m } : null;
}

let DAY: { at: number; day: string; ro: Record<string, unknown>[]; ts: Record<string, unknown>[] } | null = null;
async function today(fresh = false) { // today's roster and open timesheets (90 seconds, so typing a name doesn't call Deputy each time)
  const d = ymd(new Date());
  if (!fresh && DAY && DAY.day === d && Date.now() - DAY.at < 90000) return DAY;
  const [ro, ts] = await Promise.all([depQuery("Roster", { s1: { field: "Date", type: "eq", data: d } }), depQuery("Timesheet", { s1: { field: "Date", type: "eq", data: d } })]);
  DAY = { at: Date.now(), day: d, ro: ro ?? [], ts: (ts ?? []).filter((t) => !t.Discarded) }; return DAY;
}

/** What this staff member can do now: clock out (a timesheet in progress) or clock in (a shift today that hasn't finished). */
async function stateOf(st: Staff, school: string, fresh = false) {
  const e = await employeeOf(st.name); if (!e) return { error: "AMA OS couldn't find " + st.name + " in Deputy." };
  const d = await today(fresh), now = Date.now() / 1000, U = new Map(e.m.units.map((u) => [u.id, u]));
  const live = d.ts.find((t) => Number(t.Employee) === e.id && t.IsInProgress);
  const here = (sc: string) => !!sc && !!school && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  if (live) { const u = U.get(Number(live.OperationalUnit)); return { emp: e.id, live: { id: Number(live.Id), start: Number(live.StartTime), unit: Number(live.OperationalUnit), school: u?.school ?? "", area: u?.name ?? "" }, here: here(u?.school ?? "") }; }
  const shifts: Shift[] = d.ro.filter((r) => Number(r.Employee) === e.id && Number(r.EndTime) > now && !r.MatchedByTimesheet).map((r) => { const u = U.get(Number(r.OperationalUnit));
    return { roster: Number(r.Id), start: Number(r.StartTime), end: Number(r.EndTime), unit: Number(r.OperationalUnit), school: u?.school ?? "", area: u?.name ?? "" }; })
    .sort((a, b) => (here(a.school) ? 0 : 1) - (here(b.school) ? 0 : 1) || a.start - b.start);
  return { emp: e.id, shift: shifts[0] ?? null, here: shifts[0] ? here(shifts[0].school) : false };
}

/** For the tablet's name search: the staff button(s) to show at the top (only for someone rostered today or clocked in). */
export async function clockButtons(q: string, school: string, all: boolean): Promise<Clock[]> {
  const out: Clock[] = [];
  for (const st of await staffMatches(q, all)) {
    try {
      const x = await stateOf(st, school);
      if ("live" in x && x.live) out.push({ key: st.key, name: st.name, can: "out", when: "", since: hm(x.live.start), school: x.live.school, here: x.here });
      else if ("shift" in x && x.shift) out.push({ key: st.key, name: st.name, can: "in", when: hm(x.shift.start) + "–" + hm(x.shift.end), school: x.shift.school + (x.shift.area && x.shift.area !== "General" ? " " + x.shift.area : ""), here: x.here });
    } catch (e) { console.error("clock", String(e)); }
  }
  return out;
}

/** The hub checks the mobile and PIN (with its own lockouts), as on the AMA OS sign-in page. */
async function pinOk(phone: string, pin: string): Promise<{ ok: boolean; error?: string }> {
  const secret = Deno.env.get("HUB_SECRET") ?? ""; if (!secret) return { ok: false, error: "The PIN check isn't set up yet (HUB_SECRET)." };
  const r = await fetch(Deno.env.get("HUB_URL") || HUB_EXEC, { method: "POST", headers: { "content-type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ kind: "login", mobile: phone, pin, secret }) }).catch(() => null);
  if (!r) return { ok: false, error: "The PIN check took too long. Try again." };
  const j = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null;
  return j && j.ok ? { ok: true } : { ok: false, error: (j && j.error) || "That PIN isn't right." };
}

/** Clock in or out: the person's own AMA OS PIN, then Deputy. */
export async function clock(dev: { id: string; school: string; name: string }, b: Record<string, unknown>, all: boolean) {
  const lk = "clock_pinfail_" + dev.id, f = await sql`select data from ama_os.cache where key = ${lk} and at > now() - interval '10 minutes'`;
  if (f.length && Number((f[0].data as { n?: number }).n ?? 0) >= 6) return { ok: false, error: "Too many wrong PINs on this tablet. Wait 10 minutes." };
  const r = await sql`select email, name, phone from ama_os.staff where email = ${s(b.staff)} and active and coalesce(phone, '') <> ''`;
  if (!r.length || !(all || TESTERS.includes(nk(r[0].name).split(" ")[0]))) return { ok: false, error: "Clocking in on the tablet isn't on for you yet." };
  const st: Staff = { key: s(r[0].email), name: s(r[0].name), phone: s(r[0].phone) };
  const pin = s(b.pin).replace(/\D/g, ""); if (pin.length < 4) return { ok: false, pinError: "Enter your AMA OS PIN." };
  const p = await pinOk(st.phone, pin);
  if (!p.ok) {
    await sql`insert into ama_os.cache (key, data, at) values (${lk}, ${sql.json({ n: 1 } as never)}, now()) on conflict (key) do update set data = jsonb_build_object('n', case when ama_os.cache.at > now() - interval '10 minutes' then coalesce((ama_os.cache.data->>'n')::int, 0) + 1 else 1 end), at = now()`;
    return { ok: false, pinError: p.error };
  }
  await sql`delete from ama_os.cache where key = ${lk}`;
  const x = await stateOf(st, dev.school, true); if ("error" in x) return { ok: false, error: x.error };
  const first = st.name.split(" ")[0], audit = (action: string, detail: Record<string, unknown>) =>
    sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${st.name}, ${st.key}, 'staff', ${action}, ${sql.json({ school: dev.school, device: dev.id, tablet: dev.name, ...detail } as never)})`.catch(() => {});
  const mine = async () => (await depQuery("Timesheet", { s1: { field: "Employee", type: "eq", data: x.emp }, s2: { field: "IsInProgress", type: "eq", data: true } })).filter((t) => !t.Discarded);
  if (s(b.op) === "out") {
    if (!x.live) return { ok: false, error: "You aren't clocked in on Deputy." };
    await dep("supervise/timesheet/end", { method: "POST", body: JSON.stringify({ intTimesheetId: x.live.id, intMealbreakMinute: 0 }) });
    DAY = null; const still = (await mine()).some((t) => Number(t.Id) === x.live!.id);
    await audit("clocked out on check-in tablet", { timesheet: x.live.id, ok: !still });
    return still ? { ok: false, error: "Deputy didn't confirm it. Clock out in the Deputy app." } : { ok: true, msg: "Clocked out at " + hm(Date.now() / 1000) + ". See you next time, " + first + "." };
  }
  if (x.live) return { ok: true, msg: "You're already clocked in (since " + hm(x.live.start) + ")." };
  if (!x.shift) return { ok: false, error: "Deputy doesn't have a shift for you today, so you can't clock in here. Ask your manager." };
  const sh = x.shift; // the same call as the Toolkit's deputy_clock_in (links the timesheet to the rostered shift)
  const started = await dep("supervise/timesheet/start", { method: "POST", body: JSON.stringify({ intEmployeeId: x.emp, intOpunitId: sh.unit, intRosterId: sh.roster }) }) as Record<string, unknown> | null;
  DAY = null; const open = await mine(), t = open.find((o) => Number(o.Id) === Number(started?.Id)) ?? open[0];
  await audit("clocked in on check-in tablet", { roster: sh.roster, timesheet: t ? Number(t.Id) : null, ok: !!t });
  return t ? { ok: true, msg: "Clocked in at " + hm(Number(t.StartTime) || Date.now() / 1000) + " for your " + hm(sh.start) + "–" + hm(sh.end) + " shift" + (sh.school ? " at " + sh.school : "") + ". Have a great shift, " + first + "!" }
    : { ok: false, error: "Deputy didn't confirm it. Clock in on the Deputy app." };
}

/** 9 Dec 2026: who to tell that someone has arrived: everyone clocked in at this school, and whoever is on an Admin shift now
 *  (rostered now or clocked in to an Admin area anywhere). First names, as AMA OS alerts are sent by first name. */
export async function staffOnNow(school: string) {
  const m = await meta(), d = await today(), now = Date.now() / 1000, U = new Map(m.units.map((u) => [u.id, u]));
  const here = (sc: string) => !!sc && (sc.toLowerCase().includes(school.toLowerCase()) || school.toLowerCase().includes(sc.toLowerCase()));
  const ids = new Set<number>();
  for (const t of d.ts) { if (!t.IsInProgress) continue; const u = U.get(Number(t.OperationalUnit)); if (u && (here(u.school) || /admin/i.test(u.name))) ids.add(Number(t.Employee)); }
  for (const r of d.ro) { const u = U.get(Number(r.OperationalUnit)); if (u && /admin/i.test(u.name) && Number(r.StartTime) <= now && Number(r.EndTime) >= now && r.Employee) ids.add(Number(r.Employee)); }
  return [...ids].map((id) => nk(m.names[String(id)] ?? "").split(" ")[0]).filter(Boolean);
}
