// 12 Dec 2026 (Mark): the referral thank-you, run by AMA OS.
//  1. A new referral on the Referral history tab: AMA OS finds the member who referred in EFC (by name, then by mobile) and their mobile.
//  2. They're texted a link to a page (site/thanks/) offering the $50 VISA gift card and their next usual classes (from their EFC bookings
//     over the last 8 weeks, and any classes already booked ahead). Marrickville keeps the cards, so other schools are offered classes at
//     least 2 days away (time to get a card there). One reminder at 3 days; no pick 2 days after that: a call task.
//  3. Once a class is chosen: a confirmation text, the presentation on Home with the trials, push alerts to the school's head instructor and
//     the owner (Tate), and a "get the card ready" task in their My work. On the day: a morning alert; if they check in at EFC first, the
//     desk is told. Presented is tapped after the class; if not by the next day, it goes on the owner's list.
// Texts go through send.ts deliver() under the 'referral_texts' automation, so nothing is sent until Mark switches it to AMA OS.
import { canSend, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { efcGet, efcLoc } from "./efc.ts";
import { dayAt, members } from "./checkday.ts";
import { contactByPhone, deliver, e164, sendSms } from "./send.ts";
import { notify } from "./push.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", STOCK_SCHOOL = "Marrickville", SITE = "https://ama-os.train-ama.com";
const ymdOf = (d: Date | number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));
const addDays = (ymd: string, n: number) => ymdOf(new Date(ymd + "T12:00:00+11:00").getTime() + n * 864e5);
const nk = (v: unknown) => s(v).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const hm12 = (t: string) => { const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + ":" + String(m || 0).padStart(2, "0") + (h < 12 ? "AM" : "PM"); };
const dayLabel = (ymd: string) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00+11:00")).replace(/,/g, "");
const wd = (ymd: string) => new Date(ymd + "T12:00:00+11:00").getUTCDay();
export const owned = () => canSend("referral_texts");

export const MSG = {
  first: "Hi {first}, thank you so much for referring {students} to Australian Martial Arts! As a thank-you we have a $50 VISA gift card for you. Choose the class where you'd like to receive it here: {link}",
  firstSuggest: "Hi {first}, thank you so much for referring {students} to Australian Martial Arts! As a thank-you we have a $50 VISA gift card for you, and we'd love to present it at {class} on {when} at {school}. Tap here to confirm, or to choose another class: {link}",
  remind: "Hi {first}, your $50 VISA gift card from Australian Martial Arts is waiting for you. Pick the class where you'd like to receive it here: {link}",
  confirm: "Hi {first}, you're all set! We'll present your $50 VISA gift card at {class} on {when} at {school}. See you on the mat!",
};
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

// deno-lint-ignore no-explicit-any
async function heads(): Promise<Record<string, any>> {
  const r = await sql`select value from ama_os.settings where key = 'ref_heads'`; try { return JSON.parse(s(r[0]?.value) || "{}"); } catch (_) { return {}; }
}
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** The school's head instructor(s) for this referral (Mark, 12 Dec): by the day of the class when there is one, else everyone at that school. */
// deno-lint-ignore no-explicit-any
function headsAt(h: Record<string, any>, school: string, ymd?: string): string[] {
  const v = h[school]; if (!v) return []; if (typeof v === "string") return [v];
  const list = (x: unknown) => (Array.isArray(x) ? x : x ? [x] : []).map((y) => s(y));
  if (v.all) return list(v.all);
  if (ymd) { const d = list(v[DOW[wd(ymd)]]); if (d.length) return d; }
  return [...new Set(Object.values(v).flatMap((x) => list(x)))];
}
/** Mark (12 Dec): the head instructors follow the live roster (Matside, or Deputy), so a swap moves the task to whoever is now on.
 *  Of the people rostered at that school then, the school's head instructors (Mark's list) come first; if none of them is on, whoever is
 *  rostered gets it; with no roster (or no date), Mark's day list. Tate is always included. */
