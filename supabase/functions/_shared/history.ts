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
    starts: fmt(r["Starts"]), price: s(r["New price"]), billing: s(r["Billing"]), signed: !!s(r["Signed at"]),
    loc: s(r["Trains at"]), students: s(r["Students"]), mobile: r9(r["Mobile"]) ? "0" + r9(r["Mobile"]) : "", by: s(r["Taken by"]), logged: fmt(r["Logged at"]), signedAt: fmt(r["Signed at"]), reason: s(r["Reason"]) })).reverse(); // 11 Dec 2026: school, students, mobile, who and when for the Membership changes screen
  return { ok: true, items };
}

// ---------------- Cancellations done (hub cxDone_) and the family lookup on the cancellation form (cxLookup_) ----------------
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

// ---------------- Record a hold already set up in EFC (hub holdRecord_). Dates only; nothing is sent to the family. ----------------
import { writeRecord } from "./holds.ts";
export async function holdRecord(me: { name: string }, hubRole: string, b: Row, tab: Tab) {
  if (/^instructor$/i.test(hubRole)) return { ok: false, error: "Not available on the instructor view." };
  const ymdOf = (v: unknown) => { const t = s(v).trim(); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0]; const d = new Date(t); return t && !isNaN(d.getTime()) ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d) : ""; };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const end = ymdOf(b.end); if (!end) return { ok: false, error: "Pick the date they come back." };
  if (end < today) return { ok: false, error: "That date has passed. Pick the date they come back." };
  const start = ymdOf(b.start) || today;
  let mobile = s(b.mobile), holder = s(b.holder).trim(), students = s(b.students).trim(), loc = s(b.loc).trim(), email = s(b.email).trim();
  const want = s(b.rows).split(",").map(Number).filter((n) => n > 1);
  if (want.length) {
    const abs = await tab("Absentees", "_row"), names: string[] = [];
    for (const r of want) { const v = abs.find((x) => x._row === r); if (!v) continue; const H = Object.keys(v), col = (re: RegExp) => H.find((h) => re.test(h));
      const cF = col(/^first/i), cL = col(/^last name|^surname|^last$/i), cM = col(/^mobile/i), cE = col(/^email/i), cS = col(/^school/i), cN = col(/^notes/i);
      if (cF) names.push((s(v[cF]) + " " + (cL ? s(v[cL]) : "")).trim());
      if (!mobile && cM) mobile = s(v[cM]); if (!email && cE) email = s(v[cE]); if (!loc && cS) loc = s(v[cS]);
      if (!holder && cN) { const m = /Parent:\s*([^|]*)/i.exec(s(v[cN])); let p = m ? m[1].trim() : ""; if (p && !p.includes(" ")) p = p.replace(/([a-z])([A-Z])/g, "$1 $2"); holder = p; } }
    if (!students) students = names.filter(Boolean).join(", ");
  }
  const m9 = mobile.replace(/\D/g, "").slice(-9); if (m9.length !== 9) return { ok: false, error: "No mobile number for this family, so the hold cannot be matched. Add it in EFC first." };
  const now = new Date(), stampNow = { $date: now.toISOString() }, p = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, ...o }).format(now);
  const id = "HOLD-OLD-" + p({ year: "2-digit" }) + p({ month: "2-digit" }) + p({ day: "2-digit" }) + new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now).replace(/:/g, "");
  const dm = AU({ timeZone: TZ, day: "numeric", month: "short" }).format(now);
  await writeRecord("Holds", "holds", id, { "Request ID": id, "Logged at": stampNow, Status: "Active (set up before the hub)", "Account holder": holder || "Family", Mobile: "0" + m9, Email: email, Students: students, "Trains at": loc,
    Reason: "Hold set up before the hub", "Freeze starts": { $day: start }, "Freeze ends": { $day: end }, "Taken by": me.name, "EFC actioned at": stampNow, "EFC actioned by": "Already in EFC",
    Notes: "Recorded in the hub by " + me.name + " on " + dm + ". Set up the old way, no agreement on file." + (b.note ? " " + s(b.note).slice(0, 200) : "") }, me.name, "add");
  const endText = AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(end + "T12:00:00+11:00")).replace(/,/g, "");
  return { ok: true, text: (students || "Family") + " on hold until " + endText + ".", native: true };
}

