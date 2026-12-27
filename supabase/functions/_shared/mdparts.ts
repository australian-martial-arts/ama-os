// 27 Dec 2026 (Tate, "Retiring the hub" item 10): the last parts of My day the hub still sent (mydayParts_), worked out by AMA OS from its
// own lists: trials just finished, win-backs due, coloured belt grading calls, the desk counts, the working-hours roster, today's
// activity, promotion desk tasks and the "not a customer" marks. Built beside the hub's copy and compared (cache mydayparts_check)
// until it is switched on (cache mydayparts_native {on: true}); if any part can't be read, the hub's copy is used, never half a list.
import { sql } from "./amaos.ts";
import { holdList } from "./holds.ts";
import { tab } from "./wave1.ts";
import { winback } from "./winback.ts";
import { promoDesk } from "./promos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", DAY = 864e5;
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const e164 = (v: unknown) => { const m = s(v).replace(/\D/g, "").slice(-9); return m.length === 9 ? "+61" + m : ""; };
const nice = (day: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).formatToParts(new Date(day + "T12:00:00Z")).map((x) => [x.type, x.value])); return p.weekday + " " + p.day + " " + s(p.month).slice(0, 3); };

/** hub MYPLAN.info: what each list is for and what to say. */
export const INFO: Row = {
    reply: { tier: "Speed to lead", goal: "Book a free trial.", say: "Hi, it's [your name] from AMA [school]. Thanks for getting in touch. I'd love to book [child] in for a free trial class. Would [day] or [day] suit you better?" },
    confirm: { tier: "Speed to lead", goal: "Trial confirmed and fact finding done.", say: "Hi, it's [your name] from AMA. I'm confirming [child]'s free trial on [day]. Can I ask a couple of quick questions so the instructor is ready for them?" },
    call24: { tier: "Speed to lead", goal: "Confirmed for tomorrow, and a friend invited.", say: "Hi, it's [your name] from AMA, confirming [child]'s trial tomorrow at [time]. They're welcome to bring a friend, and if both join you each get $50 off sign up." },
    req: { tier: "Protect revenue", goal: "Logged in the hub today, so nothing is missed.", say: "Read the request, then log it with the hold or cancellation form, or mark it agreed by email if that is already sorted." },
    absreply: { tier: "Quick win", goal: "Read their reply and pick an outcome.", say: "Most need no call. Open the card, read what they said, and choose the outcome." },
    close: { tier: "Money on the table", goal: "Payment set up today.", say: "Hi [parent], it's [your name] from AMA [school]. I'm following up on [child]'s membership recommendation. I can set it up with you now over the phone so they can start this week." },
    follow: { tier: "Money on the table", goal: "Enrolled, or another trial booked.", say: "Hi [parent], it's [your name] from AMA. How did [child] enjoy their trial? The instructor has recommended a programme for them, and I can get them started this week." },
    hold: { tier: "Protect revenue", goal: "Hold put on, restarted or chased in EFC.", say: "Open the card, check the dates and finish it in EFC." },
    cx: { tier: "Admin", goal: "Cancellation finished in EFC.", say: "Open the card and complete it in EFC." },
    newmem: { tier: "Protect revenue", goal: "Family settled in, next class booked.", say: "Hi [parent], it's [your name] from AMA [school]. I'm checking in on how [child] is settling in. How are they finding their classes?" },
    absent: { tier: "Protect revenue", goal: "A booked return class. No answer? Send a text and the card comes back in 2 days.", say: "Hi [parent], it's [your name] from AMA [school]. We've missed [child] in class. I have a spot on [day]. Can I book them in?" },
    gradeurg: { tier: "Urgent: grading soon", goal: "Grading booked and paid today.", say: "Hi, it's [your name] from AMA. [Student] is invited to grade on [day], which is only a few days away. Can we lock their spot in today? The booking link is in our text and takes a minute." },
    grade: { tier: "Grading revenue", goal: "Grading booked and paid.", say: "Hi, it's [your name] from AMA. [Student] has been invited to grade on [day]. Have you had a chance to book? The link is in our text, and I can help if anything is unclear." },
    ref: { tier: "Thank you", goal: "Thanked, and reward booked.", say: "Hi, it's [your name] from AMA. Thank you so much for referring [new student]. We'd love to give you a thank-you gift." }
};

