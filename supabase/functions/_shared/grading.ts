// 15 Dec 2026 (Mark: everything native; Tate gave AMA OS read access to the Toolkit's grading data, ama_os.grading_money()):
// Grading money (hub gmoney_/gmoneyBuild_) and grading pace (hub gradePace_/grPaceLive_) built by AMA OS itself from the same
// Toolkit feed the hub reads (hub_grading_money). Same sums and labels. Live through wave 3 once it matches the hub.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";
const VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"], NOMONEY = ["laurie", "phu"]; // hub MGMT.viewers / noMoney
const PREP = { dateShort: "Sun 22 Nov", caps: { kids: 40, teens: 20 } as Record<string, number>, price: 70 }; // hub PREP / GMONEY.prepPrice
const GRPACE: { viewers: string[]; rpc: string; fee: number; cacheKey: string; dates: Record<string, string>; base: unknown } = { viewers: ['mark', 'sarah', 'hakan', 'ridvan'], rpc: 'cb_paid_summary', fee: 70, cacheKey: 'grpace_v3',
  dates: { 'Concord': '2026-12-01', 'Sylvania': '2026-12-02', 'Marrickville': '2026-12-07', 'Sydenham': '2026-12-07', 'Auburn (West)': '2026-12-11' },
  base: {"asOf":"2026-11-21T19:45:00+11:00","cycles":[["D25","Dec 2025"],["M26","Mar/Apr 2026"],["J26","Jun/Jul 2026"],["S26","Sep 2026"],["D26","Dec 2026"]],"school":[["D25","Auburn (West)",60,4215.0,0,0.0,20],["D25","Concord",58,4060.0,16,1120.0,10],["D25","Marrickville",259,18050.0,77,5390.0,17],["D25","Sydenham",36,2520.0,9,630.0,17],["M26","Auburn (West)",45,3150.0,0,0.0,20],["M26","Concord",69,4830.0,17,1190.0,10],["M26","Marrickville",269,18830.0,73,5110.0,17],["M26","Sydenham",38,2660.0,15,1050.0,17],["M26","Sylvania",13,910.0,10,700.0,4],["J26","Auburn (West)",37,2590.0,0,0.0,20],["J26","Concord",77,5390.0,40,2800.0,10],["J26","Marrickville",251,17570.0,88,6160.0,17],["J26","Sydenham",41,2870.0,12,840.0,17],["J26","Sylvania",14,980.0,13,910.0,4],["S26","Auburn (West)",49,3430.0,0,0.0,20],["S26","Concord",70,4900.0,22,1540.0,10],["S26","Marrickville",251,17570.0,87,6090.0,17],["S26","Sydenham",39,2730.0,18,1260.0,17],["S26","Sylvania",20,1400.0,17,1190.0,4],["D26","Auburn (West)",24,1680.0,24,1680.0,20],["D26","Concord",46,3220.0,46,3220.0,10],["D26","Marrickville",230,16100.0,230,16100.0,17],["D26","Sydenham",38,2660.0,38,2660.0,17],["D26","Sylvania",17,1190.0,17,1190.0,4]],"belts":["White","Yellow","Orange","Green","Blue","Purple","Brown","Red","Red Two","Red Three","Unknown"],"belt":{"D25":{"White":22,"Yellow":52,"Orange":32,"Green":47,"Blue":23,"Purple":34,"Brown":27,"Red":30,"Red Two":24,"Red Three":10,"Unknown":112},"M26":{"White":45,"Yellow":53,"Orange":49,"Green":47,"Blue":48,"Purple":29,"Brown":31,"Red":19,"Red Two":39,"Red Three":18,"Unknown":56},"J26":{"White":50,"Yellow":73,"Orange":41,"Green":50,"Blue":29,"Purple":26,"Brown":31,"Red":29,"Red Two":23,"Red Three":36,"Unknown":32},"S26":{"White":56,"Yellow":42,"Orange":72,"Green":44,"Blue":45,"Purple":35,"Brown":32,"Red":26,"Red Two":33,"Red Three":33,"Unknown":11},"D26":{"White":27,"Yellow":49,"Orange":59,"Green":46,"Blue":36,"Purple":39,"Brown":17,"Red":29,"Red Two":20,"Red Three":33,"Unknown":0}},"black":[["D25","Dec 2025","2025-12-06",208,36400.0,14775.0],["J26","Jun 2026","2026-06-27",151,28825.0,12450.0],["D26","Dec 2026 (now)","2026-12-05",189,33206.5,33206.5]]} };

