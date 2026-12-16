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
  return { ok: true, at, items };
}

/** 16 Dec 2026 (Tate: "you have to pick an invoice"): the family's coming EFC payments, so a hold starts on a payment date. The next
 *  payment comes from the saved EFC copy; how often they pay is worked out from each student's recent EFC payments (weekly,
 *  fortnightly or monthly). Read only. Kept for 6 hours per member. */
export async function holdEfcInvoices(list0: unknown) {
  const { efcGet, efcLoc } = await import("./efc.ts");
  const list = (Array.isArray(list0) ? list0 as Row[] : []).filter((x) => /^[0-9a-f-]{36}$/i.test(s(x.id)) && s(x.school)).slice(0, 6);
  const out: Row[] = [];
  await Promise.all(list.map(async (x) => {
    const id = s(x.id), ck = "efcinv_" + id;
    const hit = await sql`select data from ama_os.cache where key = ${ck} and at > now() - interval '6 hours'`;
    let cyc = hit.length ? (hit[0].data as Row) : null;
    if (!cyc) {
      try {
        const r = await efcGet(s(x.school), `/version/1/locations/${await efcLoc(s(x.school))}/members/${id}/payments?limit=12`), b = r.body as Row | Row[];
        const arr = (Array.isArray(b) ? b : ((b as Row)?.records ?? (b as Row)?.items ?? [])) as Row[];
        const days = [...new Set(arr.filter((p) => !/fail|cancel|void/i.test(s(p.status))).map((p) => s(p.dateDue || p.dueDate || p.dateProcessed || p.date || p.created).slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
        const gaps: number[] = []; for (let i = 1; i < days.length; i++) gaps.push(Math.round((new Date(days[i]).getTime() - new Date(days[i - 1]).getTime()) / 864e5));
        const g = gaps.length ? gaps.sort((a, c) => a - c)[Math.floor(gaps.length / 2)] : 0;
        cyc = { every: g >= 26 && g <= 33 ? "month" : g >= 12 && g <= 16 ? 14 : g >= 5 && g <= 9 ? 7 : 0, n: days.length, last: days[days.length - 1] ?? "" };
        await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(cyc as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
      } catch (e) { cyc = { every: 0, n: 0, error: String((e as Error)?.message ?? e).slice(0, 100) }; }
    }
    out.push({ id, name: s(x.name), next: s(x.next), amt: s(x.amt), ...cyc });
  }));
  // the dates: from each student's next payment, on their cycle (8 payments)
  const dates = new Map<string, { date: string; amt: number; who: string[] }>();
  const add = (d: string, a: number, who: string) => { const e = dates.get(d) ?? { date: d, amt: 0, who: [] }; e.amt += a; if (!e.who.includes(who)) e.who.push(who); dates.set(d, e); };
  for (const m of out) {
    const n = s(m.next); if (!/^\d{4}-\d{2}-\d{2}$/.test(n)) continue; const a = Number(m.amt) || 0, first = s(m.name).split(" ")[0];
    for (let k = 0; k < (m.every ? 8 : 1); k++) {
      const d = new Date(n + "T12:00:00Z"); if (m.every === "month") d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + k * Number(m.every));
      add(d.toISOString().slice(0, 10), a, first);
    }
  }
  const every = [...new Set(out.map((m) => m.every).filter(Boolean))];
  console.log("holdinv: " + (Array.isArray(list0) ? list0.length : -1) + " asked, " + list.length + " usable, " + out.map((m) => String(m.every) + (m.error ? " err " + m.error : "")).join("; "));
  return { ok: true, members: out, every: every.length === 1 ? every[0] : every.length ? "mixed" : 0, invoices: [...dates.values()].sort((a, c) => a.date.localeCompare(c.date)).slice(0, 10) };
}
