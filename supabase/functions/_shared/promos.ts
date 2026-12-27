// 15 Dec 2026 (Mark: "build all those things natively in the OS"): Promotions (hub promo_) read by AMA OS itself: the list screen
// (promotions, today's and tomorrow's arrivals with hand-outs, sessions and progress, the to-book list), People, wins and the log.
// Same rules and words as the hub (promoList_, promoArrivals_, promoProgress_, promoPeople_, promoPersonInfo_, promoToBook_, promoWins_).
// Reads the hub's promotion tabs (sent every 15 minutes since hub v590) and GHL with AMA OS's own key. Goes live through wave 3:
// only once its answer matches the hub's side by side. Ticking, joining, follow-ups and briefings still go to the hub for now.
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";
import { cached, ghl, sydMidnight, trialEvents, TRIAL_GROUPS } from "./ghl.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney", LOCATION = "mJHWOMMUzCTf7U6UVESA";
const PROMOS = { editors: ["mark", "laurie", "hakan"], heads: ["mark", "sarah", "hakan", "busra", "ridvan"], approver: "mark", send: true, fuPeople: ["bianca", "mady"], trackDays: 60 };
const PROMO_TAGS = ["bf2026-paid", "bf2026-gift", "school-readiness-paid", "xmas2026-paid", "ny2027-paid"]; // hub PROMO.tags
const PROMO_MANUAL: Record<string, string[]> = { "school-readiness-paid": ["M8MbOABjxXbPNRSobl0g"] }; // hub PROMO_MANUAL
const CF = { student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV" };
const SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"]; // hub Object.keys(CONFIG.locations)

const ymdOf = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const today = () => ymdOf(Date.now());
const addDays = (day: string, n: number) => ymdOf(sydMidnight(day) + 12 * 36e5 + n * 864e5);
const fmtDay = (day: string) => { const d = new Date(sydMidnight(day) + 12 * 36e5); const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return g("weekday") + " " + g("day") + " " + g("month"); }; // 'EEE d MMM'
const hmma = (ms: number) => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return (g("hour") + ":" + g("minute") + g("dayPeriod")).toLowerCase().replace(/\s/g, ""); }; // 'h:mma' lower case
/** A hub date cell: ISO date-time (a Date cell) -> its Sydney day; text stays as it is (hub promoD_). */
const dcell = (v: unknown) => { const t = s(v).trim(); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) { const d = new Date(t); return isNaN(d.getTime()) ? t : ymdOf(d.getTime()); } return t; };
const keyOf = (who: { name?: string }) => s(who.name).trim().split(/\s+/)[0].toLowerCase();

type Hand = { item: string; when: string };
type Len = { n: number; unit: "weeks" | "sessions" } | null;
type Promo = { row: number; id: string; name: string; tags: string[]; start: string; end: string; schools: string[]; forWho: string; included: string; hand: Hand[]; collect: string; skip: boolean; status: string; briefing: string; notes: string; by: string; lenText: string; len: Len };
const lenOf = (v: unknown): Len => { const m = s(v).match(/(\d+)\s*(session|class|lesson|week)/i); return m ? { n: +m[1], unit: /week/i.test(m[2]) ? "weeks" : "sessions" } : null; };

/** Rows added through AMA OS that the hub hasn't copied in yet (append-only tabs have no record ids to lay over). */
async function pendingAdds(tabName: string) { return (await sql`select fields from ama_os.hub_outbox where tab = ${tabName} and op = 'add' and done_at is null order by id`).map((r) => r.fields as Row); }

