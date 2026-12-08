// 7 Dec 2026 (Mark): wave 1 of moving the hub into AMA OS. New-member calls, requests and referrals are read by AMA OS itself,
// from the hub tabs the hub sends every 5 minutes (after running its own tidy-up jobs: new families added, system emails sorted,
// referrals synced), with any AMA OS change not yet copied to the hub laid on top. Same rules and wording as the hub.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { stamp, unstamp } from "./holds.ts";
import { lastMessages, lastMessagesSaved, sydMidnight } from "./ghl.ts";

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
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => d ? AU({ timeZone: "UTC", ...o }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
const fmtAt = (v: unknown, o: Intl.DateTimeFormatOptions) => { const d = new Date(s(v)); return isNaN(d.getTime()) ? s(v) : AU({ timeZone: TZ, ...o }).format(d).replace(",", "").replace(/\s?(am|pm)$/i, (x) => " " + x.trim().toUpperCase()); };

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
  try { await markDuplicates(rows, open); } catch (_) { /* the list still shows without the duplicate hints */ }
  const recent = rows.filter((r) => s(r["Status"]) !== "received" && s(r["Actioned at"]) && Date.now() - new Date(s(r["Actioned at"])).getTime() < 14 * 864e5).map(reqView);
  return { ok: true, open, recent: recent.reverse().slice(0, 30), native: true, copyAge: await freshness("Requests received") };
}
const REQ_OK: Record<string, string> = { logged: "logged in the hub", agreed: "agreed by email", notreq: "not a request", stayed: "staying (saved)", reopen: "received", duplicate: "duplicate" };
/** 8 Dec 2026 (Sarah, Mark): spot repeats. An open hold or cancel request is marked when the same person (name, email or mobile) sent the same
 * kind of request earlier (open or done in the last 30 days), or when their cancellation or hold is already logged (within 60 days). Nothing is
 * changed: the card shows why, and staff tap Duplicate to clear it (no one is contacted). */
async function markDuplicates(rows: Row[], open: Row[]) {
  const nm = (v: unknown) => s(v).toLowerCase().replace(/\(.*?\)/g, "").replace(/cancellation form:?|hold form:?|fwd?:|re:/gi, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const keys = (name: unknown, email: unknown, mob: unknown) => [nm(name) && nm(name).split(" ").length > 1 ? "n:" + nm(name) : "", s(email) ? "e:" + s(email).toLowerCase() : "", last9(mob).length === 9 ? "m:" + last9(mob) : ""].filter(Boolean);
  const when = (v: unknown) => { const t = new Date(s(v)).getTime(); return isNaN(t) ? 0 : t; };
  const D = 864e5, now = Date.now();
  const all = rows.filter((r) => /^(hold|cancel)/i.test(s(r["Type"]))).map((r) => ({ id: s(r["ID"]), type: s(r["Type"]).toLowerCase().slice(0, 4), at: when(r["Received at"]), open: s(r["Status"]) === "received", k: keys(r["From"], r["Email"], r["Mobile"]) }));
  const need = open.some((x) => /^cancel/i.test(s(x.type))), needH = open.some((x) => /^hold/i.test(s(x.type)));
  const [cx, hl] = await Promise.all([need ? tab("Cancellations", "Request ID") : Promise.resolve([] as Row[]), needH ? tab("Holds", "Request ID") : Promise.resolve([] as Row[])]);
  const logged = (src: Row[], kind: string) => src.map((v) => ({ id: s(v["Request ID"]), at: when(v["Logged at"]) || when(v["Created at"]), status: s(v["Status"]), kind, k: keys(v["Account holder"], v["Email"], v["Mobile"]) }));
  const L = [...logged(cx as Row[], "canc"), ...logged(hl as Row[], "hold")];
  const fmt = (t: number) => AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(t));
  for (const x of open) {
    const me = all.find((r) => r.id === s(x.id)); if (!me || !me.k.length) continue;
    const same = (k: string[]) => k.some((y) => me.k.includes(y));
    const earlier = all.filter((r) => r.id !== me.id && r.type === me.type && same(r.k) && r.at && r.at <= me.at && (r.open || now - r.at < 30 * D)).sort((a, c) => a.at - c.at)[0];
    if (earlier) x.dup = { of: earlier.id, why: "Same " + (me.type === "hold" ? "hold" : "cancellation") + " request from the same person on " + fmt(earlier.at) + (earlier.open ? " (also still open)" : " (already done)") };
    const lg = L.filter((v) => v.kind === me.type && same(v.k) && v.at && Math.abs(v.at - me.at) < 60 * D && !/declin|withdraw|rejoin|test/i.test(v.status)).sort((a, c) => c.at - a.at)[0]; // a declined or withdrawn one may be a fresh request
    if (lg) x.logged = { of: lg.id, why: (lg.kind === "hold" ? "Hold" : "Cancellation") + " already logged " + fmt(lg.at) + (lg.status ? " (" + lg.status + ")" : "") };
  }
}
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
const cxStamp = (v: unknown) => !s(v) ? "" : isoLike(v) ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(s(v))).replace(/^(\w{3}), /, "$1 ").replace(/\s?(am|pm)$/i, (x) => x.trim().toUpperCase()).replace(":00", "") : s(v); // hub: EEE d MMM, h:mma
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


