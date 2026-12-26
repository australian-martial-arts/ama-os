// 27 Dec 2026 (Tate: AMA OS's own tables become the master): the tidying the hub did inside amaosHoldsPush each time it sent a tab:
//  New members (nmFamilies_): a row for each family that joined.         Requests received (reqAutoSort_): system emails closed, party enquiries moved.
//  Referral history (refSync_): a row for each new referred student.     Absentees (absFamilies_): duplicates and members who came back closed.
//  Sales chase (chaseListRaw_): a row for each open recommendation, closed when the family joins or moves on, details filled in from GHL.
// Each one runs only once AMA OS owns that tab (tab_owner). Until then it only counts what it would do (cache 'keep_check'): the hub does it first,
// so the count should stay at or near 0. No texts, emails or GHL changes are made here.
import { sql } from "./amaos.ts";
import { stamp } from "./holds.ts";
import { chaseOpps, ghl } from "./ghl.ts";
import { ABS2, CHASE2, day, NM, pauses, pretty, tab, xmasPause } from "./wave1.ts";

type Row = Record<string, unknown>;
type TRow = Row & { _row: number };
export type Op = { op: "add" | "set"; id: string; key: string; f: Row };
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "").trim(), last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const diff = (a: string, b: string) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 864e5);
const isTest = (v: string) => /^\s*zz\b|\btest\b/i.test(v);
const NM_FROM = "2026-09-15"; // families who joined before this are not tracked (hub NM.from)

/** New members: families on Enrolments without a row yet. */
export function planNew(enr: Row[], later: Row[], rows: Row[], t: string): Op[] {
  const L: Record<string, string> = {}, fam: Record<string, { parent: string; mob: string; email: string; school: string; kids: string[]; joined: string }> = {}, have = new Set(rows.map((r) => s(r["Key"])));
  for (const r of later) { const m = last9(r["Mobile"]), d = day(r["Start date"]); if (m.length === 9 && d) L[m] = d; }
  for (const r of enr) {
    const d = day(r["Enrolled date"]); if (!d || d < NM_FROM) continue;
    const kid = s(r["Student name"]), pf = s(r["Parent first name"]), pl = s(r["Parent last name"]); if (isTest(kid + " " + pf + " " + pl)) continue;
    const mob = last9(r["Mobile"]), cid = s(r["Contact ID"]), key = mob.length === 9 ? "m" + mob : cid ? "c" + cid : ""; if (!key) continue;
    const f = fam[key] ??= { parent: (pf + " " + pl).trim() || kid, mob: mob.length === 9 ? mob : "", email: s(r["Email"]), school: s(r["Location"]), kids: [], joined: d };
    if (kid && !f.kids.includes(kid)) f.kids.push(kid); if (d < f.joined) f.joined = d;
  }
  return Object.entries(fam).flatMap(([k, f]) => {
    const start = L[f.mob] > f.joined ? L[f.mob] : f.joined; if (have.has(k) || diff(t, start) > NM.maxDays) return [];
    return [{ op: "add" as const, id: k, key: "Key", f: { "Family": f.parent, "Mobile": f.mob ? "0" + f.mob : "", "Email": f.email, "School": f.school, "Students": f.kids.join(", "), "Start date": { $day: start }, "Updated at": stamp() } }];
  });
}

