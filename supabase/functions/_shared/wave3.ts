// Wave 3 (14 Dec 2026, Mark: "a large build overnight"): more hub screens that only show information, built by AMA OS itself.
// Each one goes live on its own only after AMA OS's answer matches the hub's answer, checked side by side as Mark (w3Check, run by the
// scheduled refresh). While they differ, or if the native read fails, the hub keeps doing it. The check stores only where the answers
// differ (the path and the kind of value), never the values themselves. Anything that texts or emails stays with the hub.
import { sql } from "./amaos.ts";
import { absentList, ABSC } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
export type Me = { name: string; first: string; hubRole: string };
const MGMT_VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"]; // hub MGMT.viewers

// ---------- absentee videos (hub absVideoList_): the instructor-video stage of the absent list, with the script in the viewer's name
export async function absVideo(me: Me) {
  const r = await absentList({ name: me.name }, { dry: true, noReplies: true }) as unknown as { items: Row[] };
  const items = r.items.filter((x) => x.group === "instructor").sort((a, b) => (Number(b.days) || 0) - (Number(a.days) || 0) || (Number((a as { _ord?: number })._ord) - Number((b as { _ord?: number })._ord)));
  for (const x of items) {
    delete x.rank; delete x.replied; delete x.replyOpen; delete x.email;
    x.note = s(x.stageText);
    const M = x.members as Row[];
    x.script = ABSC.videoScript.replace("{parent}", x.adult ? s(M[0].first) : (s(x.parent).split(" ")[0] || "there")).replace("{instructor}", me.name.split(" ")[0]).replace("{school}", s(x.school)).replace("{student}", M.map((m) => s(m.first)).join(" and "));
  }
  return { ok: true, items };
}

// ---------- Little Dragons grading list (hub ldg_ act list); every other act (nominate, decide, send to the Toolkit...) stays with the hub
import { tab } from "./wave1.ts";
const LDG = { day: "Thu 10 Dec 2026, 3:45pm at Marrickville (all schools)", approvers: ["mark", "sarah", "hakan"], orderers: ["busra", "mark"], belts: ["Yellow", "Orange", "Going for master belt", "Other colour"] };
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** A hub date cell as the hub shows it with 'd MMM' (a date cell), or the text as it is. */
export const dMMM = (v: unknown) => { const t = s(v); if (!ISO.test(t)) return t; const d = new Date(t); return isNaN(d.getTime()) ? t : new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(d).replace(/\.$/, ""); };
export async function ldgList(me: Me) {
  const first = me.name.trim().split(" ")[0].toLowerCase(), rows = await tab("LD grading", "ID");
  return { ok: true, day: LDG.day, canApprove: LDG.approvers.includes(first), canOrder: LDG.orderers.includes(first), belts: LDG.belts,
    rows: rows.map((r) => ({ id: r["ID"] ?? "", at: dMMM(r["Nominated at"]), by: s(r["Nominated by"]), school: s(r["School"]), mid: s(r["Member ID"]), ref: s(r["Reference"]), name: s(r["Student"]), age: s(r["Age"]), current: s(r["Current belt"]), belt: s(r["Going for"]), other: s(r["Other belt"]), note: s(r["Note"]), status: s(r["Status"]), decidedBy: s(r["Decided by"]), toolkit: s(r["Toolkit status"]), ordered: dMMM(r["Belt ordered at"]), orderedBy: s(r["Belt ordered by"]) })) };
}