const group = (k: string, title: string, href: string, why: string, cards: Row[], n: number) => n ? [{ k, title, href, n, why, cards: cards.slice(0, 80).filter((c) => c.n), names: cards.slice(0, 8).map((c) => s(c.f)).filter(Boolean) }] : [];

/** Trials today that ended (45 minutes after the start) with no recommendation or absence recorded (hub mydayRecNow_). */
export function recNow(trials: Row[], now: number): Row[] {
  const day = ymd(new Date(now));
  return trials.filter((x) => { const t = Number(x.t); if (!x.id || x.walkin || !t || t + 45 * 60000 > now || t < now - DAY || ymd(new Date(t)) !== day) return false;
    return !/cancel|no.?show|invalid|^program /i.test(s(x.status)) && !["Enrolled", "Rec sent", "Absent"].includes(s(x.status)); })
    .map((x) => ({ n: s(x.who), s: s(x.loc), p: e164(x.mob), d: "Trial today " + s(x.time) + " \u00b7 " + s(x.cls) + " \u00b7 no recommendation recorded yet", f: s(x.who) }));
}
/** Coloured belt grading calls for the office (hub mydayGradeRows_): soonest grading first; for_admin ones are Mark's. */
export function gradeCards(rows: Row[], today: string): { until: number; card: Row }[] {
  const at = (d: string) => new Date(d + "T12:00:00Z").getTime();
  return rows.filter((r) => !r.for_admin && !(r.callback_on && s(r.callback_on).slice(0, 10) > today)).map((r) => {
    const gd = s(r.grading_date).slice(0, 10), until = gd ? Math.max(0, Math.round((at(gd) - at(today)) / DAY)) : 99, tries = Number(r.tries) || 0, note = s(r.note);
    return { until, tries, card: { n: s(r.student), par: s(r.parent), s: s(r.school), p: s(r.mobile).replace(/[^\d+]/g, ""), d: s(r.belt_from) + " to " + s(r.belt_to) + " \u00b7 grading " + (gd ? nice(gd) : "date not set") + (tries ? " \u00b7 called " + tries + "x" : "") + (note ? " \u00b7 " + note.slice(0, 80) : ""),
      f: s(r.student), a: until, v: 70, e: s(r.entry_id), cur: note } };
  }).sort((a, b) => (a.until - b.until) || (a.tries - b.tries));
}
/** Today's activity by staff name, as [action, family] (hub actRowsByName_). */
export async function actsToday(now = new Date()): Promise<Record<string, string[][]>> {
  const day = ymd(now), from = new Date(now.getTime() - 26 * 36e5).toISOString(), out: Record<string, string[][]> = {}; // only the last day's rows are read, not all 4000
  const rows = (await sql`select data from ama_os.mirror where source = 'Activity log' and data->>'When' >= ${from} order by coalesce(nullif(regexp_replace(key, '\\D', '', 'g'), ''), '0')::bigint`).map((r) => r.data as Row);
  const pend = (await sql`select fields from ama_os.hub_outbox where tab = 'Activity log' and op = 'add' and done_at is null order by id`).map((r) => r.fields as Row);
  for (const r of [...rows, ...pend]) {
    const w = s((r["When"] as Row | null)?.$date ?? r["When"]), d = new Date(w), who = s(r["Staff"]);
    if (!who || isNaN(d.getTime()) || ymd(d) !== day || s(r["Action"]) === "Signed in") continue;
    (out[who] ??= []).push([s(r["Action"]), s(r["Family / ref"])]);
  }
  return out;
}
/** The working-hours roster as the hub sends it: a heading row, then each name with Monday to Sunday. */
export async function roster(): Promise<string[][]> {
  const D = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], rows = await tab("Enquiry alerts", "Name");
  if (!rows.length) throw new Error("no working-hours roster");
  return [["Name", ...D], ...rows.map((r) => [s(r["Name"]), ...D.map((d) => s(r[d]))])];
}
export async function spamKeys(): Promise<string[]> { return (await sql`select key from ama_os.md_spam order by at, key`).map((r) => s(r.key)); }

