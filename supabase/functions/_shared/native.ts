// 7 Dec 2026 (Mark): cancellations and new-member calls run natively in AMA OS, the same way as holds (see holds.ts):
// AMA OS saves the change at once and queues it for the hub sheet. Anything that sends a text, email or signing link
// (cancel resend) still goes through the hub until that message moves across, so nothing is ever sent twice.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { rows, stamp, writeRecord } from "./holds.ts";
import { contactPhone } from "./ghl.ts";

type Row = Record<string, unknown>;
type Me = { name: string; role?: string; first: string };
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const dm = () => AU({ timeZone: TZ, day: "numeric", month: "short" }).format(new Date());
const dmy = (d: string) => AU({ timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T00:00:00Z"));
const ymd = (v: unknown) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ""; };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const plus = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const addNote = (old: unknown, line: string, sep = " | ") => (s(old) ? s(old) + sep : "") + line;
const OWNERS = ["owner", "full"]; // hubIsOwner_: hub role owner or full
const NOTICE_DAYS = 30; // CANCEL.noticeDays
const staffName = (full: unknown, me: Me) => { const f = s(full).split(/\s+/)[0]; if (!f) return me.name; const a: Record<string, string> = { madeleine: "Mady", madeline: "Mady" }; return a[f.toLowerCase()] ?? f[0].toUpperCase() + f.slice(1); };

/** Same as the hub's cxAction_ (except resend, which sends a signing link: hub). */
export async function cancelAction(b: Row, me: Me, hubRole: string) {
  const act = s(b.act), id = s(b.id);
  if (!["email", "efc", "lastpay", "saved", "withdrawn", "complaint", "edit"].includes(act)) return null;
  const v = (await rows("cancellations", "Cancellations")).find((r) => s(r["Request ID"]) === id);
  if (!v) return { ok: false, error: "Not found" };
  const w = (f: Row) => writeRecord("Cancellations", "cancellations", id, f, me.name);
  if (act === "email") {
    const recv = ymd(b.date) || today(), ends = plus(recv, NOTICE_DAYS);
    await w({ "Notice email received": { $day: recv }, "Notice ends": { $day: ends }, "Last class": { $day: ends }, Status: "notice running" });
  } else if (act === "efc") await w({ "EFC actioned at": stamp(), "EFC actioned by": me.name });
  else if (act === "lastpay") {
    if (!OWNERS.includes(hubRole.toLowerCase())) return { ok: false, error: "Only owners and full-access admins can change the last payment date." };
    const lp = ymd(b.date); if (!lp) return { ok: false, error: "Choose a date" };
    if (!s(v["Notice email received"])) return { ok: false, error: "Set this once they have signed and the notice has started." };
    const was = ymd(v["Notice ends"]) ? dmy(ymd(v["Notice ends"])) : "-";
    await w({ "Notice ends": { $day: lp }, "Last class": { $day: lp }, Notes: addNote(v["Notes"], `Last payment changed from ${was} to ${dmy(lp)} by ${me.name} on ${dm()}`) });
  } else if (act === "saved") {
    const by = staffName(b.by || me.name, me);
    await w({ Status: "saved - kept by " + by, Notes: addNote(v["Notes"], `Saved by ${by}${b.note ? " (" + s(b.note).slice(0, 200) + ")" : ""}, recorded by ${me.name} ${dm()}`) });
  } else if (act === "withdrawn") await w({ Status: "withdrawn - stayed", Notes: addNote(v["Notes"], `Withdrawn by ${me.name} ${dm()}`) });
  else if (act === "edit") { // 18 Dec 2026 (Tate: "edit cancel requests ... like edit who is included too"): fix the details; every change is noted on the request
    if (/^withdrawn|^saved|^declin|^completed|cancelled in efc|^done|^duplicate/i.test(s(v["Status"])) || s(v["EFC actioned at"])) return { ok: false, error: "This cancellation is closed, so it can't be changed." };
    const f: Row = {}, said: string[] = [];
    const set = (col: string, val: unknown, label: string, max = 500) => { if (val === undefined) return; const x = s(val).replace(/\s+/g, " ").slice(0, max); if (x !== s(v[col])) { f[col] = x; said.push(label); } };
    const sts = b.students === undefined ? undefined : s(b.students).split(/\s*(?:,|&|\n|\band\b)\s*/i).map((x) => x.trim()).filter(Boolean);
    if (sts !== undefined) { if (!sts.length) return { ok: false, error: "Add at least one student." };
      const was = s(v["Students"]), now = sts.join(", ");
      if (now !== was) { f["Students"] = now; f["Student count"] = sts.length; said.push(`students ${was || "-"} -> ${now}`); } }
    set("Account holder", b.holder, "account holder", 120);
    if (b.email !== undefined) { const e = s(b.email); if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return { ok: false, error: "Check the email address." }; set("Email", e, "email", 200); }
    if (b.mobile !== undefined) { const d = s(b.mobile).replace(/\D/g, ""), l9 = d.slice(-9); if (d && l9.length !== 9) return { ok: false, error: "Check the mobile number." }; set("Mobile", d ? "+61" + l9 : "", "mobile"); }
    set("Trains at", b.location, "school", 80);
    set("Reason", b.reason, "reason", 200);
    set("In their words", b.words, "family's words", 2000);
    const n = s(b.note).slice(0, 1000);
    if (!said.length && !n) return { ok: true, native: true, same: true };
    f["Notes"] = addNote(v["Notes"], `${me.name} ${dm()}: ` + (said.length ? "edited " + said.join("; ") : "") + (n ? (said.length ? ". " : "") + n : ""));
    await w(f);
    const signed = !!s(v["Signed at"]) || !!s(v["Notice email received"]), linkOut = /^sent/i.test(s(v["Sign link sent"]));
    return { ok: true, native: true, changed: said, resend: !signed && linkOut && said.length > 0,
      warn: signed && said.some((x) => /^students|account holder/.test(x)) ? "They have already signed. If who is included changed, check EFC matches and tell the family." : "" };
  }
  else if (act === "complaint") {
    const note = s(b.note); if (!note) return { ok: false, error: "Write what happened first" };
    await w({ "Complaint outcome": `${note} - ${me.name} ${dm()}` });
  }
  return { ok: true, native: true };
}

/** 10 Dec 2026: fast-track a cancellation stuck waiting for the form (hub cxFastTrack_), done by AMA OS. Mark or Sarah only. Sends no message.
 *  A request (R...) being fast-tracked is still done by the hub, which also files the request. */
export async function cancelFastTrack(b: Row, me: Me) {
  const id = s(b.id); if (/^R/i.test(id)) return null;
  if (!["mark", "sarah"].includes(s(me.name).split(" ")[0].toLowerCase())) return { ok: false, error: "Only Mark or Sarah can fast-track." };
  const v = (await rows("cancellations", "Cancellations")).find((r) => s(r["Request ID"]) === id);
  if (!v) return { ok: false, error: "Not found" };
  const st = s(v["Status"]);
  if (!/waiting for (signature|email)/.test(st)) return { ok: false, error: "Fast-track is for cancellations still waiting on the form (this one is: " + st + ")." };
  const la = s(v["Logged at"]), asked = (/T/.test(la) && !isNaN(new Date(la).getTime()) ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(la)) : ymd(la)) || today(), ends = plus(asked, NOTICE_DAYS), by = me.name;
  await writeRecord("Cancellations", "cancellations", id, { Status: "notice running", "Notice email received": { $day: asked }, "Notice ends": { $day: ends }, "Last class": { $day: ends },
    "Approved by": by + " (fast-track, no form)", "Approved at": stamp(), Notes: addNote(v["Notes"], "Fast-tracked by " + by + " on " + dm() + ": no further forms.") }, by);
  return { ok: true, id, ends: AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(ends + "T00:00:00Z")).replace(",", ""), native: true };
}