// ---------- Christmas roster (hub xmasHub_). The plan's ticks are a hub setting (xmas_actions) AMA OS can't read, so this only goes
// live if the hub still shows the plan as written; the check will say if it has changed.
import { depAll } from "./deputy.ts";
const XMAS_DAYS = [{"d":"Mon 21 Dec","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–6:45pm","Senior instructor"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Phu","3:45–7:30pm","Senior instructor · closes; takes Kickboxing (Sylvania is closed)"],["Shelby","3:45–6:00pm","Support"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor · covers Gericho"],["Richard","4:30–8:30pm","Instructor · extra support"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Tue 22 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 23 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 24 Dec","closed":"Christmas Eve"},{"d":"Fri 25 Dec","closed":"Christmas Day"},{"d":"Sat 26 Dec","closed":"Boxing Day"},{"d":"Sun 27 Dec","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Bianca","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Shelby","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 28 Dec","closed":"Boxing Day holiday"},{"d":"Tue 29 Dec","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Lara","3:30–7:30pm","Floor (open to close) · admin trained, covers Bianca's shift"],["Kai","3:30–6:00pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Richard","3:45–7:45pm","Instructor"]]],["Concord",[["Lincoln","3:45–6:15pm","Senior instructor · covers Gericho"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 30 Dec","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Bella","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]]]},{"d":"Thu 31 Dec","closed":"New Year's Eve"},{"d":"Fri 1 Jan","closed":"New Year's Day"},{"d":"Sat 2 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Tate","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 3 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Justyn","1:15–4:15pm","Instructor · covers Jin"]]]]},{"d":"Mon 4 Jan","s":[["Marrickville",[["Phu","9:30am–2:30pm","Instructor · morning classes"],["Derya","9:15–11:30am","Instructor · morning classes"],["Georgia","3:30–7:30pm","Senior instructor · closes; takes Kickboxing (Phu is at Sylvania)"],["Madeleine","3:30–6:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Shelby","3:45–6:00pm","Support"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Maxie","3:45–6:45pm","Instructor"],["Richard","3:45–7:30pm","Instructor"]]],["Auburn",[["Bianca","3:30–7:30pm","Instructor · admin trained"],["Gericho","4:30–8:30pm","Senior instructor · back from leave"],["Lincoln","4:30–8:30pm","Senior instructor · so Auburn has its proper team"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Tue 5 Jan","s":[["Marrickville",[["Georgia","3:30–8:30pm","Senior instructor"],["Bianca","3:30–7:30pm","Floor (open to close) · admin trained"],["Kai","3:30–6:00pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:00–8:30pm","Manager"],["Lincoln","3:45–7:45pm","Senior instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Josh","3:45–6:15pm","Instructor"]]]]},{"d":"Wed 6 Jan","s":[["Marrickville",[["Lincoln","3:30–7:30pm","Senior instructor"],["Madeleine","3:30–7:30pm","Floor (open to close) · admin trained"],["Shelby","3:45–6:45pm","Support"],["Scarlett","3:45–5:15pm","Little Dragons"]]],["Sydenham",[["Bella","3:30–6:45pm","Instructor · admin trained"],["Tate","3:45–6:45pm","Instructor · admin trained"],["Richard","3:45–7:30pm","Instructor"]]],["Sylvania",[["Phu","3:00–7:00pm","Senior instructor"],["Nicole","3:15–6:15pm","Instructor · admin trained"]]]]},{"d":"Thu 7 Jan","s":[["Marrickville",[["Madeleine","9:00am–2:45pm","Floor (open to close) · her usual Thursday morning"],["Phu","9:30–10:30am","Instructor · morning class"],["Georgia","3:30–8:30pm","Senior instructor"],["Scarlett","3:30–8:30pm","Floor (open to close) · admin trained"],["Harrison","3:45–7:30pm","Support"],["Lara","3:45–5:20pm","Little Dragons"]]],["Sydenham",[["Phu","3:30–8:30pm","Manager"],["Lincoln","3:30–8:30pm","Senior instructor"],["Claire","3:45–6:00pm","Instructor"]]],["Concord",[["Gericho","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Louise","3:45–6:15pm","Instructor"]]]]},{"d":"Fri 8 Jan","s":[["Marrickville",[["Phu","7:20am–12:00pm","Senior instructor · both adult classes and BBC (class times as usual)"],["Bianca","9:15am–3:30pm","Little Dragons · runs Little Dragons; her usual Friday day shift"],["Georgia","3:30–8:30pm","Senior instructor"],["Tate","3:30–8:30pm","Floor (open to close) · admin trained"],["Jin","3:45–6:45pm","Support · back from leave"],["Ting","3:45–5:15pm","Little Dragons"]]],["Concord",[["Phu","3:45–6:15pm","Senior instructor"],["Madeleine","3:45–6:15pm","Instructor · admin trained"],["Beatrix","3:45–6:15pm","Instructor"]]],["Sydenham",[["Catherine (to confirm)","4:00–5:00pm","Instructor · her usual class"]]],["Auburn",[["Bianca","3:30–8:00pm","Instructor · admin trained"],["Lincoln","4:30–8:30pm","Senior instructor"],["Gericho","4:30–8:30pm","Senior instructor"],["Derya","4:45–7:15pm","Instructor"],["Arsh","5:00–7:30pm","Instructor"]]]]},{"d":"Sat 9 Jan","s":[["Marrickville",[["Lincoln","7:45am–12:45pm","Senior instructor · main floor"],["Harrison","7:45am–12:45pm","Instructor · main floor"],["Beatrix","7:45am–12:45pm","Instructor · main floor"],["Scarlett","7:45am–12:45pm","Little Dragons"],["Jin","7:45am–12:45pm","Little Dragons"],["Justyn","9:20am–12:45pm","Support and notes · takes notes at the admin table"]]],["Sylvania",[["Nicole","8:15–11:15am","Instructor · admin trained"],["Phu","8:30–11:45am","Senior instructor"]]],["Sydenham",[["Phu","12:15–4:45pm","Manager · Kung Fu, Kickboxing and BJJ coaches as usual"]]]]},{"d":"Sun 10 Jan","s":[["Marrickville",[["Georgia","7:45am–12:45pm","Senior instructor · main floor"],["Harry","7:45am–12:45pm","Instructor · main floor"],["Thomas","9:20am–1:20pm","Instructor · main floor, takes Masters Club"],["Asia","7:45am–12:00pm","Little Dragons"],["Dali","8:00am–12:30pm","Little Dragons · stays for Mini Dragons"],["Ting","9:20am–12:00pm","Support and notes · admin trained, takes notes at the admin table"],["Jin","7:45am–12:45pm","Instructor · extra on the floor"]]],["Sydenham",[["Georgia","1:00–5:30pm","Manager"],["Ting","1:15–4:15pm","Instructor · admin trained"],["Jin","1:15–4:15pm","Instructor · also on in the morning"]]]]}];
const XMAS_ACTIONS = [{"s": "done", "t": "Roster built for 21 Dec – 10 Jan", "n": "15 open days, leaner teams, Gericho, Jin and Bianca's leave covered"}, {"s": "done", "t": "Loaded into Deputy as unpublished shifts", "n": "Check it in Deputy, then publish"}, {"s": "done", "t": "Savings worked out from Deputy wage costs", "n": "Compared with a normal week (16–22 Nov)"}, {"s": "done", "t": "Shift swaps checked in Deputy", "n": "On at all 5 schools, manager approval on, offering shifts off"}, {"s": "done", "t": "Leave requests show in Mark and Busra's My work", "n": "Approve only if their shifts are covered"}, {"s": "done", "t": "Swap rule agreed", "n": "Staff find their own cover. Swaps approved in Deputy: Mark 21 Dec – 3 Jan, Busra 4 – 10 Jan"}, {"s": "done", "t": "Thu and Fri finish 8:30pm at Marrickville", "n": ""}, {"s": "done", "t": "Jin and Bianca leave approved in Deputy", "n": ""}, {"s": "done", "t": "Roster published in Deputy", "n": "All 146 shifts, 17 Nov. Published quietly so the team hears it from Mark's message and video"}, {"s": "done", "t": "Absence texts and calls paused over Christmas", "n": "21 Dec – 10 Jan does not count towards absence days. No win-back texts 21 Dec – 3 Jan"}, {"s": "todo", "t": "Team message and how-it-works video", "n": "Ready. Mark sends"}, {"s": "todo", "t": "Holiday timetable message to families", "n": "Later. Laurie sends once Mark approves the wording. Billing continues as normal"}, {"s": "done", "t": "Auto-reply on closed days", "n": "Texts to the AMA number on 24, 25, 26, 28, 31 Dec and 1 Jan get the approved reply"}, {"s": "todo", "t": "Closed days blocked in GHL trial calendars and EFC timetable", "n": "Includes Concord 4–6pm"}, {"s": "done", "t": "Hub reminders paused on closed days", "n": "Promotion lists and checks skip closed days"}, {"s": "todo", "t": "Keyholder on every shift", "n": "Check who opens and locks up each site"}, {"s": "todo", "t": "Gericho back on Mon 4 Jan?", "n": "Mark to confirm"}, {"s": "todo", "t": "Catherine's Friday classes", "n": "Mark to chat with her"}];
let XDEP: { t: number; v: Row } | null = null;
export async function xmasHub(me: Me) {
  const first = me.name.toLowerCase().split(" ")[0];
  let dep: Row | null = null;
  try { if (XDEP && Date.now() - XDEP.t < 600000) dep = XDEP.v; else { const r = await depAll("Roster", { s1: { field: "Date", type: "ge", data: "2026-12-21" }, s2: { field: "Date", type: "le", data: "2027-01-10" } }); dep = { total: r.length, published: r.filter((x) => x.Published).length }; XDEP = { t: Date.now(), v: dep }; } } catch (_) { /* as the hub: no Deputy numbers */ }
  const out: Row = { ok: true, days: XMAS_DAYS, actions: XMAS_ACTIONS, deputy: dep };
  if (["mark", "sarah", "hakan", "ridvan"].includes(first)) out.money = { normal3: 27532, roster: 14354, saving: 13178, likeForLike: "$8,000–8,500", weeks: [3121, 3230, 8002], normalWeek: 9177 };
  return out;
}

// ---------- the registry: which kinds, how to run them natively, and the bodies to check them with
type Entry = { run: (me: Me, b: Row) => Promise<Row>; read: (b: Row) => boolean; checks: Row[]; skip?: (me: Me) => boolean; strip?: string[] };
export const W3: Record<string, Entry> = {
  absvideo: { run: (me) => absVideo(me), read: () => true, checks: [{ kind: "absvideo" }], skip: (me) => me.hubRole === "instructor" },
  xmashub: { run: (me) => xmasHub(me), read: () => true, checks: [{ kind: "xmashub" }], skip: (me) => !MGMT_VIEW.includes(me.first.toLowerCase()) },
  // ldg (ldgList above) is not switched on: the hub copies the LD grading tab to AMA OS only once a day, and nominations still save in the hub.
};

// ---------- side-by-side check
const IGN = new Set(["native", "cachedAt", "_swr", "copyAge", "fresh", "timing", "at_", "_ms"]);
function kindOf(v: unknown) { return v === null || v === undefined ? "null" : Array.isArray(v) ? "array(" + v.length + ")" : typeof v === "string" ? "text(" + v.length + ")" : typeof v; }
function diff(a: unknown, b: unknown, path: string, out: string[], strip: Set<string>) {
  if (out.length >= 25) return;
  if (a === b) return;
  if (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 1e-9) return;
  if ((a === null || a === undefined || a === "") && (b === null || b === undefined || b === "")) return;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b)); }
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], path + "[" + i + "]", out, strip);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const A = a as Row, B = b as Row;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { if (IGN.has(k) || strip.has(k)) continue; diff(A[k], B[k], path + "." + k, out, strip); }
    return;
  }
  out.push(path + ": os " + kindOf(a) + ", hub " + kindOf(b) + (typeof a === typeof b && typeof a !== "object" ? " (different)" : ""));
}
export function compare(os: unknown, hub: unknown, strip: string[] = []) { const out: string[] = []; diff(os, hub, "", out, new Set(strip)); return out; }

