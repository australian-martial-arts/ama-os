// 8 Dec 2026 (Mark): wave 2 of moving the hub into AMA OS. Same rules and wording as the hub; records come from the tabs the
// hub sends, with AMA OS changes not yet copied to the hub laid on top. Anything that sends a message stays in the hub.
import { sql } from "./amaos.ts";
import { rows, stamp, writeRecord } from "./holds.ts";
import { day } from "./wave1.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const diff = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 864e5);
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const fmtDay = (d: string) => d ? new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(s(v)); // hubIsTest_

// ---------------- Trial follow-up (hub tcFollowUps_ / tcDone_) ----------------
const TC = { lookback: 3, retryDays: 2, outcomes: ["Enrolled", "Already a member", "Recommendation sent", "Booked another trial", "Call again", "No answer - left message", "Not interested", "Contact list - not right now"] };

export async function followupList(me: { name: string }, opt: { dry?: boolean } = {}) {
  const t = today(), { chaseOpps, trialNumbers } = await import("./ghl.ts");
  const [fu, enr, opps] = await Promise.all([rows("trial_followups", "Trial follow-up"), sql`select data from ama_os.mirror where source = 'Enrolments'`, chaseOpps().catch(() => [])]);
  const enrolled = new Set<string>(), enrNames = new Set<string>(), enrMobs = new Set<string>();
  for (const r of enr) { const d = r.data as Row; const c = s(d["Contact ID"]); if (c) enrolled.add(c);
    const n = s(d["Student name"]).toLowerCase().replace(/\s+/g, " "); if (n) enrNames.add(n); const m = last9(d["Mobile"]); if (m.length === 9) enrMobs.add(m); }
  const stageBy: Record<string, string> = {}; for (const o of opps) stageBy[o.cid] = o.stage;
  const num = await trialNumbers(fu).catch(() => null);
  // sheet order (the hub keeps rows in the order they were reported; equal waits keep that order)
  await sheetOrder(fu, "Trial follow-up", "Event ID");
  const items: Row[] = [], reported = new Set<string>(), close: { id: string; f: Row }[] = [];
  for (const r of fu) {
    const id = s(r["Event ID"]); reported.add(id);
    if (isTest(r["Parent"]) || isTest(r["Child"])) continue;
    const f = s(r["Follow-up"]), next = day(r["Next follow-up"]);
    if (!(!f || (next && next <= t && /call again|no answer/i.test(f)))) continue;
    const cid = s(r["Contact ID"]), st = stageBy[cid] ?? "";
    if (enrolled.has(cid)) { close.push({ id, f: { "Follow-up": "Enrolled", "Next follow-up": "", "Followed up by": "auto", "Followed up at": stamp() } }); continue; }
    if (/^recommendation sent/i.test(st)) { close.push({ id, f: { "Follow-up": "Recommendation sent", "Next follow-up": "", "Followed up by": "auto (now on Close the sale)", "Followed up at": stamp() } }); continue; }
    if (st && !/dnd|stop|contact list|nrn/i.test(st)) { close.push({ id, f: { "Follow-up": "Enrolled", "Next follow-up": "", "Followed up by": "auto (GHL: " + st + ")", "Followed up at": stamp() } }); continue; }
    const kids = s(r["Child"]).toLowerCase().split(/\s*(?:&|,| and )\s*/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
    const maybe = kids.some((k) => enrNames.has(k)) ? "This name is already on the Enrolments sheet" : enrMobs.has(last9(r["Mobile"])) ? "This family already has an enrolment (same mobile)" : "";
    const td = day(r["Trial date"]), att = s(r["Attended"]);
    items.push({ id, kind: att === "Absent" ? "rebook" : att === "Rebooked" ? "rebooked" : "attended", loc: r["Location"], child: r["Child"], parent: r["Parent"], mobile: s(r["Mobile"]),
      cls: r["Class"], trialDate: td ? fmtDay(td) : s(r["Trial date"]), days: td ? diff(t, td) : null, rec: r["Recommendation sent"], notes: r["Notes"], by: r["Reported by"],
      last: f ? f + (s(r["Follow-up note"]) ? " - " + s(r["Follow-up note"]) : "") : "", num: td && num ? num(cid, td) : "", maybe });
  }
  items.sort((a, b) => Number(b.days || 0) - Number(a.days || 0));
  // The hub closes these as it builds the list; AMA OS does the same, once per row (one owner: the hub list is no longer used once this is on).
  if (!opt.dry) for (const c of close) await writeRecord("Trial follow-up", "trial_followups", c.id, c.f, me.name, "set", "Event ID").catch(() => {});
  // Trials in the last few days (not today) with no report, not enrolled and no recommendation (from AMA OS's trial list).
  const missing: Row[] = [];
  const tl = await sql`select data from ama_os.cache where key = 'trials_live'`, by: Record<string, number> = {};
  const from = addDays(t, -TC.lookback);
  for (const x of ((tl[0]?.data as { trials?: Row[] })?.trials ?? [])) {
    if (x.walkin || x.promo || reported.has(s(x.id)) || s(x.status) !== "No update") continue; // hub leaves promotion families out
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Number(x.t)));
    if (d < from || d >= t) continue; const k = s(x.loc) + "|" + d; by[k] = (by[k] || 0) + 1;
  }
  const LOCS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
  Object.keys(by).sort((a, b) => (LOCS.indexOf(a.split("|")[0]) - LOCS.indexOf(b.split("|")[0])) || a.localeCompare(b)).forEach((k) => { const [loc, date] = k.split("|"); missing.push({ loc, date, dayText: fmtDay(date), count: by[k] }); });
  return { ok: true, items, missing, native: true };
}

