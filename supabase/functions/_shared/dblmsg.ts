// 2 Jan 2027 (Tate: "make it so i can put a message on the tablet"): one message per school on the double class tablet. Written in AMA OS
// (Classes > Check-in tablets > Tablets); the tablet gets it on its next report (every 15 s) and shows it at the top until someone taps OK on
// it, its time is up, or it's taken off in AMA OS. Kept in ama_os.settings as dbl_msg:<school>. Nothing is texted, emailed or pushed.
// deno-lint-ignore no-explicit-any
type Sql = any;
export type DblMsg = { id: string; text: string; by: string; at: string; until: string; okAt?: string };
export const MSG_MAX = 160, MSG_MINS = [10, 60, 0]; // 0: the rest of today
const key = (school: string) => "dbl_msg:" + school;
const parse = (v: unknown): DblMsg | null => { try { const m = JSON.parse(String(v || "")); return m && m.id && m.text ? m : null; } catch { return null; } };
export const live = (m: DblMsg | null, now = Date.now()) => !!m && !m.okAt && new Date(m.until).getTime() > now;
/** Midnight tonight in Sydney. */
export function dayEnd(now = new Date()): Date {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
  return new Date(now.getTime() + (86400 - p.hour * 3600 - p.minute * 60 - p.second) * 1000);
}
/** What the tablet shows now, or null. */
export async function msgFor(sql: Sql, school: string): Promise<DblMsg | null> {
  const m = parse((await sql`select value from ama_os.settings where key = ${key(school)}`)[0]?.value); return live(m) ? m : null;
}
/** Every school's last message, for AMA OS (with whether it's still showing). */
export async function msgList(sql: Sql): Promise<Record<string, DblMsg & { live: boolean }>> {
  const r = await sql`select key, value from ama_os.settings where starts_with(key, 'dbl_msg:')`, out: Record<string, DblMsg & { live: boolean }> = {};
  for (const x of r) { const m = parse(x.value); if (m) out[String(x.key).slice(8)] = { ...m, live: live(m) }; } return out;
}
export async function msgSet(sql: Sql, school: string, by: string, text: unknown, mins: unknown): Promise<{ ok: boolean; error?: string; msg?: DblMsg }> {
  // deno-lint-ignore no-control-regex
  const t = String(text ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return { ok: false, error: "Write the message first." }; if (t.length > MSG_MAX) return { ok: false, error: "Keep it to " + MSG_MAX + " letters so it can be read from across the room." };
  const n = MSG_MINS.includes(Number(mins)) ? Number(mins) : 60, now = new Date(), m: DblMsg = { id: crypto.randomUUID(), text: t, by, at: now.toISOString(), until: (n ? new Date(now.getTime() + n * 60000) : dayEnd(now)).toISOString() };
  await sql`insert into ama_os.settings (key, value, set_by, set_at) values (${key(school)}, ${JSON.stringify(m)}, ${by}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  return { ok: true, msg: m };
}
/** OK tapped on the tablet, or taken off in AMA OS (no id). Only the message they saw: a newer one stays. */
export async function msgOk(sql: Sql, school: string, id = ""): Promise<boolean> {
  const was = (await sql`select value from ama_os.settings where key = ${key(school)}`)[0]?.value, m = parse(was); if (!m || m.okAt || (id && m.id !== id)) return false;
  const v = id ? { ...m, okAt: new Date().toISOString() } : { ...m, until: new Date().toISOString() };
  return (await sql`update ama_os.settings set value = ${JSON.stringify(v)}, set_at = now() where key = ${key(school)} and value = ${was} returning key`).length > 0;
}