const SYSTEM = /@lc\.train-ama\.com$|@cloudhq\.|@localiq\.|@mailchimp|@hubspot|no-?reply@|newsletter@/i, PARTY = /birthday (party )?enquiry|birthday party/i;
/** Requests received: hold and cancel "requests" that are really system emails. Emails from families stay for a person. */
export function planReq(rows: Row[], newId: () => string): { req: Op[]; party: Op[] } {
  const req: Op[] = [], party: Op[] = [];
  for (const r of rows) {
    const email = s(r["Email"]), sum = s(r["Summary"]); if (s(r["Status"]) !== "received" || !["cancel", "hold"].includes(s(r["Type"])) || !SYSTEM.test(email)) continue;
    let note = "Auto: system email, not from a family";
    if (PARTY.test(sum)) {
      const pick = (re: RegExp) => re.exec(sum)?.[1].trim() ?? "", id = newId();
      let mob = (pick(/(?:Contact Number|Phone|Mobile):\s*([+\d ()]{8,})/i) || s(r["Mobile"])).replace(/\D/g, ""); if (/^61\d{9}$/.test(mob)) mob = "0" + mob.slice(2); if (/^4\d{8}$/.test(mob)) mob = "0" + mob;
      party.push({ op: "add", id, key: "Id", f: { "Created": s(r["Received at"]) ? { $date: new Date(s(r["Received at"])).toISOString() } : stamp(), "Stage": "New enquiry",
        "Parent": pick(/Name of Parent:\s*(.+?)\s+(?:Contact|Phone|Mobile|Email)/i) || s(r["From"]).replace(/Australian Martial Arts.*/i, "").trim(), "Mobile": mob, "Email": pick(/Email:\s*([^\s]+@[^\s]+)/i),
        "Kids": 20, "Total": 680, "Deposit": "Not paid", "Balance": "Not paid", "Checklist": "{}", "Notes": "From the website enquiry email: " + sum.slice(0, 400), "Source": "Website enquiry", "Updated": stamp(), "Updated by": "Auto", "Extras": "{}" } });
      note = "Moved to Birthday Parties (" + id + ")";
    }
    req.push({ op: "set", id: s(r["ID"]), key: "ID", f: { "Status": "not a request", "Actioned by": "Auto", "Actioned at": stamp(), "Notes": s(r["Notes"]) + (s(r["Notes"]) ? " | " : "") + note } });
  }
  return { req, party };
}

/** Referral history: new students on Enrolments who said a member referred them. */
export function planRef(enr: Row[], rows: Row[]): Op[] {
  const k = (cid: unknown, st: unknown) => s(cid) + "|" + s(st).toLowerCase(), seen = new Set(rows.map((r) => k(r["Contact ID"], r["Student who joined"]))), out: Op[] = [];
  for (const r of enr) {
    const by = s(r["Referred by member"]), st = s(r["Student name"]); if (!/^y/i.test(s(r["Referral"])) || !by || !st || /^zz/i.test(st)) continue;
    const id = k(r["Contact ID"], st); if (seen.has(id)) continue; seen.add(id);
    const d = day(r["Enrolled date"]); out.push({ op: "add", id: st, key: "Student who joined", f: { "Enrolled date": d ? { $day: d } : "", "Location": r["Location"] ?? "", "Member who referred": by, "Contact ID": s(r["Contact ID"]) } });
  }
  return out;
}

/** Absentees: which open rows are over (duplicate, came back, cancelled, EFC record wrong). */
export function planAbs(rows: TRow[], holds: Row[], cx: Row[], t: string): Op[] {
  const P = pauses(holds, cx, t), silenced: Record<string, 1> = {}, has14: Record<string, 1> = {}, open: Record<string, { v: TRow; lk: string; id: string }> = {}, out: Op[] = [];
  const from14 = new Date(ABS2.fourteenFrom).getTime(), at = (v: Row) => { const x = new Date(s(v["Received at"])).getTime(); return isNaN(x) ? 0 : x; }, lk = (v: Row) => day(v["Last attended"]);
  const close = (row: number, why: string) => out.push({ op: "set", id: String(row), key: "_row", f: { "Status": "Closed", "Outcome": why } });
  for (const v of rows) {
    const id = s(v["EFC member ID"]), a = at(v); if (!id) continue;
    if (s(v["Days absent"]) === "14" || (a && a < from14)) has14[id + "|" + lk(v)] = 1;
    if (s(v["Outcome"]) === "EFC record wrong" && !/^EFC fixed/i.test(s(v["Status"])) && diff(t, day(v["Received at"]) || t) < ABS2.silenceDays) silenced[id] = 1;
  }
  for (const v of rows) {
    const id = s(v["EFC member ID"]); if (/^closed|^efc fixed/i.test(s(v["Status"])) || isTest((s(v["First name"]) + " " + s(v["Last name"])).trim())) continue;
    if (id && silenced[id] && s(v["Outcome"]) !== "EFC record wrong") { close(v._row, "Auto: EFC record wrong"); continue; }
    const key = id || "r" + v._row, k = lk(v), prev = open[key];
    if (prev) { if (k > prev.lk) close(prev.v._row, "Back (trained since)"); else { close(v._row, "Duplicate"); continue; } }
    open[key] = { v, lk: k, id };
  }
  for (const o of Object.values(open)) {
    const v = o.v, mob = last9(v["Mobile"]), hp = P.hold[mob], a = at(v);
    if (P.can[mob]?.gone) { close(v._row, "Cancelled (left)"); continue; }
    if (o.id && /^(7|9)$/.test(s(v["Days absent"])) && !hp && o.lk && diff(t, o.lk) >= 16 && !has14[o.id + "|" + o.lk] && a >= from14) close(v._row, "Back (no 14-day alert)");
  }
  return out;
}