export async function promoList(): Promise<Promo[]> {
  const rows = await tab("Promotions", "Id");
  return rows.filter((r) => s(r["Id"]).trim()).sort((a, b) => a._row - b._row).map((r) => {
    let hand: Hand[] = []; try { hand = (JSON.parse(s(r["Hand-outs"] || "[]")) || []) as Hand[]; } catch { hand = s(r["Hand-outs"]).split(/[,;]/).map((x) => ({ item: x.trim(), when: "first" })).filter((x) => x.item); }
    return { row: r._row, id: s(r["Id"]).trim(), name: s(r["Name"]).trim(), tags: s(r["Tags"]).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean),
      start: dcell(r["Start"]), end: dcell(r["End"]), schools: s(r["Schools"]).split(",").map((x) => x.trim()).filter(Boolean),
      forWho: s(r["Who it is for"]), included: s(r["Included"]), hand, collect: s(r["Collect"]), skip: /^y/i.test(s(r["Skip trial"])), status: s(r["Status"]) || "Draft",
      briefing: s(r["Briefing"]), notes: s(r["Staff notes"]), by: s(r["Created by"]), lenText: s(r["Length"]), len: lenOf(r["Length"]) };
  });
}
function tracked(L: Promo[]) {
  const t = today(), cut = ymdOf(Date.now() - PROMOS.trackDays * 864e5);
  return L.filter((p) => p.status === "Live" || (p.status === "Ended" && (!p.end || p.end >= cut))).filter((p) => !p.start || p.start <= t || p.status === "Live");
}
async function ghlSearch(tag: string, pages: number) {
  const tok = await secretKey("GHL_TOKEN"), out: Row[] = [];
  for (let page = 1; page <= pages; page++) {
    const r = await fetch("https://services.leadconnectorhq.com/contacts/search", { method: "POST", signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + tok, Version: "2021-04-15", Accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ locationId: LOCATION, pageLimit: 100, page, filters: [{ field: "tags", operator: "contains", value: tag }] }) });
    if (!r.ok) throw new Error("GHL search " + r.status);
    const cs = ((await r.json()).contacts ?? []) as Row[]; out.push(...cs); if (cs.length < 100) break;
  }
  return out;
}
/** Contact ids carrying a tag, plus the hub's hand-added marks (hub promoTagCids_), cached 5 minutes. */
async function tagCids(tag: string) {
  const ids = await cached("promo_tag_" + tag, 300, async () => { const o: string[] = []; for (const c of await ghlSearch(tag, 20)) if (!o.includes(s(c.id))) o.push(s(c.id)); return o; });
  return [...ids, ...(PROMO_MANUAL[tag] ?? []).filter((c) => !ids.includes(c))];
}
/** Names for everyone carrying a promotion tag (hub promoTagContacts_), cached 10 minutes. */
async function tagContacts(tag: string) {
  return await cached("promo_tagc_" + tag, 600, async () => { try { return (await ghlSearch(tag, 10)).map((c) => ({ id: s(c.id), name: (s(c.firstName) + " " + s(c.lastName)).trim() || "Unknown", added: s(c.dateAdded).slice(0, 10), phone: s(c.phone) })); } catch { return [] as { id: string; name: string; added: string; phone: string }[]; } });
}
async function cidMap(L: Promo[]) { const map: Record<string, string> = {}; for (const p of tracked(L)) for (const t of p.tags) for (const id of await tagCids(t)) if (!map[id]) map[id] = p.id; return map; }