/** 12 Dec 2026: a school's head instructors (Mark's list): that day's, and everyone listed for the school on any day. */
export async function headsFor(school: string, ymd: string) { const h = await heads(); return { day: headsAt(h, school, ymd).map((x) => x.split(" ")[0]), any: headsAt(h, school).map((x) => x.split(" ")[0]) }; }
async function whoFor(school: string, ymd?: string, hm?: string) {
  const h = await heads(), heads0 = headsAt(h, school).map((x) => x.split(" ")[0].toLowerCase());
  let pick: string[] = [];
  if (ymd) {
    const { rosteredAt } = await import("./clockin.ts");
    const on = await rosteredAt(school, ymd, hm, "matside").catch(() => rosteredAt(school, ymd, hm).catch(() => [] as string[])); // Mark (12 Dec): Matside, Tate's roster
    const headsOn = on.filter((x) => heads0.includes(x.toLowerCase()));
    pick = headsOn.length ? headsOn : on.length && hm ? on : [];
  }
  if (!pick.length) pick = headsAt(h, school, ymd);
  return [...new Set([s(h.owner) || "Tate", ...pick].filter(Boolean).map((x) => x.split(" ")[0]))];
}

// ---- 1. Find new referrals and the member who referred ----
export async function findNew(since: string) {
  const rows = await tab("Referral history", "_row"), have = new Set((await sql`select id from ama_os.ref_rewards`).map((r) => s(r.id)));
  const efc = await members(), out: string[] = [];
  for (const v of rows) {
    const id = s(v["Contact ID"]) || "row" + v._row, d = s(v["Enrolled date"]).slice(0, 10);
    if (have.has(id) || !d || d < since) continue;
    if (s(v["Action"]) || s(v["Reward chosen"]) || s(v["Presented at"]) || /closed|thanked|presented/i.test(s(v["Status"]))) continue; // the hub's people already handled it
    const by = s(v["Member who referred"]), school = s(v["Location"]), mob = e164(v["Referrer mobile"]);
    let fam = efc.filter((m) => nk(m["Student"]) === nk(by));
    if (fam.length > 1) fam = fam.filter((m) => m.school === school).length ? fam.filter((m) => m.school === school) : fam;
    if (!fam.length && mob) fam = efc.filter((m) => e164(m["Mobile"]) === mob);
    if (!fam.length && by.split(" ").length >= 2) { const [f, ...l] = nk(by).split(" "); fam = efc.filter((m) => nk(m["Student"]).startsWith(f + " ") && nk(m["Student"]).endsWith(" " + l[l.length - 1])); }
    const mobile = mob || e164(fam[0]?.["Mobile"]);
    const mem = fam.slice(0, 4).map((m) => ({ id: s(m["Member ID"]), name: s(m["Student"]), school: s(m.school) }));
    await sql`insert into ama_os.ref_rewards (id, ref_row, token, referrer, mobile, members, students, school, status)
      values (${id}, ${v._row}, ${crypto.randomUUID().replace(/-/g, "")}, ${by}, ${mobile}, ${sql.json(mem as never)}, ${s(v["Student who joined"])}, ${school}, ${mem.length && mobile ? "new" : "check"})
      on conflict (id) do nothing`;
    out.push(id);
  }
  return out;
}

