// 8 Dec 2026 (Mark): wave 2 of moving the hub into AMA OS. Same rules and wording as the hub; records come from the tabs the
// hub sends, with AMA OS changes not yet copied to the hub laid on top. Anything that sends a message stays in the hub.
import { AU } from "./au.ts";
import { can, sql } from "./amaos.ts";
import { rows, stamp, writeRecord } from "./holds.ts";
import { day, tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const diff = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 864e5);
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const fmtDay = (d: string) => d ? AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(s(v)); // hubIsTest_

// ---------------- Trial follow-up (hub tcFollowUps_ / tcDone_) ----------------
const TC = { lookback: 3, retryDays: 2, outcomes: ["Enrolled", "Already a member", "Recommendation sent", "Booked another trial", "Call again", "No answer - left message", "Not interested", "Contact list - not right now"] };

/** 22 Dec 2026 (Mark, trial audit): the step an absent (or cancelled) family is on. Day 0 the absent text (hub), day 1 a call, day 3 a text,
 *  day 7 a call, day 14 a last text, then nothing until a monthly text. A recorded "Call again" date overrides this (it is in the row). */
export function absentStep(days: number, last: string) {
  if (/not interested|contact list/i.test(last)) return "";
  return days < 1 ? "Text sent today" : days < 3 ? "Day 1: call to rebook" : days < 7 ? "Day 3: text" : days < 14 ? "Day 7: call to rebook" : days < 30 ? "Day 14: last text" : "Monthly text";
}
type Unreported = { id: string; cid: string; loc: string; date: string; days: number; child: string; parent: string; mobile: string; cls: string; cancelled: boolean; maybe: string };
/** GHL facts for the follow-up list: the latest trial date per contact, and the last 60 days' trials with no report (and cancelled ones),
 *  leaving out promotion families, walk-ins, families who enrolled, are in the sales pipeline or booked another trial since. */
async function ghlTrialFacts(fu: Row[], enrolled: Set<string>, stageBy: Record<string, string>, enrNames: Set<string>, enrMobs: Set<string>) {
  const G = await import("./ghl.ts"), t = today(), sod = G.sydMidnight(t), from = sod - 60 * 864e5, to = sod + 15 * 864e5;
  const evs = await G.cached("ghl_trial_all60", 300, async () => { // every status, cancelled included (trialEvents leaves cancelled out)
    const groups = ((await G.ghl("/calendars/groups", { locationId: G.GHL_LOCATION })).groups ?? []) as { id: string; name: string }[];
    const cals = ((await G.ghl("/calendars/", { locationId: G.GHL_LOCATION })).calendars ?? []) as { id: string; name: string }[], cn: Record<string, string> = Object.fromEntries(cals.map((c) => [c.id, c.name]));
    const out: Row[] = [];
    for (const [loc, names] of Object.entries(G.TRIAL_GROUPS)) for (const n of names) { const g = groups.find((x) => x.name === n); if (!g) continue;
      for (const e of (((await G.ghl("/calendars/events", { locationId: G.GHL_LOCATION, groupId: g.id, startTime: from, endTime: to })).events ?? []) as Row[]))
        out.push({ id: e.id, cid: e.contactId ?? "", t: new Date(s(e.startTime)).getTime(), st: s(e.appointmentStatus).toLowerCase(), title: s(e.title), loc, cls: (s(cn[s(e.calendarId)]).split("|").map((x) => x.trim()).slice(2).join(" ")) || "Trial" }); }
    return out; });
  const promo = new Set(await G.promoCids().catch(() => [] as string[]));
  const ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
  const later: Record<string, string> = {}; for (const e of evs) { if (/cancel|noshow|no-show/.test(s(e.st)) || !s(e.cid)) continue; const d = ymd(Number(e.t)); if (d > (later[s(e.cid)] ?? "")) later[s(e.cid)] = d; }
  const have = new Set(fu.map((r) => s(r["Event ID"]))), seen = new Set<string>(), un: Unreported[] = [];
  for (const e of evs.sort((a, b) => Number(a.t) - Number(b.t))) {
    const cid = s(e.cid), d = ymd(Number(e.t)); if (!cid || d >= t || have.has(s(e.id)) || promo.has(cid) || isTest(e.title)) continue;
    const k = cid + "|" + d; if (seen.has(k)) continue; seen.add(k); // one card per family per day (GHL has duplicate bookings)
    if (enrolled.has(cid) || (stageBy[cid] && !/dnd|stop|contact list|nrn/i.test(stageBy[cid])) || (later[cid] ?? "") > d) continue;
    const cancelled = /cancel/.test(s(e.st)); if (/noshow|no-show/.test(s(e.st))) { /* treated like a missing report */ }
    const c = await G.cached("ghl_fucontact_" + cid, 86400, async () => { try { const x = await G.ghl("/contacts/" + cid); const cc = (x.contact ?? x) as Row; return { name: s(cc.contactName || [cc.firstName, cc.lastName].filter(Boolean).join(" ")), phone: s(cc.phone) }; } catch { return { name: "", phone: "" }; } });
    const m = /^(.+?) - .+ trial$/i.exec(s(e.title)), kids = m ? m[1] : "";
    const maybe = kids && kids.toLowerCase().split(/\s*&\s*/).some((n) => enrNames.has(n.trim())) ? "This name is already on the Enrolments sheet" : enrMobs.has(last9(c.phone)) ? "This family already has an enrolment (same mobile)" : "";
    un.push({ id: s(e.id), cid, loc: s(e.loc), date: d, days: diff(t, d), child: kids, parent: c.name, mobile: c.phone, cls: s(e.cls), cancelled, maybe });
  }
  return { later, unreported: un };
}