async function given() { // 'cid|item' -> { d, by }
  const o: Record<string, { d: string; by: string }> = {};
  const rows = (await tab("Promo hand-outs", "Contact id")).sort((a, b) => a._row - b._row) as Row[];
  for (const r of [...rows, ...(await pendingAdds("Promo hand-outs"))]) o[s(r["Contact id"]) + "|" + s(r["Item"]).toLowerCase()] = { d: dcell(r["Date"]), by: s(r["Given by"]) };
  return o;
}
async function att() { // cid -> sorted unique days attended; 'cid|bookingId' -> true
  const o = { d: {} as Record<string, string[]>, ev: {} as Record<string, boolean> };
  const rows = (await tab("Promo attendance", "Contact id")).sort((a, b) => a._row - b._row) as Row[];
  for (const r of [...rows, ...(await pendingAdds("Promo attendance"))]) { const c = s(r["Contact id"]), d = dcell(r["Date"]); const L = o.d[c] = o.d[c] || []; if (!L.includes(d)) L.push(d); if (s(r["Booking id"])) o.ev[c + "|" + s(r["Booking id"])] = true; }
  for (const c of Object.keys(o.d)) o.d[c].sort();
  return o;
}
async function joins() { // cid -> { row, d, start, by, name, told, efc }
  const o: Record<string, Row> = {};
  for (const r of (await tab("Promo joins", "Contact id")).sort((a, b) => a._row - b._row)) o[s(r["Contact id"])] = { row: r._row, d: dcell(r["Date"]), start: dcell(r["Membership starts"]), by: s(r["Recorded by"]), name: s(r["Name"]), told: s(r["Told"]), efc: s(r["EFC start date set"]) };
  return o;
}
export async function fuMap() { // cid -> last follow-up
  const o: Record<string, Row> = {};
  for (const r of (await tab("Promo follow-ups", "Contact id")).sort((a, b) => a._row - b._row)) o[s(r["Contact id"])] = { d: dcell(r["Date"]), name: s(r["Name"]), why: s(r["Why"]), outcome: s(r["Outcome"]), by: s(r["By"]), note: s(r["Note"]) };
  return o;
}
function progress(p: Promo, dates0: string[] | undefined, day: string) {
  const dates = (dates0 ?? []).slice().sort(), before = dates.filter((d) => d < day), first = dates[0] || "", L = p.len;
  const o = { done: dates.length, first, label: "", no: before.length + 1, start: "", end: "", finished: false, near: false };
  if (!L) { o.label = dates.length ? dates.length + " visit" + (dates.length > 1 ? "s" : "") : ""; return o; }
  if (L.unit === "weeks") {
    const wk = first ? Math.floor((sydMidnight(day) - sydMidnight(first)) / (7 * 864e5)) + 1 : 1;
    o.no = Math.max(1, wk); o.label = "Week " + Math.min(o.no, L.n) + " of " + L.n;
    if (first) { o.end = addDays(first, 7 * L.n - 1); o.start = addDays(first, 7 * L.n); o.finished = day > o.end; }
    o.near = o.no >= L.n - 1;
  } else {
    o.label = "Session " + Math.min(o.no, L.n) + " of " + L.n;
    if (dates.length >= L.n) { o.finished = true; o.end = dates[L.n - 1]; o.start = addDays(o.end, 1); o.label = "All " + L.n + " sessions done"; }
    o.near = o.no >= L.n - 1;
  }
  return o;
}
const startText = (p: Promo, pr: { start: string }) => pr.start ? fmtDay(pr.start) : !p.len ? "" : p.len.unit === "weeks" ? p.len.n + " weeks after their first class" : "the day after session " + p.len.n;
const dueAt = (h: Hand, p: Promo) => { if (h.when === "first" || !h.when) return 1; if (h.when === "last") return p.len ? p.len.n : 99; return +((s(h.when).match(/\d+/) ?? ["0"])[0]) || 1; };
const briefingText = (p: Promo) => "New promotion: " + p.name + (p.schools.length && p.schools.length < 5 ? " (" + p.schools.join(", ") + ")" : "") + ".\n" +
  (p.forWho ? "Who for: " + p.forWho + ".\n" : "") + (p.included ? "Includes: " + p.included + ".\n" : "") +
  (p.hand.length ? "Hand out: " + p.hand.map((h) => h.item + (h.when === "first" ? " at their first class" : h.when ? " (" + h.when + ")" : "")).join(", ") + ".\n" : "") +
  "At the desk: " + (p.collect ? p.collect.replace(/\$\s?\d[\d,.]*/g, "(see Mark)") : "nothing to collect") + ".\n" + (p.notes ? p.notes + "\n" : "") +
  "They show in your trial list with a [" + p.name.toUpperCase() + "] label. The day before, the front desk gets a list of who is coming. Details: Events > Promotions in the hub.";

