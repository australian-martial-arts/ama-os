// My Day coach (14 Dec 2026, Mark: "guide each team member in My Day on what they should prioritise based on their strengths and
// weaknesses, what they've got through, the expectations etc."). Claude reads the person's own work list for today, what they've done
// today and over the last 4 weeks (against the team), their latest one-on-one (the parts they can see, never the private notes) and the
// AMA Playbook, then picks the 3 to 5 things that matter most, why, and one thing to grow in. Made twice a day per person and kept, so
// My Day opens instantly. Preview on Mark's and Tate's logins first (COACH_LIVE); Mark opens it to everyone.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export const COACH_LIVE = { all: true, who: ["mark", "tate"] }; // 15 Dec 2026 (Mark): open to everyone with My Day
export const coachCan = (first: string) => COACH_LIVE.all || COACH_LIVE.who.includes(first.toLowerCase());
const MODEL = "claude-sonnet-5-5";
const TZ = "Australia/Sydney";
const ymdOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t));
const hourNow = () => Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));

async function ai(system: string, user: string) {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(90000),
    headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 3000, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "The AI didn't answer.");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim();
}
const jsonIn = (t: string) => { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) as Row : null; } catch (_) { return null; } };

/** Last 4 weeks against the team (the manager's review pack numbers), kept for the day. */
async function lastWeeks(email: string) {
  const k = "coachrev_" + email + "_" + ymdOf(Date.now()), c = await sql`select data from ama_os.cache where key = ${k}`; if (c.length) return c[0].data as Row;
  // 15 Dec 2026: building the 4-week numbers is heavy, so it is done in the background and used from the next refresh (the coach runs without it now)
  await sql`insert into ama_os.cache (key, data, at) values ('coachrev_want', ${sql.json([email] as never)}, now()) on conflict (key) do update set data = (select coalesce(jsonb_agg(distinct v), '[]'::jsonb) from jsonb_array_elements(ama_os.cache.data || excluded.data) v), at = now()`.catch(() => {});
  return { none: true, building: true };
}
/** From the scheduled refresh: build the 4-week numbers for up to n people who opened My Day. */
export async function coachPrep(n = 2) {
  const w = await sql`select data from ama_os.cache where key = 'coachrev_want'`, want = ((w[0]?.data ?? []) as unknown[]).map(String);
  const done: string[] = [];
  for (const email of want.slice(0, n)) { const k = "coachrev_" + email + "_" + ymdOf(Date.now()); await lastWeeksBuild(email, k).catch(() => null); done.push(email); }
  if (done.length) await sql`update ama_os.cache set data = ${sql.json(want.filter((x) => !done.includes(x)) as never)} where key = 'coachrev_want'`;
  return done.length;
}
async function lastWeeksBuild(email: string, k: string) {
  const { staffReview } = await import("./review.ts"), to = ymdOf(Date.now()), from = ymdOf(Date.now() - 28 * 864e5);
  const r = await staffReview(email, from, to, { name: "My Day coach", role: "system" }).catch(() => null) as Row | null;
  const out = r && r.ok ? { role: r.role, metrics: ((r.metrics ?? []) as Row[]).filter((m) => Number(m.n) || Number(m.team)).map((m) => ({ what: m.label, mine: m.n, team: m.team, people: m.people, rank: m.rank })),
    strengths: r.strengths ?? [], toCheck: r.check ?? [], retention: r.retention ? { mine: (r.retention as Row).minePct, team: (r.retention as Row).teamPct } : null } : { none: true };
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}
/** Their latest one-on-ones: only the parts the staff member sees (no private notes). */
async function reviews(email: string) {
  const r = await sql`select kind, held_on::text as held_on, form from ama_os.staff_one_on_ones where staff_email = ${email} order by held_on desc, created_at desc limit 2`;
  return r.map((x) => { const f = (x.form ?? {}) as Row; return { kind: x.kind, held: x.held_on, wins: f.wins, wentWell: f.well, toWorkOn: f.work, kpi: f.kpi,
    areas: ((f.ratings ?? []) as Row[]).filter((g) => Number(g.n)).map((g) => ({ area: g.k, score: g.n, why: g.why })), agreedActions: ((f.actions ?? []) as Row[]).filter((a) => s(a.who) !== "Manager") }; });
}

