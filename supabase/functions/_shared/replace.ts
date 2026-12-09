// 9 Dec 2026 (Tate): Replacements. Each teacher has one or more types (Little Dragons, Outside, Admin). To cover a shift, a manager picks
// the shift and a type; everyone of that type shows, ticked; they untick anyone already asked (or who can't), and AMA OS offers the shift
// in Deputy to the rest (management v2 shifts/offers:notify). Deputy makes the shift open and notifies only those people; the first to
// accept in the Deputy app gets it. Sending stays off until Mark has OK'd the message staff get (Mark or Tate switch it on).
import { sql } from "./amaos.ts";
import { depAll, depQuery, depV2, meta } from "./deputy.ts";

export const TYPES: Record<string, string> = { ld: "Little Dragons", outside: "Outside", admin: "Admin" };
const DEF_MSG = "Hi, can you cover a {area} shift at {school} on {when}? First in, first served: tap Accept in the Deputy app to take it.";
const TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const when = (u: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(u * 1000)).replace(",", "") + ", " + hm(u);
const hm = (u: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(u * 1000)).replace(/\s/g, "").toLowerCase();
const s = (v: unknown) => String(v ?? "");
const BOSSES = ["mark", "tate"];

async function cfg() {
  const r = await sql`select value, set_by, set_at from ama_os.settings where key = 'replacements'`;
  let v: { on?: boolean; msg?: string } = {}; try { v = JSON.parse(s(r[0]?.value) || "{}"); } catch (_) { /* default */ }
  return { on: !!v.on, msg: s(v.msg).trim() || DEF_MSG, setBy: s(r[0]?.set_by), setAt: r[0]?.set_at ?? null };
}

/** Shifts in the next 14 days, Deputy people with their types, busy times and approved leave (for "already working then"), recent offers. */
export async function replHome() {
  const now = Math.floor(Date.now() / 1000), from = ymd(new Date()), to = ymd(new Date(Date.now() + 14 * 864e5));
  const [m, ro, lv, types, log, c] = await Promise.all([meta(), depAll("Roster", { s1: { field: "Date", type: "ge", data: from }, s2: { field: "Date", type: "le", data: to } }),
    depAll("Leave", { s1: { field: "DateEnd", type: "ge", data: from } }).catch(() => [] as Record<string, unknown>[]),
    sql`select deputy_id, types from ama_os.staff_types`, sql`select * from ama_os.replacements order by id desc limit 30`, cfg()]);
  const U = new Map(m.units.map((u) => [u.id, u])), T = new Map(types.map((t) => [Number(t.deputy_id), (t.types ?? []) as string[]]));
  const R = new Map(ro.map((r) => [Number(r.Id), r]));
  for (const x of log) { // someone accepted in Deputy: the shift is theirs and no longer open
    if (x.taken_by || x.cancelled_at || !x.result.startsWith("Offered")) continue; const r = R.get(Number(x.roster_id)); if (!r) continue;
    if (!r.Open && Number(r.Employee)) { x.taken_by = m.names[s(r.Employee)] || "Someone"; await sql`update ama_os.replacements set taken_by = ${x.taken_by} where id = ${x.id}`; }
  }
  // Each person's offer in Deputy (RosterOpen): opened (Seen), accepted or declined. Read for offers still live or recent.
  const rids = [...new Set(log.filter((x) => x.result.startsWith("Offered") && Date.now() - new Date(x.at).getTime() < 14 * 864e5).map((x) => Number(x.roster_id)))];
  const ro2 = rids.length ? await depQuery("RosterOpen", { s1: { field: "Roster", type: "in", data: rids } }, { max: 500 }).catch(() => [] as Record<string, unknown>[]) : [];
  for (const x of log) x.seen = (x.offered_to as number[]).map((id, i) => { const o = ro2.filter((q) => Number(q.Roster) === Number(x.roster_id) && Number(q.Employee) === id).pop();
    return { id, name: (x.names as string[])[i] || m.names[String(id)] || String(id), st: !o ? "" : o.Accepted ? "accepted" : o.Declined ? "declined" : o.Seen ? "seen" : "sent" }; });
  const shifts = ro.filter((r) => r.Published && Number(r.EndTime) > now && !r.MatchedByTimesheet).map((r) => { const u = U.get(Number(r.OperationalUnit));
    return { id: Number(r.Id), emp: Number(r.Employee) || 0, who: Number(r.Employee) ? m.names[s(r.Employee)] || "?" : "Open shift", start: Number(r.StartTime), end: Number(r.EndTime),
      when: when(Number(r.StartTime)) + "–" + hm(Number(r.EndTime)), day: ymd(new Date(Number(r.StartTime) * 1000)), school: u?.school ?? "", area: u?.name ?? "", note: s(r.Comment), open: !!r.Open }; })
    .sort((a, b) => a.start - b.start);
  const busy = ro.filter((r) => Number(r.Employee)).map((r) => ({ emp: Number(r.Employee), start: Number(r.StartTime), end: Number(r.EndTime) }));
  const leave = lv.filter((l) => l.Status === 1).map((l) => ({ emp: Number(l.Employee), start: Number(l.Start) || Math.floor(new Date(s(l.DateStart)).getTime() / 1000), end: Number(l.End) || Math.floor(new Date(s(l.DateEnd)).getTime() / 1000) + 86399 }));
  const people = m.people.map((p) => ({ id: p.id, name: p.name, types: T.get(p.id) ?? [] }));
  return { ok: true, types: TYPES, shifts, people, busy, leave, log, on: c.on, msg: c.msg, setBy: c.setBy, now };
}