const fmtParts = (d: Date, o: Intl.DateTimeFormatOptions) => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).formatToParts(d); return (t: string) => p.find((x) => x.type === t)?.value ?? ""; };
const EEEdMMM = (d: Date) => { const g = fmtParts(d, { weekday: "short", day: "numeric", month: "short" }); return g("weekday") + " " + g("day") + " " + g("month"); };
const hmma = (d: Date) => { const g = fmtParts(d, { hour: "numeric", minute: "2-digit", hour12: true }); return (g("hour") + ":" + g("minute") + g("dayPeriod")).toLowerCase().replace(/\s|\./g, ""); };
const nowText = () => { const d = new Date(), g = fmtParts(d, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }); return g("weekday") + " " + g("day") + " " + g("month") + ", " + g("hour") + ":" + g("minute") + " " + g("dayPeriod").toUpperCase().replace(/\./g, ""); };
/** A Sydney wall-clock time as a moment (the hub's new Date('yyyy-MM-ddTHH:mm:ss') in the script's time zone). */
const syd = (ymd: string, hm = "12:00") => { const g = Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5)); const off = new Date(new Date(g).toLocaleString("en-US", { timeZone: TZ }) + " UTC").getTime() - g; return new Date(g - off); };

type K = { students: number; full: number; due: number; collected: number; owing: number; cash: number; online: number; refunds: number; week: number; k?: string; label?: string };
async function feed(): Promise<{ ok: boolean; data?: Row; error?: string }> {
  try { const r = await sql`select ama_os.grading_money() as j`; return { ok: true, data: (r[0]?.j ?? {}) as Row }; } catch (e) { return { ok: false, error: "Toolkit report: " + String((e as Error).message ?? e).slice(0, 160) }; }
}