/** Record a follow-up outcome. "Contact list" also moves the GHL card, so that one stays in the hub. */
export async function followupDone(b: Row, me: { name: string }) {
  const outcome = s(b.outcome);
  if (!TC.outcomes.includes(outcome)) return { ok: false, error: "Choose an outcome" };
  if (/contact list/i.test(outcome)) return null;
  const id = s(b.id), v = (await rows("trial_followups", "Trial follow-up")).find((r) => s(r["Event ID"]) === id);
  if (!v) return { ok: false, error: "Not found" };
  const t = today(); let retry = /call again|no answer/i.test(outcome) ? addDays(t, TC.retryDays) : "";
  if (retry && /call again/i.test(outcome) && b.retry) {
    const r = s(b.retry);
    if (/^\d{4}-\d{2}-\d{2}$/.test(r)) { if (diff(r, t) >= -1 && diff(r, t) < 400) retry = r; }
    else if (/^\d{1,3}$/.test(r) && +r >= 1 && +r <= 365) retry = addDays(t, +r);
  }
  await writeRecord("Trial follow-up", "trial_followups", id, { "Follow-up": outcome, "Next follow-up": retry ? { $day: retry } : "", "Followed up by": me.name, "Followed up at": stamp(), "Follow-up note": s(b.note).slice(0, 500) }, me.name, "set", "Event ID");
  return { ok: true, native: true };
}

/** Put record rows in the hub sheet's order (the hub reads sheets top to bottom; ties keep that order). */
async function sheetOrder(list: Row[], source: string, keyCol: string) {
  const ord = new Map((await sql`select data->>${keyCol} as id, key from ama_os.mirror where source = ${source}`).map((r) => [s(r.id), Number(String(r.key).slice(1)) || 1e9]));
  list.sort((a, b) => (ord.get(s(a[keyCol])) ?? 1e9) - (ord.get(s(b[keyCol])) ?? 1e9));
  return list;
}

// ---------------- Approvals (hub approvalsList_) ----------------
// Cancellations and holds are read by AMA OS. Leave, cover and training requests come from Deputy and the training tab, which
// the hub still reads: for the people who see those, the hub's answer for just those items is added (one owner per source).
const APPR = { cx: ["mark", "sarah", "busra"], hold: ["mark", "sarah"], pay: ["mark", "sarah", "hakan", "ridvan", "busra"], train: "mark" };
const ageOf = (v: unknown) => { const d = day(v); return d ? diff(today(), d) : null; };
export async function approvalList(me: { first: string }, hubItems: () => Promise<Row[]>) {
  const out: Row[] = [], f = (v: unknown) => fmtDay(day(v));
  if (APPR.cx.includes(me.first)) for (const v of await sheetOrder(await rows("cancellations", "Cancellations"), "Cancellations", "Request ID")) {
    if (s(v["Status"]) !== "awaiting approval") continue;
    out.push({ kind: "cancel", id: s(v["Request ID"]), area: "Cancellation", title: s(v["Account holder"]) + (s(v["Students"]) ? " (" + s(v["Students"]) + ")" : ""), school: s(v["Trains at"]),
      detail: "Wants to stop " + (s(v["Wanted last class"]) ? f(v["Wanted last class"]) : "?") + " instead of " + (s(v["Notice ends"]) ? f(v["Notice ends"]) : "the 30 days") + ". Reason: " + (s(v["Reason"]) || "-") + ". Logged by " + (s(v["Taken by"]) || "-") + ".",
      words: s(v["In their words"]).slice(0, 400), complaint: /^yes/i.test(s(v["Complaint"])), age: ageOf(v["Logged at"]), yes: "Approve early stop", no: "Hold to 30 days" });
  }
  if (APPR.hold.includes(me.first)) for (const v of await sheetOrder(await rows("holds", "Holds"), "Holds", "Request ID")) {
    if (s(v["Status"]) !== "awaiting approval") continue;
    out.push({ kind: "hold", id: s(v["Request ID"]), area: "Hold", title: s(v["Account holder"]) + (s(v["Students"]) ? " (" + s(v["Students"]) + ")" : ""), school: s(v["Trains at"]),
      detail: (s(v["Freeze starts"]) ? f(v["Freeze starts"]) : "?") + " to " + (s(v["Freeze ends"]) ? f(v["Freeze ends"]) : "?") + (s(v["Weeks"]) ? " (" + s(v["Weeks"]) + " weeks)" : "") + ". Reason: " + (s(v["Reason"]) || "-") + (s(v["Exception reason"]) ? ". Outside the terms: " + s(v["Exception reason"]) : "") + ". Logged by " + (s(v["Taken by"]) || "-") + ".",
      words: s(v["In their words"]).slice(0, 400), age: ageOf(v["Logged at"]), yes: "Approve hold", no: "Decline" });
  }
  let hub: Row[] = [];
  if (APPR.pay.includes(me.first) || me.first === APPR.train) { try { hub = await hubItems(); } catch { /* hub busy: cancels and holds still show */ } }
  hub.filter((x) => ["leave", "cover"].includes(s(x.kind))).forEach((x) => out.push(x));
  out.sort((a, b) => Number(b.age || 0) - Number(a.age || 0));
  hub.filter((x) => s(x.kind) === "train").forEach((x) => out.push(x)); // the hub adds training requests after sorting
  return { ok: true, items: out, native: true };
}