/** Everyone booked on a day who came in on a promotion (hub promoArrivals_). */
async function arrivals(day: string, L: Promo[], map: Record<string, string>, G: Row, A: Awaited<ReturnType<typeof att>>, J: Record<string, Row>) {
  let rows: Row[] = [];
  if (Object.keys(map).length) {
    const raw = await cached("promo_arr_ev_" + day, 300, async () => (await trialEvents(sydMidnight(day), sydMidnight(day) + 864e5 - 60000, "ghl_trial_events_d_" + day)).map((x) => ({ loc: x.loc, e: x.e })));
    for (const loc of SCHOOLS) for (const { e } of raw.filter((x) => x.loc === loc)) {
      const pid = map[s(e.contactId)]; if (!pid) continue; if (/cancel|invalid/i.test(s(e.appointmentStatus))) continue;
      const m = /^(.+?) - .+ trial$/i.exec(s(e.title).trim()), kids = m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : [];
      const t = new Date(s(e.startTime)).getTime();
      rows.push({ school: loc, t, time: hmma(t), pid, cid: s(e.contactId), ev: s(e.id), who: kids.length ? kids.map((x) => x.split(" ")[0]).join(" and ") : s(e.title).replace(/\s*[-|(].*$/, "").trim(), status: s(e.appointmentStatus) });
    }
    rows.sort((a, b) => Number(a.t) - Number(b.t));
    const one: Record<string, Row> = {}; rows = rows.filter((r) => { const c = s(r.cid); if (one[c]) { one[c].time2 = r.time; return false; } one[c] = r; return true; });
  }
  const P: Record<string, Promo> = {}; L.forEach((p) => { P[p.id] = p; });
  return rows.filter((r) => P[s(r.pid)]).map((r) => {
    const p = P[s(r.pid)], cid = s(r.cid), pr = progress(p, A.d[cid], day);
    r.promo = p.name; r.collect = /nothing/i.test(p.collect) ? "Already paid, no money to take" : p.collect.replace(/\$\s?\d[\d,.]*/g, "(see front desk)");
    r.items = p.hand.map((h) => { const g = G[cid + "|" + h.item.toLowerCase()] as { d: string; by: string } | undefined; return { item: h.item, when: h.when, due: pr.no >= dueAt(h, p), given: g ? g.d : "", by: g ? g.by : "" }; });
    r.notes = p.notes; r.here = !!A.ev[cid + "|" + s(r.ev)] || (A.d[cid] ?? []).includes(day);
    r.prog = pr.label; r.joined = J[cid] ?? null; r.near = pr.near && !r.joined;
    r.startText = startText(p, progress(p, (A.d[cid] ?? []).concat(r.here ? [] : [day]), addDays(day, 1)));
    return r;
  });
}
async function people(L: Promo[], A: Awaited<ReturnType<typeof att>>, J: Record<string, Row>) {
  const t = today(), seen: Record<string, 1> = {}, out: Row[] = [];
  for (const p of tracked(L)) for (const tg of p.tags) for (const c of await tagContacts(tg)) {
    if (seen[c.id]) continue; seen[c.id] = 1;
    const pr = progress(p, A.d[c.id], addDays(t, 1));
    out.push({ cid: c.id, name: c.name, added: c.added, pid: p.id, promo: p.name, done: pr.done, len: p.len, label: pr.label, first: pr.first, finished: pr.finished, near: pr.near, start: pr.start, startText: startText(p, pr), joined: J[c.id] ?? null });
  }
  return out.sort((a, b) => s(a.promo).localeCompare(s(b.promo)) || s(a.name).localeCompare(s(b.name)));
}
/** Every GHL calendar -> school and class name (hub promoCalMap_), cached 6 hours. */
async function calMap() {
  return await cached("promo_calmap", 21600, async () => {
    const o: Record<string, { loc: string; cls: string }> = {};
    const groups = ((await ghl("/calendars/groups", { locationId: LOCATION })).groups ?? []) as Row[], gl: Record<string, string> = {};
    for (const [loc, names] of Object.entries(TRIAL_GROUPS)) for (const gn of names) { const g = groups.find((x) => s(x.name) === gn); if (g) gl[s(g.id)] = loc; }
    for (const c of ((await ghl("/calendars/", { locationId: LOCATION })).calendars ?? []) as Row[]) { let loc = gl[s(c.groupId)] || ""; if (!loc) for (const l of SCHOOLS) if (!loc && s(c.name).includes(l)) loc = l;
      const p = s(c.name).split("|").map((x) => x.trim()); o[s(c.id)] = { loc, cls: !c.name ? "Trial" : p.length >= 3 ? p.slice(2).join(" ") : p.length === 2 ? p[1] : "Trial" }; }
    return o;
  });
}
/** One person's phone, children and bookings (hub promoPersonInfo_), cached 30 minutes. */
export async function personInfo(cid: string, A?: Awaited<ReturnType<typeof att>>) {
  const A2 = A ?? await att();
  return await cached("promo_ppi_" + cid, 1800, async () => {
    const t = today(), d = await ghl("/contacts/" + cid), c = (d.contact ?? d) as Row, f: Record<string, string> = {}; ((c.customFields ?? []) as Row[]).forEach((x) => { f[s(x.id)] = s(x.value); });
    const cal = await calMap(), Ad = A2.d[cid] ?? [];
    const bk = (((await ghl("/contacts/" + cid + "/appointments")).events ?? []) as Row[]).filter((e) => !/cancel|invalid/i.test(s(e.appointmentStatus))).map((e) => {
      const ms = new Date(s(e.startTime)).getTime(), dd = ymdOf(ms), k = cal[s(e.calendarId)] ?? { loc: "", cls: "" };
      return { d: dd, t: hmma(ms), school: k.loc || "", cls: k.cls || "", here: Ad.includes(dd), noshow: /noshow/i.test(s(e.appointmentStatus)) };
    }).sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t));
    const seen: Record<string, 1> = {}, one = bk.filter((x) => { if (seen[x.d]) return false; seen[x.d] = 1; return true; });
    const up = one.filter((x) => x.d >= t), past = one.filter((x) => x.d < t);
    return { phone: s(c.phone), email: s(c.email), first: s(c.firstName), kids: [f[CF.student_1], f[CF.student_2]].filter(Boolean).map(String),
      school: (up[0] ?? past[past.length - 1] ?? { school: "" }).school || "", next: up[0] ?? null, upcoming: up.slice(0, 8), past: past.slice(-8), missed: past.filter((x) => !x.here).length,
      added: s(c.dateAdded).slice(0, 10), source: s(c.source) };
  });
}
async function toBook(ppl: Row[], A: Awaited<ReturnType<typeof att>>) {
  return await cached("promo_tobook", 1800, async () => {
    const out: Row[] = [];
    for (const x of ppl) { if (x.finished || x.joined) continue; let i: Row | null = null; try { i = await personInfo(s(x.cid), A); } catch { i = null; } if (i && !i.next) out.push({ cid: x.cid, name: x.name, promo: x.promo, label: x.label, done: x.done, phone: i.phone, kids: i.kids }); }
    return out;
  });
}
export async function promoWins() {
  const t = today(), mon = t.slice(0, 7); let month = 0; const list: Row[] = [];
  for (const r of (await tab("Promo joins", "Contact id")).sort((a, b) => a._row - b._row)) {
    const d = dcell(r["Date"]).slice(0, 10); if (d.slice(0, 7) === mon) month++;
    if (d === t) { const at = s(r["At"]); list.push({ name: s(r["Name"]), by: s(r["Recorded by"]).trim().split(" ")[0], at: /T/.test(at) ? hmma(new Date(at).getTime()) : "" }); }
  }
  return { today: list.length, month, list: list.slice(-12).reverse() };
}