/** Runs every check as Mark (the hub as Mark at the same moment). A kind goes live once a check matches; a later mismatch takes it off again. */
export async function w3Check(hubAs: (b: Row) => Promise<Row>, me: Me, only?: string) {
  const log: string[] = [];
  for (const [kind, e] of Object.entries(W3)) {
    if (only && only !== kind) continue;
    let same = true; const diffs: string[] = [];
    for (const b of e.checks) {
      try {
        const [os, hub] = await Promise.all([e.run(me, b), hubAs(b)]);
        if (!hub || (hub as Row).ok === false) { same = false; diffs.push("hub answered " + s((hub as Row)?.error).slice(0, 80)); continue; }
        const d = compare(os, hub, e.strip); if (d.length) { same = false; diffs.push(...d.map((x) => JSON.stringify(b).slice(0, 60) + " " + x)); }
      } catch (err) { same = false; diffs.push("native failed: " + String((err as Error).message ?? err).slice(0, 160)); }
    }
    await sql`insert into ama_os.cache (key, data, at) values (${"w3chk:" + kind}, ${sql.json({ same, diffs: diffs.slice(0, 25), at: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    log.push(kind + ": " + (same ? "same" : diffs.length + " differences"));
  }
  OK = null;
  return log;
}
let OK: { t: number; m: Record<string, boolean> } | null = null;
/** Is this kind live natively (its last check matched)? Cached for a minute per function instance. */
export async function w3Ok(kind: string) {
  if (!W3[kind]) return false;
  if (!OK || Date.now() - OK.t > 60000) { const r = await sql`select key, data from ama_os.cache where key like 'w3chk:%'`; const m: Record<string, boolean> = {}; for (const x of r) m[s(x.key).slice(6)] = (x.data as Row).same === true; OK = { t: Date.now(), m }; }
  return !!OK.m[kind];
}
