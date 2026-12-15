// 15 Dec 2026 (Mark: everything native): colour belt prep sessions read by AMA OS itself (hub prepList_ and prepView_), from the hub's
// Prep bookings tab (sent every 15 minutes since hub v590). Same rules as the hub: places per family are the places paid for (or a hub
// booking), or the children named if that is more; cancelled or refunded rows don't count. Live through wave 3 once it matches the hub.
// Adding a booking, marking paid and the payment-link text stay with the hub for now.
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";
// Same as the hub's PREP (round Nov 2026) and PREP_PAST (empty).
const PREP = { round: "Nov 2026", date: "Sunday 22 November", dateShort: "Sun 22 Nov", day: "2026-11-22", where: "AMA Marrickville, 35/142 Addison Rd, Marrickville", textsOn: true,
  sessions: { kids: { label: "1:30pm to 3:30pm", who: "Kids (ages 5 to 12)", cap: 40, pay: "https://link.fastpaydirect.com/payment-link/6aed5fc5024d58095903f85a" },
    teens: { label: "3:30pm to 5:30pm", who: "Teens and adults (13+)", cap: 20, pay: "https://link.fastpaydirect.com/payment-link/6aed615e18be8d04a49bda60" } } as Record<string, { label: string; who: string; cap: number; pay: string }> };
const ROUNDS = [{ round: PREP.round, day: PREP.day, dateShort: PREP.dateShort, date: PREP.date, where: PREP.where, sessions: PREP.sessions, current: true }];
const SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const isIso = (v: unknown) => /^\d{4}-\d{2}-\d{2}T/.test(s(v));
const ymd = (v: unknown) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(s(v)));
const parts = (v: unknown) => { const p = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(s(v))); const g = (t: string) => p.find((x) => x.type === t)?.value ?? ""; return { d: g("day"), m: g("month"), h: g("hour"), mi: g("minute"), ap: g("dayPeriod").toUpperCase().replace(/\./g, "") }; };
const dMMM = (v: unknown) => { const p = parts(v); return p.d + " " + p.m; };
const dMMMhmma = (v: unknown) => { const p = parts(v); return p.d + " " + p.m + " " + p.h + ":" + p.mi + p.ap; };
const last9 = (v: unknown) => s(v).replace(/[^0-9]/g, "").slice(-9);
const roundOf = (r: Row) => { const at = isIso(r["At"]) ? ymd(r["At"]) : ""; if (!at) return ROUNDS[ROUNDS.length - 1]; return ROUNDS.find((x) => at <= x.day) ?? ROUNDS[ROUNDS.length - 1]; };
async function rows() { return (await tab("Prep bookings", "At")).sort((a, b) => a._row - b._row); }