const SYSTEM = `You are the My Day coach inside AMA OS, the staff system of Australian Martial Arts Academy (AMA), a martial arts school in Sydney with five schools.
Each morning and afternoon you look at one team member's day and tell them what to do first and why, like a good manager standing next to them.
Use: their work list for today (each item has a ref), what they've done so far today against their targets, the last 4 weeks of their work against the team, their latest one-on-one (strengths, things to work on, agreed actions, KPI) and the AMA Playbook expectations for their role.
Rules:
- alreadyDoneToday is what they have already ticked off today: never give those again.
- Check the day in each item against now: only call something today if it is today.
- Pick 3 to 5 priorities, most important first. Prefer items from the work list (give its ref). Money and families first: speed to lead, trials, enrolments, holds and cancellations before admin. Overdue items before new ones.
- Tie each "why" to them: their targets (scorecardThisWeek shows this week's numbers against the weekly targets; point at the measure that is furthest behind), a strength to use, a habit from their one-on-one, or a Playbook expectation. One short sentence.
- "grow" is one concrete thing to practise today, built on a strength or a thing to work on from their one-on-one. Encouraging, never harsh.
- Never quote the one-on-one word for word, never show scores or ratings, never compare them by name to anyone else, never mention private matters.
- Plain words, short sentences, Australian spelling, no emoji, no jargon. Talk to them as "you".
Reply with JSON only: {"focus": "<one sentence on what today is about>", "items": [{"ref": "<ref from the work list, or empty>", "title": "<what to do, 3 to 9 words>", "why": "<one sentence>"}], "grow": "<one sentence>"}`;

/** 15 Dec 2026 (Bianca's priorities hit the compute limit): the weekly scorecard for everyone is built at most every 30 minutes, in the
 *  background, and kept; the coach only reads the kept copy. */
