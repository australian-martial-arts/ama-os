// 27 Dec 2026 (Tate: "do the 13 hub timers"): the promotion messages to staff (hub promoTick_). 5pm: tomorrow's promotion families to the
// front desk. 7pm: hand-outs not ticked, bookings not ticked in, finished but not joined, paid but not booked, new joins, and Mark after 2
// days. Same people, times and words as the hub. Nothing is sent until the automation promo_staff is AMA OS's.
import { closedMap, depAll, meta } from "./deputy.ts";
import { ghl } from "./ghl.ts";
import { MGR } from "./clock.ts";
import { promoDay, promoNow, PROMOS } from "./promos.ts";
import { owns, staffTell } from "./send.ts";
import { cap, claim, clockOf, dowOf, err, gap, load, now$, queue, type Row, s, save, shift, ymd } from "./tick.ts";
import { day as dayOf, tab } from "./wave1.ts";

const AT = { dayBefore: 17, check: 19 }, WHERE = "Events > Promotions";
type Item = { item: string; due: boolean; given: string };
export type Arr = { school: string; t: number; time: string; who: string; promo: string; prog: string; collect: string; near: boolean; startText: string; here: boolean; items: Item[] };
const owed = (a: Arr) => a.items.filter((i) => !i.given && i.due), more = (n: number) => n > 6 ? " and more" : "";
export const arrLine = (a: Arr) => { const due = owed(a).map((i) => i.item.toLowerCase() + (/report/i.test(i.item) ? " (instructor fills it in before class)" : ""));
  return a.time + " " + a.who + " (" + a.promo + (a.prog ? ", " + a.prog.toLowerCase() : "") + ")" + (due.length ? ": give " + due.join(" + ") : "") + ". " + a.collect + "." + (a.near ? " Talk to them about joining: membership would start " + a.startText + "." : ""); };
/** The hub's words. */
export const TEXT = {
  dayBefore: (school: string, day: string, L: Arr[]) => "Hi [first], tomorrow (" + promoDay(day) + ") at AMA " + school + ", " + L.length + " coming in on a promotion:\n" + L.map(arrLine).join("\n") + "\nPlease have everything ready tonight. Tick each item as given in the hub: " + WHERE + ".",
  notGiven: (school: string, L: Arr[]) => "Hi [first], today at AMA " + school + " these promotion items are not ticked as given: " + L.map((a) => a.who + " (" + owed(a).map((i) => i.item.toLowerCase()).join(" + ") + ")").join("; ") + ". If you gave them, tick them in the hub (" + WHERE + "). If not, please sort it out with the family.",
  notIn: (school: string, L: Arr[]) => "Hi [first], at AMA " + school + " today these promotion bookings are not ticked in: " + L.map((a) => a.time + " " + a.who + " (" + a.promo + ")").join("; ") + ". If they came, tick Here in the hub (" + WHERE + ") so their session counts. If not, please call them to rebook.",
  finished: (L: { name: string; promo: string }[]) => "Hi [first], finished their promotion but not joined yet: " + L.slice(0, 6).map((x) => x.name + " (" + x.promo + ")").join("; ") + more(L.length) + ". Please call them about joining and record the call in " + WHERE + " > Follow-ups.",
  unbooked: (L: { name: string; promo: string; days: number | "" }[]) => "Hi [first], promotion follow-up: " + L.length + " paid but not booked into a class: " + L.slice(0, 6).map((u) => u.name + " (" + u.promo + (u.days !== "" ? ", " + u.days + " days" : "") + ")").join("; ") + more(L.length) + ". Please call them to book and record the call in " + WHERE + " > Follow-ups.",
  joined: (name: string, promo: string, start: string, by: string) => "Hi [first], new member from " + (promo || "a promotion") + ": " + name + ". Membership starts " + (start ? promoDay(start) : "at the end of the offer") + '. Please check the EFC membership has that start date, then tick "EFC start date set" in ' + WHERE + " > People. (Recorded by " + by + ".)",
  escalate: (L: { name: string; why: string }[]) => "Hi [first], promotion follow-ups still not done after 2 days: " + L.slice(0, 6).map((x) => x.name + " (" + x.why + ")").join("; ") + more(L.length) + ". List: " + WHERE + " > Follow-ups.",
};
export const closedCase = (f: Row | undefined) => /not (interested|joining)|wrong number|joined elsewhere/i.test(s(f?.outcome));