const NM_STAGES: Record<string, string> = { first: "First class: welcome", call3: "Day 3: first class call", text7: "Day 7: automatic text", second: "Day 10: second class check",
  call14: "Day 14: goals and grading call", goal21: "Day 21: goal-setting chat", text30: "Day 30: automatic text", call42: "Day 42: 6-week call", prog60: "Day 60: progress chat", text90: "Day 90: milestone text" };

/** Same as the hub's nmAction_. The hub screen sends the sheet row; AMA OS finds the family by its key (or that row). */
export async function newMemberAction(b: Row, me: Me, hubRole: string) {
  const act = s(b.act), note = s(b.note).slice(0, 300), stageT = NM_STAGES[s(b.stage)];
  if (!["done", "noanswer", "back2", "notback", "concern", "resolved", "remove"].includes(act)) return { ok: false, error: "Unknown action" };
  if (hubRole.toLowerCase() === "instructor" && act !== "done") return { ok: false, error: "Not available on the instructor view." };
  let key = s(b.key);
  if (!key && Number(b.row) > 1) { const m = await sql`select data->>'Key' as k from ama_os.mirror where source = 'New members' and key = ${"r" + Number(b.row)}`; key = s(m[0]?.k); }
  if (!key) return null; // not in the sheet yet: the hub adds the row
  const v = (await rows("new_members", "New members")).find((r) => s(r["Key"]) === key);
  if (!v) return null;
  const done = s(v["Done"]).split(",").map((x) => x.trim()).filter(Boolean);
  let log = "", status: string | null = null;
  if (act === "done") log = stageT ? stageT + ": done" : "Done";
  else if (act === "noanswer") log = (stageT ?? "Call") + ": no answer, left a message";
  else if (act === "back2") log = "Second class confirmed";
  else if (act === "notback") log = "No second class yet: called";
  else if (act === "concern") { if (!note) return { ok: false, error: "Write what the concern is first." }; status = "Concern"; log = "Concern raised"; }
  else if (act === "resolved") { status = ""; log = "Concern resolved"; }
  else if (act === "remove") { status = "Removed"; log = "Removed from the list: not a member (cancelled or never joined)"; }
  if (stageT && ["done", "noanswer", "back2", "notback", "concern"].includes(act) && !done.includes(s(b.stage))) done.push(s(b.stage));
  const f: Row = { Done: done.join(","), "Handled by": me.name, Notes: s(v["Notes"]) + " | " + `${dm()} ${me.name}: ${log}${note ? " - " + note : ""}`, "Updated at": stamp() };
  if (status !== null) f.Status = status;
  await writeRecord("New members", "new_members", key, f, me.name, "set", "Key");
  return { ok: true, native: true };
}

