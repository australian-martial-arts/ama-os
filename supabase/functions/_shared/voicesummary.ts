// 17 Dec 2026 (Tate): what the AI receptionist did on a day, for Mark and Tate. Read only, from its own log (ama_os.voice_calls) and
// the callbacks it promised (ama_os.callbacks). Nothing is sent to anyone.
import { sql } from "./amaos.ts";
import { schoolNames } from "./callai.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
// 21 Dec 2026 (Tate: "make the ai reception screen better"): the day's calls themselves, each with Kate's summary, what it was about, how it
// ended and the transcript, so a call can be read (or played, through texts callaudio) right here. Staff phones (tests) left out unless asked.
async function dayCalls(d: string, tests: boolean) {
  const { joinLegs, TOPICS } = await import("./voiceweek.ts"), { d9 } = await import("./voicepick.ts");
  const [rows, staff] = await Promise.all([
    sql`select c.id, c.conv_id, c.at, c.duration, coalesce(t.phone, '') as phone, coalesce(nullif(t.name, ''), nullif(a.caller_name, ''), '') as name, a.summary, a.sorted, a.problem, coalesce(a.staff_name, '') as staff_name, a.why, a.transcript, a.status as ai_status
      from ama_os.calls c left join ama_os.call_ai a on a.call_id = c.id left join ama_os.sms_threads t on t.id = c.conv_id
      where c.dir = 'in' and c.duration >= 15 and c.status ~ 'completed|answered' and not c.hidden and (c.at at time zone 'Australia/Sydney')::date = ${d}::date`,
    sql`select phone from ama_os.staff where coalesce(phone, '') <> ''`]);
  const ours = new Set(staff.map((x) => d9(x.phone)).filter((x) => x.length === 9)), byId = new Map(rows.map((r) => [s(r.id), r]));
  const all = joinLegs(rows.map((r) => ({ id: s(r.id), conv: s(r.conv_id), at: new Date(r.at as string).getTime(), end: new Date(r.at as string).getTime() + Number(r.duration) * 1000, phone: s(r.phone), name: s(r.name), summary: s(r.summary), v: r.sorted ? r.sorted as never : null })));
  const t = (ms: number) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ms)).replace(" ", "").toLowerCase();
  const test = all.filter((c) => ours.has(d9(c.phone))).length;
  const list = all.filter((c) => tests || !ours.has(d9(c.phone))).sort((a, b) => b.at - a.at).map((c) => { const r = byId.get(c.id) ?? {};
    const lines = ((r.transcript ?? []) as { w?: string; text?: string }[]).filter((l) => s(l.text) && s(l.text) !== "No transcript found").slice(0, 120).map((l) => ({ w: l.w === "c" ? "c" : l.w === "x" ? "x" : "s", text: schoolNames(s(l.text)).slice(0, 600) }));
    const secs = rows.filter((x) => s(x.conv_id) === c.conv && new Date(x.at as string).getTime() >= c.at - 1000 && new Date(x.at as string).getTime() <= c.at + 30 * 60000).reduce((m, x) => Math.max(m, Number(x.duration) || 0), 0);
    // 22 Dec 2026 (Tate: "if they talked to Kate then it was passed to staff it should say that"): who the caller spoke to, in order
    const legs = rows.filter((x) => s(x.conv_id) === c.conv && new Date(x.at as string).getTime() >= c.at - 1000 && new Date(x.at as string).getTime() <= c.at + 30 * 60000);
    const KATE = /\b(i'?m|i am|this is|it'?s) (kate|jess)\b|\bai (assistant|receptionist)\b/i, isKate = (n: unknown) => /^(kate|jess)$/i.test(s(n));
    // 23 Dec 2026: the sorter's "kate" only counts when no other staff member is named on that leg (Mitake answered, no Kate: not a hand-off)
    const named = (x: Row) => !!s(x.staff_name) && !isKate(x.staff_name);
    const kateOn = legs.some((x) => isKate(x.staff_name) || (s((x.sorted as Row | null)?.by) === "kate" && !named(x)) || ((x.transcript ?? []) as { w?: string; text?: string }[]).slice(0, 12).some((l) => l.w !== "c" && KATE.test(s(l.text))));
    const staffWho = legs.map((x) => s(x.staff_name)).find((n) => n && !isKate(n)) ?? "";
    const staffOn = !!staffWho || legs.some((x) => s((x.sorted as Row | null)?.by) === "staff" && !isKate(x.staff_name));
    return { id: c.id, conv: c.conv, time: t(c.at), name: c.name || c.phone || "Unknown number", phone: c.phone, by: c.by, topic: TOPICS[c.topic] ?? "", outcome: c.outcome, school: c.school, summary: schoolNames(s(c.summary)), gaps: c.gaps, waiting: c.waiting && s(r.ai_status) !== "no transcript", noTx: s(r.ai_status) === "no transcript", // 21 Dec 2026: GHL kept no recording or transcript
     
      secs, handoff: kateOn && staffOn, staffWho, problem: !!r.problem, why: schoolNames(s(r.why)), test: ours.has(d9(c.phone)), lines }; });
  return { list, test };
}
export async function voiceSummary(day?: unknown, tests = false) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s(day)) ? s(day) : today;
  const log = await sql`select id, act, input, result, booked, to_char(at at time zone 'Australia/Sydney', 'HH24:MI') as time from ama_os.voice_calls where (at at time zone 'Australia/Sydney')::date = ${d}::date order by id` as Row[];
  const cbs = await sql`select id, name, mobile, school, topic, students, details, status, done_how, to_char(at at time zone 'Australia/Sydney', 'HH24:MI') as time from ama_os.callbacks where (at at time zone 'Australia/Sydney')::date = ${d}::date order by at` as Row[];
  const open = (await sql`select count(*)::int as n from ama_os.callbacks where status = 'open' and at > now() - interval '14 days'`)[0]?.n ?? 0;
  const dc = await dayCalls(d, tests).catch((e) => { console.log("voice day calls: " + e); return { list: [], test: 0 }; });
  const I = (x: Row) => (x.input ?? {}) as Row, R = (x: Row) => (x.result ?? {}) as Row;
  const trial = (x: Row) => ({ time: x.time, kids: s(R(x).kids), parent: s(R(x).parent), school: s(R(x).school), cls: s(R(x).class), when: s(R(x).when) });
  const books = log.filter((x) => x.act === "book"), ch = log.filter((x) => x.act === "mytrial");
  return { ok: true, day: d, today, calls: dc.list, testCalls: dc.test, tests,
    booked: books.filter((x) => x.booked).map(trial), tested: books.filter((x) => R(x).test).length + ch.filter((x) => R(x).test).length,
    moved: ch.filter((x) => R(x).moved).map(trial), cancelled: ch.filter((x) => R(x).cancelled).map(trial),
    notBooked: books.filter((x) => !R(x).ok).map((x) => ({ time: x.time, who: [s(I(x).parent_first_name), s(I(x).parent_last_name)].filter(Boolean).join(" "), school: s(I(x).school), why: s(R(x).say) })),
    links: log.filter((x) => R(x).link).map((x) => ({ time: x.time, name: s(I(x).name), mobile: s(I(x).mobile), event: s(R(x).link) })),
    noClass: log.filter((x) => R(x).no_class).map((x) => ({ time: x.time, school: s(R(x).school), age: s(I(x).age || I(x).child_age), cls: s(I(x).class) })),
    callbacks: cbs.filter((c) => c.status !== "note"), absences: cbs.filter((c) => c.status === "note"), openCallbacks: open, lookups: log.filter((x) => x.act === "times" || x.act === "classes").length };
}