// ---------------- Absent follow-up (hub absList_: absFamilies_ + absReplies_ + absTagExtras_ + absRank_) ----------------
// Reads the Absentees tab the hub sends (after its own clean-up has closed duplicates and members who came back), plus each
// absentee's age and parent name and the "training, not signing in" pauses ("Abs extras"). Replies come from GHL through AMA OS's own key.
const ABSC = {"stages": [{"k": "auto7", "d": 9, "owner": "auto", "t": "Day 9: automatic text"}, {"k": "call1", "d": 12, "owner": "office", "t": "Day 12: call"}, {"k": "video", "d": 15, "owner": "instructor", "t": "Day 15: instructor video"}, {"k": "call2", "d": 18, "owner": "office", "t": "Day 18: second call"}, {"k": "head", "d": 21, "owner": "head", "t": "Day 21: head instructor call"}, {"k": "auto30", "d": 30, "owner": "auto", "t": "Day 30: automatic text"}, {"k": "final", "d": 35, "owner": "office", "t": "Day 35: last try, then close"}], "reasons": [{"k": "busy", "t": "Busy / family schedule", "say": "Totally understand, life gets full. Is it the day or the time that is hard right now? Let us find one class a week that fits, so they keep their progress. Which day this week works best, their usual class or another one?"}, {"k": "sick", "t": "Sick or injured", "say": "Sorry to hear that, I hope they are feeling better. When the doctor says it is fine, let us ease them back with a lighter class. Shall I pencil them in for next week?"}, {"k": "times", "t": "Class times do not suit", "say": "Let us fix that. Which days and times work for you now? There are other classes at this school and at our other schools."}, {"k": "motivation", "t": "Lost motivation", "say": "That is really common, and it usually passes quickly once they are back with their friends. Their instructor would love to see them. Can we book one class this week and see how they go?"}, {"k": "money", "t": "Money", "say": "Thanks for telling me. We have options, like a smaller package or a short pause, so they do not lose their progress. Can I go through those with you?"}, {"k": "away", "t": "Holiday / away", "say": "Lovely, I hope it was a good break. When are you back? Let us lock in their first class home so they get straight back into the routine."}, {"k": "other", "t": "Something else", "say": "Listen, let them explain, and ask: is that the main thing stopping them? Then offer options and book a class."}], "saves": ["Reduce classes a week", "Change class time", "Catch-up session", "Buddy up with a friend", "Short pause / hold"], "outcomes": [{"k": "booked", "t": "Return class booked", "tip": ""}, {"k": "replied", "t": "Replied - no follow up required", "tip": ""}, {"k": "hold", "t": "Wants a hold", "tip": "Start a hold from the dashboard (Holds) while you are on the phone."}, {"k": "cancel", "t": "Wants to cancel", "tip": "Start a cancellation from the dashboard so the save offers come up."}, {"k": "efc", "t": "Was in class: add missed classes to live attendance in EFC", "tip": ""}, {"k": "other", "t": "Something else", "tip": ""}], "heads": {"Marrickville": ["Mark", "Sarah", "Hakan", "Lincoln", "Georgia", "Scarlett", "Mady", "Bianca"], "Sydenham": ["Lincoln", "Phu", "Richard", "Bella"], "Concord": ["Gericho", "Mady", "Phu"], "Auburn": ["Gericho", "Lincoln", "Derya", "Bianca"], "Sylvania": ["Phu", "Nicole"]}, "videoScript": "Hey {parent}, it's {instructor} from AMA {school}. I noticed we haven't seen {student} for a couple of weeks and wanted to check in. They've been doing really well and I don't want them losing momentum. We'd love to see them back this week. Can we book something in?", "sendOn": false} as { stages: { k: string; d: number; owner: string; t: string }[]; reasons: unknown; saves: unknown; outcomes: { k: string; t: string; tip: string }[]; heads: Record<string, string[]>; videoScript: string; sendOn: boolean };
const ABS2 = { silenceDays: 90, fourteenFrom: "2026-10-26T21:20:00+11:00", repeatDays: 30, repeatMin: 2, rankTop: 25 };
const XMAS2 = { from: "2026-12-21", to: "2027-01-11" };
const absStageAt = (d: number) => { let x = -1; ABSC.stages.forEach((st, i) => { if (d >= st.d) x = i; }); return x; };
const absStageIdx = (k: string) => ABSC.stages.findIndex((st) => st.k === k);
const xmasPause = (from: string, to: string) => { const a = from > XMAS2.from ? from : XMAS2.from, b = to < XMAS2.to ? to : XMAS2.to; return b > a ? diff(b, a) : 0; };
const absParent = (notes: unknown) => { const m = /Parent:\s*([^|]*)/i.exec(s(notes)); let p = m ? m[1].trim() : ""; if (p && p.indexOf(" ") < 0) p = p.replace(/([a-z])([A-Z])/g, "$1 $2"); return p; };
const logDate = (p: string, t: string) => { const m = /^(\d{1,2}) ([A-Z][a-z]{2})/.exec(p.trim()); if (!m || !MON[m[2]]) return ""; const y = Number(t.slice(0, 4)); let d = `${y}-${String(MON[m[2]]).padStart(2, "0")}-${m[1].padStart(2, "0")}`; if (diff(d, t) > 40) d = `${y - 1}${d.slice(4)}`; return d; };
export async function absentList(me: { name: string }, opt: { dry?: boolean } = {}) {
  const t = today(), [rows, holds, cx, extras] = await Promise.all([tab("Absentees", "_row"), tab("Holds", "Request ID"), tab("Cancellations", "Request ID"), tab("Abs extras", "_none")]);
  const P = pauses(holds, cx, t), KID: Record<string, { age: number; parent: string }> = {}, NSI: Record<string, { until: string; by: string }> = {};
  for (const e of extras) { if (s(e.family)) NSI[s(e.family)] = { until: s(e.until), by: s(e.by) }; else KID[s(e.id) + "|" + s(e.name)] = { age: Number(e.age) || 0, parent: s(e.parent) }; }
  const lk = (v: Row) => day(v["Last attended"]);
  const silenced: Record<string, 1> = {}, has14: Record<string, 1> = {}, fixes: Row[] = [], recentBack: string[] = [];
  for (const v of rows) {
    const id = s(v["EFC member ID"]), out = s(v["Outcome"]), st = s(v["Status"]), rec = s(v["Received at"]), recD = day(rec);
    if (id && (s(v["Days absent"]) === "14" || (rec && new Date(rec) < new Date(ABS2.fourteenFrom)))) has14[id + "|" + lk(v)] = 1;
    if (out === "EFC record wrong" && id) { const at = recD || t; if (!/^EFC fixed/i.test(st) && diff(t, at) < ABS2.silenceDays) silenced[id] = 1;
      if (!/^EFC fixed/i.test(st)) fixes.push({ row: v._row, name: (s(v["First name"]) + " " + s(v["Last name"])).trim(), school: s(v["School"]), note: absLog(v["Notes"]) }); }
    if (/^Back/.test(out) && rec && (sydMidnight(t) - new Date(rec).getTime()) / 864e5 < 10) recentBack.push((s(v["First name"]) + " " + s(v["Last name"])).trim() + " (" + out + ")");
  }
  const open: Record<string, { v: Row & { _row: number }; lk: string; id: string }> = {};
  for (const v of rows) {
    const st = s(v["Status"]), id = s(v["EFC member ID"]); if (/^closed|^efc fixed/i.test(st)) continue;
    const name = (s(v["First name"]) + " " + s(v["Last name"])).trim(); if (/^\s*zz\b|\btest\b/i.test(name)) continue;
    if (id && silenced[id] && s(v["Outcome"]) !== "EFC record wrong") continue;
    const key = id || "r" + v._row, k = lk(v), prev = open[key];
    if (prev && !(k > prev.lk)) continue;
    open[key] = { v, lk: k, id };
  }
  type Fam = { key: string; rows: number[]; members: Row[]; parent: string; mobile: string; e164: string; school: string; status: string; by: string; log: string; done: number; reason: string; received: string; pause: { g: string; t: string } | null };
  const fam: Record<string, Fam> = {};
  for (const o of Object.values(open)) {
    const v = o.v, lastAt = lk(v), mob0 = last9(v["Mobile"]), hp = P.hold[mob0], cp = P.can[mob0];
    if (cp && cp.gone) continue;
    let base = lastAt; if (hp && hp.end && hp.end < t && (!base || hp.end > base)) base = hp.end;
    const days = base ? Math.max(0, diff(t, base) - xmasPause(base, t)) : null, rawDays = lastAt ? diff(t, lastAt) : null, rec = s(v["Received at"]);
    if (o.id && /^(7|9)$/.test(s(v["Days absent"])) && !hp && rawDays !== null && rawDays >= 16 && !has14[o.id + "|" + o.lk] && rec && new Date(rec) >= new Date(ABS2.fourteenFrom)) continue;
    const mob = s(v["Mobile"]), d9 = last9(mob), email = s(v["Email"]).toLowerCase(), fk = d9.length === 9 ? "m" + d9 : email ? "e" + email : "r" + v._row;
    const parent = absParent(v["Notes"]);
    const f = fam[fk] ??= { key: fk, rows: [], members: [], parent, mobile: d9.length === 9 ? pretty(d9) : mob, e164: d9.length === 9 ? "+61" + d9 : "", school: s(v["School"]), status: "", by: "", log: "", done: -1, reason: "", received: day(rec), pause: null };
    if (hp && hp.active) f.pause = { g: "hold", t: hp.text };
    if (cp) f.pause = { g: "cancel", t: cp.text };
    const es = s(v["EFC status"]); if (es && !/^(enrolled|active)/i.test(es) && !f.pause) f.pause = { g: "inactive", t: "EFC status: " + es };
    f.rows.push(v._row);
    const rd = day(rec); if (rd && (!f.received || rd < f.received)) f.received = rd;
    const lg = absLog(v["Notes"]); if (lg.length >= f.log.length) { f.log = lg; f.status = s(v["Status"]); f.by = s(v["Handled by"]); f.reason = s(v["Reason"]); }
    f.done = Math.max(f.done, absStageIdx(s(v["Stage done"])));
    const first = s(v["First name"]), lastN = s(v["Last name"]), kid = KID[s(v["EFC member ID"]) + "|" + (first + " " + lastN).trim()] ?? { age: 0, parent: "" };
    const isSelf0 = !!parent && parent.replace(/\s+/g, "").toLowerCase() === (first + lastN).replace(/\s+/g, "").toLowerCase(), isSelf = isSelf0 && !(kid.age && kid.age < 18);
    if (!isSelf && (isSelf0 || !f.parent) && kid.parent) f.parent = kid.parent; else if (isSelf0 && !isSelf) f.parent = "";
    f.members.push({ name: (first + " " + lastN).trim(), first, self: !!isSelf, age: kid.age || null, days, lastAt: lastAt ? fmtDay(lastAt, { weekday: "short", day: "numeric", month: "short" }) : "" });
  }
  const items: Row[] = Object.values(fam).map((f) => {
    const adult = f.members.every((m) => m.self) || (!f.parent && f.members.every((m) => !(m.age && Number(m.age) < 18)));
    const days = f.members.reduce((a, x) => Math.max(a, Number(x.days) || 0), 0), cur = absStageAt(days), st = cur > -1 ? ABSC.stages[cur] : null;
    const tries = (f.log.match(/: No answer/g) || []).length, m = /(\d{4}-\d{2}-\d{2})/.exec(f.status), when = m ? m[1] : "";
    let group = "later", note = "";
    if (f.pause) { group = f.pause.g; note = f.pause.t; }
    else if (/^return booked/i.test(f.status)) { group = when < t ? "check" : "booked"; note = "Return class " + (when ? fmtDay(when, { weekday: "short", day: "numeric", month: "short" }) : ""); }
    else if (/^call back/i.test(f.status) && when > t) { group = "later"; note = "Call back " + fmtDay(when, { weekday: "short", day: "numeric", month: "short" }); }
    else if (/^call back/i.test(f.status)) { group = "office"; note = "Call back today"; }
    else if (st && cur > f.done) { group = st.owner === "auto" ? "auto" : st.owner; note = st.t; }
    else { const nxt = ABSC.stages[Math.max(cur, f.done) + 1]; group = "later"; note = nxt ? "Next: " + nxt.t : "All stages done"; }
    return { key: f.key, rows: f.rows.join(","), parent: f.parent, adult, mobile: f.mobile, school: f.school, members: f.members, days, stage: st ? st.k : "", stageText: st ? st.t : "Not at day " + ABSC.stages[0].d + " yet",
      group, note, head: (ABSC.heads[f.school] || []).join(", "), status: f.status, by: f.by, log: f.log, tries, reason: f.reason, e164: f.e164,
      light: days >= 21 ? "red" : days >= 14 ? "orange" : "yellow", received: f.received ? fmtDay(f.received, { day: "numeric", month: "short" }) : "" };
  });
  // absTagExtras_: "training, not signing in" pauses and repeat absentees
  const since = Date.now() - ABS2.repeatDays * 864e5, cnt: Record<string, Set<string>> = {}, idOfRow: Record<number, string> = {};
  for (const v of rows) { const id = s(v["EFC member ID"]); if (!id) continue; idOfRow[v._row] = id; if (/duplicate|EFC record wrong/i.test(s(v["Outcome"]))) continue;
    const rec = s(v["Received at"]); if (!rec || new Date(rec).getTime() < since) continue; (cnt[id] ??= new Set()).add(lk(v) || "r" + v._row); }
  for (const x of items) {
    const n = NSI[s(x.key)];
    if (n && n.until >= t) { x.nsi = { until: n.until, by: n.by }; x.group = "later"; x.note = "Training, not signing in: paused until " + fmtDay(n.until, { weekday: "short", day: "numeric", month: "short" }) + " (" + n.by + ")"; continue; }
    const rep = s(x.rows).split(",").reduce((a, r) => { const id = idOfRow[Number(r)]; return Math.max(a, id ? (cnt[id]?.size ?? 0) : 0); }, 0);
    x.repeat = rep;
    if (rep >= ABS2.repeatMin && x.group === "auto") { x.repeatHold = true; x.group = "office"; x.note = "Repeat absentee: " + rep + " times in 30 days. No automatic text. Check their sign-ins or call first."; }
  }
  // absReplies_: a family texted back after our absentee text
  const SENT = /System: (Day 9|Day 30|No-answer|Booking confirmation) text sent/;
  const want = items.filter((x) => s(x.e164) && SENT.test(s(x.log)));
  const es = [...new Set(want.map((x) => s(x.e164)))], lm = await lastMessagesSaved(es);
  const miss = es.filter((e) => !(e in lm)); if (miss.length) Object.assign(lm, await lastMessages(miss, Date.now() + 8000)); // anything not looked up recently: ask GHL now
  for (const x of want) {
    const h = lm[s(x.e164)]; if (!h || h.dir !== "inbound" || !h.t || !h.ms || h.grading) continue;
    let sent = "", staff = ""; s(x.log).split(" | ").forEach((p) => { if (SENT.test(p)) sent = logDate(p, t) || sent; else if (!/System:/.test(p)) staff = logDate(p, t) || staff; });
    const atDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(h.ms));
    if (!sent || atDay < sent) continue;
    x.replied = { t: h.t, at: AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(h.ms)).replace(",", "").replace(/\s?(am|pm)$/i, (y) => y.trim().toUpperCase()) };
    if (staff && staff >= atDay) continue;
    x.replyOpen = true;
    // note the reply once on the Absentees tab (as the hub does), through the change queue
    if (!s(x.log).split(" | ").some((p) => /System: Reply received/.test(p) && logDate(p, t) >= atDay)) {
      const line = " | " + fmtDay(t, { day: "numeric", month: "short" }) + " System: Reply received";
      if (!opt.dry) for (const r of s(x.rows).split(",").map(Number).filter((n) => n > 1)) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Absentees', ${String(r)}, '_row', 'append', ${sql.json({ Notes: line } as never)}, ${me.name})`;
      x.log = s(x.log) + line;
    }
    if (["hold", "cancel", "inactive"].includes(s(x.group))) { x.replyOpen = false; continue; }
    if (x.group === "later" || x.group === "auto") { x.group = "office"; x.note = "Replied to our text: read it, then pick an outcome"; }
  }
  for (const x of items) { delete x.e164; if (x.group === "instructor") { x.note = "Waiting on: instructor video (" + x.school + ")"; x.script = ABSC.videoScript.replace("{parent}", x.adult ? s((x.members as Row[])[0].first) : (s(x.parent).split(" ")[0] || "there")).replace("{instructor}", "[instructor name]").replace("{school}", s(x.school)).replace("{student}", (x.members as Row[]).map((m) => s(m.first)).join(" and ")); } }
  // absRank_
  for (const x of items) { const note = s(x.note); let sc: number;
    if (/^Replied/i.test(note)) sc = 1000; else if (/^Call back today/i.test(note)) sc = 900; else if (x.group === "check") sc = 800;
    else sc = 500 - (Number(x.days) || 0) * 8 - (Number(x.tries) || 0) * 40 + Math.max(0, (x.members as Row[]).length - 1) * 25 + (x.group === "head" ? 15 : 0);
    x.rank = Math.round(sc); }
  items.sort((p, q) => Number(q.rank) - Number(p.rank) || (Number(p.days) || 0) - (Number(q.days) || 0));
  return { ok: true, items, fixes, recentBack, sendOn: ABSC.sendOn, reasons: ABSC.reasons, saves: ABSC.saves, outcomes: ABSC.outcomes, rankTop: ABS2.rankTop, native: true, copyAge: await freshness("Absentees") };
}


