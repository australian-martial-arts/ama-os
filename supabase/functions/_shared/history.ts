// 8 Dec 2026 (Mark): hold and cancellation history, and membership changes, read by AMA OS (hub reqHistory_ and mcList_).
// Records are AMA OS's own hold/cancel records (with changes not yet copied to the hub), in the hub sheet's order.
import { AU } from "./au.ts";
import { rows } from "./holds.ts";
import { sheetOrder } from "./wave2.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "");
const D = (v: unknown) => { if (!v) return null; const d = new Date(s(v)); return isNaN(d.getTime()) ? null : d; };
const fmtY = (v: unknown) => { const d = D(v); if (!d) return v ? s(v) : ""; const day = /^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? new Date(s(v) + "T12:00:00+11:00") : d; return AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(day).replace(/,/g, ""); };
const ym = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(d);
const pretty = (m: unknown) => { const d = s(m).replace(/\D/g, "").slice(-9); return d.length === 9 ? "0" + d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : s(m); };

export async function reqHistory(b: Row) {
  const type = b.type === "hold" ? "hold" : "cancel";
  const all = type === "hold" ? await sheetOrder(await rows("holds", "Holds"), "Holds", "Request ID") : await sheetOrder(await rows("cancellations", "Cancellations"), "Cancellations", "Request ID");
  const list0 = all.filter((r) => s(r["Request ID"]));
  const mode = s(b.mode || "recent"), q = s(b.q).toLowerCase().trim(), qd = q.replace(/\D/g, "").replace(/^0/, "").replace(/^61/, "");
  const months: Record<string, number> = {}; list0.forEach((r) => { const d = D(r["Logged at"]); if (d) months[ym(d)] = (months[ym(d)] || 0) + 1; });
  const cut = Date.now() - 30 * 864e5;
  const list = list0.filter((r) => {
    const d = D(r["Logged at"]);
    if (mode === "search") { if (!q) return false; const hay = [r["Request ID"], r["Account holder"], r["Students"], r["Email"], r["Parent email"], r["Trains at"]].map(s).join(" ").toLowerCase(); const mob = s(r["Mobile"]).replace(/\D/g, ""); return hay.includes(q) || (qd.length >= 6 && mob.includes(qd)); }
    if (mode === "month") return !!d && ym(d) === s(b.month);
    return [r["Logged at"], r["Signed at"], r["EFC actioned at"]].some((x) => { const dd = D(x); return !!dd && dd.getTime() >= cut; });
  });
  list.sort((a, c) => (D(c["Logged at"])?.getTime() || 0) - (D(a["Logged at"])?.getTime() || 0));
  const tally = (k: string) => { const o: Record<string, number> = {}; list.forEach((r) => { const v = s(r[k]).trim() || "Not recorded"; o[v] = (o[v] || 0) + 1; }); return o; };
  const items = list.slice(0, 300).map((r) => {
    const pk = Object.keys(r).find((k) => /pdf/i.test(k));
    return { id: s(r["Request ID"]), status: s(r["Status"]), holder: s(r["Account holder"]), mobile: r["Mobile"] ? pretty(r["Mobile"]) : "", email: s(r["Email"] || r["Parent email"]),
      students: s(r["Students"]), school: s(r["Trains at"]), reason: s(r["Reason"]), words: s(r["In their words"]).slice(0, 500), logged: fmtY(r["Logged at"]), takenBy: s(r["Taken by"]),
      approvedBy: s(r["Approved by"]), signed: fmtY(r["Signed at"]), efc: fmtY(r["EFC actioned at"]), efcBy: s(r["EFC actioned by"]), pdf: pk ? s(r[pk]) : "", notes: s(r["Notes"]).slice(0, 400),
      lastClass: fmtY(r["Last class"]), noticeEnds: fmtY(r["Notice ends"]), complaint: s(r["Complaint"]), exitRating: s(r["Exit rating"]), exitFeedback: s(r["Exit feedback"]).slice(0, 300), rejoined: s(r["Rejoined"]),
      starts: fmtY(r["Freeze starts"]), ends: fmtY(r["Freeze ends"]), weeks: s(r["Weeks"]) };
  });
  return { ok: true, type, mode, total: list.length, items, bySchool: tally("Trains at"), byReason: tally("Reason"), months: Object.keys(months).sort().reverse().map((m) => ({ m, n: months[m] })) };
}

