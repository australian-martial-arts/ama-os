// 29 Dec 2026 (Tate: "set this up for cancellation and holds: after staff cancel, AMA OS reads the subscription and confirms it shows
// an end date"). EFC's API can't cancel or pause a payment schedule, so staff still do that in EFC. Once a cancellation or a hold is
// marked "Done in EFC", AMA OS reads each student's EFC payment schedules and says whether EFC matches what was agreed:
//   - cancellation: every schedule is cancelled or ends, and not later than the last payment ("Notice ends");
//   - hold: no debit falls due between the freeze start and end (the open invoices and the next invoice).
// Read only: nothing in EFC is changed and nothing is sent. Results in ama_os.efc_checks; timer efcverify every 30 minutes.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc } from "./efc.ts";
import { rows } from "./holds.ts";
import { day } from "./flows.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const list = (b: unknown): Row[] => { const x = b as Row; for (const k of ["records", "items", "data", "invoices", "subscriptions"]) if (Array.isArray(x?.[k])) return x[k] as Row[]; return Array.isArray(b) ? b as Row[] : []; };
const ymd = (v: unknown) => s(v).slice(0, 10);
const plus = (d: string, n: number) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const nice = (d: string) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-AU", { timeZone: "UTC", day: "numeric", month: "short" }) : "";
export const schoolOf = (v: unknown) => { const t = s(v); return /marrick/i.test(t) ? "Marrickville" : /concord/i.test(t) ? "Concord" : /syden/i.test(t) ? "Sydenham" : /auburn|west/i.test(t) ? "Auburn" : /sylvan/i.test(t) ? "Sylvania" : ""; };
const firsts = (v: unknown) => s(v).split(/\s*(?:,|&|\+|\band\b|\n)\s*/i).map((x) => x.split(/\s+/)[0].toLowerCase()).filter(Boolean);

export type Sub = { id: string; cancelled: boolean; endDate: string; next: string; nextAmount: unknown; following: unknown };
export type Inv = { due: string; amount: number; cancelled: boolean; paid: number };

/** Cancellation: every schedule must be cancelled or end, no later than the last payment (a few days' grace for the debit day). */
export function judgeCancel(subs: Sub[], lastPay: string) {
  if (!subs.length) return { level: "ok", text: "No payment schedule in EFC." };
  const live = subs.filter((x) => !x.cancelled && !x.endDate);
  if (live.length) return { level: "problem", text: "Payments still running in EFC" + (live[0].next ? " (next " + nice(live[0].next) + ")" : "") + ": the schedule has no end date." };
  const ends = subs.map((x) => x.endDate).filter(Boolean).sort(), last = ends[ends.length - 1] ?? "";
  if (lastPay && last && last > plus(lastPay, 6)) return { level: "problem", text: "EFC payments end " + nice(last) + ", after the last payment " + nice(lastPay) + "." };
  if (lastPay && last && last < plus(lastPay, -6)) return { level: "check", text: "EFC payments end " + nice(last) + ", before the last payment " + nice(lastPay) + "." };
  return { level: "ok", text: "EFC payments end " + nice(last) + "." };
}

/** Hold: no debit due on a day from the freeze start up to (not including) the freeze end. */
export function judgeHold(subs: Sub[], invs: Inv[], from: string, to: string) {
  if (!from || !to) return { level: "check", text: "The hold has no freeze dates to check against." };
  const live = subs.filter((x) => !x.cancelled || (x.endDate && x.endDate >= from));
  if (!live.length) return { level: "check", text: "No live payment schedule in EFC." };
  const inside = (d: string) => !!d && d >= from && d < to;
  const bad = invs.filter((i) => !i.cancelled && i.amount > 0 && i.paid < i.amount && inside(i.due)).map((i) => i.due);
  for (const x of live) if (inside(x.next)) bad.push(x.next);
  if (bad.length) return { level: "problem", text: "A debit is due during the hold (" + [...new Set(bad)].sort().map(nice).join(", ") + ")." };
  const nx = live.map((x) => x.next).filter(Boolean).sort()[0] ?? "";
  if (nx && nx < from) return { level: "wait", text: "Next debit " + nice(nx) + ", before the hold starts; AMA OS checks again after it." };
  return { level: "ok", text: "No debits during the hold" + (nx ? "; next debit " + nice(nx) : "") + "." };
}