// ---------------- Close the sale (hub chaseList_ / chaseListRaw_ / chaseReplies_) ----------------
// Open cards come from GHL through AMA OS's own key. The Sales chase tab (attempts, due dates, notes) comes from the hub, which still
// adds new families to it, closes joined ones and fills in details from GHL every 15 minutes. "Days late" counts the person's working days, from the roster.
const CHASE2 = { stage: /^recommendation sent/i, setup: /pending enrolment|joining form completed|manual billing/i, days: [2, 4, 7, 14], from: "2026-10-25", reasons: [{"k":"price","t":"Price","say":"Is it the weekly amount or the upfront cost? We can start on a smaller package (from one class a week) and step up later, so they get going now."},{"k":"timing","t":"Wants to start later","say":"What date were you thinking? I can lock in the class and the price today and set the first payment for when you want to start."},{"k":"partner","t":"Talking to partner","say":"Of course. What questions do you think they'll have? I can text a quick summary you can show them, and call back tomorrow at a time that suits you both."},{"k":"child","t":"Child unsure","say":"That's really common after one class. Can I book a second free class with the same instructor? Most kids settle in by the second week."},{"k":"schedule","t":"Class times","say":"Which days and times work for you? There are other classes at this school and at our other schools, and I can find one that fits."},{"k":"comparing","t":"Comparing other options","say":"Good to compare. What matters most to you? I'm happy to go through how our classes, grading and instructors work so you can decide."},{"k":"other","t":"Something else","say":"Listen, write down what they say in their words, and see if any of the options above would help."}] };
const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
async function workDays(first: string, hubPost: (b: Row) => Promise<Row>) {
  const k = "wdays_" + first, hit = await sql`select data, at from ama_os.cache where key = ${k}`;
  // 8 Dec 2026: a slow or missing answer is saved too (for 10 minutes), so Close the sale never waits on the hub twice
  if (hit.length) { const d = hit[0].data as { wd: Record<string, number> | null }, age = Date.now() - new Date(hit[0].at as string).getTime(); if (age < (d.wd ? 3600000 : 600000)) return d.wd; }
  let wd: Record<string, number> | null = null; try { const r = await Promise.race([hubPost({ act: "wdays" }), new Promise<Row>((_, no) => setTimeout(() => no(new Error("hub slow")), 8000))]); wd = (r.wd as Record<string, number> | null) ?? null; } catch { wd = null; }
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ wd } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return wd;
}
export async function chaseList(me: { name: string; first: string }, hubPost: (b: Row) => Promise<Row>, tm: Record<string, number> = {}) {
  const T0 = Date.now(), mark = (n: string) => { tm[n] = Date.now() - T0; };
  const t = today(), { chaseOpps, lastByCid } = await import("./ghl.ts"); mark("import");
  const w = <T>(n: string, p: Promise<T>) => p.then((x) => { mark(n); return x; });
  const [opps, rows, recs, enr, extras] = await Promise.all([w("opps", chaseOpps()), w("chase", tab("Sales chase", "Opportunity ID")), w("recs", tab("Recommendations", "Contact ID")), w("enr", sql`select data->>'Contact ID' as c from ama_os.mirror where source = 'Enrolments'`), w("extras", tab("Chase extras", "key"))]);
  mark("loaded");
  const recBy: Record<string, Row> = {}; for (const r of recs) { const k = s(r["Contact ID"]); if (k) recBy[k] = r; }
  const joined = new Set(enr.map((r) => s(r.c)).filter(Boolean)), byOpp: Record<string, Row & { _row: number }> = {};
  for (const r of rows) byOpp[s(r["Opportunity ID"])] = r;
  const eb: Record<string, Row> = {}; for (const x of extras) eb[s(x.key)] = x;
  const newest: Record<string, { id: string; created: string }> = {};
  for (const o of opps) if (CHASE2.stage.test(o.stage)) { const n = newest[o.cid]; if (!n || o.created > n.created) newest[o.cid] = o; }
  const items: Row[] = [], setup: Row[] = [], dt = (d: string) => fmtDay(d, { weekday: "short", day: "numeric", month: "short" }), dm = (v: unknown) => s(v) ? fmtAt(v, { day: "numeric", month: "short" }) : "";
  for (const o of opps) {
    const ph = last9(o.phone), mob = o.phone ? (ph.length === 9 ? pretty(ph) : o.phone) : "";
    if (CHASE2.setup.test(o.stage)) {
      if (/test/i.test(o.name) || /^zz/i.test(o.name)) continue;
      const key = "S:" + o.id, sv = byOpp[key]; if (sv && s(sv["Closed at"])) continue;
      const sDue = sv && s(sv["Next due"]) ? day(sv["Next due"]) : t, x: Row = { key, opp: o.id, row: sv ? sv._row : null, name: o.name, mobile: mob, stage: o.stage, onEnrol: joined.has(o.cid),
        days: diff(t, day(o.since)), cid: o.cid, attempts: Number(sv?.["Attempts"] || 0), lastAction: sv?.["Last action"] ?? "", lastAt: sv && s(sv["Last action at"]) ? dm(sv["Last action at"]) : "", lastBy: sv?.["Last action by"] ?? "",
        notes: s(sv?.["Notes"]), reason: sv?.["Reason not joined"] ?? "", due: sDue <= t, dueText: dt(sDue) };
      if (eb[key]) { x.efc = s(eb[key].text); x.efcLevel = s(eb[key].level); }
      setup.push(x); continue;
    }
    if (!CHASE2.stage.test(o.stage) || /test/i.test(o.name) || /^zz/i.test(o.name)) continue;
    if (newest[o.cid] && newest[o.cid].id !== o.id) continue;
    const r = recBy[o.cid], e = byOpp[o.id];
    const v: Row = e ?? { "Family": o.name, "Mobile": mob, "Recommended at": r && s(r["Logged at"]) ? r["Logged at"] : o.since, "School": r ? r["Location"] : "", "Students": r ? r["Students"] : "", "Recommended by": r ? r["Staff member"] : "", "Attempts": 0 };
    if (s(v["Closed at"])) continue;
    if (joined.has(o.cid)) continue;
    const recD = day(v["Recommended at"] || o.since), age = diff(t, recD), attempts = Number(v["Attempts"] || 0);
    let due = s(v["Next due"]) ? day(v["Next due"]) : addDays(recD, CHASE2.days[Math.min(attempts, CHASE2.days.length - 1)]);
    const backlog = recD < CHASE2.from && attempts === 0 && due < t; if (backlog) due = t;
    items.push({ opp: o.id, cid: o.cid, row: e ? e._row : null, family: v["Family"], mobile: v["Mobile"], school: v["School"], students: v["Students"], by: v["Recommended by"], recDate: dt(recD), age,
      attempts, lastAction: v["Last action"] ?? "", lastAt: s(v["Last action at"]) ? dm(v["Last action at"]) : "", lastBy: v["Last action by"] ?? "", reason: v["Reason not joined"] ?? "", notes: s(v["Notes"]),
      dueText: dt(due), late: diff(t, due), group: diff(t, due) >= 0 ? "due" : "later", backlog, weekly: s(v["Weekly"]), last: attempts >= CHASE2.days.length });
  }
  // replies (hub chaseReplies_)
  mark("built");
  const all = items.concat(setup), lm = await lastByCid([...new Set(all.map((x) => s(x.cid)).filter(Boolean))]);
  for (const x of all) { const h = lm[s(x.cid)] as (Row | null | undefined); if (h && h.dir === "inbound" && s(h.raw ?? h.t)) x.replied = { t: s(h.raw ?? h.t).replace(/\s+/g, " ").slice(0, 160), at: h.ms ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(Number(h.ms))).replace(",", "").replace(/\s?(am|pm)$/i, (y) => y.trim().toUpperCase()) : "" }; }
  mark("replies");
  items.sort((a, b) => (Number(!!b.replied) - Number(!!a.replied)) || (Number(a.backlog) - Number(b.backlog)) || (Number(b.late) - Number(a.late)) || (Number(a.age) - Number(b.age)));
  setup.sort((a, b) => (Number(b.due) - Number(a.due)) || (Number(a.onEnrol) - Number(b.onEnrol)) || (Number(b.days) - Number(a.days)));
  // chaseList_: late counts the person's working days
  const wd = await workDays(me.first, hubPost); mark("workdays");
  if (wd) for (const x of items) { const late = Number(x.late); if (late > 0) { let n = 0; for (let k = late; k >= 1; k--) if (wd[String(dow(addDays(t, -k)))]) n++; x.late = n; } }
  return { ok: true, items, setup, reasons: CHASE2.reasons, resendOn: true, confirmOn: true, fixStageOn: true, native: true, copyAge: await freshness("Sales chase") };
}

