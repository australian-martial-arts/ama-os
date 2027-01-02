// 8 Dec 2026 (Mark): Close the sale actions done by AMA OS (hub chaseAction_): no answer, spoke to them, joining now, already joined,
// not going ahead (also moves the GHL card to Contact list / NRN, as the hub does), note. Changes go to the hub's Sales chase tab
// through the outbox. Resending the joining link (a text), confirming payment (a GHL workflow) and fixing the stage stay in the hub.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { ghl } from "./ghl.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney", LOCATION = "mJHWOMMUzCTf7U6UVESA", s = (v: unknown) => String(v ?? "");
const DAYS = [2, 4, 7, 14];
const REASONS: Record<string, string> = { price: "Price", timing: "Wants to start later", partner: "Talking to partner", child: "Child unsure", schedule: "Class times", comparing: "Comparing other options", other: "Something else" };
export const NATIVE_ACTS = ["note", "noanswer", "talked", "joining", "joined", "lost", "resend", "confirm", "fixstage"]; // 27 Dec 2026: resend, confirm, fixstage too (Mark: off the hub ASAP)
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dayOf = (v: unknown) => { const t = s(v); if (!t) return ""; if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return ymd(new Date(t)); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? m[0] : ""; };
export async function moveOpp(oppId: string, re: RegExp) {
  const p = await ghl("/opportunities/pipelines", { locationId: LOCATION }), pl = ((p.pipelines ?? []) as { name: string; stages: { id: string; name: string }[] }[]).find((x) => /enrolment 2026/i.test(x.name));
  if (!pl) throw new Error("Pipeline Enrolment 2026 not found");
  const st = pl.stages.find((x) => re.test(x.name)); if (!st) throw new Error("GHL stage not found");
  const r = await fetch("https://services.leadconnectorhq.com/opportunities/" + oppId, { method: "PUT", signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ pipelineStageId: st.id }) });
  if (!r.ok) throw new Error("GHL " + r.status);
}
export const resendText = (first: string, link: string) => "Hi " + (first || "there") + ", it's Australian Martial Arts. Here's your joining form again - about 2 minutes to complete: " + link + " Once that is done we will text you the payment setup link. Any questions, just reply here.";
export async function chaseAction(b: Row, who: { name: string }, tab: Tab) {
  const act = s(b.act); if (!NATIVE_ACTS.includes(act)) return null; // resend, confirm, fixstage: the hub
  // 22 Dec 2026 (Bianca, Tate): "Already enrolled" on a payment-setup card closes it with no text or email (e.g. the child is enrolled under the other parent).
  // A setup card with no Sales chase row yet gets one added.
  let v = (await tab("Sales chase", "Opportunity ID")).find((r) => s(r["Opportunity ID"]) === s(b.opp)) as Row | undefined, isNew = false;
  if (!v && act === "joined" && /^S:/.test(s(b.opp))) { v = { "Opportunity ID": s(b.opp), "Family": s(b.family), "Attempts": 0 }; isNew = true; }
  if (!v) return { ok: false, error: "The list changed. Please reload and try again." };
  const now = new Date(), today = ymd(now), f: Row = {}, set = (h: string, x: unknown) => { f[h] = x; };
  const attempts = Number(v["Attempts"] || 0), isSetup = /^S:/.test(s(b.opp)), oppId = s(b.opp).replace(/^S:/, "");
  const nextStd = (n: number) => { if (isSetup) return addDays(today, 2); if (n >= DAYS.length) return addDays(today, 14); const rec = dayOf(v["Recommended at"]); let x = rec ? addDays(rec, DAYS[n]) : ""; if (!x || x <= today) x = addDays(today, 2); return x; };
  const log = (what: string) => { set("Last action", what); set("Last action at", { $date: now.toISOString() }); set("Last action by", who.name); };
  const reasonText = (k: unknown) => REASONS[s(k)] || s(k);
  let extraNote = "";
  if (act === "note") { if (!b.note) return { ok: false, error: "Type the note first." }; if (b.reason) set("Reason not joined", reasonText(b.reason)); }
  else if (act === "noanswer") { set("Attempts", attempts + 1); log("No answer - left message"); set("Next due", { $day: nextStd(attempts + 1) }); }
  else if (act === "talked") { set("Attempts", attempts + 1); log("Spoke to them"); if (b.reason) set("Reason not joined", reasonText(b.reason)); const cb = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? s(b.date) : ""; set("Next due", { $day: cb && cb > today ? cb : nextStd(attempts + 1) }); }
  else if (act === "joining") { set("Attempts", attempts + 1); log("Joining now - doing the form"); set("Next due", { $day: addDays(today, 1) }); }
  else if (act === "joined") { log(isSetup ? "Already enrolled (no messages sent)" : "Already joined"); set("Outcome", "Joined"); set("Closed at", { $date: now.toISOString() }); }
  else if (act === "resend") { // hub chaseResendText_, same words, short link (CHASE.shortLinks)
    const MC = await import("./msgcat.ts"); if (!(await MC.msgOn("closesale:resend"))) return { ok: false, error: "This text is switched off in Messages." };
    const cid = s(v["Contact ID"]); if (!cid) return { ok: false, error: "No GHL contact on this card." };
    const c = ((await ghl("/contacts/" + cid).catch(() => ({}))) as { contact?: Row }).contact ?? {};
    const to = s(c.phone) || s(v["Mobile"]); if (!to) return { ok: false, error: "No mobile for this family." };
    const txt = resendText(s(c.firstName), "https://ama-os.train-ama.com/join/?c=" + cid);
    const S = await import("./send.ts"), res = await S.sendSms(to, txt);
    if (res !== "sent") return { ok: false, error: "The text did not send (" + res + ")." };
    set("Links resent", Number(v["Links resent"] || 0) + 1); log("Joining link resent");
  }
  else if (act === "confirm") { // hub: payment set up, run the GHL 'Enrolment 2026 - 3. Enrolled' workflow
    if (s(b.ok2) !== "1") return { ok: false, error: "Tick both boxes first: joining form signed, and membership and direct debit set up in EFC." };
    const cid = s(v["Contact ID"]); if (!cid) return { ok: false, error: "No GHL contact on this card." };
    const { ghlPost } = await import("./ghl.ts");
    await ghlPost("/contacts/" + cid + "/workflow/774bd710-c102-491a-a296-48630386897c", {});
    log("Payment set up - enrolled from the hub"); set("Outcome", "Enrolled"); set("Closed at", { $date: now.toISOString() });
    await sql`delete from ama_os.cache where key like 'hubdash%'`.catch(() => {});
  }
  else if (act === "fixstage") {
    try { await moveOpp(oppId, /^enrolled/i); } catch (e) { return { ok: false, error: "GHL card not moved: " + String((e as Error).message).slice(0, 80) }; }
    log("Moved to Enrolled in GHL (already on Enrolments)"); set("Outcome", "Enrolled"); set("Closed at", { $date: now.toISOString() });
  }
  else if (act === "lost") {
    if (!b.reason) return { ok: false, error: "Choose why they are not joining." };
    set("Attempts", attempts + 1); log("Not going ahead"); set("Reason not joined", reasonText(b.reason)); set("Outcome", "Not going ahead"); set("Closed at", { $date: now.toISOString() });
    try { await moveOpp(oppId, /contact list|nrn/i); } catch (e) { extraNote = "(GHL card not moved: " + String((e as Error).message).slice(0, 80) + ")"; }
  }
  const stamp = AU({ timeZone: TZ, day: "numeric", month: "short" }).format(now) + " " + who.name + ": ";
  const notes = [extraNote, s(b.note)].filter(Boolean); let cur = s(v["Notes"]);
  for (const t of notes) cur = (cur ? cur + " | " : "") + stamp + t;
  if (notes.length) set("Notes", cur);
  if (isNew) { f["Opportunity ID"] = s(b.opp); f["Family"] = s(b.family); }
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Sales chase', ${s(b.opp)}, 'Opportunity ID', ${isNew ? "add" : "set"}, ${sql.json(f as never)}, ${who.name})`;
  await sql`delete from ama_os.cache where key like 'myday_close%'`.catch(() => {});
  return { ok: true, native: true };
}