type Flag = { d: string; told: number | string };
/** What Mark hears about: flagged 2 days or more with no call recorded since. Changes `fl`. */
export function overdue(L: { cid: string; name: string; why: string }[], fu: Record<string, Row>, fl: Record<string, Flag>, today: string) {
  const out: { name: string; why: string }[] = [];
  for (const x of L) {
    const f = fl[x.cid] ??= { d: today, told: 0 }, call = fu[x.cid]; if (call && s(call.d) >= f.d) continue;
    if (gap(f.d, today) >= 2 && !f.told) { out.push(x); f.told = today; }
  }
  return out;
}

async function roster(day: string) {
  const [m, ro] = await Promise.all([meta(), depAll("Roster", { s1: { field: "Date", type: "ge", data: day }, s2: { field: "Date", type: "le", data: day } })]), U = new Map(m.units.map((u) => [String(u.id), u]));
  return ro.filter((r) => r.Employee && r.Published).map((r) => ({ who: cap(m.names[s(r.Employee)]), school: U.get(s(r.OperationalUnit))?.school ?? "", unit: U.get(s(r.OperationalUnit))?.name ?? "" }));
}
const desk = (ro: Awaited<ReturnType<typeof roster>>, school: string, day: string) => { const L = [...new Set(ro.filter((r) => r.school === school && r.who && /reception|admin|sales|manager/i.test(r.unit) && !/head|senior/i.test(r.unit)).map((r) => r.who))]; return L.length ? L : [cap(MGR[school]?.[dowOf(day)])].filter(Boolean); };
async function unbooked(map: Record<string, string>, names: Record<string, string>) {
  const out: { cid: string; name: string; promo: string; days: number | "" }[] = [], ids = Object.keys(map).slice(0, 80);
  for (let i = 0; i < ids.length; i += 5) await Promise.all(ids.slice(i, i + 5).map(async (cid) => { try {
    if ((((await ghl("/contacts/" + cid + "/appointments")).events ?? []) as Row[]).some((e) => !/cancel|invalid/i.test(s(e.appointmentStatus)))) return;
    const c = ((await ghl("/contacts/" + cid)).contact ?? {}) as Row, added = Date.parse(s(c.dateAdded)) || 0; if (added && Date.now() - added < 864e5) return;
    out.push({ cid, name: (s(c.firstName) + " " + s(c.lastName)).trim() || "Unknown", promo: names[map[cid]] ?? "", days: added ? Math.floor((Date.now() - added) / 864e5) : "" });
  } catch { /* the next evening */ } }));
  return out;
}
type Out = { to: string; what: string; text: string };
const bySchool = (L: Arr[]) => { const o: Record<string, Arr[]> = {}; L.forEach((a) => (o[a.school] ??= []).push(a)); return o; };