export async function followupList(me: { name: string }, opt: { dry?: boolean } = {}) {
  const t = today(), { chaseOpps, trialNumbers } = await import("./ghl.ts");
  const [fu, enr, opps] = await Promise.all([rows("trial_followups", "Trial follow-up"), sql`select data from ama_os.mirror where source = 'Enrolments'`, chaseOpps().catch(() => [])]);
  const enrolled = new Set<string>(), enrNames = new Set<string>(), enrMobs = new Set<string>();
  const enrKids: Record<string, Set<string>> = {}; // 12 Dec 2026 (Mark, Joseph Ratana): who on each contact enrolled, by first name
  for (const r of enr) { const d = r.data as Row; const c = s(d["Contact ID"]); if (c) { enrolled.add(c); const fn = s(d["Student name"]).toLowerCase().trim().split(/\s+/)[0]; if (fn) (enrKids[c] ??= new Set()).add(fn); }
    const n = s(d["Student name"]).toLowerCase().replace(/\s+/g, " "); if (n) enrNames.add(n); const m = last9(d["Mobile"]); if (m.length === 9) enrMobs.add(m); }
  const stageBy: Record<string, string> = {}; for (const o of opps) stageBy[o.cid] = o.stage;
  const num = await trialNumbers(fu).catch(() => null);
  const G = await ghlTrialFacts(fu, enrolled, stageBy, enrNames, enrMobs).catch((e) => { console.log("trial facts: " + e); return { later: {} as Record<string, string>, unreported: [] as Unreported[] }; });
  // sheet order (the hub keeps rows in the order they were reported; equal waits keep that order)
  await sheetOrder(fu, "Trial follow-up", "Event ID");
  const items: Row[] = [], reported = new Set<string>(), close: { id: string; f: Row }[] = [];
  for (const r of fu) {
    const id = s(r["Event ID"]); reported.add(id);
    if (isTest(r["Parent"]) || isTest(r["Child"])) continue;
    const f = s(r["Follow-up"]), next = day(r["Next follow-up"]);
    if (!(!f || (next && next <= t && /call again|no answer/i.test(f)))) continue;
    const cid = s(r["Contact ID"]), st = stageBy[cid] ?? "";
    const rowKids = s(r["Child"]).toLowerCase().split(/\s*(?:&|,| and )\s*/).map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
    const sameKid = !enrKids[cid] || !rowKids.length || rowKids.some((k) => enrKids[cid].has(k)); // a parent trialling after their child joined stays open
    if (enrolled.has(cid) && sameKid) { close.push({ id, f: { "Follow-up": "Enrolled", "Next follow-up": "", "Followed up by": "auto", "Followed up at": stamp() } }); continue; }
    if (/^recommendation sent/i.test(st)) { close.push({ id, f: { "Follow-up": "Recommendation sent", "Next follow-up": "", "Followed up by": "auto (now on Close the sale)", "Followed up at": stamp() } }); continue; }
    if (st && !/dnd|stop|contact list|nrn/i.test(st) && sameKid) { close.push({ id, f: { "Follow-up": "Enrolled", "Next follow-up": "", "Followed up by": "auto (GHL: " + st + ")", "Followed up at": stamp() } }); continue; }
    const kids = s(r["Child"]).toLowerCase().split(/\s*(?:&|,| and )\s*/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
    const maybe = kids.some((k) => enrNames.has(k)) ? "This name is already on the Enrolments sheet" : enrMobs.has(last9(r["Mobile"])) ? "This family already has an enrolment (same mobile)" : "";
    const td = day(r["Trial date"]), att = s(r["Attended"]);
    // 22 Dec 2026 (Mark, trial audit): a family who has booked another trial since is closed as "Booked another trial"; their new trial gets its own card
    if (td && cid && (G.later[cid] ?? "") > td && /absent|rebooked|cancelled|not reported/i.test(att)) { close.push({ id, f: { "Follow-up": "Booked another trial", "Next follow-up": "", "Followed up by": "auto (new trial booked)", "Followed up at": stamp() } }); continue; }
    const dd = td ? diff(t, td) : 0, kind = att === "Absent" ? "rebook" : att === "Rebooked" ? "rebooked" : /cancelled/i.test(att) ? "cancelled" : /not reported/i.test(att) ? "noreport" : "attended";
    items.push({ id, kind, loc: r["Location"], child: r["Child"], parent: r["Parent"], mobile: s(r["Mobile"]),
      cls: r["Class"], trialDate: td ? fmtDay(td) : s(r["Trial date"]), days: td ? dd : null, rec: r["Recommendation sent"], notes: r["Notes"], by: r["Reported by"],
      last: f ? f + (s(r["Follow-up note"]) ? " - " + s(r["Follow-up note"]) : "") : "", num: td && num ? num(cid, td) : "", maybe,
      noRec: kind === "attended" && !/^(yes|later)$/i.test(s(r["Recommendation sent"])), step: kind === "rebook" || kind === "cancelled" ? absentStep(dd, f) : "" });
  }
  items.sort((a, b) => Number(b.days || 0) - Number(a.days || 0));
  // The hub closes these as it builds the list; AMA OS does the same, once per row (one owner: the hub list is no longer used once this is on).
  if (!opt.dry) for (const c of close) await writeRecord("Trial follow-up", "trial_followups", c.id, c.f, me.name, "set", "Event ID").catch(() => {});
  // 22 Dec 2026 (Mark, trial audit: 50 trials in 60 days had no report and were on no list after 3 days): every past trial in the last
  // 60 days with no report gets its own card ("noreport"), until it is reported, the family enrols or books another trial. Trials the
  // family cancelled get a card too ("cancelled"). Promotion families and walk-ins stay out (the hub leaves them out on purpose).
  const missing: Row[] = [], by: Record<string, number> = {};
  for (const x of G.unreported) { if (reported.has(x.id)) continue;
    if (x.days <= 3) { const k = x.loc + "|" + x.date; by[k] = (by[k] || 0) + 1; }
    items.push({ id: x.id, cid: x.cid, ev: true, kind: x.cancelled ? "cancelled" : "noreport", loc: x.loc, child: x.child, parent: x.parent, mobile: x.mobile, cls: x.cls, trialDate: fmtDay(x.date), date: x.date, days: x.days,
      rec: "", notes: "", by: "", last: "", num: "", maybe: x.maybe, step: x.cancelled ? absentStep(x.days, "") : "" }); }
  const LOCS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
  Object.keys(by).sort((a, b) => (LOCS.indexOf(a.split("|")[0]) - LOCS.indexOf(b.split("|")[0])) || a.localeCompare(b)).forEach((k) => { const [loc, date] = k.split("|"); missing.push({ loc, date, dayText: fmtDay(date), count: by[k] }); });
  items.sort((a, b) => Number(b.days || 0) - Number(a.days || 0));
  return { ok: true, items, missing, native: true };
}

/** Record a follow-up outcome. "Contact list" also moves the GHL card, so that one stays in the hub. */
export async function followupDone(b: Row, me: { name: string }) {
  const outcome = s(b.outcome);
  if (!TC.outcomes.includes(outcome)) return { ok: false, error: "Choose an outcome" };
  if (/contact list/i.test(outcome)) return null;
  const id = s(b.id), v = (await rows("trial_followups", "Trial follow-up")).find((r) => s(r["Event ID"]) === id);
  if (!v) { // 22 Dec 2026: a card for a trial with no report (or a cancelled trial): the outcome starts its row on the Trial follow-up tab
    const L = await followupList(me, { dry: true }), x = ((L.items ?? []) as Row[]).find((i) => s(i.id) === id && i.ev);
    if (!x) return { ok: false, error: "Not found" };
    const t0 = today(); let rt = /call again|no answer/i.test(outcome) ? addDays(t0, TC.retryDays) : ""; if (rt && /call again/i.test(outcome) && /^\d{1,3}$/.test(s(b.retry))) rt = addDays(t0, +s(b.retry)); else if (rt && /^\d{4}-\d{2}-\d{2}$/.test(s(b.retry))) rt = s(b.retry);
    await writeRecord("Trial follow-up", "trial_followups", id, { "Event ID": id, "Trial date": s(x.date), "Trial time": "", "Location": s(x.loc), "Child": s(x.child), "Class": s(x.cls), "Parent": s(x.parent), "Mobile": s(x.mobile), "Contact ID": s(x.cid),
      "Attended": x.kind === "cancelled" ? "Cancelled" : "Not reported", "Recommendation sent": "", "Notes": "", "Reported by": "", "Reported at": "",
      "Follow-up": outcome, "Next follow-up": rt ? { $day: rt } : "", "Followed up by": me.name, "Followed up at": stamp(), "Follow-up note": s(b.note).slice(0, 500) }, me.name, "add", "Event ID");
    return { ok: true, native: true };
  }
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
export async function sheetOrder(list: Row[], source: string, keyCol: string) {
  const ord = new Map((await sql`select data->>${keyCol} as id, key from ama_os.mirror where source = ${source}`).map((r) => [s(r.id), Number(String(r.key).slice(1)) || 1e9]));
  list.sort((a, b) => (ord.get(s(a[keyCol])) ?? 1e9) - (ord.get(s(b[keyCol])) ?? 1e9));
  return list;
}

// ---------------- Approvals (hub approvalsList_) ----------------
// Cancellations and holds are read by AMA OS. Leave, cover and training requests come from Deputy and the training tab, which
// the hub still reads: for the people who see those, the hub's answer for just those items is added (one owner per source).
const APPR = { cx: ["mark", "sarah", "busra", "tate"], hold: ["mark", "sarah", "tate"], pay: ["mark", "sarah", "hakan", "ridvan", "busra", "tate"], train: "mark" }; // 8 Dec 2026 (Mark): Tate full access (training sign-off stays Mark's)
const ageOf = (v: unknown) => { const d = day(v); return d ? diff(today(), d) : null; };
export async function approvalList(me: { first: string }, hubItems: () => Promise<Row[]>, leaveItems?: () => Promise<Row[]>) { // 8 Dec 2026: leaveItems = leave and cover read from Deputy by AMA OS (the hub is then asked only for Mark's training sign-offs)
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
  const T0 = Date.now(), tm: Record<string, number> = {};
  if (leaveItems) {
    if (me.first === APPR.train) { // Mark's training sign-offs (hub approvalsList_, "Training requests" tab); the hub is asked only until that tab has arrived
      const tr = await tab("Training requests", "Request ID").catch(() => [] as Row[]);
      const seen = tr.length || (await sql`select 1 from ama_os.mirror_runs where source = 'Training requests' limit 1`.catch(() => [])).length > 0; // the hub has sent the tab (even with no rows)
      tm.train = Date.now() - T0;
      if (seen) hub = tr.filter((r) => s(r["Status"]) === "requested").map((r) => ({ kind: "train", id: s(r["Request ID"]), area: "Training", title: s(r["Name"]) + ": " + s(r["Program"]), school: "",
        detail: s(r["Name"]) + " (" + (s(r["Role"]) || "staff") + ") asked for free access to the " + s(r["Program"]) + ". Give access in Martial Arts Mentors, then tap Access given.", age: ageOf(r["Requested at"]), yes: "Access given", no: "Not now" }));
      else { try { hub = await hubItems(); tm.hub = Date.now() - T0; } catch { /* hub busy */ } }
    }
    if (APPR.pay.includes(me.first)) {
      try { (await leaveItems()).forEach((x) => out.push(x)); } catch { /* Deputy busy: cancels and holds still show */ }
      tm.deputy = Date.now() - T0;
      try { // head instructors' leave still waiting for Grand Master's text reply (hub headLeaveItems_, "Head leave" tab)
        const t = today();
        for (const r of await tab("Head leave", "ID")) {
          const from = day(r["From"]), to = day(r["To"]) || from;
          if (!from || to < t || s(r["Status"]) !== "Waiting") continue;
          out.push({ kind: "leave", id: s(r["ID"]), area: "Leave", title: s(r["Name"]) + ": " + s(r["Leave type"]), school: "", detail: f(from) + (to !== from ? " to " + f(to) : "") + (s(r["Reason"]) ? '. "' + s(r["Reason"]).slice(0, 160) + '"' : ""), age: null, open: "Open leave" });
        }
      } catch { /* tab not copied yet */ }
    }
  } else {
    if (APPR.pay.includes(me.first) || me.first === APPR.train) { try { hub = await hubItems(); } catch { /* hub busy: cancels and holds still show */ } }
    hub.filter((x) => ["leave", "cover"].includes(s(x.kind))).forEach((x) => out.push(x));
  }
  out.sort((a, b) => Number(b.age || 0) - Number(a.age || 0));
  hub.filter((x) => s(x.kind) === "train").forEach((x) => out.push(x)); // the hub adds training requests after sorting
  return { ok: true, items: out, native: true, timing: tm };
}

// ---------------- Replies to action: new enquiries nobody has answered (hub hubReplyList_ / hubReplyDone_ / hubReplyUndo_) ----------------
// Reads the hub's Lead sources tab (the hub's 15-minute speed-to-lead check still fills it in: one owner).
const LOC_ID = "mJHWOMMUzCTf7U6UVESA";
export async function replyList() {
  const { chaseOpps, replyTrialCids, contactBasic } = await import("./ghl.ts");
  const [leads, enr, opps, fu, trialC] = await Promise.all([tab("Lead sources", "Contact ID"), sql`select data->>'Contact ID' as c from ama_os.mirror where source = 'Enrolments'`, chaseOpps().catch(() => []),
    rows("trial_followups", "Trial follow-up"), replyTrialCids().catch(() => new Set<string>())]);
  const joined = new Set(enr.map((r) => s(r.c)).filter(Boolean)), elsewhere = new Set<string>([...opps.map((o) => o.cid), ...fu.map((r) => s(r["Contact ID"])).filter(Boolean), ...trialC]);
  const now = Date.now(), DAY = 864e5;
  const list = leads.map((r) => ({ cid: s(r["Contact ID"]), at: s(r["Enquiry at"]) ? new Date(s(r["Enquiry at"])).getTime() : 0, type: s(r["Reply type"]), channel: s(r["Channel"]) }))
    .filter((k) => k.cid && k.at && now - k.at <= 7 * DAY && k.type && !/^staff/.test(k.type) && !joined.has(k.cid) && !elsewhere.has(k.cid))
    .sort((a, b) => a.at - b.at).slice(0, 40);
  const items: Row[] = [];
  // 15 Dec 2026 (Tate): the contacts are looked up 5 at a time (they were one after another: up to 40 GHL calls in a row)
  const got: Record<string, Record<string, unknown>> = {}, todo = list.map((k) => k.cid);
  await Promise.all(Array.from({ length: 5 }, async () => { for (let cid = todo.shift(); cid; cid = todo.shift()) { try { got[cid] = await contactBasic(cid); } catch { /* shown with what we have */ } } }));
  for (const k of list) {
    const c: Record<string, unknown> = got[k.cid] ?? {};
    if (c.gone) continue;
    const name = (s(c.firstName) + " " + s(c.lastName)).trim() || s(c.contactName) || s(c.name) || s(c.email) || s(c.phone) || "No name (blank enquiry)";
    if (isTest(name)) continue;
    const hrs = (now - k.at) / 36e5;
    items.push({ cid: k.cid, name, phone: s(c.phone), at: AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(k.at)).replace(/^(\w{3}),? /, "$1 ").replace(/\s?(am|pm)$/i, (y) => " " + y.trim().toUpperCase()),
      waited: hrs < 1 ? Math.max(1, Math.round(hrs * 60)) + " min" : hrs < 48 ? Math.round(hrs) + " hrs" : Math.round(hrs / 24) + " days",
      type: k.type === "automatic only" ? "Automatic message only" : "No message yet", channel: k.channel, link: "https://app.gohighlevel.com/v2/location/" + LOC_ID + "/contacts/detail/" + k.cid });
  }
  return { ok: true, items, native: true };
}
/** Staff replied from their own phone. Marking spam also tags the GHL contact, so that one stays in the hub. */
export async function replyDone(b: Row, me: { name: string }) {
  if (/spam/i.test(s(b.how))) return null;
  const cid = s(b.cid), k = (await tab("Lead sources", "Contact ID")).find((r) => s(r["Contact ID"]) === cid);
  if (!k) return { ok: false, error: "Enquiry not found." };
  const at = s(k["Enquiry at"]) ? new Date(s(k["Enquiry at"])).getTime() : 0, mins = at ? Math.max(0, Math.round((Date.now() - at) / 60000)) : "";
  await queue("Lead sources", "Contact ID", cid, { "First reply at": stamp(), "Minutes to first reply": mins, "Reply type": "staff (marked by " + (me.name || "staff") + ")" + (s(b.how) && !/replied/i.test(s(b.how)) ? " - " + s(b.how).slice(0, 60) : ""), "Checked at": stamp() }, me.name);
  return { ok: true, native: true };
}
export async function replyUndo(b: Row, me: { name: string }) {
  if (/spam/i.test(s(b.how))) return null;
  const cid = s(b.cid), k = (await tab("Lead sources", "Contact ID")).find((r) => s(r["Contact ID"]) === cid);
  if (!k) return { ok: false, error: "Enquiry not found." };
  await queue("Lead sources", "Contact ID", cid, { "First reply at": "", "Minutes to first reply": "", "Reply type": "", "Checked at": "" }, me.name);
  return { ok: true, native: true };
}
async function queue(source: string, keyCol: string, id: string, fields: Row, actor: string) {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${source}, ${id}, ${keyCol}, 'set', ${sql.json(fields as never)}, ${actor})`;
}

// ---------------- Print requests and hub change requests: lists (hub printReq_ / hubReq_). Adding and approving stay in the hub: they text and email. ----------------
const isIso = (v: unknown) => /^\d{4}-\d{2}-\d{2}T/.test(s(v));
const ftAt = (v: unknown) => isIso(v) ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(s(v))).replace(/^(\w{3}),? /, "$1 ").replace(",", "").replace(/\s?(am|pm)$/i, (y) => y.trim().toUpperCase()) : s(v); // EEE d MMM h:mma
const fdDay = (v: unknown) => isIso(v) ? fmtDay(day(v)) : s(v);
const str = (v: unknown) => v === undefined || v === null ? "" : String(v);
export async function printList(me: { first: string; perms?: string[] }) {
  const rows = (await tab("Print requests", "Id")).filter((r) => s(r["Id"])).reverse();
  const list = rows.map((r) => ({ id: str(r["Id"]), at: ftAt(r["Date"]), from: str(r["From"]), what: str(r["What"]), size: str(r["Size"]), qty: r["Quantity"] ?? "", sides: str(r["Sides"]), link: str(r["Artwork link"]),
    by: s(r["Needed by"]) ? (isIso(r["Needed by"]) ? fdDay(r["Needed by"]) : fmtDay(s(r["Needed by"]).slice(0, 10))) : "", school: str(r["School"]), notes: str(r["Notes"]), status: str(r["Status"]) || "New", note: str(r["Mark's note"]),
    approvedBy: str(r["Approved by"]), approvedAt: ftAt(r["Approved at"]), sentAt: ftAt(r["Sent to A1"]), a1Result: str(r["A1 email result"]) }));
  return { ok: true, boss: can(me, "printboss"), a1On: true, sizes: ["A1 poster", "A2 poster", "A3 poster", "A4", "A5 flyer", "DL flyer", "Banner", "Other"], statuses: ["New", "Approved", "Sent to A1", "Done", "Not now"], list, native: true };
}
export async function hubReqList(me: { name: string; first: string; perms?: string[] }) {
  const rows = (await tab("Hub change requests", "Id")).filter((r) => s(r["Id"])).reverse();
  return { ok: true, boss: can(me, "hubreqboss"), me: me.name, list: rows.map((r) => ({ id: str(r["Id"]), at: ftAt(r["Date"]), from: str(r["From"]), where: str(r["Where in the hub"]), text: str(r["Request"]), soon: str(r["How soon"]), status: str(r["Status"]), note: str(r["Mark's note"]) })), native: true };
}