export async function gmoney(first: string) {
  if (!VIEW.includes(first)) return { ok: false, error: "Management only." };
  if (NOMONEY.includes(first)) return { ok: false, noMoney: true, error: "Grading money is for the management team." };
  const now = Date.now(), wk = now - 7 * 864e5;
  const inWeek = (d: unknown) => { if (!d) return false; const t = new Date(s(d)).getTime(); return !isNaN(t) && t >= wk; };
  type B = { k: string; label: string; students: number; invited: number; yes: number; paid: number; cash: number; card: number; collected: number; toCollect: number; week: number };
  const blank = (k: string, label?: string): B => ({ k, label: label || k, students: 0, invited: 0, yes: 0, paid: 0, cash: 0, card: 0, collected: 0, toCollect: 0, week: 0 });
  const put = (m: Record<string, B>, k: string, label?: string) => m[k] || (m[k] = blank(k, label));
  const r2 = (x: unknown) => Math.round(Number(x || 0) * 100) / 100;
  const out: Row = { ok: true, at: nowText() };
  const T = await feed();
  out.toolkit = T.ok ? { ok: true } : { ok: false, waiting: false, error: T.error };
  if (T.ok && T.data) {
    const tot = blank("all", "All schools"), bySchool: Record<string, B> = {}, byDay: Record<string, B> = {}, byBelt: Record<string, B> = {};
    for (const r of (T.data.colour ?? []) as Row[]) {
      const fee = Number(r.fee || 0), card = r.card != null || r.paid_how === "card", amt = r.paid ? (r.card != null ? Number(r.card) : fee) : 0;
      const dayLabel = EEEdMMM(syd(s(r.date), "12:00")) + (r.time ? " " + hmma(syd(s(r.date), s(r.time))) : "") + ", " + s(r.location) + (r.programme && r.programme !== "Taekwondo" ? " (" + s(r.programme).replace("Taekwondo - ", "") + ")" : "");
      const prog = r.programme && r.programme !== "Taekwondo" ? s(r.programme).replace("Taekwondo - ", "") + ": " : "";
      const short = (b: unknown) => s(b).replace(/ Belt$/, "");
      for (const o of [tot, put(bySchool, s(r.school || r.location)), put(byDay, s(r.date) + " " + s(r.time || "") + " " + s(r.location) + " " + s(r.programme || ""), dayLabel), put(byBelt, prog + short(r.belt_from) + " to " + short(r.belt_to))]) {
        o.students++; if (r.invited) o.invited++; if (r.yes) o.yes++;
        if (r.paid) { o.paid++; o.collected += amt; if (card) o.card += amt; else o.cash += amt; if (inWeek(r.paid_at)) o.week += amt; } else o.toCollect += fee;
      }
    }
    const list = (m: Record<string, B>) => Object.keys(m).map((k) => m[k]);
    out.colour = { total: tot, schools: list(bySchool).sort((a, b) => a.label.localeCompare(b.label)), days: Object.keys(byDay).sort().map((k) => byDay[k]), belts: list(byBelt).sort((a, b) => b.students - a.students) };
    const z = (): K => ({ students: 0, full: 0, due: 0, collected: 0, owing: 0, cash: 0, online: 0, refunds: 0, week: 0 });
    const bt = z(), ses = z(), byRank: Record<string, K> = {}; let cycle = "", gdate = "";
    for (const r of (T.data.black ?? []) as Row[]) {
      cycle = cycle || s(r.cycle); gdate = gdate || s(r.grading_date);
      const due = Number(r.due || 0), paid = Number(r.paid || 0);
      const f = (o: K) => { o.students++; o.due += due; o.collected += paid; o.owing += Math.max(0, due - paid); if (due > 0 && paid >= due) o.full++; o.cash += Number(r.cash || 0); o.online += Number(r.online || 0); o.refunds += Number(r.refunds || 0); o.week += Number(r.paid_week || 0); };
      if (r.kind === "sessions") { f(ses); continue; }
      f(bt); const k = s(r.target_rank) || "Not set"; f(byRank[k] || (byRank[k] = { k, label: k, ...z() }));
    }
    const rankOrder = (x: string) => { const m = x.match(/(\d)(?:st|nd|rd|th) Dan(?: Level (\d))?/); if (/Probationary/.test(x)) return 0; return m ? Number(m[1]) * 10 + Number(m[2] || 0) : 99; };
    out.black = { cycle, gradingDate: gdate, total: bt, sessions: ses, belts: Object.keys(byRank).map((k) => byRank[k]).sort((a, b) => rankOrder(s(a.k)) - rankOrder(s(b.k))) };
    const po = { orders: 0, paid: 0, qty: 0, collected: 0, week: 0 };
    for (const o of (T.data.polo ?? []) as Row[]) { po.orders++; if (o.paid_at || /paid/i.test(s(o.status))) { po.paid++; po.qty += Number(o.qty || 1); po.collected += Number(o.amount || 0); if (inWeek(o.paid_at)) po.week += Number(o.amount || 0); } }
    out.polo = po;
  }
  try {
    const p: Row & { kids: number; teens: number; bookings: number; collected: number; week: number; cap: number } = { kids: 0, teens: 0, bookings: 0, collected: 0, week: 0, cap: 0, date: PREP.dateShort };
    for (const k of Object.keys(PREP.caps)) p.cap += PREP.caps[k];
    for (const r of await tab("Prep bookings", "At")) {
      if (!/payment/i.test(s(r["Source"])) || /cancel|refund/i.test(s(r["Notes"]))) continue;
      const se = s(r["Session"]); if (se === "kids" || se === "teens") p[se]++;
      p.bookings++; p.collected += PREP.price; if (/^\d{4}-\d{2}-\d{2}T/.test(s(r["At"])) && inWeek(r["At"])) p.week += PREP.price;
    }
    out.prep = p;
  } catch (e) { out.prep = { error: String((e as Error).message ?? e).slice(0, 120) }; }
  const c = out.colour ? (out.colour as Row).total as B : null, b = out.black ? out.black as { total: K; sessions: K } : null, po2 = out.polo as Row | undefined, pr = out.prep as Row;
  out.totals = {
    collected: r2((c ? c.collected : 0) + (b ? b.total.collected + b.sessions.collected : 0) + (po2 ? Number(po2.collected) : 0) + (pr && pr.collected ? Number(pr.collected) : 0)),
    toCollect: r2((c ? c.toCollect : 0) + (b ? b.total.owing + b.sessions.owing : 0)),
    week: r2((c ? c.week : 0) + (b ? b.total.week + b.sessions.week : 0) + (po2 ? Number(po2.week) : 0) + (pr && pr.week ? Number(pr.week) : 0)),
  };
  return out;
}