// ---------------- Stock (hub stockList_) ----------------
const STOCK2 = { locs: ["Marrickville", "Sydenham"], reasons: ["Sold", "Grading", "Given out", "Received", "Moved", "Damaged or lost", "Count"] };
const ms = (v: unknown) => { const t = new Date(s(v)).getTime(); return s(v) && !isNaN(t) ? t : 0; };
export async function stockList(hubRole: string) {
  const rows = (await tab("Stock", "SKU")).filter((r) => s(r["SKU"]) && s(r["Active"]).toLowerCase() !== "no");
  const items = rows.map((r) => { const q: Record<string, number> = {}, c: Record<string, number> = {};
    for (const l of STOCK2.locs) { q[l] = Number(r[l]) || 0; c[l] = ms(r[l + " counted"]); }
    return { sku: s(r["SKU"]), cat: s(r["Category"]), item: s(r["Item"]), opt: s(r["Option"]), price: Number(r["Price"]) || 0, reorder: Number(r["Reorder at"]) || 0, q, counted: c }; });
  const lg: Row[] = await tab("Stock log", "_none");
  for (const p of await sql`select fields from ama_os.hub_outbox where tab = 'Stock log' and op = 'add' and done_at is null order by id`) lg.push(unstamp(p.fields as Row)); // 8 Dec 2026: changes made in AMA OS not yet copied back
  const log = lg.slice(-60).reverse().map((r) => ({ t: ms(r["When"]), who: s(r["Who"]), item: s(r["Item"]), opt: s(r["Option"]), loc: s(r["Location"]), ch: Number(r["Change"]) || 0, why: s(r["Reason"]), note: s(r["Note"]), after: Number(r["After"]) || 0 }));
  const role = hubRole.toLowerCase();
  return { ok: true, locs: STOCK2.locs, reasons: STOCK2.reasons, items, log, canEdit: role !== "instructor", admin: role === "owner" || role === "full" || role === "head", native: true, copyAge: await freshness("Stock") };
}