// ---------------- Holds report (hub holdReport_): who is back in class after a hold ----------------
// Attendance comes from AMA OS's own EFC copy (refreshed through the day) plus the EFC live tab, newest date wins; the hub used
// its overnight EFC students tab, so AMA OS can show a family back in class sooner.
export async function holdReport(me: { first: string }, tab: Tab) {
  if (!["mark", "sarah"].includes(me.first)) return { ok: false, error: "Only Mark and Sarah can see the holds report." };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), DMS = 864e5, dd = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / DMS);
  const fmt = (d: string) => d ? AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
  const key = (x: unknown) => s(x).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim();
  const att: Record<string, string> = {}; let pulled = "", latest = "";
  const put = (k: string, la: string) => { if (!k) return; if (la && (!latest || la > latest)) latest = la; if (!(k in att) || (la && (!att[k] || la > att[k]))) att[k] = la; };
  for (const h of await sql`select data from ama_os.cache where key like 'efc_school_%'`) { const d = h.data as { at: string; rows: Row[] }; if (!pulled || d.at > pulled) pulled = d.at; d.rows.forEach((r) => put(key(r["Student"]), day(r["Last attended"]))); }
  (await tab("EFC live", "Student")).forEach((r) => put(key(r["Student"]), day(r["Last attended"])));
  const cut90 = Date.now() - 90 * DMS, logs = (await tab("Contact log", "Key")).map((r) => ({ t: new Date(s(r["At"])).getTime(), k: s(r["Key"]), f: s(r["Family"]), by: s(r["By"]), ty: s(r["Type"]), n: s(r["Note"]).slice(0, 300) }))
    .filter((r) => r.k && !isNaN(r.t) && r.t >= cut90).map((r) => ({ ...r, w: AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(r.t)).replace(/,/g, "").replace(/\s?(am|pm)$/i, (x) => " " + x.trim().toUpperCase()) }));
  const out: Row[] = [];
  for (const v of await sheetOrder(await rows("holds", "Holds"), "Holds", "Request ID")) {
    const id = s(v["Request ID"]), st = s(v["Status"]); if (!id || /declin|awaiting|no freeze needed/i.test(st) || s(v["Extended by"])) continue;
    const sd = day(v["Freeze starts"]), ed = day(v["Freeze ends"]); if (!sd || !ed || sd > today) continue;
    const endsIn = dd(ed, today); if (endsIn < -42) continue;
    const holder = s(v["Account holder"]).trim(), hk = holder.toLowerCase(), sMs = new Date(sd + "T00:00:00+11:00").getTime(), eMs = new Date(ed + "T00:00:00+11:00").getTime();
    const cs = logs.filter((r) => (r.k === "h:" + id || (hk && r.f.toLowerCase().trim() === hk)) && r.t >= sMs - 3 * DMS && !/^Fact-finding/.test(r.ty)).sort((a, b) => b.t - a.t);
    const nearEnd = cs.filter((r) => r.t >= eMs - 10 * DMS);
    const kids = s(v["Students"]).split(/\s*,\s*|\s+and\s+|\s*&\s*/).map((x) => x.trim()).filter(Boolean).map((n) => { const k = key(n), la = att[k] || ""; return { n, la: la ? fmt(la) : "", back: !!(la && endsIn < 0 && la >= ed), known: k in att }; });
    const back = kids.some((k) => k.back), stage = endsIn > 14 ? "on" : endsIn >= 0 ? "soon" : back ? "back" : "notback";
    out.push({ id, holder, mobile: s(v["Mobile"]) ? (() => { const d = s(v["Mobile"]).replace(/\D/g, "").slice(-9); return d.length === 9 ? "0" + d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : s(v["Mobile"]); })() : "",
      loc: s(v["Trains at"]), reason: s(v["Reason"]), start: fmt(sd), end: fmt(ed), endsIn, stage, ext: s(v["Extends"]), by: s(v["Taken by"]),
      efc: s(v["EFC actioned at"]) ? fmt(day(v["EFC actioned at"])) + (s(v["EFC actioned by"]) ? " by " + s(v["EFC actioned by"]) : "") : "",
      resumed: s(v["Resumed at"]) ? fmt(day(v["Resumed at"])) + (s(v["Resumed by"]) ? " by " + s(v["Resumed by"]) : "") : "",
      kids, n: cs.length, nearEnd: nearEnd.length, contacts: cs.slice(0, 4).map((r) => ({ w: r.w, by: r.by, ty: r.ty, n: r.n.slice(0, 140) })) });
  }
  const ord: Record<string, number> = { notback: 0, soon: 1, back: 2, on: 3 };
  out.sort((a, b) => ord[s(a.stage)] - ord[s(b.stage)] || Number(a.endsIn) - Number(b.endsIn));
  const hm = (d: Date) => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, "").toUpperCase();
  return { ok: true, rows: out, pulled: pulled ? fmt(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(pulled))) + " " + hm(new Date(pulled)) : "", latest: latest ? fmt(latest) : "", at: hm(new Date()) };
}
import { sql } from "./amaos.ts";