/** What would go out for the evening, without sending. `st` keeps who has been mentioned already. */
async function dayBeforeList(today: string): Promise<Out[]> {
  const tmr = shift(today, 1); if ((await closedMap(tab, dayOf))[tmr]) return [];
  const N = await promoNow(), by = bySchool(await N.arrivals(tmr) as unknown as Arr[]); if (!Object.keys(by).length) return [];
  const ro = await roster(tmr); return Object.entries(by).flatMap(([school, L]) => desk(ro, school, tmr).map((to) => ({ to, what: "Day before: " + school, text: TEXT.dayBefore(school, tmr, L) })));
}
type State = { fnj: Record<string, string>; flag: Record<string, Flag> };
async function checkList(today: string, st: State): Promise<{ out: Out[]; joins: { cid: string; to: string }[] }> {
  const N = await promoNow(), now = Date.now(), dow = dowOf(today), arr = await N.arrivals(today) as unknown as Arr[], out: Out[] = [], told: { cid: string; to: string }[] = [], mgr = (sc: string) => cap(MGR[sc]?.[dow] ?? "busra");
  for (const [sc, L] of Object.entries(bySchool(arr.filter((a) => a.t < now && owed(a).length)))) out.push({ to: mgr(sc), what: "Not given: " + sc, text: TEXT.notGiven(sc, L) });
  for (const [sc, L] of Object.entries(bySchool(arr.filter((a) => a.t + 36e5 < now && !a.here)))) out.push({ to: mgr(sc), what: "Not ticked in: " + sc, text: TEXT.notIn(sc, L) });
  const on = new Set((await roster(today)).map((r) => r.who.toLowerCase())), fuWho = PROMOS.fuPeople.find((f) => on.has(f)) ?? "", names = Object.fromEntries(N.L.map((p) => [p.id, p.name]));
  const fu = (what: string, text: string) => out.push(fuWho ? { to: cap(fuWho), what, text } : { to: "", what: what + " (held: Bianca and Mady are not working today)", text });
  // the hub's own log says who it has already mentioned, so nobody is mentioned again after the switch
  const log = (await tab("Promo log", "At")).filter((r) => s(r["Sent"]) === "Sent"), said = (what: string, name: string) => log.some((r) => s(r["What"]) === what && s(r["Text"]).includes(name + " ("));
  const open = ((await N.people()) as unknown as { cid: string; name: string; promo: string; finished: boolean; joined: unknown }[]).filter((x) => x.finished && !x.joined && !closedCase(N.F[x.cid]));
  const fin = open.filter((x) => !st.fnj[x.cid] && !said("Finished, not joined", x.name));
  if (fin.length) { fu("Finished, not joined", TEXT.finished(fin)); if (fuWho) fin.forEach((x) => { st.fnj[x.cid] = today; }); } // held: they go out the next day one of them works
  const ub = (await unbooked(N.map, names)).filter((u) => !closedCase(N.F[u.cid])); if (ub.length) fu("Unbooked", TEXT.unbooked(ub));
  if (fuWho) for (const [cid, j] of Object.entries(N.J)) { if (s(j.told) || s(j.efc) || gap(s(j.d), today) > 14) continue; const r = (await tab("Promo joins", "Contact id")).find((x) => s(x["Contact id"]) === cid);
    out.push({ to: cap(fuWho), what: "Joined", text: TEXT.joined(s(j.name), names[s(r?.["Promotion"])] ?? "", s(j.start), cap(j.by)) }); told.push({ cid, to: cap(fuWho) }); }
  const late = overdue([...open.map((x) => ({ cid: x.cid, name: x.name, why: "finished, not joined" })), ...ub.map((u) => ({ cid: u.cid, name: u.name, why: "paid, not booked" }))], N.F, st.flag, today).filter((x) => !said("Escalation", x.name));
  for (const [cid, j] of Object.entries(N.J)) if (!s(j.efc) && gap(s(j.d), today) >= 2 && !st.flag["efc_" + cid]) { st.flag["efc_" + cid] = { d: today, told: today }; if (!said("Escalation", s(j.name))) late.push({ name: s(j.name), why: "joined " + promoDay(s(j.d)) + ", EFC start date not confirmed" }); }
  if (late.length) out.push({ to: "Mark", what: "Escalation", text: TEXT.escalate(late) });
  return { out, joins: told };
}
async function send(today: string, L: Out[]) {
  for (const o of L) {
    const text = o.text.replace("[first]", o.to), ok = !!o.to && await staffTell("promo:" + today + ":" + o.what + ":" + o.to.toLowerCase(), "promostaff", today, o.what.split(":")[0], o.to, text, "", { title: "Promotions", now: true, url: "/#promos", tag: "staff-promo" });
    await queue("Promo log", "What", o.what, "add", { At: now$(), What: o.what, To: o.to || "-", Text: o.to ? text : o.text, Sent: ok ? "Sent" : "Not sent" });
  }
  return L.map((o) => o.what + (o.to ? " to " + o.to : ""));
}
/** Every 10 minutes. */
export async function promoTick(o: { preview?: boolean } = {}): Promise<Row> {
  const today = ymd(), copy = async () => { const k = await load<State>("promo_state"); return { fnj: { ...(k?.fnj ?? {}) }, flag: structuredClone(k?.flag ?? {}) }; };
  if (o.preview) return { ok: true, dayBefore: await dayBeforeList(today).catch((e) => err(e)), check: (await checkList(today, await copy()).catch((e) => ({ out: err(e) }))).out };
  if (!(await owns("promostaff"))) return { off: true };
  const h = clockOf().h, out: Row = { ok: true }; if (h < AT.dayBefore) return out;
  if ((await closedMap(tab, dayOf))[today]) return { ok: true, closed: true };
  // worked out first, then claimed for the day, so a GHL or Deputy hiccup is tried again in 10 minutes and nothing goes twice
  const did = async (k: string) => !!(await load(k));
  if (!(await did("promo_db:" + today))) try { const L = await dayBeforeList(today); if (await claim("promo_db:" + today, 1e5)) out.dayBefore = await send(today, L); } catch (e) { out.dayBefore = err(e); }
  if (h >= AT.check && !(await did("promo_ck:" + today))) try {
    const st = await copy(), r = await checkList(today, st);
    if (await claim("promo_ck:" + today, 1e5)) { out.check = await send(today, r.out); await save("promo_state", st);
      for (const j of r.joins) await queue("Promo joins", "Contact id", j.cid, "set", { Told: j.to + " " + promoDay(today).replace(/^\w+ /, "") }); }
  } catch (e) { out.check = err(e); }
  return out;
}