function counts(R: (Row & { _row: number })[]) {
  const c: Record<string, number> = { kids: 0, teens: 0 }, fam: Record<string, { s: string; paid: number; hub?: number; kids: Record<string, 1> }> = {};
  for (const r of R) {
    if (roundOf(r).round !== PREP.round) continue;
    const sess = s(r["Session"]); if (c[sess] == null || /cancel|refund/i.test(s(r["Notes"]))) continue;
    const k = (last9(r["Mobile"]) || "row" + r._row) + "|" + sess, f = fam[k] = fam[k] || { s: sess, paid: 0, kids: {} };
    if (/payment/i.test(s(r["Source"]))) f.paid += Number(r["Places"]) || 1;
    if (/hub booking/i.test(s(r["Source"]))) f.hub = (f.hub || 0) + (Number(r["Places"]) || 1);
    const st = s(r["Student"]).trim().toLowerCase(); if (st) f.kids[st] = 1;
  }
  for (const f of Object.values(fam)) { const p = f.paid || f.hub || 0; if (p) c[f.s] += Math.max(p, Object.keys(f.kids).length); }
  return c;
}
/** hub prepList_ */
export async function prepList() {
  const R = await rows();
  return { ok: true, counts: counts(R), sessions: PREP.sessions, textsOn: PREP.textsOn, rows: R.map((r) => ({ s: r["Session"] ?? "", parent: (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(), mob: s(r["Mobile"]), student: r["Student"] ?? "", age: r["Age"] ?? "", belt: r["Belt"] ?? "", school: r["School"] ?? "", notes: r["Notes"] ?? "", at: isIso(r["At"]) ? dMMMhmma(r["At"]) : "", conf: !!s(r["Confirmed at"]) })) };
}
/** hub prepView_ */
export async function prepView() {
  type Fam = { parent: string; mob: string; email: string; paid: number; cancelled: boolean; kids: Record<string, Row>; at: string; online?: number; hubp?: number; toPay?: boolean; linkSent?: boolean; key?: string };
  const rounds: Record<string, Row & { sessions: Record<string, Row & { fam?: Record<string, Fam> }> }> = {};
  for (const x of ROUNDS) { rounds[x.round] = { round: x.round, day: x.day, date: x.date || x.dateShort, where: x.where, current: !!x.current, sessions: {} }; for (const k of Object.keys(x.sessions)) rounds[x.round].sessions[k] = { label: x.sessions[k].label, who: x.sessions[k].who, cap: x.sessions[k].cap, fam: {} }; }
  for (const r of await rows()) {
    const Rd = rounds[roundOf(r).round], se = Rd && Rd.sessions[s(r["Session"])]; if (!se || !se.fam) continue;
    const key = last9(r["Mobile"]) || "row" + r._row, f = se.fam[key] = se.fam[key] || { parent: "", mob: "", email: "", paid: 0, cancelled: false, kids: {}, at: "" };
    if (/cancel|refund/i.test(s(r["Notes"]))) f.cancelled = true;
    const pn = (s(r["Parent first"]) + " " + s(r["Parent last"])).trim(); if (pn) f.parent = pn; if (r["Mobile"]) f.mob = s(r["Mobile"]); if (r["Email"]) f.email = s(r["Email"]);
    if (/payment/i.test(s(r["Source"]))) { f.online = (f.online || 0) + (Number(r["Places"]) || 1); if (isIso(r["At"])) f.at = dMMM(r["At"]); }
    if (/hub booking/i.test(s(r["Source"]))) { f.hubp = (f.hubp || 0) + (Number(r["Places"]) || 1); if (/to pay/i.test(s(r["Source"]))) f.toPay = true; if (/link sent/i.test(s(r["Source"]))) f.linkSent = true; }
    f.paid = f.online || f.hubp || 0; if (f.online) f.toPay = false;
    f.key = key;
    const st = s(r["Student"]).trim(); if (st) st.split(/\s*[,;&]\s*|\s+and\s+/).filter(Boolean).forEach((n) => { f.kids[n.toLowerCase()] = { name: n, age: s(r["Age"]), belt: s(r["Belt"]), school: s(r["School"]), notes: /cancel|refund/i.test(s(r["Notes"])) ? "" : s(r["Notes"]) }; });
  }
  const out = Object.values(rounds).map((R) => {
    for (const sk of Object.keys(R.sessions)) {
      const se = R.sessions[sk], fams = Object.values(se.fam ?? {}).filter((f) => !f.cancelled && (f.paid || Object.keys(f.kids).length));
      const students: Row[] = [], waiting: Row[] = [], unpaid: Row[] = [];
      for (const f of fams) { const kids = Object.values(f.kids);
        for (const kd of kids) students.push({ name: kd.name, age: kd.age, belt: kd.belt, school: kd.school, notes: kd.notes, parent: f.parent, mob: f.mob, paid: !!f.paid && !f.toPay, toPay: !!f.toPay, linkSent: !!f.linkSent, fam: f.key });
        if (f.paid && f.paid > kids.length) waiting.push({ parent: f.parent, mob: f.mob, places: f.paid - kids.length, at: f.at }); }
      se.students = students.sort((a, b) => s(a.name).localeCompare(s(b.name))); se.waiting = waiting; se.unpaid = unpaid;
      se.booked = fams.reduce((n, f) => n + (f.paid ? Math.max(f.paid, Object.keys(f.kids).length) : 0), 0);
      delete se.fam;
    }
    return R;
  }).sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || s(b.day).localeCompare(s(a.day)));
  return { ok: true, rounds: out, schools: SCHOOLS, round: PREP.round };
}
