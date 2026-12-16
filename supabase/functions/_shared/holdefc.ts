// 11 Dec 2026 (Tate): fill the hold request form from a student's EFC profile. Staff type a name or mobile, or paste the
// EFC profile link (or the member reference, e.g. AU-023-0022); the family comes from AMA OS's saved copy of EFC
// (efc_school_<School>, refreshed by the scheduled pull), with their other children, next payment and earlier holds.
// Read only: nothing is written to EFC.
import { sql } from "./amaos.ts";
import { rows } from "./holds.ts";
import { day } from "./flows.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const low = (v: unknown) => s(v).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export async function holdEfcFind(q0: unknown) {
  const q = s(q0); if (q.length < 3) return { ok: true, items: [] };
  const hit = await sql`select key, data from ama_os.cache where key like 'efc_school_%'`;
  if (!hit.length) return { ok: false, error: "AMA OS has no copy of EFC yet. Fill the form in by hand." };
  let all: Row[] = [], at = "";
  for (const h of hit) { const d = h.data as { at: string; rows: Row[] }; all = all.concat(d.rows); if (!at || d.at < at) at = d.at; }

  const uuid = (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(q) ?? [])[0]?.toLowerCase() ?? "";
  const ref = (/AU-\d+-\d+/i.exec(q) ?? [])[0]?.toUpperCase() ?? "";
  const qd = q.replace(/\D/g, ""), qn = low(q.replace(/https?:\S+/g, "")), toks = qn.split(" ").filter(Boolean);
  const match = (m: Row) => {
    if (uuid) return s(m["Member ID"]).toLowerCase() === uuid;
    if (ref) return s(m["Reference"]).toUpperCase() === ref;
    if (qd.length >= 6 && !toks.some((t) => /[a-z]/.test(t))) return last9(m["Mobile"]).includes(qd.length > 9 ? qd.slice(-9) : qd.replace(/^0/, ""));
    if (!toks.length) return false;
    const hay = " " + low(m["Student"]) + " | " + low(m["Parent"]) + " " + low(m["Email"]);
    return toks.every((t) => hay.includes(" " + t));
  };
  const found = all.filter(match);

  // one family per mobile (falls back to parent name); siblings at any school join their family
  const famKey = (m: Row) => last9(m["Mobile"]) || "p:" + low(m["Parent"]) + "|" + s(m["School"]);
  const keys = [...new Set(found.map(famKey))].slice(0, 8);
  const holds = keys.length ? await rows() : [];
  const items = keys.map((k) => {
    const kids = all.filter((m) => famKey(m) === k), p = kids.find((m) => s(m["Parent"])) ?? kids[0];
    const parent = s(p["Parent"]), nm = parent.split(/\s+/);
    const inv = kids.map((m) => s(m["Next invoice"])).filter(Boolean).sort()[0] ?? "";
    const schools = [...new Set(kids.map((m) => s(m["School"])))];
    const m9 = k.startsWith("p:") ? "" : k;
    const prior = m9 ? holds.filter((h) => last9(h["Mobile"]) === m9 && !/declin|no freeze needed|withdrawn/i.test(s(h["Status"])))
      .map((h) => ({ id: s(h["Request ID"]), start: day(h["Freeze starts"]), end: day(h["Freeze ends"]), weeks: s(h["Weeks"]), reason: s(h["Reason"]), status: s(h["Status"]) }))
      .sort((a, b) => b.start.localeCompare(a.start)) : [];
    return {
      first: nm[0] ?? "", last: nm.slice(1).join(" "), mobile: s(p["Mobile"]), email: s(kids.find((m) => s(m["Email"]))?.["Email"]),
      school: schools[0] ?? "", schools,
      students: kids.map((m) => ({ id: s(m["Member ID"]), school: s(m["School"]), next: s(m["Next invoice"]), amt: s(m["Next amount"]), name: s(m["Student"]), groups: s(m["Groups"]), last: s(m["Last attended"]), ref: s(m["Reference"]), age: s(m["Age"]), picked: found.includes(m) })),
      nextInvoice: inv, nextAmount: s(kids.find((m) => s(m["Next invoice"]) === inv)?.["Next amount"]), overdue: kids.reduce((a, m) => a + (Number(m["Overdue"]) || 0), 0),
      prior,
    };
  });
  if (items.length && items.length <= 3) { await efcFillNext(items.flatMap((f) => f.students as Row[])); // 17 Dec 2026: next payment from EFC itself when the copy has none
    for (const f of items as Row[]) if (!f.nextInvoice) { const k = (f.students as Row[]).filter((x) => s(x.next)).sort((p, q) => s(p.next).localeCompare(s(q.next)))[0]; if (k) { f.nextInvoice = s(k.next); f.nextAmount = s(k.amt); } } }
  return { ok: true, at, items };
}