async function paceLive() {
  const T = await feed(); if (!T.ok || !T.data) return null;
  const by: Record<string, { students: number; revenue: number }> = {}, belt: Record<string, number> = {};
  for (const r of (T.data.colour ?? []) as Row[]) {
    if (!r.paid || /little dragon/i.test(s(r.programme))) continue;
    let sc = s(r.school || r.location); if (/^(west|auburn)/i.test(sc)) sc = "Auburn (West)";
    by[sc] = by[sc] || { students: 0, revenue: 0 }; by[sc].students++; by[sc].revenue += Number(r.fee) || 0;
    let b = s(r.belt_from).replace(/\s*belt$/i, "").trim(); if (!b || /master/i.test(b)) b = "Unknown";
    belt[b] = (belt[b] || 0) + 1;
  }
  if (!Object.keys(by).length) return null;
  let bp = 0, brev = 0; for (const r of (T.data.black ?? []) as Row[]) { if (s(r.kind) !== "grading") continue; const p = Number(r.paid) || 0; if (p > 0) { bp++; brev += p; } }
  return { by, belt, black: { payments: bp, revenue: brev }, at: T.data.at || "" };
}
export async function gradePace(first: string) {
  if (!GRPACE.viewers.includes(first)) return { ok: false, error: "Grading revenue is for Mark, Sarah, Hakan and Ridvan." };
  const live = await paceLive();
  const t = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), today = syd(t, "00:00").getTime(), days: Record<string, number> = {};
  for (const sc of Object.keys(GRPACE.dates)) days[sc] = Math.round((syd(GRPACE.dates[sc], "00:00").getTime() - today) / 864e5);
  return { ok: true, live: !!(live && live.by), now: live && live.by ? live : null, days, base: GRPACE.base };
}