export async function partsNative(now = new Date()): Promise<Row> {
  const today = ymd(now), tl = (await sql`select data, at from ama_os.cache where key = 'trials_live'`)[0];
  if (!tl || now.getTime() - new Date(tl.at as string).getTime() > 20 * 60000) throw new Error("the trials list is out of date");
  const fu = (await sql`select data, at from ama_os.cache where key = 'myday_follow'`)[0]; // the after-trial list My day already keeps fresh
  if (!fu) throw new Error("no after-trial list yet");
  const [wb, gr, hl, rv, desk, ros, acts, spam] = await Promise.all([winback({ name: "My day" }, {}, tab), sql`select * from ama_os.tk_grade_calls()`, holdList(), tab("Grading review", "Key"), promoDesk(), roster(), actsToday(now), spamKeys()]);
  const rec = recNow(((tl.data as Row).trials as Row[]) ?? [], now.getTime());
  const due = ((wb.items ?? []) as Row[]).filter((x) => x.due).map((x) => ({ n: s(x.family), s: s(x.school), p: s(x.mobile).replace(/[^\d+]/g, ""), d: "Said they would come back by " + s(x.by) + (s(x.students) ? " \u00b7 " + s(x.students) : "") + (s(x.note) ? " \u00b7 " + s(x.note) : ""), f: s(x.family) }));
  const G = gradeCards(gr.map((r) => ({ ...r, grading_date: r.grading_date instanceof Date ? r.grading_date.toISOString().slice(0, 10) : r.grading_date, callback_on: r.callback_on instanceof Date ? r.callback_on.toISOString().slice(0, 10) : r.callback_on })), today), urg = G.filter((x) => x.until <= 7).map((x) => x.card), later = G.filter((x) => x.until > 7).map((x) => x.card);
  const near = (v: unknown) => v !== null && v !== undefined && v !== "" && Number(v) >= 0 && Number(v) <= 7;
  const groups = [
    ...group("recnow", "Trials just finished: was the recommendation sent?", "#followup", "Check with the instructor straight away. If no recommendation went out, send it now and call the family to get them started while they are keen.", rec, rec.length),
    ...group("winback", "Cancelled families due back: call to bring them back", "#cxlist", "They told us they would come back about now. Call them, mention the come-back offer, and book them into a class. Record the outcome under Coming back later on the Cancellations page.", due, due.length),
    ...group("gradeurg", "Grading in 7 days or less, not booked", "#myday", "Grading is days away. Goal: booked and paid today.", urg, urg.length),
    ...group("grade", "Grading invites not booked yet", "#myday", "Each booking is a $70 grading fee. Goal: booked and paid.", later, later.length),
    { k: "__desk", n: 0, desk: { reports: (((fu.data as Row).missing ?? []) as Row[]).map((m) => ({ loc: m.loc, date: m.date, day: m.dayText })), efcFix: rv.filter((r) => s(r["EFC fix"]) && !s(r["EFC fixed at"])).length,
      holdsWeek: ((hl.items ?? []) as Row[]).filter((x) => near(x.startsIn) || near(x.endsIn)).length } },
  ];
  return { ok: true, native: true, info: INFO, groups, roster: ros, acts, spam, gradeCan: false, ...desk, builtAt: now.getTime() };
}