/** 16 Dec 2026 (Tate: "you have to pick an invoice"): the family's coming EFC payments, so a hold starts on a payment date. The next
 *  payment comes from the saved EFC copy; how often they pay is worked out from each student's recent EFC payments (weekly,
 *  fortnightly or monthly). Read only. Kept for 6 hours per member. */
/** 17 Dec 2026 (Tate: "next payment stuff isn't working"): EFC's roster leaves the next invoice date out for about a third of students
 *  (366 who trained this month). For those, one student's payment details are read from EFC itself: an unpaid invoice still to come,
 *  a subscription's next date, or else the next date on their usual cycle after their last payment. Read only. Kept 6 hours per member. */
const DAY = /^\d{4}-\d{2}-\d{2}/;
const arrOf = (b: unknown) => (Array.isArray(b) ? b : ((b as Row)?.records ?? (b as Row)?.items ?? (b as Row)?.data ?? (b as Row)?.subscriptions ?? (b as Row)?.invoices ?? [])) as Row[];
export async function efcPayInfo(school: string, id: string, depth = 0): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !school) return { every: 0, n: 0 };
  const ck = "efcpay5_" + id + (depth ? "_d" : ""); // v2: the cycle guess fixed
  const hit = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '6 hours'`;
  if (hit.length) return hit[0].data as Row;
  const { efcGet, efcLoc } = await import("./efc.ts");
  const today = new Date(Date.now() + 10 * 3600e3).toISOString().slice(0, 10), base = `/version/1/locations/${await efcLoc(school)}/members/${id}`;
  const [pay, inv, sub] = await Promise.all([efcGet(school, base + "/payments?limit=12"), efcGet(school, base + "/invoices?limit=10"), efcGet(school, base + "/subscriptions")].map((p) => p.catch(() => ({ code: -1, body: null }))));
  // how often: the gaps between their recent payments
  const days = [...new Set(arrOf(pay.body).filter((p) => !/fail|cancel|void|declin/i.test(s(p.status))).map((p) => s(p.dateDue || p.dueDate || p.dateProcessed || p.date || p.created).slice(0, 10)).filter((d) => DAY.test(d)))].sort();
  const gaps: number[] = []; for (let i = 1; i < days.length; i++) gaps.push(Math.round((new Date(days[i]).getTime() - new Date(days[i - 1]).getTime()) / 864e5));
  const g = gaps.length ? gaps.sort((a, c) => a - c)[Math.floor(gaps.length / 2)] : 0;
  let every: number | string = g >= 26 && g <= 33 ? "month" : g >= 12 && g <= 16 ? 14 : g >= 5 && g <= 9 ? 7 : 0;
  const cands: { d: string; a: number; src: string }[] = [];
  // an invoice still to be paid, due today or later
  for (const v of arrOf(inv.body)) { const d = s(v.dateDue || v.dueDate || v.date).slice(0, 10); if (!DAY.test(d) || d < today) continue;
    if (/paid|void|cancel|written/i.test(s(v.status)) && !/unpaid|part/i.test(s(v.status))) continue;
    cands.push({ d, a: Number(v.amountOutstanding ?? v.amountDue ?? v.amount ?? v.total) || 0, src: "invoice" }); }
  // a live subscription's next date (any field named next...)
  for (const v of arrOf(sub.body)) { if (/cancel|ended|expired|suspend/i.test(s(v.status))) continue;
    for (const [k, x] of Object.entries(v)) { const d = s(x).slice(0, 10); if (/next/i.test(k) && DAY.test(d) && d >= today) cands.push({ d, a: Number(v.followingPaymentAmount ?? v.amount ?? v.paymentAmount ?? v.recurringAmount) || 0, src: "subscription" }); } }
  // else: the next date on their cycle after the last payment
  const last = days[days.length - 1] ?? "";
  const recent = last && (Date.now() - new Date(last + "T12:00:00Z").getTime()) / 864e5 <= (every === "month" ? 45 : Number(every) * 2 + 3); // 17 Dec 2026: only a family still paying (a 2016 payment gave 2021 dates)
  if (!cands.length && every && recent) { const d = new Date(last + "T12:00:00Z"); for (let i = 0; i < 60 && d.toISOString().slice(0, 10) < today; i++) { if (every === "month") d.setUTCMonth(d.getUTCMonth() + 1); else d.setUTCDate(d.getUTCDate() + Number(every)); }
    const lastAmt = Number(arrOf(pay.body).map((p) => p.amount ?? p.amountPaid ?? p.total).find((a) => Number(a) > 0)) || 0;
    if (d.toISOString().slice(0, 10) >= today && d.getTime() - Date.now() < 40 * 864e5) cands.push({ d: d.toISOString().slice(0, 10), a: lastAmt, src: "cycle" }); }
  cands.sort((p, q) => p.d.localeCompare(q.d));
  // 17 Dec 2026 (Tate: "another account pays"): nothing on this student, so look at the others in the household (EFC's exact
  // email and telephone look-ups, the same parent), and take the next payment from the account that pays
  let payer = "", payerId = "";
  if (!cands.length && !depth) {
    const mb = ((await efcGet(school, base).catch(() => ({ code: -1, body: null }))).body ?? {}) as Row, loc = await efcLoc(school);
    const qs = [s(mb.email) ? "email=" + encodeURIComponent(s(mb.email)) : "", ...[mb.telephoneMobile, mb.telephoneHome].map(s).filter((t) => t.replace(/\D/g, "").length >= 8).map((t) => "telephone=" + encodeURIComponent(t))].filter(Boolean);
    const others = new Map<string, string>();
    for (const q of qs.slice(0, 3)) { const r = await efcGet(school, `/version/1/locations/${loc}/members/query?${q}&pageSize=20`).catch(() => ({ code: -1, body: null }));
      for (const o of arrOf(r.body)) { const oid = s(o.id); if (oid && oid !== id && !others.has(oid)) others.set(oid, [s(o.firstName), s(o.lastName)].filter(Boolean).join(" ")); } }
    for (const [oid, nm] of [...others].slice(0, 5)) { const o = await efcPayInfo(school, oid, 1).catch(() => null);
      if (o && s(o.next)) { cands.push({ d: s(o.next), a: Number(o.amt) || 0, src: "payer" }); payer = nm; payerId = oid; if (!every && o.every) every = o.every as number | string; break; } }
    console.log("efc payer: " + others.size + " others in the household, " + (payer ? "found the payer" : "none paying"));
  }
  const out: Row = { every, n: days.length, last, next: cands[0]?.d ?? "", amt: cands[0]?.a || "", src: cands[0]?.src ?? "", payer, payerId, codes: [pay.code, inv.code, sub.code].join(",") };
  if (!(await sql`select 1 from ama_os.cache where key = 'efcpay_shape'`).length) { // once: what EFC's answers look like (field names only, no values)
    const keys = (b: unknown) => Object.keys(arrOf(b)[0] ?? {}).join(" ");
    console.log("efcpay shape: payments [" + keys(pay.body) + "] invoices [" + keys(inv.body) + "] subscriptions [" + keys(sub.body) + "] codes " + out.codes);
    await sql`insert into ama_os.cache (key, data, at) values ('efcpay_shape', ${sql.json({ pay: keys(pay.body), inv: keys(inv.body), sub: keys(sub.body) } as never)}, now()) on conflict (key) do nothing`; }
  if (pay.code === 200 || inv.code === 200 || sub.code === 200) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}
/** Fill in the next payment for students the saved EFC copy has none for (at most `max`, looked up together). */
export async function efcFillNext(list: Row[], max = 6) {
  const need = list.filter((x) => !s(x.next) && /^[0-9a-f-]{36}$/i.test(s(x.id)) && s(x.school)).slice(0, max);
  await Promise.all(need.map(async (x) => { try { const i = await efcPayInfo(s(x.school), s(x.id)); if (i.next) { x.next = s(i.next); if (!s(x.amt)) x.amt = i.amt ?? ""; x.nextFrom = s(i.src); if (i.payerId) { x.payerId = s(i.payerId); x.payer = s(i.payer); } } } catch (e) { console.log("efcFillNext " + String((e as Error)?.message ?? e).slice(0, 100)); } }));
  return list;
}

export async function holdEfcInvoices(list0: unknown) {
  const list = (Array.isArray(list0) ? list0 as Row[] : []).filter((x) => /^[0-9a-f-]{36}$/i.test(s(x.id)) && s(x.school)).slice(0, 6);
  const out: Row[] = [];
  await Promise.all(list.map(async (x) => {
    let cyc: Row; try { cyc = await efcPayInfo(s(x.school), s(x.id)); } catch (e) { cyc = { every: 0, n: 0, error: String((e as Error)?.message ?? e).slice(0, 100) }; }
    out.push({ id: s(x.id), name: s(x.name), ...cyc, next: s(x.next) || s(cyc.next), amt: s(x.amt) || s(cyc.amt), payerId: !s(x.next) || s(x.next) === s(cyc.next) ? s(cyc.payerId) : "" });
  }));
  // the dates: from each student's next payment, on their cycle (8 payments)
  const dates = new Map<string, { date: string; amt: number; who: string[] }>();
  const counted = new Set<string>(); // 17 Dec 2026: one account paying for two children is one payment, not two
  const add = (d: string, a: number, who: string, pid = "") => { const e = dates.get(d) ?? { date: d, amt: 0, who: [] }; if (!pid || !counted.has(pid + d)) e.amt += a; if (pid) counted.add(pid + d); if (!e.who.includes(who)) e.who.push(who); dates.set(d, e); };
  for (const m of out) {
    const n = s(m.next); if (!/^\d{4}-\d{2}-\d{2}$/.test(n)) continue; const a = Number(m.amt) || 0, first = s(m.name).split(" ")[0];
    for (let k = 0; k < (m.every ? 8 : 1); k++) {
      const d = new Date(n + "T12:00:00Z"); if (m.every === "month") d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + k * Number(m.every));
      add(d.toISOString().slice(0, 10), a, first, s(m.payerId));
    }
  }
  const every = [...new Set(out.map((m) => m.every).filter(Boolean))];
  console.log("holdinv: " + (Array.isArray(list0) ? list0.length : -1) + " asked, " + list.length + " usable, " + out.map((m) => String(m.every) + (m.error ? " err " + m.error : "")).join("; "));
  return { ok: true, members: out, every: every.length === 1 ? every[0] : every.length ? "mixed" : 0, invoices: [...dates.values()].sort((a, c) => a.date.localeCompare(c.date)).slice(0, 10) };
}