// ---------- Grading numbers (hub gnums_/gnumsBuild_), 15 Dec 2026. The "Grading Numbers – all schools" sheet's tabs (history, Targets,
// Plan, style tabs, Booking log) come from the hub as one row ("GNUMS read", the hub's own gnRead_), and this round's bookings from
// the Toolkit feed (ama_os.grading_money()), the same one the hub reads. Same sums, targets and wording as the hub. Read only.
const GNUMS = {
  sheetId: "1iu4ISrgigMReiNO8MTOpiNlXSfYkLb6oHbyW-VEnedM",
  groups: [
    { key: "Marrickville", label: "Marrickville", sub: "Kids + Teens & Adults (Sydenham students grade here)", sheet: ["Marrickville Kids", "Marrickville Teens & Adults"], locs: ["marrickville"] },
    { key: "Concord", label: "Concord", sub: "", sheet: ["Concord"], locs: ["concord"] },
    { key: "Auburn", label: "Auburn", sub: "West in EFC", sheet: ["Auburn"], locs: ["west", "auburn"] },
    { key: "Sylvania", label: "Sylvania", sub: "", sheet: ["Sylvania"], locs: ["sylvania"] },
  ],
  historySchools: ["Marrickville Kids", "Marrickville Teens & Adults", "Concord", "Auburn", "Sylvania", "Black belts"],
  reviewers: ["mark", "sarah", "hakan", "bianca", "mady", "maddie", "madeleine", "busra", "ridvan", "tate"], marketingOnly: ["laurie"],
};
type H = { school: string; month: string; season: string; year: number; total: number | null; note: string; ord: number };
type Tg = { school: string; ref: number; how: string; basePct: number; stretchPct: number; base: number; stretch: number };
type S = { hist: H[]; targets: Record<string, { base: number; stretch: number; why: string }>; plan: Row[]; styles: Row[]; log: { date: string; round: string; key: string; daysToGo: number | null; booked: number; ord: number }[] };
const gnSIdx = (x: string) => ({ "Mar/Apr": 1, "Jun": 2, "Sep": 3, "Dec": 4 } as Record<string, number>)[x] || 0;
const gnSeason = (i: number) => i >= 2 && i <= 4 ? "Mar/Apr" : i >= 5 && i <= 7 ? "Jun" : i >= 8 && i <= 10 ? "Sep" : "Dec";
function gnRef(hist: H[], school: string, season: string, year: number) {
  const ord = year * 10 + gnSIdx(season);
  for (let back = 1; back <= 2; back++) { const h = hist.filter((x) => x.school === school && x.season === season && x.year === year - back && x.total != null)[0];
    if (h) return { ref: h.total as number, how: "Same grading " + (back === 1 ? "last year" : "two years ago") + " (" + h.month + " " + h.year + ": " + h.total + ")" }; }
  const prior = hist.filter((x) => x.school === school && x.total != null && x.ord < ord).sort((a, b) => b.ord - a.ord).slice(0, 3);
  if (!prior.length) return null;
  const avg = prior.reduce((t, x) => t + (x.total as number), 0) / prior.length;
  return { ref: Math.round(avg * 10) / 10, how: "No same grading in the last two years, so the average of the last " + (prior.length === 1 ? "grading" : prior.length + " gradings") + " (" + prior.map((x) => x.month + " " + x.year + ": " + x.total).join(", ") + ")" };
}
function gnTarget(S: S, school: string, season: string, year: number): Tg | null {
  const r = gnRef(S.hist, school, season, year); if (!r) return null;
  const t = S.targets[school.toLowerCase()] || S.targets[school.split(" ")[0].toLowerCase()] || { base: 0.05, stretch: 0.12 };
  return { school, ref: r.ref, how: r.how, basePct: t.base, stretchPct: t.stretch, base: Math.round(r.ref * (1 + t.base)), stretch: Math.round(r.ref * (1 + t.stretch)) };
}
function gnPrevCurve(log: S["log"], key: string, round: string) {
  const rows = (log || []).filter((r) => r.key === key && r.round !== round); if (!rows.length) return null;
  const last = rows.reduce((a, r) => r.ord > a ? r.ord : a, 0), pr = rows.filter((r) => r.ord === last);
  const fin = pr.filter((r) => r.daysToGo === 0)[0] || pr.sort((a, b) => Number(a.daysToGo) - Number(b.daysToGo))[0];
  return { round: pr[0].round, final: fin ? fin.booked : 0, points: pr };
}
// deno-lint-ignore no-explicit-any
function gnPace(o: any, now: Date, prev: ReturnType<typeof gnPrevCurve>) {
  const day = 864e5, g = o.gradingEnd ? syd(o.gradingEnd, "18:00") : null;
  if (!o.base) { o.status = "No target yet"; return o; }
  o.pct = Math.round(100 * o.booked / o.base); o.needed = Math.max(0, o.base - o.booked);
  if (!g) { o.status = o.pct + "% of target"; return o; }
  o.daysToGo = Math.max(0, Math.ceil((g.getTime() - now.getTime()) / day));
  o.perDay = o.daysToGo ? Math.ceil(o.needed / o.daysToGo * 10) / 10 : o.needed;
  if (now >= g) { o.status = o.booked >= o.stretch ? "Beat stretch" : o.booked >= o.base ? "Hit target" : "Missed target"; o.tone = o.booked >= o.base ? "good" : "bad"; return o; }
  o.status = o.pct + "% of target"; o.tone = "neutral";
  if (prev && prev.final) {
    const at = prev.points.filter((p) => Number(p.daysToGo) >= o.daysToGo).sort((a, b) => Number(a.daysToGo) - Number(b.daysToGo))[0];
    if (at) { const thenFrac = at.booked / prev.final, nowFrac = o.booked / o.base;
      o.lastRound = { round: prev.round, pctAtSamePoint: Math.round(100 * thenFrac) };
      if (nowFrac >= thenFrac + 0.05) { o.status = "Ahead of last round"; o.tone = "good"; } else if (nowFrac <= thenFrac - 0.05) { o.status = "Behind last round"; o.tone = "bad"; } else { o.status = "Level with last round"; o.tone = "mid"; }
      o.why = "At " + o.daysToGo + " days to go, " + prev.round + " had " + Math.round(100 * thenFrac) + "% of its final bookings; this round has " + Math.round(100 * nowFrac) + "% of its target."; }
  }
  if (o.invited != null && o.invited < o.base) o.warn = "Only " + o.invited + " " + (o.key === "Black belts" ? "enrolled" : "invited") + ", fewer than the expected " + o.base + ", so it cannot be reached unless more students " + (o.key === "Black belts" ? "enrol" : "are invited") + ".";
  return o;
}
export async function gnums(first: string) {
  if (!(GNUMS.reviewers.includes(first) || (VIEW.includes(first) && !GNUMS.marketingOnly.includes(first)))) return { ok: false, error: "Grading numbers are for the grading and management team." };
  const row = (await (await import("./gjobs.ts")).gnRow()) ?? (await tab("GNUMS read", "_none"))[0] as Row | undefined; if (!row?.hist) throw new Error("GNUMS read not sent by the hub yet"); // 27 Dec 2026: AMA OS's own read once it keeps the sheet
  return await gnumsBuild(row as unknown as S);
}
/** The numbers themselves, from the sheet as read and the Toolkit's report (fetched if not given). */
export async function gnumsBuild(S: S, given?: Row): Promise<Row> {
  const now = new Date(), nice = (x: string) => x ? EEEdMMM(syd(x)) : "";
  const out: Row = { ok: true, at: nowText() };
  const T = given ? { ok: true, data: given } as { ok: boolean; data?: Row; error?: string } : await feed(); out.toolkit = T.ok ? { ok: true } : { ok: false, error: T.error };
  const D = (T.data ?? {}) as Row, wk = now.getTime() - 7 * 864e5;
  // deno-lint-ignore no-explicit-any
  const grp: Record<string, any> = {}; GNUMS.groups.forEach((gp) => { grp[gp.key] = { key: gp.key, label: gp.label, sub: gp.sub, eligible: 0, invited: 0, booked: 0, week: 0, dates: {}, belts: {}, firstBooking: null }; });
  if (T.ok) ((D.colour as Row[]) || []).forEach((r) => {
    if (/little dragon/i.test(s(r.programme))) return;
    const loc = s(r.location).trim().toLowerCase(), gp = GNUMS.groups.filter((x) => x.locs.includes(loc))[0]; if (!gp) return;
    const o = grp[gp.key]; o.eligible++; if (r.invited) o.invited++; if (r.date) o.dates[s(r.date).slice(0, 10)] = 1;
    const bt = s(r.belt_from || "?").replace(/ Belt$/i, ""), b = o.belts[bt] || (o.belts[bt] = { belt: bt, eligible: 0, invited: 0, booked: 0 });
    b.eligible++; if (r.invited) b.invited++;
    if (r.paid) { o.booked++; b.booked++; const pa = r.paid_at ? new Date(s(r.paid_at)) : null;
      if (pa && !isNaN(pa.getTime())) { if (pa.getTime() >= wk) o.week++; if (!o.firstBooking || pa < new Date(o.firstBooking)) o.firstBooking = pa.toISOString(); } }
  });
  const nowMon = Number(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, month: "numeric" }).format(now)), nowYr = Number(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric" }).format(now));
  const rows: Row[] = [];
  GNUMS.groups.forEach((gp) => {
    const o = grp[gp.key], ds = Object.keys(o.dates).sort();
    o.gradingStart = ds[0] || ""; o.gradingEnd = ds[ds.length - 1] || "";
    o.when = ds.length ? (ds.length > 1 ? nice(ds[0]) + " – " + nice(ds[ds.length - 1]) : nice(ds[0])) : "";
    const mi = o.gradingEnd ? Number(o.gradingEnd.slice(5, 7)) : nowMon, season = gnSeason(mi), year = o.gradingEnd ? Number(o.gradingEnd.slice(0, 4)) + (mi === 1 ? -1 : 0) : nowYr;
    o.round = season + " " + year;
    let tg = gp.sheet.map((x) => gnTarget(S, x, season, year)); if (tg.some((x) => !x)) tg = tg.filter(Boolean);
    const T2 = tg as Tg[]; o.parts = T2;
    o.ref = T2.reduce((t, x) => t + x.ref, 0); o.base = T2.reduce((t, x) => t + x.base, 0); o.stretch = T2.reduce((t, x) => t + x.stretch, 0);
    o.how = T2.map((x) => (T2.length > 1 ? x.school + ": " : "") + x.how + ", +" + Math.round(x.basePct * 100) + "% base / +" + Math.round(x.stretchPct * 100) + "% stretch").join(". ");
    o.belts = Object.values(o.belts); delete o.dates;
    if (o.eligible || o.base) rows.push(gnPace(o, now, gnPrevCurve(S.log, o.key, o.round)));
  });
  out.colour = rows;
  if (T.ok) {
    // deno-lint-ignore no-explicit-any
    const bl: any = { key: "Black belts", label: "Black belts", sub: "Combined black belt grading. Booked = paid something; invited = enrolled in the Toolkit", eligible: null, invited: 0, booked: 0, paidFull: 0, week: 0, firstBooking: null, gradingEnd: "", belts: {} };
    ((D.black as Row[]) || []).forEach((r) => {
      if (r.kind === "sessions") return;
      bl.invited++; if (Number(r.paid || 0) > 0) bl.booked++;
      if (Number(r.due || 0) > 0 && Number(r.paid || 0) >= Number(r.due || 0)) bl.paidFull++;
      if (Number(r.paid_week || 0) > 0) bl.week++;
      bl.gradingEnd = bl.gradingEnd || s(r.grading_date).slice(0, 10);
      const lp = r.last_paid ? new Date(s(r.last_paid)) : null;
      if (lp && !isNaN(lp.getTime()) && (!bl.firstBooking || lp < new Date(bl.firstBooking))) bl.firstBooking = lp.toISOString();
      const k = s(r.target_rank) || "Not set"; bl.belts[k] = bl.belts[k] || { belt: k, invited: 0, booked: 0 }; bl.belts[k].invited++; if (Number(r.paid || 0) > 0) bl.belts[k].booked++;
    });
    if (bl.invited) {
      bl.when = nice(bl.gradingEnd); bl.gradingStart = bl.gradingEnd;
      const mi = bl.gradingEnd ? Number(bl.gradingEnd.slice(5, 7)) : 12, year = bl.gradingEnd ? Number(bl.gradingEnd.slice(0, 4)) : nowYr, season = gnSeason(mi);
      bl.round = season + " " + year;
      const t = gnTarget(S, "Black belts", season, year);
      if (t) { bl.parts = [t]; bl.ref = t.ref; bl.base = t.base; bl.stretch = t.stretch; bl.how = t.how + ", +" + Math.round(t.basePct * 100) + "% base / +" + Math.round(t.stretchPct * 100) + "% stretch"; }
      bl.belts = Object.values(bl.belts);
      out.black = gnPace(bl, now, gnPrevCurve(S.log, bl.key, bl.round));
    }
  }
  const all = (out.colour as Row[]).concat(out.black ? [out.black as Row] : []), n = (x: unknown) => Number(x || 0);
  const totals = { booked: all.reduce((t, x) => t + n(x.booked), 0), base: all.reduce((t, x) => t + n(x.base), 0), stretch: all.reduce((t, x) => t + n(x.stretch), 0),
    colourBooked: rows.reduce((t, x) => t + n(x.booked), 0), colourBase: rows.reduce((t, x) => t + n(x.base), 0),
    ahead: all.filter((x) => /Ahead|Beat|Hit/.test(s(x.status))).length, onTrack: all.filter((x) => /Level|On track/.test(s(x.status))).length, pct: 0,
    behind: all.filter((x) => /Behind|Missed/.test(s(x.status))).length };
  totals.pct = totals.base ? Math.round(100 * totals.booked / totals.base) : 0; out.totals = totals;
  const Hh = S.hist;
  const histFor = (_school: string, list: H[]) => list.sort((a, b) => b.ord - a.ord).slice(0, 8).map((x) => {
    const prev = list.filter((y) => y.season === x.season && y.year === x.year - 1 && y.total != null)[0];
    return { label: x.month + " " + x.year, total: x.total, prev: prev ? prev.total : null, change: (prev && x.total != null && prev.total) ? Math.round((x.total - prev.total) / prev.total * 100) : null, note: x.note };
  });
  const history = GNUMS.historySchools.map((sc) => ({ school: sc, rows: histFor(sc, Hh.filter((x) => x.school === sc)) }));
  const comb: H[] = [];
  Hh.filter((x) => x.school === "Marrickville Kids" && x.total != null).forEach((k) => { const a = Hh.filter((x) => x.school === "Marrickville Teens & Adults" && x.season === k.season && x.year === k.year && x.total != null)[0];
    if (a) comb.push({ school: "Marrickville (combined)", month: k.month, season: k.season, year: k.year, total: (k.total as number) + (a.total as number), note: "", ord: k.ord }); });
  history.splice(2, 0, { school: "Marrickville (combined)", rows: histFor("Marrickville (combined)", comb) });
  out.history = history; out.styles = S.styles; out.plan = S.plan;
  const tord = ((await sql`select data from ama_os.cache where key = 'gnums_torder'`.catch(() => []))[0]?.data ?? []) as string[]; // the sheet's order, as the hub showed it
  const tk = Object.keys(S.targets).sort((a, b) => { const i = tord.indexOf(a), j = tord.indexOf(b); return (i < 0 ? 999 : i) - (j < 0 ? 999 : j); });
  out.targets = tk.map((k) => ({ school: k, base: S.targets[k].base, stretch: S.targets[k].stretch, why: S.targets[k].why }));
  out.sheetUrl = "https://docs.google.com/spreadsheets/d/" + GNUMS.sheetId + "/edit";
  return out;
}

