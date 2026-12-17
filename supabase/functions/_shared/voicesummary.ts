// 17 Dec 2026 (Tate): what the AI receptionist did on a day, for Mark and Tate. Read only, from its own log (ama_os.voice_calls) and
// the callbacks it promised (ama_os.callbacks). Nothing is sent to anyone.
import { sql } from "./amaos.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export async function voiceSummary(day?: unknown) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s(day)) ? s(day) : today;
  const log = await sql`select id, act, input, result, booked, to_char(at at time zone 'Australia/Sydney', 'HH24:MI') as time from ama_os.voice_calls where (at at time zone 'Australia/Sydney')::date = ${d}::date order by id` as Row[];
  const cbs = await sql`select id, name, mobile, school, topic, students, details, status, done_how, to_char(at at time zone 'Australia/Sydney', 'HH24:MI') as time from ama_os.callbacks where (at at time zone 'Australia/Sydney')::date = ${d}::date order by at` as Row[];
  const open = (await sql`select count(*)::int as n from ama_os.callbacks where status = 'open' and at > now() - interval '14 days'`)[0]?.n ?? 0;
  const I = (x: Row) => (x.input ?? {}) as Row, R = (x: Row) => (x.result ?? {}) as Row;
  const trial = (x: Row) => ({ time: x.time, kids: s(R(x).kids), parent: s(R(x).parent), school: s(R(x).school), cls: s(R(x).class), when: s(R(x).when) });
  const books = log.filter((x) => x.act === "book"), ch = log.filter((x) => x.act === "mytrial");
  return { ok: true, day: d, today,
    booked: books.filter((x) => x.booked).map(trial), tested: books.filter((x) => R(x).test).length + ch.filter((x) => R(x).test).length,
    moved: ch.filter((x) => R(x).moved).map(trial), cancelled: ch.filter((x) => R(x).cancelled).map(trial),
    notBooked: books.filter((x) => !R(x).ok).map((x) => ({ time: x.time, who: [s(I(x).parent_first_name), s(I(x).parent_last_name)].filter(Boolean).join(" "), school: s(I(x).school), why: s(R(x).say) })),
    links: log.filter((x) => R(x).link).map((x) => ({ time: x.time, name: s(I(x).name), mobile: s(I(x).mobile), event: s(R(x).link) })),
    noClass: log.filter((x) => R(x).no_class).map((x) => ({ time: x.time, school: s(R(x).school), age: s(I(x).age || I(x).child_age), cls: s(I(x).class) })),
    callbacks: cbs.filter((c) => c.status !== "note"), absences: cbs.filter((c) => c.status === "note"), openCallbacks: open, lookups: log.filter((x) => x.act === "times" || x.act === "classes").length };
}