/** What differs between AMA OS's parts and the hub's (names only where they differ; both are the staff's own list). */
export function partsDiff(a: Row, h: Row): Row {
  const g = (x: Row, k: string) => ((x.groups ?? []) as Row[]).find((y) => y.k === k), cards = (x: Row, k: string) => (((g(x, k) ?? {}) as Row).cards ?? []) as Row[], out: Row = {};
  for (const k of ["recnow", "winback", "gradeurg", "grade"]) { const A = cards(a, k), H = cards(h, k), id = (c: Row) => s(c.n) + "|" + s(c.d);
    const oa = A.filter((c) => !H.some((d) => id(d) === id(c))), oh = H.filter((c) => !A.some((d) => id(d) === id(c))); if (oa.length || oh.length) out[k] = { ama: oa.map(id).slice(0, 5), hub: oh.map(id).slice(0, 5) }; }
  const D = (x: Row) => ((g(x, "__desk") ?? {}) as Row).desk as Row ?? {}; for (const k of ["reports", "efcFix", "holdsWeek"]) if (JSON.stringify(D(a)[k]) !== JSON.stringify(D(h)[k])) out["desk." + k] = { ama: D(a)[k], hub: D(h)[k] };
  const names = (x: Row) => ((x.roster ?? []) as string[][]).slice(1).filter((r) => r.slice(1).some(Boolean)).map((r) => r.join("|")).sort().join("\n"); if (names(a) !== names(h)) out.roster = { ama: names(a), hub: names(h) };
  const n = (x: Row) => Object.fromEntries(Object.entries((x.acts ?? {}) as Record<string, unknown[]>).map(([k, v]) => [k, v.length]).sort()); if (JSON.stringify(n(a)) !== JSON.stringify(n(h))) out.acts = { ama: n(a), hub: n(h) };
  for (const k of ["promo", "promobook"]) if (s((a[k] as Row)?.d) !== s((h[k] as Row)?.d)) out[k] = { ama: a[k] ?? null, hub: h[k] ?? null };
  const sp = ((h.spam ?? []) as string[]).filter((x) => !((a.spam ?? []) as string[]).includes(x)); if (sp.length) out.spam = { missing: sp };
  if (JSON.stringify(a.info) !== JSON.stringify(h.info)) { const I = (h.info ?? {}) as Row; out.info = Object.keys({ ...INFO, ...I }).filter((k) => JSON.stringify(INFO[k]) !== JSON.stringify(I[k])); }
  return out;
}
export async function partsOn() { return !!((await sql`select data from ama_os.cache where key = 'mydayparts_native'`)[0]?.data as { on?: boolean } | undefined)?.on; }
const keep = (key: string, data: Row) => sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
/** The shared parts for everyone. On: AMA OS's own, the hub only if ours can't be read. Off: the hub's, with ours compared beside it. */
export async function partsShared(hub: () => Promise<Row | null>): Promise<Row | null> {
  const on = await partsOn(); let own: Row | null = null, err = "";
  try { own = await partsNative(); } catch (e) { err = s((e as Error).message ?? e).slice(0, 200); }
  if (on && own) return own;
  const h = await hub();
  if (!on) await keep("mydayparts_check", own && h?.ok ? { ok: true, diff: partsDiff(own, h) } : { ok: false, why: err || "the hub didn't answer" });
  else console.log("mydayparts: AMA OS's own failed (" + err + "), hub's used");
  return h;
}

/** "Not a customer" on a My day card (hub mdSpam_). Kept here whoever owns the list, so nothing is lost at the switch. */
export async function spamMark(me: { name: string }, b: Row, tag: (cid: string) => Promise<boolean>): Promise<Row> {
  const key = s(b.key).slice(0, 200); if (!key) return { ok: false, error: "Nothing to mark." };
  await sql`insert into ama_os.md_spam (key, by) values (${key}, ${me.name}) on conflict (key) do nothing`;
  if (!(await partsOn())) return { ok: true, kept: true }; // the hub still does the rest
  const cid = s(b.cid), tagged = /^[A-Za-z0-9]{10,40}$/.test(cid) ? await tag(cid).catch(() => false) : false;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Activity log', ${me.name}, 'Staff', 'add', ${sql.json({ When: { $date: new Date().toISOString() }, Area: "My day", Action: "Marked as spam", "Family / ref": s(b.name).slice(0, 80), Detail: tagged ? "Tagged spam in GHL" : "Hidden in AMA OS" } as never)}, ${me.name})`;
  await sql`update ama_os.cache set data = jsonb_set(data, '{spam}', coalesce(data->'spam', '[]'::jsonb) || to_jsonb(${key}::text)) where key = 'mydayparts:all'`;
  return { ok: true, native: true };
}