export async function mcList(b: Row, tab: Tab) {
  const m9 = s(b.mobile).replace(/\D/g, "").length >= 9 ? s(b.mobile).replace(/\D/g, "").slice(-9) : "";
  const r9 = (v: unknown) => { const d = s(v).replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
  const fmt = (v: unknown) => { const d = D(v); if (!d) return ""; const day = /^\d{4}-\d{2}-\d{2}$/.test(s(v)) ? new Date(s(v) + "T12:00:00+11:00") : d; return AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(day).replace(/,/g, ""); };
  const items = (await tab("Membership changes", "Request ID")).filter((r) => !m9 || r9(r["Mobile"]) === m9).map((r) => ({ id: s(r["Request ID"]), status: s(r["Status"]), holder: s(r["Account holder"]), current: s(r["Current membership"]), next: s(r["New membership"]),
    starts: fmt(r["Starts"]), price: s(r["New price"]), billing: s(r["Billing"]), signed: !!s(r["Signed at"]) })).reverse();
  return { ok: true, items };
}

// ---------------- Cancellations done (hub cxDone_) and the family lookup on the cancellation form (cxLookup_) ----------------
import { AU } from "./au.ts";
import { day } from "./wave1.ts";
const dText = (d: Date | null) => d ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d).replace(/,/g, "") : "";
const asDate = (v: unknown) => { const t = s(v).trim(); if (!t) return null; if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return new Date(t + "T12:00:00+11:00"); const d = new Date(t); return isNaN(d.getTime()) ? null : d; };
export async function cxDone(me: { first: string }) {
  const can = ["mark", "sarah", "busra"].includes(me.first), cut = Date.now() - 60 * 864e5, out: Row[] = [];
  for (const v of await sheetOrder(await rows("cancellations", "Cancellations"), "Cancellations", "Request ID")) {
    const st = s(v["Status"]), efc = s(v["EFC actioned at"]), logged = s(v["Logged at"]), stayed = /^saved|withdrawn/i.test(st);
    if (!efc && !stayed) continue;
    const when = efc ? asDate(efc) : (logged ? asDate(logged) : null); if (!when || when.getTime() < cut) continue;
    out.push({ id: v["Request ID"], holder: v["Account holder"], students: v["Students"], loc: v["Trains at"], outcome: stayed ? (/withdrawn/i.test(st) ? "Stayed (withdrew notice)" : "Stayed: " + st.replace(/^saved - /i, "")) : "Done in EFC",
      by: stayed ? s(v["Taken by"]) : s(v["EFC actioned by"]), when: dText(when), t: when.getTime(), lastClass: s(v["Last class"]) ? dText(asDate(v["Last class"])) : "" });
  }
  out.sort((a, b) => Number(b.t) - Number(a.t));
  return { ok: true, items: out.slice(0, 80), canApprove: can };
}
export async function cxLookup(b: Row, tab: Tab) {
  const want = s(b.mobile).replace(/\D/g, "").slice(-9); if (want.length !== 9) return { ok: true, found: false };
  const rs = (await tab("Enrolments", "Contact ID")).filter((r) => s(r["Mobile"]).replace(/\D/g, "").slice(-9) === want); if (!rs.length) return { ok: true, found: false };
  let joined = ""; rs.forEach((r) => { const d = day(r["Enrolled date"]); if (d && (!joined || d < joined)) joined = d; });
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const months = joined ? Math.floor((new Date(today + "T12:00:00Z").getTime() - new Date(joined + "T12:00:00Z").getTime()) / (864e5 * 30.44)) : null;
  const uniq = (a: string[]) => a.filter((x, i) => x && a.indexOf(x) === i);
  return { ok: true, found: true, joined, joinedText: joined ? dText(new Date(joined + "T12:00:00+11:00")) : "", months, under12: months !== null && months < 12,
    students: uniq(rs.map((r) => s(r["Student name"]).trim())).join(", "), location: s(rs[0]["Location"]),
    promos: uniq(rs.map((r) => s(r["Promotion"]).trim()).filter((p) => p && p !== "None")).join(", "), packages: uniq(rs.map((r) => s(r["Package"]).trim())).join(", ") };
}