export async function replTypes(me: { name: string }, b: Record<string, unknown>) {
  const id = Number(b.id), ty = (Array.isArray(b.types) ? b.types : []).map(s).filter((t) => TYPES[t]);
  const m = await meta(), p = m.people.find((x) => x.id === id); if (!p) return { ok: false, error: "That person isn't in Deputy." };
  await sql`insert into ama_os.staff_types (deputy_id, name, types, set_by, set_at) values (${id}, ${p.name}, ${ty}, ${me.name}, now())
    on conflict (deputy_id) do update set name = excluded.name, types = excluded.types, set_by = excluded.set_by, set_at = now()`;
  return { ok: true };
}

/** Mark or Tate: sending on/off, and the message staff get (placeholders {area} {school} {when}). */
export async function replCfg(me: { name: string; first: string }, b: Record<string, unknown>) {
  if (!BOSSES.includes(me.first)) return { ok: false, error: "Only Mark or Tate can change this." };
  const c = await cfg(), msg = b.msg !== undefined ? s(b.msg).replace(/[^\x20-\x7E‘’“”–—]/g, "").trim().slice(0, 300) : c.msg; // plain text, no emoji (Mark: no emoji in any SMS)
  const on = b.on !== undefined ? !!b.on : c.on;
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('replacements', ${JSON.stringify({ on, msg: msg === DEF_MSG ? "" : msg })}, ${me.name}, now())
    on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', '', 'replacements settings', ${sql.json({ on, msg } as never)})`.catch(() => {});
  return { ok: true };
}