async function kpiCard(first: string): Promise<{ cards: { role: string; hit: number; of: number; rows: { m: string; now: number; target: number }[] }[] } | null> {
  const c = await sql`select data, at from ama_os.cache where key = 'kpiboard_all'`, age = c.length ? Date.now() - new Date(String(c[0].at)).getTime() : Infinity;
  void age; if (!c.length) return null; // built by the scheduled refresh only
  const all = c[0].data as { cards?: { name: string }[] };
  return { cards: ((all.cards ?? []) as never[]).filter((x: { name: string }) => String(x.name).toLowerCase() === first) } as never;
}
/** The coach for one person. b.work: their My Day list as the screen has it; b.pb: the Playbook (title, who, when). */
export async function coach(me: { name: string; first: string; email: string; role: string; hub_role?: string }, b: Row) {
  const first = me.first.toLowerCase(); if (!coachCan(first)) return { ok: false, off: true };
  const slot = hourNow() < 13 ? "am" : "pm", ck = "coach_" + first + "_" + ymdOf(Date.now()) + "_" + slot;
  const c = await sql`select data, at from ama_os.cache where key = ${ck}`;
  const C0 = (c[0]?.data ?? {}) as Row, done0 = ((C0.done ?? []) as unknown[]).map(s), age = c.length ? Date.now() - new Date(String(c[0].at)).getTime() : Infinity;
  // 15 Dec 2026 (Tate): tick a priority off (the screen also ticks one off by itself once its item leaves the list)
  if (b.op === "done" || b.op === "undo") {
    if (!c.length) return { ok: false, error: "Nothing to tick off." };
    const k = s(b.key).slice(0, 200); if (!k) return { ok: false, error: "Which one?" };
    const done = b.op === "done" ? [...new Set([...done0, k])].slice(-40) : done0.filter((x) => x !== k);
    await sql`update ama_os.cache set data = jsonb_set(data, '{done}', ${sql.json(done as never)}) where key = ${ck}`; return { ok: true, done };
  }
  // A kept plan is used until: Refresh (at most every 10 minutes); 'next' once all of it is done (at most every minute); the list has
  // changed and the plan is over 30 minutes old (so new work gets a look in without reshuffling every few minutes); or it is from before
  // the item keys (15 Dec 2026).
  const sig = ((b.work ?? []) as Row[]).map((g) => s(g.label) + ":" + ((g.items ?? []) as Row[]).length).join("|");
  const oldKeys = ((C0.items ?? []) as Row[]).some((x) => s(x.ref) && !s(x.key));
  const fresh = !c.length || oldKeys || (!!b.fresh && age > 10 * 60000) || (!!b.next && age > 60000) || (s(C0.sig) !== sig && age > 30 * 60000);
  if (!fresh) return { ok: true, ...C0, done: done0, cached: true };
  const work = ((b.work ?? []) as Row[]).slice(0, 12).map((g) => ({ list: s(g.label).slice(0, 60), items: ((g.items ?? []) as Row[]).slice(0, 8).map((i) => ({ ref: s(i.ref).slice(0, 10), area: s(i.area).slice(0, 40), stage: s(i.stage).slice(0, 60), who: s(i.who).slice(0, 60), why: s(i.why).slice(0, 160), due: s(i.due).slice(0, 60) })) }));
  const pb = ((b.pb ?? []) as Row[]).slice(0, 60).map((x) => ({ t: s(x.t).slice(0, 80), who: s(x.who).slice(0, 80), when: s(x.when).slice(0, 80) }));
  const md = await sql`select data from ama_os.cache where key = ${"myday_" + first}`, M = (md[0]?.data ?? {}) as Row;
  const today = { role: s(((M.plan ?? {}) as Row).role) || me.hub_role || me.role, shift: M.shift ?? null, targets: M.targets ?? null, doneSoFar: M.done ?? null,
    lists: ((M.queues ?? []) as Row[]).map((q) => ({ list: q.title ?? q.k, n: q.n, expectation: q.why })).filter((q) => Number(q.n)) };
  const [weeks, oneOnOnes, card] = await Promise.all([lastWeeks(me.email).catch(() => ({ none: true })), reviews(me.email).catch(() => []),
    kpiCard(first).then((x) => (x && x.cards[0] ? { role: x.cards[0].role, hit: x.cards[0].hit, of: x.cards[0].of, rows: x.cards[0].rows.map((r) => ({ m: r.m, thisWeek: r.now, target: r.target })) } : null)).catch(() => null)]); // 14 Dec 2026: the weekly scorecard
  const user = JSON.stringify({ person: { first: me.first, systemRole: me.role, hubRole: me.hub_role ?? "" }, now: new Date().toLocaleString("en-AU", { timeZone: TZ, weekday: "long", hour: "numeric", minute: "2-digit" }),
    workList: work, today, last4Weeks: weeks, scorecardThisWeek: card, oneOnOnes, playbook: pb,
    alreadyDoneToday: [...done0, ...((C0.items ?? []) as Row[]).filter((x) => done0.includes(s(x.key) || s(x.title))).map((x) => s(x.title))].slice(0, 30) });
  const j = jsonIn(await ai(SYSTEM, user).catch(() => "")); if (!j || !Array.isArray(j.items)) return { ok: false, error: "The coach couldn't work it out just now. Try Refresh." };
  const refs = new Set(work.flatMap((g) => g.items.map((i) => i.ref))), keyOf: Record<string, string> = {};
  work.forEach((g) => g.items.forEach((i) => { keyOf[i.ref] = i.stage + "|" + i.who; })); // 15 Dec 2026: a kept plan finds its item by what it is, not where it was in the list
  const out = { sig, done: done0, focus: s(j.focus).slice(0, 240), grow: s(j.grow).slice(0, 300), at: Date.now(),
    items: (j.items as Row[]).slice(0, 5).map((x) => ({ ref: refs.has(s(x.ref)) ? s(x.ref) : "", key: refs.has(s(x.ref)) ? keyOf[s(x.ref)] : "", title: s(x.title).slice(0, 90), why: s(x.why).slice(0, 240) })).filter((x) => x.title) };
  await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, ...out };
}