type Opp = { id: string; cid: string; stage: string; name: string; phone: string; since: string; created: string };
/** Sales chase: rows to add and to close. "need" = rows still missing details that the GHL contact has. */
export function planChase(opps: Opp[], rows: Row[], recs: Row[], enr: Row[]): { ops: Op[]; need: { id: string; cid: string; miss: string[] }[] } {
  const by = new Map(rows.map((r) => [s(r["Opportunity ID"]), r])), rec = new Map(recs.filter((r) => s(r["Contact ID"])).map((r) => [s(r["Contact ID"]), r])), joined = new Set(enr.map((r) => s(r["Contact ID"])).filter(Boolean));
  const newest: Record<string, Opp> = {}, ops: Op[] = [], need: { id: string; cid: string; miss: string[] }[] = [], when = (v: string) => ({ $date: new Date(v).toISOString() });
  for (const o of opps) if (CHASE2.stage.test(o.stage) && (!newest[o.cid] || o.created > newest[o.cid].created)) newest[o.cid] = o;
  const mob = (p: string) => last9(p).length === 9 ? pretty(last9(p)) : p, close = (id: string, why: string) => ops.push({ op: "set", id, key: "Opportunity ID", f: { "Outcome": why, "Closed at": stamp() } });
  for (const o of opps) {
    const out = /dnd|stop/i.test(o.stage) ? "Opted out" : /contact list|nrn/i.test(o.stage) ? "Not going ahead (GHL)" : "", skip = /test/i.test(o.name) || /^zz/i.test(o.name), e = by.get(o.id), sk = "S:" + o.id, se = by.get(sk);
    if (e && !s(e["Closed at"]) && !CHASE2.stage.test(o.stage)) close(o.id, out || "Joined - " + o.stage);
    if (se && !s(se["Closed at"]) && !CHASE2.setup.test(o.stage)) close(sk, out || (/enrolled/i.test(o.stage) ? "Enrolled" : "Moved to " + o.stage));
    if (skip) continue;
    if (CHASE2.setup.test(o.stage)) { if (!se) ops.push({ op: "add", id: sk, key: "Opportunity ID", f: { "Contact ID": o.cid, "Family": o.name, "Mobile": mob(o.phone), "Recommended at": when(o.since), "Attempts": 0 } }); continue; }
    if (!CHASE2.stage.test(o.stage) || newest[o.cid]?.id !== o.id) continue;
    if (e && s(e["Closed at"])) continue;
    const r = rec.get(o.cid);
    if (joined.has(o.cid)) { if (e) close(o.id, "Joined"); continue; }
    const v: Row = e ?? { "Contact ID": o.cid, "Family": o.name, "Mobile": mob(o.phone), "Recommended at": when(s(r?.["Logged at"]) || o.since), "School": r?.["Location"] ?? "", "Students": r?.["Students"] ?? "", "Recommended by": r?.["Staff member"] ?? "", "Attempts": 0 };
    if (!e) ops.push({ op: "add", id: o.id, key: "Opportunity ID", f: v });
    if (!s(v["School"]) || !s(v["Weekly"])) need.push({ id: o.id, cid: o.cid, miss: ["School", "Students", "Recommended by", "Weekly"].filter((h) => !s(v[h])) });
  }
  return { ops, need };
}
const CF: Record<string, string> = { "School": "xM7ipPRLADGnUba0UWYP", "Students": "dnzz95LxLHj3ks8rt25I", "Recommended by": "4Kju42sAiEeqIz7NOTOT", "Weekly": "QMD6qJroUahqukBeNrGc" }; // hub CHASE.f