// ---------------- Private lessons (hub pvList_) ----------------
const PV2 = {"schools":["Marrickville","Sydenham"],"minNoticeHours":24,"till":10,"stepMins":15,"types":[{"k":"grading","t":"Grading prep","mins":30},{"k":"standard","t":"Standard private","mins":45},{"k":"extended","t":"Extended (black belt, competition, catch-up)","mins":60}],"levels":{"head":"Head instructor","senior":"Senior instructor","instructor":"Instructor"},"prices":{"head":{"30":85,"45":120,"60":155},"senior":{"30":70,"45":100,"60":130},"instructor":{"30":55,"45":75,"60":100}},"send":false} as { schools: string[]; minNoticeHours: number; till: number; stepMins: number; types: { k: string; t: string; mins: number }[]; levels: Record<string, string>; prices: Record<string, Record<string, number>>; send: boolean };
const pvHm = (v: unknown) => { const m = /(\d{1,2}):(\d{2})/.exec(s(v)); return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : ""; };
const pvMin = (hm: string) => { const m = /(\d{1,2}):(\d{2})/.exec(hm); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
const pvHmOf = (n: number) => ("0" + Math.floor(n / 60)).slice(-2) + ":" + ("0" + (n % 60)).slice(-2);
const pvYmd = (v: unknown) => /^\d{4}-\d{2}-\d{2}T/.test(s(v)) ? day(v) : s(v).slice(0, 10);
export async function privateList(me: { name: string }) {
  const { sydMidnight } = await import("./ghl.ts");
  const t = today(), ym = t.slice(0, 7), nx = (() => { const [y, m] = ym.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; })(), months = [ym, nx];
  const [ins, av, bk] = await Promise.all([tab("Private instructors", "_none"), tab("Private availability", "_none"), tab("Private bookings", "ID")]);
  const insts = ins.filter((r) => s(r["Name"])).map((r) => ({ name: s(r["Name"]), mobile: s(r["Mobile"]).replace(/[^\d+]/g, ""), level: (s(r["Level"]) || "instructor").toLowerCase(),
    schools: (s(r["Schools"]) || PV2.schools.join(", ")).split(",").map((x) => x.trim()).filter((x) => PV2.schools.includes(x)), active: !/^(no|n|false|0)$/i.test(s(r["Active"]) || "yes"), row: r._row }));
  const avail = av.map((r) => ({ row: r._row, inst: s(r["Instructor"]), month: s(r["Month"]), date: pvYmd(r["Date"]), from: pvHm(r["From"]), to: pvHm(r["To"]), school: s(r["School"]) })).filter((a) => a.date >= months[0] + "-01");
  const books = bk.map((r) => { const st = pvMin(pvHm(r["Start"])); return { row: r._row, id: s(r["ID"]), inst: s(r["Instructor"]), date: pvYmd(r["Date"]), time: pvHm(r["Start"]), start: st, end: st + Number(r["Minutes"] || 45), mins: Number(r["Minutes"] || 45),
    school: s(r["School"]), type: s(r["Type"]), family: s(r["Family"]), mobile: s(r["Mobile"]), student: s(r["Student"]), price: Number(r["Price"] || 0), till: Number(r["Till"] || 0), status: s(r["Status"]) || "booked",
    doneAt: s(r["Done at"]) ? fmtAt(r["Done at"], { day: "numeric", month: "short" }) : "", doneBy: s(r["Done by"]), notes: s(r["Notes"]), bookedBy: s(r["Booked by"]) }; });
  const mine = insts.find((i) => i.name.split(" ")[0].toLowerCase() === s(me.name).split(" ")[0].toLowerCase());
  const [ly, lm] = nx.split("-").map(Number), endYmd = `${nx}-${String(new Date(Date.UTC(ly, lm, 0)).getUTCDate()).padStart(2, "0")}`, now = Date.now();
  const open: Record<string, Record<string, Record<string, { time: string; school: string }[]>>> = {};
  for (const i of insts.filter((x) => x.active)) {
    const days = [...new Set(avail.filter((a) => a.inst === i.name && a.date >= t && a.date <= endYmd).map((a) => a.date))].sort();
    open[i.name] = {};
    for (const d of days) { open[i.name][d] = {}; for (const ty of PV2.types) { const out: { time: string; school: string }[] = [];
      for (const a of avail.filter((x) => x.inst === i.name && x.date === d)) for (let m = pvMin(a.from); m + ty.mins <= pvMin(a.to); m += PV2.stepMins) {
        if (sydMidnight(d) + m * 60000 - now < PV2.minNoticeHours * 3600000) continue;
        if (books.some((b) => b.inst === i.name && b.date === d && b.status !== "cancelled" && m < b.end && m + ty.mins > b.start)) continue;
        out.push({ time: pvHmOf(m), school: a.school }); }
      open[i.name][d][ty.mins] = out; } }
  }
  const sum: Record<string, Record<string, { lessons: number; done: number; value: number; till: number; tillIn: number }>> = {};
  for (const b of books) { if (b.status === "cancelled") continue; const m = b.date.slice(0, 7); sum[m] ??= {}; const x = sum[m][b.inst] ??= { lessons: 0, done: 0, value: 0, till: 0, tillIn: 0 }; x.lessons++; x.value += b.price; x.till += b.till; if (b.status === "paid") { x.done++; x.tillIn += b.till; } }
  const from62 = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(now - 62 * 864e5));
  return { ok: true, me: mine ? mine.name : "", months, today: t, endYmd, schools: PV2.schools, types: PV2.types, levels: PV2.levels, prices: PV2.prices, till: PV2.till, instructors: insts,
    avail: avail.filter((a) => a.date >= t.slice(0, 8) + "01"), books: books.filter((b) => b.date >= from62).sort((a, c) => (a.date + a.time).localeCompare(c.date + c.time)), open, summary: sum, sending: PV2.send, native: true };
}