/** 15 Dec 2026 (Mark: "click and get more information ... who is in that grading"): one grading from the shift card. The Toolkit's
 *  grading days (ama_os.grading_days) and this round's entries (ama_os.grading_money(), belts only: the Toolkit keeps names to itself),
 *  plus the Grading Floor link, which lists every student. Read only. */
export async function shiftGrading(school: string, day: string, time: string) {
  const D = await sql`select day_id, date::text as date, school, venue, to_char(start_time, 'HH24:MI') as time, programme, black_belt, status, entries, booked, paid, checked_in, floor_url
    from ama_os.grading_days where date = ${day}::date and (lower(coalesce(school, '')) like ${"%" + school.toLowerCase() + "%"} or lower(coalesce(venue, '')) like ${"%" + school.toLowerCase() + "%"})
    order by abs(extract(epoch from (start_time - ${time || "00:00"}::time)))`;
  const d = D[0]; if (!d) return { ok: false, error: "That grading isn't in the Toolkit's grading days yet." };
  const T = await feed(), belts: Record<string, { from: string; to: string; booked: number; paid: number; invited: number }> = {};
  if (T.ok) for (const r of (((T.data ?? {}) as Row).colour ?? []) as Row[]) { if (s(r.day_id) !== s(d.day_id)) continue;
    const k = s(r.belt_from) + "|" + s(r.belt_to), o = belts[k] = belts[k] ?? { from: s(r.belt_from).replace(/ belt$/i, ""), to: s(r.belt_to).replace(/ belt$/i, ""), booked: 0, paid: 0, invited: 0 };
    if (r.invited) o.invited++; if (r.booked) o.booked++; if (r.paid) o.paid++; }
  return { ok: true, day: { date: s(d.date), time: s(d.time), school: s(d.school), venue: s(d.venue), programme: s(d.programme), bb: !!d.black_belt, status: s(d.status),
    entries: Number(d.entries) || 0, booked: Number(d.booked) || 0, paid: Number(d.paid) || 0, checkedIn: Number(d.checked_in) || 0, floor: s(d.floor_url) },
    belts: Object.values(belts).filter((x) => x.booked || x.paid).sort((a, b) => b.booked - a.booked) };
}