/** Offer one shift in Deputy to the people picked. */
export async function replOffer(me: { name: string }, b: Record<string, unknown>) {
  const c = await cfg(); if (!c.on) return { ok: false, error: "Sending offers is off until Mark has OK'd the message staff get." };
  const rid = Number(b.roster), m = await meta(), U = new Map(m.units.map((u) => [u.id, u]));
  const r = (await depQuery("Roster", { s1: { field: "Id", type: "eq", data: rid } }))[0]; if (!r) return { ok: false, error: "That shift isn't in Deputy any more." };
  if (Number(r.StartTime) < Date.now() / 1000 - 1800) return { ok: false, error: "That shift has already started." };
  if (r.MatchedByTimesheet) return { ok: false, error: "Someone has already clocked in to that shift." };
  const live = new Set(m.people.map((p) => p.id)), was = Number(r.Employee) || 0;
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(Number))].filter((i) => live.has(i) && i !== was);
  if (!ids.length) return { ok: false, error: "Pick at least one person to offer it to." };
  const skipped = [...new Set((Array.isArray(b.skipped) ? b.skipped : []).map(Number))].filter((i) => live.has(i));
  const u = U.get(Number(r.OperationalUnit)), sh = when(Number(r.StartTime)) + "–" + hm(Number(r.EndTime));
  const message = c.msg.replace(/\{area\}/g, u?.name || "AMA").replace(/\{school\}/g, u?.school || "AMA").replace(/\{when\}/g, sh);
  const names = ids.map((i) => m.names[String(i)] || String(i));
  let result = "", err = "";
  try {
    const j = await depV2("shifts/offers:notify", { shiftIds: [rid], employeeIds: ids, replacedEmployeeId: was, message });
    const md = (j.metadata ?? {}) as Record<string, unknown>, none = Number(md.countEmployeeWithNoContactInfo) || 0;
    result = "Offered to " + ids.length + (none ? " (" + none + " have no contact details in Deputy)" : "");
  } catch (e) { err = String((e as Error).message ?? e).slice(0, 200); result = "Not sent: " + err; }
  await sql`insert into ama_os.replacements (roster_id, shift, school, was, type, offered_to, skipped, names, by_name, result)
    values (${rid}, ${sh}, ${u?.school ?? ""}, ${m.names[String(was)] || ""}, ${s(b.type).slice(0, 20)}, ${ids}, ${skipped}, ${names}, ${me.name}, ${result})`;
  if (!err) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Shift changes', ${String(rid)}, 'Deputy roster id', 'set', ${sql.json({
    At: { $date: new Date().toISOString() }, By: me.name, Action: "Offered shift", Person: m.names[String(was)] || "Open shift", School: u?.school ?? "", Shift: sh,
    Change: "Offered in Deputy to " + names.join(", "), Reason: s(b.reason).slice(0, 200) || "Replacement", Result: result + " (AMA OS Replacements)" } as never)}, ${me.name})`.catch(() => {});
  return err ? { ok: false, error: "Deputy didn't send the offer: " + err } : { ok: true, msg: result + ". The first to accept in the Deputy app gets the shift." };
}

/** Cancel an offer in Deputy (management v2 shifts/offers:cancel, as a manager). The shift stays as Deputy leaves it; we report what that is. */
export async function replCancel(me: { name: string }, b: Record<string, unknown>) {
  const x = (await sql`select * from ama_os.replacements where id = ${Number(b.id) || 0}`)[0];
  if (!x) return { ok: false, error: "Offer not found." };
  if (x.cancelled_at) return { ok: false, error: "That offer was already cancelled." };
  if (x.taken_by) return { ok: false, error: x.taken_by + " has already taken the shift. Change it on the roster instead." };
  const m = await meta(), rid = Number(x.roster_id);
  const r0 = (await depQuery("Roster", { s1: { field: "Id", type: "eq", data: rid } }))[0];
  if (r0 && !r0.Open && Number(r0.Employee) && !(x.offered_to as number[]).length) return { ok: false, error: "Nothing to cancel." };
  if (r0 && !r0.Open && Number(r0.Employee) && (x.offered_to as number[]).includes(Number(r0.Employee))) {
    const who = m.names[s(r0.Employee)] || "Someone"; await sql`update ama_os.replacements set taken_by = ${who} where id = ${x.id}`;
    return { ok: false, error: who + " has already taken the shift. Change it on the roster instead." };
  }
  try { await depV2("shifts/offers:cancel", { shiftIds: [rid], employeeIds: x.offered_to, role: "MANAGER" }); }
  catch (e) { return { ok: false, error: "Deputy didn't cancel it: " + String((e as Error).message ?? e).slice(0, 200) }; }
  const r = (await depQuery("Roster", { s1: { field: "Id", type: "eq", data: rid } }))[0];
  const now = !r ? "removed" : Number(r.Employee) ? "with " + (m.names[s(r.Employee)] || "?") : r.Open ? "an open shift" : "unassigned";
  await sql`update ama_os.replacements set cancelled_at = now(), cancelled_by = ${me.name} where id = ${x.id}`;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Shift changes', ${String(rid)}, 'Deputy roster id', 'set', ${sql.json({
    At: { $date: new Date().toISOString() }, By: me.name, Action: "Cancelled offer", Person: x.was || "Open shift", School: x.school, Shift: x.shift,
    Change: "Offer to " + (x.names as string[]).join(", ") + " cancelled", Reason: s(b.reason).slice(0, 200) || "Replacement offer cancelled", Result: "Cancelled in Deputy (AMA OS Replacements); shift now " + now } as never)}, ${me.name})`.catch(() => {});
  return { ok: true, msg: "Offer cancelled in Deputy. The shift is now " + now + "." };
}