/** hub promo_ for the acts that only read: list, day, people, wins, log, pinfo, recinfo. */
export async function promoRead(who: { name: string }, b: Row): Promise<Row> {
  const act = s(b.act || "list"), k = keyOf(who), can = PROMOS.editors.includes(k), head = PROMOS.heads.includes(k) || can;
  const t = today(), tmr = ymdOf(Date.now() + 864e5), L = await promoList();
  const pub = (p: Promo) => { const o = JSON.parse(JSON.stringify(p)) as Row; if (!can) o.collect = /nothing/i.test(s(o.collect)) ? "Nothing to collect" : s(o.collect).replace(/\$\s?\d[\d,.]*/g, "(see front desk)"); o.briefingText = briefingText(p); return o; };
  if (act === "list" || act === "day") {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? s(b.date) : t;
    const [map, G, A, J] = await Promise.all([cidMap(L), given(), att(), joins()]);
    let arr: Row[] = [], arr2: Row[] = []; try { arr = await arrivals(day, L, map, G, A, J); } catch { arr = []; }
    if (act === "list" && day === t) { try { arr2 = await arrivals(tmr, L, map, G, A, J); } catch { arr2 = []; } }
    const counts: Record<string, number> = {}; if (head) for (const id of Object.values(map)) counts[id] = (counts[id] ?? 0) + 1;
    let tb: Row[] = []; try { tb = await toBook(await people(L, A, J), A); } catch { tb = []; }
    return { ok: true, can, head, approver: k === PROMOS.approver, sendOn: PROMOS.send, day, tmr, promos: L.filter((p) => can || p.status !== "Draft").map(pub), counts, today: arr, tomorrow: arr2, schools: SCHOOLS, toBook: tb };
  }
  if (act === "people") { const [A, J] = await Promise.all([att(), joins()]); return { ok: true, people: await people(L, A, J), fu: await fuMap(), can, head }; }
  if (act === "wins") return { ok: true, wins: await promoWins() };
  if (act === "pinfo") { const A = await att(), o: Row = {}; for (const cid of ((b.cids ?? []) as unknown[]).slice(0, 80)) { try { o[s(cid)] = await personInfo(s(cid), A); } catch (e) { o[s(cid)] = { err: String(e) }; } } return { ok: true, info: o }; }
  if (act === "log") {
    if (!head) return { ok: false, error: "Not allowed." };
    const rows = (await tab("Promo log", "At")).sort((a, b) => a._row - b._row).slice(-41).reverse();
    const at = (v: unknown) => { const x = s(v); if (!/T/.test(x)) return x; const ms = new Date(x).getTime(); const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).formatToParts(new Date(ms)); return (p.find((q) => q.type === "day")?.value ?? "") + " " + (p.find((q) => q.type === "month")?.value ?? "") + " " + hmma(ms).toUpperCase().replace(/(AM|PM)$/, (m) => m); };
    return { ok: true, log: rows.map((r) => ({ at: at(r["At"]), what: r["What"] ?? "", to: r["To"] ?? "", text: r["Text"] ?? "", sent: r["Sent"] ?? "" })) };
  }
  return { ok: false, error: "Unknown action." };
}
/** My day's two promotion desk tasks (hub promoDeskTask_ and the promobook line in mydayParts_). */
export async function promoDesk(): Promise<{ promo: Row | null; promobook: Row | null }> {
  const L = await promoList(), t = today(), [map, G, A, J] = await Promise.all([cidMap(L), given(), att(), joins()]);
  const a = (await arrivals(t, L, map, G, A, J)).filter((x) => !x.here || (x.items as Row[]).some((i) => !i.given && i.due)), low = (v: unknown) => s(v).toLowerCase();
  const line = (x: Row) => { const due = (x.items as Row[]).filter((i) => !i.given && i.due).map((i) => low(i.item) + (/report/i.test(s(i.item)) ? " (instructor fills it in before class)" : ""));
    return s(x.time) + " " + s(x.who) + " (" + s(x.promo) + (x.prog ? ", " + low(x.prog) : "") + ")" + (due.length ? ": give " + due.join(" + ") : "") + ". " + s(x.collect) + "." + (x.near ? " Talk to them about joining: membership would start " + s(x.startText) + "." : ""); };
  const tb = await toBook(await people(L, A, J), A);
  return { promo: a.length ? { t: "Promotion arrivals today", n: a.length, d: a.slice(0, 4).map((x) => s(x.school) + " " + line(x)).join(" ") + (a.length > 4 ? " And more." : "") + " Tick them in (and any hand-outs) in Events > Promotions.", href: "#promos" } : null,
    promobook: tb.length ? { t: "Promotion families to book in", n: tb.length, d: tb.slice(0, 4).map((x) => s(x.name) + " (" + s(x.promo) + (x.done ? ", " + low(x.label) : ", not started") + ")").join("; ") + (tb.length > 4 ? " and more" : "") + ". They have paid but have no class booked. Book them from Events > Promotions.", href: "#promos" } : null };
}
/** Everything promotick.ts (the staff texts) works from, read once. */
export async function promoNow() {
  const L = await promoList(), [map, G, A, J, F] = await Promise.all([cidMap(L), given(), att(), joins(), fuMap()]);
  return { L, map, J, F, arrivals: (day: string) => arrivals(day, L, map, G, A, J), people: () => people(L, A, J) };
}
export { fmtDay as promoDay, PROMOS };
export const PROMO_READ_ACTS = ["list", "day", "people", "wins", "pinfo"];

