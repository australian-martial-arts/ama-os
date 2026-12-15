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