/** After-trial check (hub tcSaveRaw_). 27 Dec 2026: Absent too; AMA OS sends the hub's absent text (trialabsent.absentOnSave). */
export async function trialCheckSave(me: Me, tr: Row, date: string, att: string, rec: string | null, notes: string | null) {
  const id = s(tr.id), v = (await rows("trial_followups", "Trial follow-up")).find((r) => s(r["Event ID"]) === id);
  const newAbsent = att === "Absent" && s(v?.["Attended"]) !== "Absent";
  const after = async () => { if (!newAbsent) return; try { const T = await import("./trialabsent.ts"); const r = await T.absentOnSave(me, id, tr, date); await sql`insert into ama_os.audit (actor, role, action, detail) values (${me.name}, 'staff', 'absent text on save', ${sql.json({ id, result: r } as never)})`; } catch (e) { console.error("absent text", e); } };
  if (v) {
    await writeRecord("Trial follow-up", "trial_followups", id, { Attended: att, "Recommendation sent": rec ?? s(v["Recommendation sent"]), Notes: notes ?? s(v["Notes"]), "Reported by": me.name, "Reported at": stamp() }, me.name, "set", "Event ID");
    await after();
    return { ok: true, native: true };
  }
  if (!tr.kidsFull && !tr.parent) return null; // trial list not refreshed with full names yet: the hub saves it
  const cid = s(tr.cid), time = AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(Number(tr.t))).toLowerCase().replace(/\s/g, " ");
  await writeRecord("Trial follow-up", "trial_followups", id, { "Event ID": id, "Trial date": date, "Trial time": time, Location: s(tr.loc), Child: s(tr.kidsFull), Class: s(tr.cls), Parent: s(tr.parent),
    Mobile: cid ? await contactPhone(cid) : "", "Contact ID": cid, Attended: att, "Recommendation sent": rec ?? "", Notes: notes ?? "", "Reported by": me.name, "Reported at": stamp() }, me.name, "add", "Event ID");
  await after();
  return { ok: true, native: true };
}

/** Cancellations completed in the last 60 days: done in EFC, or they stayed (hub cxDone_). Read only. 11 Dec 2026. */
export async function cancelDone(me: Me) {
  const can = ["mark", "sarah", "busra"].includes(String(me.name ?? "").trim().split(" ")[0].toLowerCase());
  const val = (v: unknown) => (v && typeof v === "object" && "$date" in (v as Row)) ? String((v as Row).$date) : v;
  const dt = (v: unknown) => { const x = val(v); if (!x && x !== 0) return null; const d = new Date(x as string); return isNaN(d.getTime()) ? null : d; };
  const txt = (d: Date | null) => d ? AU({ timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d).replace(/,/g, "") : "";
  const cut = Date.now() - 60 * 864e5, out: Row[] = [];
  for (const v of await rows("cancellations", "Cancellations")) {
    const st = String(v["Status"] ?? ""), efc = dt(v["EFC actioned at"]), logged = dt(v["Logged at"]), stayed = /^saved|withdrawn/i.test(st);
    if (!efc && !stayed) continue;
    const when = efc ?? logged; if (!when || when.getTime() < cut) continue;
    out.push({ id: v["Request ID"], holder: v["Account holder"], students: v["Students"], loc: v["Trains at"],
      outcome: stayed ? (/withdrawn/i.test(st) ? "Stayed (withdrew notice)" : "Stayed: " + st.replace(/^saved - /i, "")) : "Done in EFC",
      by: stayed ? String(v["Taken by"] ?? "") : String(v["EFC actioned by"] ?? ""), when: txt(when), t: when.getTime(), lastClass: dt(v["Last class"]) ? txt(dt(v["Last class"])) : "" });
  }
  out.sort((a, b) => Number(b.t) - Number(a.t));
  return { ok: true, items: out.slice(0, 80), canApprove: can };
}
