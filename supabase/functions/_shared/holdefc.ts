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
      students: kids.map((m) => ({ name: s(m["Student"]), groups: s(m["Groups"]), last: s(m["Last attended"]), ref: s(m["Reference"]), age: s(m["Age"]), picked: found.includes(m) })),
      nextInvoice: inv, nextAmount: s(kids.find((m) => s(m["Next invoice"]) === inv)?.["Next amount"]), overdue: kids.reduce((a, m) => a + (Number(m["Overdue"]) || 0), 0),
      prior,
    };
  });
  return { ok: true, at, items };
}