/* 8 Dec 2026 (Mark): stock changes done by AMA OS (hub stockMove_ / stockItem_): sold, grading, given out, received, moved between
   schools, damaged or lost, counts; and admin changes to price, reorder level, hiding or adding an item. Saved on the hub's Stock and
   Stock log tabs through the outbox (one change at a time, so two people saving together never overwrite each other). */
export async function stockMove(who: { name: string }, hubRole: string, b: Row) {
  if (hubRole.toLowerCase() === "instructor") return { ok: false, error: "Not available on the instructor view." };
  const loc = STOCK2.locs.includes(s(b.loc)) ? s(b.loc) : ""; if (!loc) return { ok: false, error: "Pick Marrickville or Sydenham." };
  const reason = STOCK2.reasons.includes(s(b.reason)) ? s(b.reason) : ""; if (!reason) return { ok: false, error: "Pick a reason." };
  const other = STOCK2.locs.find((l) => l !== loc)!, lines = (Array.isArray(b.lines) ? b.lines as Row[] : [{ sku: b.sku, n: b.n }]).slice(0, 60), note = s(b.note).slice(0, 200), name = s(who.name) || "Staff";
  let n0 = 0;
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(84017)`;
    const map: Record<string, Row> = {}; (await tab("Stock", "SKU")).forEach((r) => { map[s(r["SKU"])] = r; });
    const now = { $date: new Date().toISOString() }, sets: Record<string, Row> = {}, log: Row[] = [];
    const L = (r: Row, at: string, ch: number, why: string, after: number) => log.push({ When: now, Who: name, SKU: r["SKU"], Item: r["Item"], Option: r["Option"], Location: at, Change: ch, Reason: why, Note: note, After: after });
    for (const l of lines) {
      const r = map[s(l?.sku)]; if (!r) continue; const n = Math.round(Number(l.n)); if (!isFinite(n) || n < 0 || n > 5000) continue;
      const sk = s(r["SKU"]), set = sets[sk] || (sets[sk] = {}), cur = Number(r[loc]) || 0;
      if (reason === "Count") { set[loc] = n; set[loc + " counted"] = now; r[loc] = n; L(r, loc, n - cur, reason, n); continue; }
      if (!n) continue;
      if (reason === "Moved") { const oc = Number(r[other]) || 0; set[loc] = cur - n; set[other] = oc + n; r[loc] = cur - n; r[other] = oc + n;
        L(r, loc, -n, "Moved to " + other, cur - n); L(r, other, n, "Moved from " + loc, oc + n); continue; }
      const ch = reason === "Received" ? n : -n; set[loc] = cur + ch; r[loc] = cur + ch; L(r, loc, ch, reason, cur + ch);
    }
    n0 = log.length; if (!n0) return;
    for (const [sk, f] of Object.entries(sets)) await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Stock', ${sk}, 'SKU', 'set', ${tx.json(f as never)}, ${name})`;
    for (const x of log) await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Stock log', ${s(x.SKU)}, 'SKU', 'add', ${tx.json(x as never)}, ${name})`;
  });
  if (!n0) return { ok: false, error: "Nothing changed." };
  return await stockList(hubRole);
}
export async function stockItem(who: { name: string }, hubRole: string, b: Row) {
  if (!/^(owner|full|head)$/i.test(hubRole)) return { ok: false, error: "Only admin can change items and prices." };
  const rows = await tab("Stock", "SKU"), r = rows.find((x) => s(x["SKU"]) === s(b.sku));
  if (r) {
    const f: Row = {};
    if (b.price !== undefined && b.price !== "" && isFinite(Number(b.price))) f["Price"] = Number(b.price);
    if (b.reorder !== undefined && b.reorder !== "" && isFinite(Number(b.reorder))) f["Reorder at"] = Math.max(0, Math.round(Number(b.reorder)));
    if (b.hide) f["Active"] = "No";
    if (Object.keys(f).length) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Stock', ${s(r["SKU"])}, 'SKU', 'set', ${sql.json(f as never)}, ${who.name})`;
    return await stockList(hubRole);
  }
  const item = s(b.item).trim().slice(0, 80), opt = s(b.opt).trim().slice(0, 40), cat = (s(b.cat) || "Other").trim().slice(0, 40);
  if (!item) return { ok: false, error: "Item name needed." };
  const sku = (item + (opt ? "-" + opt : "")).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
  if (rows.some((x) => s(x["SKU"]) === sku) || (await sql`select 1 from ama_os.hub_outbox where tab = 'Stock' and op = 'add' and record_id = ${sku} and done_at is null`).length) return { ok: false, error: "That item and option already exist." };
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Stock', ${sku}, 'SKU', 'add',
    ${sql.json({ SKU: sku, Category: cat, Item: item, Option: opt, Price: Number(b.price) || 0, "Reorder at": Math.max(0, Number(b.reorder) || 0), Marrickville: 0, Sydenham: 0, "Marrickville counted": "", "Sydenham counted": "", Active: "Yes" } as never)}, ${who.name})`;
  return await stockList(hubRole);
}
