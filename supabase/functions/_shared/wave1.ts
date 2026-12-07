// 7 Dec 2026 (Mark): wave 1 of moving the hub into AMA OS. New-member calls, requests and referrals are read by AMA OS itself,
// from the hub tabs the hub sends every 5 minutes (after running its own tidy-up jobs: new families added, system emails sorted,
// referrals synced), with any AMA OS change not yet copied to the hub laid on top. Same rules and wording as the hub.
import { sql } from "./amaos.ts";
import { stamp, unstamp } from "./holds.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const last9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const pretty = (m: string) => m.length === 9 ? "0" + m.slice(0, 3) + " " + m.slice(3, 6) + " " + m.slice(6) : m;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export function day(v: unknown): string {
  const t = s(v); if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t));
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(t); if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const d = new Date(t); return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}
const diff = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 864e5);
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => d ? new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...o }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
const fmtAt = (v: unknown, o: Intl.DateTimeFormatOptions) => { const d = new Date(s(v)); return isNaN(d.getTime()) ? s(v) : new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(d).replace(",", "").replace(/\s?(am|pm)$/i, (x) => " " + x.trim().toUpperCase()); };

/** A hub tab as AMA OS last received it, with AMA OS changes not yet copied to the hub laid on top. _row = sheet row. */
export async function tab(source: string, keyCol: string): Promise<(Row & { _row: number })[]> {
  const rows = await sql`select key, data, synced_at from ama_os.mirror where source = ${source}`;
  const pend = await sql`select record_id, fields from ama_os.hub_outbox where tab = ${source} and done_at is null order by id`;
  const out: (Row & { _row: number })[] = rows.map((r) => ({ ...(r.data as Row), _row: Number(String(r.key).replace(/^r/, "")) || 0 }));
  const by = new Map(out.map((r) => [s(r[keyCol]), r]));
  for (const p of pend) { const r = by.get(String(p.record_id)); if (r) Object.assign(r, unstamp(p.fields as Row)); }
  return out.sort((a, b) => a._row - b._row);
}
/** How fresh the hub copy is (minutes), so a screen can say so. */
export async function freshness(source: string) { const r = await sql`select max(synced_at) as at from ama_os.mirror where source = ${source}`; return r[0]?.at ? Math.round((Date.now() - new Date(r[0].at as string).getTime()) / 60000) : null; }
async function queue(source: string, keyCol: string, id: string, fields: Row, actor: string) {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${source}, ${id}, ${keyCol}, 'set', ${sql.json(fields as never)}, ${actor})`;
}

// ---------------- New-member calls (hub nmList_ / nmFamilies_) ----------------
const NM = {"maxDays": 100, "stages": [{"k": "first", "d": 0, "owner": "instructor", "t": "First class: welcome"}, {"k": "call3", "d": 3, "owner": "office", "t": "Day 3: first class call"}, {"k": "text7", "d": 7, "owner": "auto", "t": "Day 7: automatic text"}, {"k": "second", "d": 10, "owner": "office", "t": "Day 10: second class check"}, {"k": "call14", "d": 14, "owner": "office", "t": "Day 14: goals and grading call"}, {"k": "goal21", "d": 21, "owner": "instructor", "t": "Day 21: goal-setting chat"}, {"k": "text30", "d": 30, "owner": "auto", "t": "Day 30: automatic text"}, {"k": "call42", "d": 42, "owner": "office", "t": "Day 42: 6-week call"}, {"k": "prog60", "d": 60, "owner": "instructor", "t": "Day 60: progress chat"}, {"k": "text90", "d": 90, "owner": "auto", "t": "Day 90: milestone text"}], "guide": {"first": "Greet {student} by name, introduce them to a buddy, and give them an easy win in class. Tell the parent one good thing at the end.", "call3": "Hi {parent}, it's {me} from AMA {school}. Just calling to see how {student}'s first class went. What did they enjoy? Anything we can help with: uniform, class times, anything at all?", "second": "Check EFC: has {student} been to a second class? If yes, tap Been back. If not, call: \"We loved having {student} in class. When are they coming next? Let's lock in the day so it becomes part of the week.\"", "call14": "Ask how {student} is finding it, explain how stripes and gradings work, and ask what they would love {student} to get out of training. Write the goal in the notes.", "goal21": "Set a simple goal with {student} (next stripe, a technique, a habit) and tell the parent what it is.", "call42": "Six weeks in: ask what has changed for {student}. If they come regularly and love it, mention the next package up. If attendance has dropped, find out why and book the next class.", "prog60": "Tell {student} and the parent what progress you have seen and what they need for their next grading."}, "reviewLinks": {"Marrickville": "https://search.google.com/local/writereview?placeid=ChIJAYmrgGmwEmsRV7zK2w9Miy4", "Auburn": "https://search.google.com/local/writereview?placeid=ChIJX1fvSbC8EmsR5fewOuSa0UU", "Concord": "https://search.google.com/local/writereview?placeid=ChIJ_1KBrl-7EmsRgCfAcR7MEy0", "Sydenham": "https://search.google.com/local/writereview?placeid=ChIJs3whOlGxEmsR8u2rjx1XQ_Q", "Sylvania": "https://search.google.com/local/writereview?placeid=ChIJe1eOWDy5EmsRD7i2KMXCnfI"}} as { maxDays: number; stages: { k: string; d: number; owner: string; t: string }[]; guide: Record<string, string>; reviewLinks: Record<string, string> };
/** hub absPauseMaps_: families on hold or cancelling. */
function pauses(holds: Row[], cx: Row[], t: string) {
  const hold: Record<string, { active: boolean; end: string; text: string }> = {}, can: Record<string, { gone: boolean; text: string }> = {};
  const dm = (d: string) => fmtDay(d, { day: "numeric", month: "short" });
  for (const r of holds) {
    const st = s(r["Status"]); if (/declin|withdrawn|^saved|cancel|test/i.test(st)) continue;
    const m = last9(r["Mobile"]); if (m.length !== 9) continue;
    const start = day(r["Freeze starts"]), end = day(r["Resumed at"]) || day(r["Freeze ends"]), active = !end || end >= t;
    const text = /await/i.test(st) ? `Hold requested (${st})` : start && start > t ? `Hold starts ${dm(start)}${end ? ", until " + dm(end) : ""}` : `On hold${end ? " until " + dm(end) : ""}`;
    const prev = hold[m]; if (!prev || (end && (!prev.end || end > prev.end))) hold[m] = { active, end, text };
  }
  for (const r of cx) {
    const st = s(r["Status"]); if (/test|withdrawn|^saved|declin/i.test(st)) continue;
    const m = last9(r["Mobile"]); if (m.length !== 9) continue;
    const last = day(r["Last class"]) || day(r["Notice ends"]);
    can[m] = { gone: !!(last && last < t), text: `Cancelling (${st})${last ? ", last class " + fmtDay(last, { day: "numeric", month: "short" }) : ""}` };
  }
  return { hold, can };
}
const MON: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
function spokeWithin(notes: unknown, t: string, days: number) {
  const y = Number(t.slice(0, 4));
  return s(notes).split(" | ").some((ln) => {
    const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (?!System)[^:]+: (.*)$/.exec(ln.trim()); if (!m || !MON[m[2]]) return false;
    if (!/(call|check): done|Second class confirmed|No second class yet: called/.test(m[3])) return false;
    let d = `${y}-${String(MON[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`; if (d > addDays(t, 1)) d = `${y - 1}${d.slice(4)}`;
    return diff(t, d) <= days;
  });
}
const absLog = (n: unknown) => { const x = s(n), i = x.indexOf(" | "); return i > -1 ? x.slice(i + 3) : ""; };
function fill(tpl: string, x: { parentFirst: string; students: string[]; school: string }, me: string) {
  return tpl.split("{parent}").join(x.parentFirst || "there").split("{student}").join(x.students.map((v) => v.split(" ")[0]).join(" and "))
    .split("{school}").join(x.school || "").split("{me}").join(me || "[your name]").split("{link}").join(NM.reviewLinks[x.school] || "");
}
/** Same answer as the hub's nmlist for office staff (instructors still use the hub's, which knows the roster). */
export async function newMemberList(me: { name: string }) {
  const t = today(), [rows, holds, cx, later] = await Promise.all([tab("New members", "Key"), tab("Holds", "Request ID"), tab("Cancellations", "Request ID"), tab("Later starts", "Mobile")]);
  // The hub lists only families still on the Enrolments tab. AMA OS's copy of that tab is nightly, so anyone added since then counts too.
  const en = await sql`select data->>'Mobile' as m, data->>'Contact ID' as c, synced_at from ama_os.mirror where source = 'Enrolments'`;
  const enKeys = new Set<string>(); let enAt = ""; for (const r of en) { const m = last9(r.m), c = s(r.c); if (m.length === 9) enKeys.add("m" + m); if (c) enKeys.add("c" + c); const a = day(r.synced_at); if (a > enAt) enAt = a; }
  const P = pauses(holds, cx, t), L: Record<string, string> = {};
  for (const r of later) { const m = last9(r["Mobile"]), d = day(r["Start date"]); if (m.length === 9 && d) L[m] = d; }
  const first = s(me.name).split(" ")[0], items: Row[] = [];
  for (const v of rows) {
    const key = s(v["Key"]); if (!key) continue;
    const status = s(v["Status"]); if (status === "Removed" || /^closed/i.test(status)) continue;
    const mob = last9(v["Mobile"]), joined = day(v["Start date"]); if (!joined) continue;
    if (enKeys.size && !enKeys.has(key) && !(enAt && (joined >= addDays(enAt, -1) || day(v["Updated at"]) >= enAt))) continue;
    const start = mob && L[mob] && L[mob] > joined ? L[mob] : joined, days = diff(t, start); if (days > NM.maxDays) continue;
    const done = s(v["Done"]).split(",").map((x) => x.trim()).filter(Boolean);
    let cur = -1; NM.stages.forEach((st, i) => { if (days >= st.d) cur = i; }); const st = cur > -1 ? NM.stages[cur] : null;
    let group = "later", note = ""; const hp = P.hold[mob], cp = P.can[mob];
    if (cp) { group = "paused"; note = cp.text; }
    else if (hp && hp.active) { group = "paused"; note = hp.text; }
    else if (/^concern/i.test(status)) { group = "concern"; note = "Concern raised: needs follow-up"; }
    else if (days < 0) { group = "later"; note = "Starts " + fmtDay(start, { weekday: "short", day: "numeric", month: "short" }); }
    else if (st && !done.includes(st.k) && !(st.owner === "office" && spokeWithin(v["Notes"], t, 7))) { group = st.owner; note = st.t; }
    else { const nx = NM.stages[cur + 1]; note = nx ? `Next: ${nx.t} (${fmtDay(addDays(start, nx.d), { weekday: "short", day: "numeric", month: "short" })})` : "First 90 days complete"; group = nx ? "later" : "complete"; }
    const family = s(v["Family"]), students = s(v["Students"]).split(",").map((x) => x.trim()).filter(Boolean);
    const x = { key, trow: v._row, parent: family, parentFirst: family.split(" ")[0], mobile: mob ? pretty(mob) : "", school: s(v["School"]), students,
      start: fmtDay(start, { weekday: "short", day: "numeric", month: "short" }), days, stage: st ? st.k : "", stageText: st ? st.t : "Not started yet", stageDay: st ? st.d : 0,
      group, note, done, log: absLog(v["Notes"]), by: s(v["Handled by"]), guide: "" };
    const g = NM.guide[x.stage]; x.guide = g ? fill(g, x, first) : "";
    items.push(x);
  }
  items.sort((a, b) => Number(b.days) - Number(a.days));
  return { ok: true, instructor: false, items, stages: NM.stages.map((v) => ({ k: v.k, t: v.t, owner: v.owner })), native: true, copyAge: await freshness("New members") };
}

// ---------------- Requests to log (hub reqList_ / reqAct_) ----------------
function reqView(r: Row) {
  const at = s(r["Received at"]), t = at ? new Date(at) : null, age = t && !isNaN(t.getTime()) ? Math.floor((Date.now() - t.getTime()) / 864e5) : null;
  const via = /^australian martial arts|^ama\b/i.test(s(r["From"])), sm = s(r["Summary"]);
  const fwFrom = via ? ((/,\s*([A-Z][\w'-]+(?: [A-Z][\w'-]+)+) wrote:/.exec(sm) || [])[1] || "") : "", fwKid = via ? ((/FWD:\s*(?:Fw:\s*)?(.+?)\s+(?:CANCEL|HOLD|PAUSE)\b/i.exec(sm) || [])[1] || "") : "";
  const viaSchool = via ? s(r["From"]).replace(/^.*-\s*/, "").replace(/^West$/i, "Auburn") : "";
  return { id: r["ID"], at: t && !isNaN(t.getTime()) ? fmtAt(at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : at, age, source: r["Source"], type: r["Type"],
    from: fwFrom || (via ? (fwKid ? fwKid + " (forwarded by EFC)" : "Forwarded by EFC (" + viaSchool + ")") : r["From"]), email: r["Email"], mobile: s(r["Mobile"]),
    school: r["School"] || viaSchool, students: r["Students"] || fwKid, summary: r["Summary"], link: r["Link"], status: r["Status"], linked: r["Linked ID"], by: r["Actioned by"],
    done: s(r["Actioned at"]) ? fmtAt(r["Actioned at"], { day: "numeric", month: "short" }) : "", notes: r["Notes"] };
}
export async function requestList(b: Row) {
  const type = s(b.type), rows = (await tab("Requests received", "ID")).filter((r) => !type || r["Type"] === type);
  const open = rows.filter((r) => s(r["Status"]) === "received").map(reqView);
  const recent = rows.filter((r) => s(r["Status"]) !== "received" && s(r["Actioned at"]) && Date.now() - new Date(s(r["Actioned at"])).getTime() < 14 * 864e5).map(reqView);
  return { ok: true, open, recent: recent.reverse().slice(0, 30), native: true, copyAge: await freshness("Requests received") };
}
const REQ_OK: Record<string, string> = { logged: "logged in the hub", agreed: "agreed by email", notreq: "not a request", stayed: "staying (saved)", reopen: "received" };
/** Simple status changes. Moving a request to a hold, cancellation or party, or fast-tracking it, still goes through the hub. */
export async function requestAction(b: Row, me: { name: string }) {
  const act = s(b.act), id = s(b.id);
  if (!REQ_OK[act]) return null;
  const r = (await tab("Requests received", "ID")).find((x) => s(x["ID"]) === id); if (!r) return { ok: false, error: "Request not found." };
  const f: Row = { Status: REQ_OK[act], "Actioned by": act === "reopen" ? "" : me.name, "Actioned at": act === "reopen" ? "" : stamp() };
  if (b.linked) f["Linked ID"] = s(b.linked);
  if (b.note) f["Notes"] = s(r["Notes"]) + (s(r["Notes"]) ? " | " : "") + s(b.note);
  await queue("Requests received", "ID", id, f, me.name);
  return { ok: true, native: true };
}

// ---------------- Referrals (hub refList_) ----------------
const REF = { owner: "Tate", keepDays: 60, retryDays: 2, from: "2026-08-05", rewards: ["$50 VISA gift card", "Parents Night Out ticket", "$50 off payments", "No reward wanted"] };
const vague = (n: unknown) => { const x = s(n); return !x || /^(sibling|siblings|brother|sister|mum|mom|dad|parent|parents|family|friend|friends|cousin|n\/?a|none|unknown|staff|website)$/i.test(x) || !/\s/.test(x); };
function refStage(v: Row, t: string) {
  const action = s(v["Action"]), status = s(v["Status"]), d = day(v["Enrolled date"]);
  if (s(v["Presented at"])) return "done";
  if (s(v["Reward ready at"])) return "present";
  if (/^(called|sms|notified|thanked)/i.test(action) || /^thanked/i.test(status)) return /no reward/i.test(status) ? "done" : "prepare";
  if (/not a member|closed/i.test(action + " " + status)) return "done";
  if (/historical|no member recorded/i.test(status) && !action) return "done";
  if (!d || d < REF.from || diff(t, d) > REF.keepDays) return "old";
  if (vague(v["Member who referred"]) && !/no answer|voicemail/i.test(action)) return "check";
  if (/no answer|voicemail/i.test(action)) { const ad = day(v["Action date"]); return ad && diff(t, ad) < REF.retryDays ? "wait" : "call"; }
  return "call";
}
export async function referralList() {
  const t = today(), rows = await tab("Referral history", "_row"), out: Row[] = [];
  for (const v of rows) {
    const stage = refStage(v, t); if (stage === "done" || stage === "old") continue;
    const d = day(v["Enrolled date"]), po = s(v["Present on"]);
    out.push({ row: v._row, stage, date: fmtDay(d, { weekday: "short", day: "numeric", month: "short" }), days: d ? diff(t, d) : null, loc: s(v["Location"]), student: s(v["Student who joined"]),
      by: s(v["Member who referred"]), mobile: s(v["Referrer mobile"]), action: s(v["Action"]), actionDate: s(v["Action date"]) ? fmtAt(v["Action date"], { day: "numeric", month: "short" }) : "",
      reward: s(v["Reward chosen"]), notes: s(v["Notes"]), doneBy: s(v["Done by"]), instructor: s(v["Presenting instructor"]),
      readyAt: s(v["Reward ready at"]) ? fmtAt(v["Reward ready at"], { day: "numeric", month: "short" }) : "",
      presentOn: po ? fmtAt(po, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(" AM", "AM").replace(" PM", "PM") : "",
      presentLate: po ? new Date(po).getTime() < Date.now() - 3600000 : false });
  }
  const staff = (await sql`select name from ama_os.staff where active order by name`).map((r) => String(r.name));
  return { ok: true, items: out, owner: REF.owner, rewards: REF.rewards, staff, native: true, copyAge: await freshness("Referral history") };
}

// ---------------- Cancellations (hub cxList_ / cxSent_) ----------------
const isoLike = (v: unknown) => /^\d{4}-\d{2}-\d{2}T/.test(s(v));
const cxDate = (v: unknown) => s(v) ? fmtAt(v, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
const cxStamp = (v: unknown) => !s(v) ? "" : isoLike(v) ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(s(v))).replace(/^(\w{3}), /, "$1 ").replace(/\s?(am|pm)$/i, (x) => x.trim().toUpperCase()).replace(":00", "") : s(v); // hub: EEE d MMM, h:mma
export async function cancelList() {
  const out: Row[] = [];
  for (const v of await tab("Cancellations", "Request ID")) {
    const st = s(v["Status"]);
    if (/^saved|withdrawn|^duplicate/i.test(st) || (s(v["EFC actioned at"]) && !(/^yes/i.test(s(v["Complaint"])) && !s(v["Complaint outcome"])))) continue;
    if (!s(v["Request ID"]) && !st) continue;
    const m = last9(v["Mobile"]);
    out.push({ id: v["Request ID"], status: st, holder: v["Account holder"], mobile: s(v["Mobile"]) ? (m.length === 9 ? pretty(m) : s(v["Mobile"])) : "", students: v["Students"], loc: v["Trains at"], reason: v["Reason"],
      words: v["In their words"], staffNotes: s(v["Staff notes"]), logged: cxDate(v["Logged at"]), noticeEnds: cxDate(v["Notice ends"]), lastClass: cxDate(v["Last class"]), wanted: cxDate(v["Wanted last class"]),
      uniform: v["Uniform balance"], by: v["Taken by"], approvedBy: v["Approved by"], complaint: v["Complaint"], complaintOutcome: s(v["Complaint outcome"]), efcDone: !!s(v["EFC actioned at"]),
      signedAt: cxDate(v["Signed at"]), pdf: s(v["Agreement PDF"]), email: s(v["Email"]), linkSent: s(v["Sign link sent"]) });
  }
  return { ok: true, items: out, native: true, copyAge: await freshness("Cancellations") };
}
export async function cancelSent() {
  const out: (Row & { ts: number })[] = [];
  for (const v of await tab("Cancellations", "Request ID")) {
    const sent = v["Sign link sent"]; if (!s(sent)) continue;
    const ts = isoLike(sent) ? new Date(s(sent)).getTime() : (s(v["Logged at"]) ? new Date(s(v["Logged at"])).getTime() || 0 : 0), m = last9(v["Mobile"]);
    out.push({ id: s(v["Request ID"]), approvedBy: s(v["Approved by"]), efcBy: s(v["EFC actioned by"]), holder: s(v["Account holder"]), students: s(v["Students"]), loc: s(v["Trains at"]),
      mobile: s(v["Mobile"]) ? (m.length === 9 ? pretty(m) : s(v["Mobile"])) : "", sent: cxStamp(sent).replace(/^sent\s+/i, ""), sentOk: isoLike(sent) || !/^not sent/i.test(s(sent)),
      signed: cxStamp(v["Signed at"]), status: s(v["Status"]), takenBy: s(v["Taken by"]), efc: cxStamp(v["EFC actioned at"]), ts });
  }
  out.sort((a, b) => b.ts - a.ts);
  return { ok: true, items: out.slice(0, 150), native: true };
}