async function queue(tabName: string, ops: Op[]) {
  let n = 0; for (const o of ops) { try { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tabName}, ${o.id}, ${o.key}, ${o.op}, ${sql.json(o.f as never)}, 'Auto')`; n++; } catch (e) { console.log("tabkeep " + tabName + ": " + s((e as Error).message ?? e).slice(0, 160)); } }
  return n;
}
/** Every 10 minutes. */
export async function keepTick() {
  const claim = await sql`insert into ama_os.cache (key, data, at) values ('keep_tick', '{}', now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '8 minutes' returning key`;
  if (!claim.length) return { ok: true, busy: true };
  const own = new Set((await sql`select tab from ama_os.tab_owner where owner = 'amaos'`).map((r) => s(r.tab))), t = today(), out: Record<string, unknown> = {};
  const [enr, holds, cx] = await Promise.all([tab("Enrolments", "_row"), tab("Holds", "Request ID"), tab("Cancellations", "Request ID")]);
  const step = async (name: string, f: () => Promise<{ ops: Op[]; extra?: () => Promise<unknown> }>) => {
    try { const r = await f(), kinds: Record<string, number> = {}; r.ops.forEach((o) => { const k = o.op === "add" ? "add" : s(o.f["Outcome"] ?? o.f["Status"]).replace(/^Joined - .*/, "Joined"); kinds[k] = (kinds[k] ?? 0) + 1; });
      const mine = own.has(name); out[name] = { owner: mine ? "amaos" : "hub", would: r.ops.length, kinds, done: mine ? await queue(name, r.ops) : 0, ...(mine && r.extra ? { extra: await r.extra() } : {}) }; }
    catch (e) { out[name] = { error: s((e as Error).message ?? e).slice(0, 200) }; }
  };
  if (!enr.length) throw new Error("Enrolments is empty, so nothing was tidied"); // never treat a missing copy as "nobody has joined"
  await step("New members", async () => ({ ops: planNew(enr, await tab("Later starts", "Mobile"), await tab("New members", "Key", true), t) }));
  await step("Referral history", async () => ({ ops: planRef(enr, await tab("Referral history", "_row", true)) }));
  await step("Absentees", async () => ({ ops: planAbs(await tab("Absentees", "_row"), holds, cx, t) }));
  await step("Requests received", async () => {
    const p = planReq(await tab("Requests received", "ID"), () => "P" + t.slice(2).replace(/-/g, "") + "-" + crypto.randomUUID().slice(0, 4).toUpperCase());
    return { ops: p.req, extra: async () => p.party.length ? { parties: await queue("Parties", p.party) } : null };
  });
  await step("Sales chase", async () => {
    const p = planChase(await chaseOpps(), await tab("Sales chase", "Opportunity ID", true), await tab("Recommendations", "Contact ID", true), enr);
    return { ops: p.ops, extra: async () => { let filled = 0; // details from the GHL contact, a few at a time
      for (const x of p.need.slice(0, 15)) try {
        const c = (await ghl("/contacts/" + x.cid)).contact as Row, cf = Object.fromEntries(((c?.customFields ?? []) as { id: string; value: unknown }[]).map((v) => [v.id, v.value]));
        const f = Object.fromEntries(x.miss.map((h) => [h, cf[CF[h]]]).filter(([, v]) => s(v))); if (Object.keys(f).length) filled += await queue("Sales chase", [{ op: "set", id: x.id, key: "Opportunity ID", f }]);
      } catch (_) { /* next time */ }
      return { need: p.need.length, filled }; } };
  });
  await sql`insert into ama_os.cache (key, data, at) values ('keep_check', ${sql.json({ t, tabs: out } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, tabs: out };
}