// ---- 2. The classes to offer: their usual classes (EFC bookings, last 8 weeks) and any booked ahead ----
type Opt = { id: string; member: string; memberName: string; school: string; date: string; start: string; end: string; name: string; label: string; suggested?: boolean };
export async function options(mem: { id: string; name: string; school: string }[]): Promise<Opt[]> {
  const today = ymdOf(Date.now()), nowHm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const out: Opt[] = [];
  for (const m of mem.slice(0, 3)) {
    if (!m.school || !/^[0-9a-f-]{36}$/i.test(m.id)) continue;
    const L = "/version/1/locations/" + await efcLoc(m.school), from = addDays(today, -56), to = addDays(today, 14);
    const earliest = m.school === STOCK_SCHOOL ? today : addDays(today, 2);
    const [bk, ses] = await Promise.all([efcGet(m.school, L + "/members/" + encodeURIComponent(m.id) + "/bookings?startDate=" + from + "&endDate=" + to),
      efcGet(m.school, L + "/calendar/sessions?dateFrom=" + earliest + "&dateTo=" + to)]);
    const books = (Array.isArray(bk.body) ? bk.body as Row[] : []).filter((x) => x.status !== "cancelled");
    const slot: Record<string, number> = {}, ahead: Opt[] = [];
    for (const x of books) {
      const b = (x.bookable ?? {}) as Row, d = s(x.date).slice(0, 10), st = s(x.startTime || b.startTime).slice(0, 5), nm = s(b.name); if (!d || !st) continue;
      if (d < today) { if (x.attended || (x.checkIn as Row)?.status === "present") slot[wd(d) + "|" + st + "|" + nk(nm)] = (slot[wd(d) + "|" + st + "|" + nk(nm)] || 0) + 1; }
      else if (d >= earliest && !(d === today && st <= addMinHm(nowHm, 120))) ahead.push({ id: s(b.id) + "|" + d, member: m.id, memberName: m.name, school: m.school, date: d, start: st, end: s(x.endTime || b.endTime).slice(0, 5), name: nm, label: "" });
    }
    const top = Object.entries(slot).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    const loc = await efcLoc(m.school);
    for (const x of (Array.isArray(ses.body) ? ses.body as Row[] : [])) {
      if ((x.location as Row)?.id !== loc) continue;
      const d = s(x.date).slice(0, 10), st = s(x.startTime).slice(0, 5), nm = s(x.name);
      if (!top.includes(wd(d) + "|" + st + "|" + nk(nm)) || (d === today && st <= addMinHm(nowHm, 120))) continue;
      const id = s(x.id) + "|" + d; if (ahead.some((a) => a.id === id)) continue;
      ahead.push({ id, member: m.id, memberName: m.name, school: m.school, date: d, start: st, end: s(x.endTime).slice(0, 5), name: nm, label: "" });
    }
    out.push(...ahead);
  }
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const seen = new Set<string>(), list = out.filter((o) => !seen.has(o.id + o.member) && seen.add(o.id + o.member)).slice(0, 6);
  list.forEach((o, i) => { o.label = dayLabel(o.date) + ", " + hm12(o.start) + " · " + o.name + (mem.length > 1 ? " (" + o.memberName.split(" ")[0] + ")" : "") + " · " + o.school; if (i === 0) o.suggested = true; });
  return list;
}
function addMinHm(hm: string, n: number) { const [h, m] = hm.split(":").map(Number); const t = h * 60 + m + n; return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }

