// 17 Dec 2026 (Tate): whose hold is it? A hold Mady logs but Sarah deals with counts as Sarah's. Each hold is credited to:
//   1. "Done by" (picked on the hold form, or changed on the dashboard; kept in ama_os.hold_done_by), else
//   2. whoever approved it (Sarah or Mark; not the automatic "Terms" approval), else
//   3. whoever marked it done in EFC, else
//   4. whoever logged it ("Taken by").
// The holds dashboard (Sarah, Mark and Tate) shows each person's holds done, started, approved and put into EFC, and who started
// the holds someone else finished. Read only, apart from setting "Done by".
import { dtf } from "./au.ts";
import { sql } from "./amaos.ts";
import { rows } from "./holds.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const ymd = (d: Date) => dtf("en-CA", { timeZone: TZ }).format(d);
const dayOf = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t) && !/T/.test(t)) return t.slice(0, 10);
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  const d = new Date(t); return isNaN(d.getTime()) ? "" : ymd(d); };
/** A person's first name from a cell ("Sarah", "Sarah (co-coordinator)", "Mady Smith"); "" for "Terms v2026.2", "Already in EFC" and blanks. */
export function person(v: unknown) {
  const t = s(v); if (!t || /^terms\b|already in efc|^auto|^system|^ama os$/i.test(t)) return "";
  const f = t.split(/[\s,/(]+/)[0]; return f ? f[0].toUpperCase() + f.slice(1).toLowerCase() : "";
}
export function credit(v: Row, doneBy: string) {
  const taken = person(v["Taken by"]), appr = person(v["Approved by"]), efc = person(v["EFC actioned by"]);
  if (doneBy) return { by: person(doneBy), how: "done by" };
  if (appr) return { by: appr, how: "approved" };
  if (efc) return { by: efc, how: "put into EFC" };
  return { by: taken, how: "logged" };
}
async function doneByMap() {
  const r = await sql`select request_id, done_by from ama_os.hold_done_by`;
  return new Map(r.map((x) => [s(x.request_id), s(x.done_by)]));
}

/** The dashboard: holds logged from `from` (YYYY-MM-DD) to today. */
export async function holdStats(b: Row) {
  const today = ymd(new Date());
  const from = /^\d{4}-\d{2}-\d{2}$/.test(s(b.from)) ? s(b.from) : ymd(new Date(Date.now() - 30 * 864e5));
  const [all, dm] = await Promise.all([rows(), doneByMap()]);
  const list = all.filter((v) => !/^duplicate|withdrawn/i.test(s(v["Status"])) && s(v["Request ID"]))
    .map((v) => ({ v, day: dayOf(v["Logged at"]) })).filter((x) => x.day && x.day >= from && x.day <= today);
  const P: Record<string, { name: string; done: number; started: number; approved: number; efc: number; talked: number; finishedFor: number; handedOn: number }> = {};
  const get = (n: string) => P[n] ?? (P[n] = { name: n, done: 0, started: 0, approved: 0, efc: 0, talked: 0, finishedFor: 0, handedOn: 0 });
  const pairs: Record<string, number> = {};
  const items: Row[] = [];
  for (const { v, day } of list) {
    const id = s(v["Request ID"]), taken = person(v["Taken by"]), appr = person(v["Approved by"]), efc = person(v["EFC actioned by"]), db = dm.get(id) ?? "";
    const c = credit(v, db);
    if (c.by) get(c.by).done++;
    if (taken) get(taken).started++;
    if (appr) get(appr).approved++;
    if (efc) get(efc).efc++;
    if (db) get(person(db)).talked++;
    if (taken && c.by && taken !== c.by) { get(c.by).finishedFor++; get(taken).handedOn++; pairs[taken + "|" + c.by] = (pairs[taken + "|" + c.by] ?? 0) + 1; }
    items.push({ id, day, holder: s(v["Account holder"]), school: s(v["Trains at"]), status: s(v["Status"]), taken, approved: appr, efc, doneBy: db ? person(db) : "", by: c.by, how: c.how,
      saved: /no freeze needed|make-up|recorded/i.test(s(v["Status"])) });
  }
  items.sort((a, c) => s(c.day).localeCompare(s(a.day)) || s(c.id).localeCompare(s(a.id)));
  const people = Object.values(P).filter((p) => p.name).sort((a, c) => c.done - a.done || c.started - a.started);
  const handoffs = Object.entries(pairs).map(([k, n]) => { const [a, c] = k.split("|"); return { started: a, finished: c, n }; }).sort((a, c) => c.n - a.n);
  return { ok: true, from, to: today, total: list.length, people, handoffs, items: items.slice(0, 150),
    rule: "Each hold counts for the person who did it: Done by if someone was picked, else whoever approved it, else whoever put it into EFC, else whoever logged it." };
}

/** Set (or clear) who dealt with the family for a hold. */
export async function holdSetDoneBy(b: Row, me: { name: string }) {
  const id = s(b.id), who = person(b.who);
  if (!/^H\d+/i.test(id)) return { ok: false, error: "Which hold?" };
  if (!who) { await sql`delete from ama_os.hold_done_by where request_id = ${id}`; return { ok: true, id, doneBy: "" }; }
  await sql`insert into ama_os.hold_done_by (request_id, done_by, set_by, at) values (${id}, ${who}, ${me.name}, now())
    on conflict (request_id) do update set done_by = excluded.done_by, set_by = excluded.set_by, at = now()`;
  return { ok: true, id, doneBy: who };
}

/** For staff reviews and scorecards: each Holds row gets "Credited to" (the person the hold counts for, by the rule above). */
export async function creditRows(list: Row[] | undefined) {
  if (!list || !list.length) return; const dm = await doneByMap();
  for (const r of list) r["Credited to"] = credit(r, dm.get(s(r["Request ID"])) ?? "").by;
}