async function family(school: string, mobile: string, students: string) {
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const q = await efcGetFull(school, L + "/members/query?telephone=" + encodeURIComponent(mobile) + "&pageSize=20");
  if (q.code !== 200) throw new Error("EFC member search " + q.code);
  const want = firsts(students), all = list(q.body);
  const ms = want.length ? all.filter((m) => want.includes(s(m.firstName).toLowerCase())) : all;
  return { L, members: ms.length ? ms : [] };
}
async function subsOf(school: string, L: string, id: string, withInv: boolean) {
  const r = await efcGetFull(school, L + "/members/" + id + "/subscriptions");
  const subs: Sub[] = list(r.body).map((x) => ({ id: s(x.id), cancelled: x.cancelled === true, endDate: ymd(x.endDate ?? x.cancelledOn), next: ymd(x.nextInvoiceDate), nextAmount: x.nextInvoiceAmount ?? null, following: x.followingPaymentAmount ?? null }));
  const invs: Inv[] = [];
  if (withInv) for (const x of subs.filter((y) => !y.cancelled || y.endDate)) {
    const iv = await efcGetFull(school, L + "/members/" + id + "/subscriptions/" + x.id + "/invoices?state=open&limit=50");
    for (const i of list(iv.body)) invs.push({ due: ymd(i.dateDue), amount: Number(i.amountDue) || 0, cancelled: i.cancelled === true, paid: Number(i.amountPaid) || 0 });
  }
  return { subs, invs };
}

/** Check one record now. */
export async function checkOne(kind: "cancel" | "hold", v: Row) {
  const school = schoolOf(v["Trains at"]), mobile = s(v["Mobile"]).replace(/[^\d+]/g, "");
  if (!school || mobile.replace(/\D/g, "").length < 9) return { level: "check", text: "No school or mobile on the request to look them up in EFC.", members: [] as Row[] };
  const { L, members } = await family(school, mobile, s(v["Students"]));
  if (!members.length) return { level: "check", text: "AMA OS couldn't find " + (s(v["Students"]) || "them") + " in EFC at " + school + " by mobile.", members: [] as Row[] };
  const order = { problem: 3, check: 2, wait: 1, ok: 0 } as Record<string, number>;
  let worst = { level: "ok", text: "" }; const per: Row[] = [];
  for (const m of members) {
    const name = (s(m.firstName) + " " + s(m.lastName)).trim(), id = s(m.id ?? m.memberId);
    const { subs, invs } = await subsOf(school, L, id, kind === "hold");
    const j = kind === "cancel" ? judgeCancel(subs, day(v["Notice ends"])) : judgeHold(subs, invs, day(v["Freeze starts"]), day(v["Freeze ends"]));
    per.push({ name, member: id, ...j, subs });
    if (order[j.level] > order[worst.level] || !worst.text) worst = { level: j.level, text: (members.length > 1 ? name + ": " : "") + j.text };
  }
  if (members.length > 1 && worst.level === "ok") worst.text = per.map((p) => s(p.name).split(" ")[0] + ": " + s(p.text)).join(" ");
  return { ...worst, members: per };
}

const isTest = (v: Row) => /test/i.test(s(v["Status"]));
/** The timer: holds and cancellations marked done in EFC in the last 45 days, checked until EFC matches (and again each day). */
export async function verifyTick(only = "") {
  const cut = Date.now() - 45 * 86400000;
  const done = (v: Row) => { const t = Date.parse(s(v["EFC actioned at"])); return !isNaN(t) && t >= cut; };
  const want = [
    ...(await rows("cancellations", "Cancellations")).filter((v) => done(v) && !isTest(v)).map((v) => ({ kind: "cancel" as const, id: s(v["Request ID"]), v })),
    ...(await rows()).filter((v) => done(v) && !isTest(v)).map((v) => ({ kind: "hold" as const, id: s(v["Request ID"]), v })),
  ].filter((x) => x.id && (!only || x.id === only));
  const had = new Map((await sql`select kind, record_id, level, at from ama_os.efc_checks`).map((r) => [r.kind + "|" + r.record_id, r]));
  const due = want.filter((x) => { const h = had.get(x.kind + "|" + x.id); if (only || !h) return true; const age = Date.now() - new Date(h.at as string).getTime();
    return h.level === "ok" ? age > 86400000 : age > 25 * 60000; }).slice(0, 15);
  const out: Row[] = [];
  for (const x of due) {
    try {
      const r = await checkOne(x.kind, x.v);
      await sql`insert into ama_os.efc_checks (kind, record_id, level, text, detail, at) values (${x.kind}, ${x.id}, ${r.level}, ${r.text}, ${sql.json({ members: r.members, holder: s(x.v["Account holder"]), students: s(x.v["Students"]), school: s(x.v["Trains at"]), actionedBy: s(x.v["EFC actioned by"]) } as never)}, now())
        on conflict (kind, record_id) do update set level = excluded.level, text = excluded.text, detail = excluded.detail, at = now()`;
      out.push({ kind: x.kind, id: x.id, level: r.level });
    } catch (e) { out.push({ kind: x.kind, id: x.id, error: String((e as Error).message ?? e).slice(0, 160) }); }
  }
  return { ok: true, checked: out.length, waiting: want.length, out };
}

/** For the screen: the latest result for each record. */
export async function verifyList() {
  const r = await sql`select kind, record_id, level, text, detail->>'holder' holder, detail->>'students' students, detail->>'school' school, detail->>'actionedBy' by, at from ama_os.efc_checks order by case level when 'problem' then 0 when 'check' then 1 when 'wait' then 2 else 3 end, at desc limit 80`;
  return { ok: true, items: r };
}