/* 20 Dec 2026 (Tate: "from each person who are apart of a promotion can u see who joined as a member", then "add joined from EFC"):
   staff record a join by hand ("They joined"), so joins nobody recorded were missed (the Kevins, School Readiness, enrolled 12 Dec).
   Each promotion family is matched to EFC's members (the hub's EFC live tab) by mobile or email; a student who enrolled on or after
   both the promotion's start and the day the family came to AMA counts. Shown as efcJoin, beside the hand-recorded joined (the hub's
   own answer stays as it is, so the side-by-side check still matches). Works on the hub's answer and AMA OS's own. Kept 10 minutes. */
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
async function efcJoinMap(): Promise<Record<string, { d: string; kids: string; school: string }>> {
  return await cached("promo_efcjoins_v1", 600, async () => {
    const L = await promoList(), out: Record<string, { d: string; kids: string; school: string }> = {};
    const efc = (await tab("EFC live", "Member ID")).map((r) => ({ ph: last9(r["Mobile"]), em: s(r["Email"]).trim().toLowerCase(), kid: s(r["Student"]).trim(), school: s(r["School"]), d: s(r["Enrolled on"]).slice(0, 10) })).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.d));
    const seen: Record<string, 1> = {};
    for (const p of tracked(L)) for (const tg of p.tags) {
      const cs = await cached("promo_tagce_" + tg, 600, async () => (await ghlSearch(tg, 10)).map((c) => ({ id: s(c.id), added: s(c.dateAdded).slice(0, 10), ph: last9(c.phone), em: s(c.email).trim().toLowerCase() })));
      for (const id of (PROMO_MANUAL[tg] ?? []).filter((x) => !cs.some((c) => c.id === x))) {
        try { const c = ((await ghl("/contacts/" + id)).contact ?? {}) as Row; cs.push({ id, added: s(c.dateAdded).slice(0, 10), ph: last9(c.phone), em: s(c.email).trim().toLowerCase() }); } catch { /* skip */ }
      }
      for (const c of cs) {
        if (seen[c.id]) continue; seen[c.id] = 1;
        const from = [p.start.slice(0, 10), c.added].filter(Boolean).sort().pop() ?? "";
        const hit = efc.filter((e) => ((c.ph && e.ph === c.ph) || (c.em && e.em === c.em)) && e.d >= from).sort((a, b) => a.d.localeCompare(b.d));
        if (hit.length) out[c.id] = { d: hit[0].d, kids: [...new Set(hit.map((h) => h.kid))].join(", "), school: hit[0].school };
      }
    }
    return out;
  });
}
/** Adds efcJoin to every promotion person in a Promotions answer (people, today, tomorrow, to-book, follow-ups). */
export async function addEfcJoins(out: Row): Promise<Row> {
  if (!out || out.ok === false) return out;
  let M: Record<string, { d: string; kids: string; school: string }> = {};
  try { M = await efcJoinMap(); } catch (e) { console.log("promo efc joins " + String((e as Error).message ?? e).slice(0, 120)); return out; }
  const mark = (v: unknown): void => { if (Array.isArray(v)) v.forEach(mark); else if (v && typeof v === "object") { const o = v as Row; if (o.cid && M[s(o.cid)]) o.efcJoin = M[s(o.cid)]; for (const k of Object.keys(o)) if (k !== "efcJoin" && typeof o[k] === "object") mark(o[k]); } };
  mark(out); return out;
}