async function firstName(r: Row) {
  if (s(r.first)) return s(r.first);
  let fn = "";
  try { const id = await contactByPhone(r.mobile); if (id) { const k = (await import("./keys.ts")).key; const x = await fetch("https://services.leadconnectorhq.com/contacts/" + id, { headers: { Authorization: "Bearer " + await k("GHL_TOKEN"), Version: "2021-07-28", Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
    fn = s(((await x.json().catch(() => ({}))) as { contact?: { firstName?: string } }).contact?.firstName); } } catch (_) { /* below */ }
  if (!fn) { const w = s(r.referrer).split(/\s+/)[0]; if (w && !/^(brother|sister|sibling|mum|mom|dad|family|friend|cousin|the)$/i.test(w)) fn = w; }
  if (fn) await sql`update ama_os.ref_rewards set first = ${fn} where id = ${s(r.id)}`;
  return fn;
}
const studentsText = (st: string) => { const k = st.split(/\s*(?:,|&| and )\s*/).map((x) => x.trim().split(/\s+/)[0]).filter(Boolean); return k.length > 1 ? k.slice(0, -1).join(", ") + " and " + k[k.length - 1] : (k[0] || "a new family"); };
const link = (t: string) => SITE + "/thanks/#" + t;
const say = async (r: Row, kind: string, body: string) => deliver("rr:" + kind + ":" + s(r.id), { flow: "referrals", record: s(r.id), kind, channel: "sms", to: s(r.mobile), body }, () => sendSms(r.mobile, body));

// ---- The timer (every 5 minutes while AMA OS owns the referral texts) ----
export async function tick() {
  if (!(await owned())) return { off: true };
  const since = s((await sql`select value from ama_os.settings where key = 'ref_rewards_from'`)[0]?.value) || ymdOf(Date.now());
  const found = await findNew(since).catch((e) => { console.log("ref find " + e); return []; });
  const now = Date.now(), hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
  const res: Row = { found: found.length };
  if (hour < 9 || hour >= 19) return res; // texts and alerts only 9am to 7pm
  for (const r of await sql`select * from ama_os.ref_rewards where status in ('new', 'texted', 'reminded')`) {
    const fn = await firstName(r), v = { first: fn, students: studentsText(s(r.students)), link: link(s(r.token)) };
    if (r.status === "new") {
      // their next usual class, named in the text when AMA OS knows it (the page shows the same one first, with their other usual classes)
      const op = await options(r.members as { id: string; name: string; school: string }[]).catch(() => [] as Opt[]), o = op[0];
      await sql`update ama_os.ref_rewards set opts = ${sql.json(op as never)} where id = ${r.id}`;
      const body = o ? fill(MSG.firstSuggest, { ...v, class: (o.memberName.split(" ")[0] ? o.memberName.split(" ")[0] + "'s " : "") + o.name + " class", when: dayLabel(o.date) + ", " + hm12(o.start), school: o.school }) : fill(MSG.first, v);
      const x = await say(r, "first", body); if (/^sent/.test(x)) await sql`update ama_os.ref_rewards set status = 'texted', texted_at = now(), updated_at = now() where id = ${r.id}`; res[s(r.id)] = x; }
    else if (r.status === "texted" && now - new Date(r.texted_at as string).getTime() > 3 * 864e5) { const x = await say(r, "remind", fill(MSG.remind, v)); if (/^sent/.test(x)) await sql`update ama_os.ref_rewards set status = 'reminded', reminded_at = now(), updated_at = now() where id = ${r.id}`; }
    else if (r.status === "reminded" && now - new Date(r.reminded_at as string).getTime() > 2 * 864e5) {
      await sql`update ama_os.ref_rewards set status = 'call', call_at = now(), updated_at = now() where id = ${r.id}`;
      await notify(await whoFor(s(r.school), ymdOf(Date.now())), { title: "Referral thank-you: please call", body: s(r.referrer) + " hasn't picked a class for their $50 gift card. Call them to book it (" + s(r.mobile).replace("+61", "0") + ").", url: "/#/referrals", tag: "rrcall" }).catch(() => null);
    }
  }
  // On the day: a morning alert to the school's head and the owner; if they check in first, the desk is told
  const today = ymdOf(now);
  for (const r of await sql`select * from ama_os.ref_rewards where status = 'booked' and booked->>'date' = ${today}`) {
    const b = r.booked as Row, key = "rrday_" + s(r.id);
    if (!(await sql`select 1 from ama_os.cache where key = ${key}`).length) {
      await notify(await whoFor(s(b.school), today, s(b.start)), { title: "Gift card to present today", body: s(r.referrer) + "'s $50 VISA gift card at " + s(b.name) + ", " + hm12(s(b.start)) + " (" + s(b.school) + ")." + (r.ready_at ? " The card is ready." : " The card isn't marked ready yet."), url: "/#/referrals", tag: "rrday" }).catch(() => null);
      await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json({ at: now } as never)}, now()) on conflict (key) do nothing`;
    }
  }
  // Checked in at EFC today with a reward not presented: tell the desk (owner + head) once
  for (const r of await sql`select * from ama_os.ref_rewards where status in ('texted', 'reminded', 'call', 'booked')`) {
    const mem = (r.members ?? []) as { id: string; school: string; name: string }[], key = "rrin_" + s(r.id) + "_" + today;
    if (!mem.length || (await sql`select 1 from ama_os.cache where key = ${key}`).length) continue;
    for (const m of mem) {
      const day = await dayAt(m.school).catch(() => null); if (!day) continue;
      const here = Object.values(day.booked).some((x) => x[m.id] === true); if (!here) continue;
      const atStock = m.school === STOCK_SCHOOL;
      await notify(await whoFor(m.school, today, new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date())), { title: m.name.split(" ")[0] + " is in today: referral gift card", body: m.name + " checked in at " + m.school + ". Their $50 VISA gift card hasn't been presented. " + (atStock ? "Tap Present now on Referrals to hand one over today." : "Tap Book for next class on Referrals if there's no card at " + m.school + " today."), url: "/#/referrals", tag: "rrin" }).catch(() => null);
      await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json({ at: now } as never)}, now()) on conflict (key) do nothing`; break;
    }
  }
  return res;
}

// ---- The family's page (no sign-in; the link carries a random token) ----
export async function pageGet(token: string) {
  const r = (await sql`select * from ama_os.ref_rewards where token = ${token}`)[0]; if (!r) return { ok: false, error: "This link isn't right. Please call us on 02 9569 1943." };
  if (r.status === "presented" || r.status === "closed") return { ok: true, done: true, first: s(r.first) };
  if (r.booked) { const b = r.booked as Row; return { ok: true, booked: { label: dayLabel(s(b.date)) + ", " + hm12(s(b.start)) + " · " + s(b.name) + " · " + s(b.school) }, first: s(r.first) }; }
  const opts = await options(r.members as { id: string; name: string; school: string }[]).catch(() => [] as Opt[]);
  const was = ((r.opts ?? []) as Opt[]).find((x) => x.suggested); // the class named in their text stays first while it's still ahead
  if (was) { const i = opts.findIndex((x) => x.id === was.id && x.member === was.member); if (i > 0) { const [o] = opts.splice(i, 1); opts.unshift(o); } opts.forEach((o, k) => { o.suggested = k === 0; }); }
  await sql`update ama_os.ref_rewards set opts = ${sql.json(opts as never)}, updated_at = now() where id = ${r.id}`;
  return { ok: true, first: s(r.first), students: studentsText(s(r.students)), options: opts.map((o) => ({ id: o.id + "~" + o.member, label: o.label, suggested: !!o.suggested })) };
}
export async function pageBook(token: string, pick: string, by = "family") {
  const r = (await sql`select * from ama_os.ref_rewards where token = ${token}`)[0]; if (!r) return { ok: false, error: "This link isn't right. Please call us on 02 9569 1943." };
  if (r.booked && by === "family") return { ok: false, error: "This is already booked. To change it, reply to our text or call us on 02 9569 1943." };
  const o = ((r.opts ?? []) as Opt[]).find((x) => x.id + "~" + x.member === pick); if (!o) return { ok: false, error: "That class isn't available any more. Please choose another." };
  const booked = { session: o.id.split("|")[0], name: o.name, member: o.member, memberName: o.memberName, date: o.date, start: o.start, end: o.end, school: o.school, at: new Date().toISOString(), by };
  await sql`update ama_os.ref_rewards set booked = ${sql.json(booked as never)}, status = 'booked', updated_at = now() where id = ${r.id}`;
  const cls = (o.memberName.split(" ")[0] ? o.memberName.split(" ")[0] + "'s " : "") + o.name + " class";
  await say({ ...r, mobile: r.mobile }, "confirm", fill(MSG.confirm, { first: s(r.first), class: cls, when: dayLabel(o.date) + ", " + hm12(o.start), school: o.school }));
  await notify(await whoFor(o.school, o.date, o.start), { title: "Gift card to present", body: s(r.referrer) + " will get their $50 VISA gift card at " + o.name + ", " + dayLabel(o.date) + " " + hm12(o.start) + " (" + o.school + "). Get the card ready" + (o.school !== STOCK_SCHOOL ? " and to " + o.school : "") + ".", url: "/#/referrals", tag: "rrbook" }).catch(() => null);
  await refHub(r, { "Reward chosen": "$50 VISA gift card", "Present on": { $date: new Date(o.date + "T" + o.start + ":00+11:00").toISOString() }, "Action": "Booked by " + (by === "family" ? "the member (AMA OS link)" : by), "Action date": { $date: new Date().toISOString() } }, by);
  return { ok: true, label: dayLabel(o.date) + ", " + hm12(o.start) + " · " + o.name + " · " + o.school };
}
/** "None of these work": what suits them goes to the owner and the school's head instructor as a call task. */
export async function pageOther(token: string, note: string) {
  const r = (await sql`select * from ama_os.ref_rewards where token = ${token}`)[0]; if (!r) return { ok: false, error: "This link isn't right. Please call us on 02 9569 1943." };
  const n = s(note).slice(0, 300);
  await sql`update ama_os.ref_rewards set status = 'call', call_at = now(), notes = ${"They said: " + (n || "none of the classes suit")}, updated_at = now() where id = ${r.id}`;
  await notify(await whoFor(s(r.school), ymdOf(Date.now())), { title: "Referral thank-you: please call", body: s(r.referrer) + " needs another time for their $50 gift card" + (n ? ": \"" + n + "\"" : ".") + " Call " + s(r.mobile).replace("+61", "0") + ".", url: "/#/referrals", tag: "rrcall" }).catch(() => null);
  return { ok: true };
}
/** Keep the hub's Referral history row in step (through the outbox). */
async function refHub(r: Row, f: Row, actor: string) {
  if (!r.ref_row) return; await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Referral history', ${String(r.ref_row)}, '_row', 'set', ${sql.json(f as never)}, ${actor})`;
}

// ---- Staff: the Referrals screen list and its buttons ----
export async function staffList() {
  const rows = await sql`select * from ama_os.ref_rewards where status <> 'closed' and (presented_at is null or presented_at > now() - interval '14 days') order by created_at desc limit 200`;
  const stock = await sql`select school, cards, low_at from ama_os.reward_stock order by school`;
  return { ok: true, items: rows.map((r) => { const b = r.booked as Row | null; return { id: r.id, status: r.status, referrer: r.referrer, first: r.first, mobile: s(r.mobile).replace("+61", "0"), students: r.students, school: r.school,
    members: r.members, booked: b ? { ...b, label: dayLabel(s(b.date)) + ", " + hm12(s(b.start)) + " · " + s(b.name) + " · " + s(b.school) } : null, ready: !!r.ready_at, readyBy: r.ready_by, presentedAt: r.presented_at, presentedBy: r.presented_by,
    texted: r.texted_at, reminded: r.reminded_at, link: link(s(r.token)) }; }), stock, owned: await owned(), stockSchool: STOCK_SCHOOL };
}
export async function staffAct(me: { name: string }, b: Row) {
  const id = s(b.id), act = s(b.act);
  if (act === "stock") { const n = Math.max(0, Math.min(200, Number(b.cards) || 0)); await sql`insert into ama_os.reward_stock (school, cards, updated_by, updated_at) values (${s(b.school) || STOCK_SCHOOL}, ${n}, ${me.name}, now()) on conflict (school) do update set cards = excluded.cards, updated_by = excluded.updated_by, updated_at = now()`; return { ok: true }; }
  if (act === "heads") { if (!/^(mark|tate)$/i.test(me.name.split(" ")[0])) return { ok: false, error: "Only Mark or Tate can change this." }; await sql`update ama_os.settings set value = ${JSON.stringify(b.heads ?? {})}, set_by = ${me.name}, set_at = now() where key = 'ref_heads'`; return { ok: true }; }
  const r = (await sql`select * from ama_os.ref_rewards where id = ${id}`)[0]; if (!r) return { ok: false, error: "Not found. Refresh and try again." };
  if (act === "options") return { ok: true, options: (await options(r.members as { id: string; name: string; school: string }[])).map((o) => ({ id: o.id + "~" + o.member, label: o.label, suggested: !!o.suggested })) };
  if (act === "book") { await sql`update ama_os.ref_rewards set opts = ${sql.json(await options(r.members as { id: string; name: string; school: string }[]) as never)} where id = ${id}`; return await pageBook(s(r.token), s(b.pick), me.name); }
  if (act === "ready") { await sql`update ama_os.ref_rewards set ready_at = now(), ready_by = ${me.name}, updated_at = now() where id = ${id}`; return { ok: true }; }
  if (act === "presented" || act === "presentnow") {
    await sql`update ama_os.ref_rewards set status = 'presented', presented_at = now(), presented_by = ${me.name}, updated_at = now() where id = ${id}`;
    const sc = s((r.booked as Row | null)?.school) || s(r.school);
    if (act === "presentnow" || sc === STOCK_SCHOOL) {
      const st = (await sql`update ama_os.reward_stock set cards = greatest(cards - 1, 0), updated_by = ${me.name}, updated_at = now() where school = ${STOCK_SCHOOL} returning cards, low_at`)[0];
      if (st && Number(st.cards) <= Number(st.low_at)) await notify([s((await heads()).owner) || "Tate"], { title: "Gift cards running low", body: "Marrickville has " + st.cards + " $50 VISA gift card" + (Number(st.cards) === 1 ? "" : "s") + " left. Please restock and update the count on Referrals.", url: "/#/referrals", tag: "rrstock" }).catch(() => null);
    }
    await refHub(r, { "Presented at": { $date: new Date().toISOString() }, Status: "Reward presented", "Presenting instructor": me.name }, me.name);
    return { ok: true };
  }
  if (act === "nextclass") { const o = (await options(r.members as { id: string; name: string; school: string }[]))[0]; if (!o) return { ok: false, error: "No usual class found in EFC. Book it by hand." };
    await sql`update ama_os.ref_rewards set opts = ${sql.json([o] as never)} where id = ${id}`; return await pageBook(s(r.token), o.id + "~" + o.member, me.name); }
  if (act === "close") { await sql`update ama_os.ref_rewards set status = 'closed', notes = ${s(b.note)}, updated_at = now() where id = ${id}`; return { ok: true }; }
  if (act === "fix") { // staff found the member who referred (status 'check')
    const mob = e164(b.mobile); if (!mob) return { ok: false, error: "Add their mobile." };
    const fam = (await members()).filter((m) => e164(m["Mobile"]) === mob).slice(0, 4).map((m) => ({ id: s(m["Member ID"]), name: s(m["Student"]), school: s(m.school) }));
    await sql`update ama_os.ref_rewards set mobile = ${mob}, members = ${sql.json(fam as never)}, status = 'new', updated_at = now() where id = ${id}`; return { ok: true, members: fam.length };
  }
  return { ok: false, error: "Unknown action" };
}

/** Home's trial list and My work. */
export async function forHome() {
  const rows = await sql`select * from ama_os.ref_rewards where status = 'booked' and (booked->>'date') >= ${addDays(ymdOf(Date.now()), -6)} order by booked->>'date', booked->>'start'`;
  return rows.map((r) => { const b = r.booked as Row; return { id: r.id, t: new Date(s(b.date) + "T" + s(b.start) + ":00+11:00").getTime(), day: dayLabel(s(b.date)), time: hm12(s(b.start)), loc: s(b.school), who: s(b.memberName) || s(r.referrer), cls: s(b.name), ready: !!r.ready_at, reward: "$50 VISA gift card", referrer: s(r.referrer) }; });
}
export async function forMyWork(first: string) {
  const h = await heads(), cacheW: Record<string, string[]> = {};
  const mine = async (sc: string, ymd?: string, hm?: string) => { const k = sc + "|" + (ymd ?? "") + "|" + (hm ?? ""); cacheW[k] ??= await whoFor(sc, ymd, hm); return cacheW[k].map((x) => x.toLowerCase()).includes(first.toLowerCase()); };
  void h;
  const out: Row[] = [];
  for (const r of await sql`select * from ama_os.ref_rewards where status in ('booked', 'call', 'check')`) {
    const b = r.booked as Row | null, sc = s(b?.school) || s(r.school); if (!(await mine(sc, b ? s(b.date) : undefined, b ? s(b.start) : undefined))) continue;
    if (r.status === "booked" && !r.ready_at) out.push({ area: "Members", stage: "Referral gift card: get it ready", who: s(r.referrer), why: "$50 VISA gift card for " + dayLabel(s(b!.date)) + ", " + hm12(s(b!.start)) + " (" + s(b!.name) + ", " + sc + ")." + (sc !== STOCK_SCHOOL ? " Take it from Marrickville to " + sc + "." : ""), days: 0, href: "#/referrals" });
    if (r.status === "booked" && s(b!.date) < ymdOf(Date.now())) out.push({ area: "Members", stage: "Referral gift card: presented?", who: s(r.referrer), why: "It was due " + dayLabel(s(b!.date)) + ". Tap Presented, or book their next class.", days: 1, href: "#/referrals" });
    if (r.status === "call") out.push({ area: "Members", stage: "Referral thank-you: call to book", who: s(r.referrer) + " (" + s(r.mobile).replace("+61", "0") + ")", why: "They haven't picked a class for their $50 gift card after two texts.", days: 2, href: "#/referrals" });
    if (r.status === "check") out.push({ area: "Members", stage: "Referral: who referred?", who: s(r.referrer) || "Not given", why: "AMA OS couldn't find this member in EFC. Add their mobile on Referrals.", days: 1, href: "#/referrals" });
  }
  return out;
}
