// 27 Dec 2026 (Tate: "the recommendation link check (joinref) so reclog can move"): the log of every recommendation sent, done by AMA OS
// (hub recLog_), and the join page's check that its link is the family's newest (hub recRefCheck_). Same rules, tabs and words as the hub.
// Switched with the "Recommendations" automation (rec_log): the hub isn't asked at all once AMA OS has it, so nothing is done twice.
import { sql } from "./amaos.ts";
import { writeRecord } from "./holds.ts";
import { contactByPhone, deliver, e164, ghlPost, owns, sendSms, staffTell } from "./send.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9), REF = /^[a-z0-9]{6,16}$/;
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const bg = (p: Promise<unknown>) => { const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime; rt?.waitUntil(p); };

/** Mark, 13 Nov 2026: only Mark, Sarah and Busra change the first payment, and nothing outside the approved lists goes through (hub recApprovalProblem_). */
export function recProblem(b: Row, first: string): string {
  const boss = ["mark", "sarah", "busra"].includes(first), snap = (b.snap && typeof b.snap === "object" ? b.snap : {}) as Row;
  const MEM = ["", "W", "K", "G", "U", "P"], PROMO = ["", "Registration Week", "Birthday Party", "Event / Special Offer", "School Promo Offer Free Uniform", "Black Friday"];
  if (((b.adjusts as Row[]) ?? []).some((x) => x && Number(x.amt)) && !boss) return "Only Mark, Sarah or Busra can change the first payment.";
  for (const [k, v] of Object.entries(snap)) {
    if (/^\.mem:\d+$/.test(k) && !MEM.includes(String(v))) return "That membership is not on the approved list.";
    if (/^\.amaAdjA:\d+$/.test(k) && Number(v) && !boss) return "Only Mark, Sarah or Busra can change the first payment.";
  }
  if ("#promoSel" in snap && !PROMO.includes(String(snap["#promoSel"])) && !boss) return "That promotion is not on the approved list.";
  if (((b.referrals as Row[]) ?? []).length > (Number(snap["#cnt"]) || 4)) return "More referrals than students.";
  return "";
}

/** Is this joining link the family's newest? 'replaced' closes the page; 'unknown' (a link from before 10 Nov 2026) leaves it open, as the hub. */
export async function refState(ref: unknown): Promise<"current" | "replaced" | "unknown"> {
  const r = s(ref); if (!REF.test(r)) return "unknown";
  if ((await sql`select 1 from ama_os.rec_blocked where ref = ${r}`).length) return "replaced";
  const rows = await sql`select data->>'Ref' as ref, data->>'Mobile' as mob, substring(key from '^r([0-9]+)$')::int as n from ama_os.mirror where source = 'Recommendations' and coalesce(data->>'Ref', '') <> ''
    union all select fields->>'Ref', fields->>'Mobile', 1000000000 + (id % 1000000000)::int from ama_os.hub_outbox where tab = 'Recommendations' and op = 'add' and done_at is null and coalesce(fields->>'Ref', '') <> '' order by 3`;
  const me = rows.find((x) => x.ref === r), m = m9(me?.mob); if (!me || m.length < 9) return "unknown";
  return rows.filter((x) => m9(x.mob) === m).at(-1)!.ref === r ? "current" : "replaced";
}

export const changedText = (first: string, school: string, cid: string) => "Hi " + (first || "there") + ", we have updated your membership recommendation" + (school ? " for AMA " + school : "") + ". Here is your new joining link: https://ama-os.train-ama.com/join/?c=" + cid +
  "\n\nPlease use this one, as the earlier link no longer works. Any questions, just reply to this text."; // approved by Mark 10 Nov 2026 (hub recChangedText_)

/** A family already being chased to join gets no text from GHL about a changed recommendation, so they get this one (hub recChangedNotify_). */
async function changedNotify(cid: string, mobile: string, first: string, loc: string, ref: string, wait: number) {
  const { ghl } = await import("./ghl.ts");
  await new Promise((ok) => setTimeout(ok, wait)); // GHL may still send its own text: give it a moment, then look
  const cv = ((await ghl("/conversations/search", { locationId: "mJHWOMMUzCTf7U6UVESA", contactId: cid })).conversations as Row[] ?? [])[0];
  if (cv?.id) { const box = (await ghl("/conversations/" + cv.id + "/messages", { limit: 10 })).messages as Row | Row[], list = (Array.isArray(box) ? box : (box?.messages as Row[])) ?? [];
    if (list.some((m) => m.direction === "outbound" && Date.now() - new Date(s(m.dateAdded)).getTime() < 5 * 60000 && /joining form|joining link|join-page|\/join\//i.test(s(m.body)))) return "GHL already texted"; }
  const text = changedText(first, loc, cid), r = await deliver("recc:" + (ref || cid + ":" + ymd(new Date())), { flow: "reclog", record: "rec:" + (ref || cid), kind: "changed", channel: "sms", to: mobile, body: text }, () => sendSms(mobile, text));
  if (/^sent/.test(r)) await act("AMA OS", "Close the sale", "Changed recommendation texted", cid, loc);
  return r;
}
async function act(name: string, area: string, action: string, ref: string, detail: string) {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Activity log', ${name}, 'Staff', 'add', ${sql.json({ When: { $date: new Date().toISOString() }, Area: area, Action: action, "Family / ref": ref.slice(0, 120), Detail: detail.slice(0, 300) } as never)}, ${name})`;
}

export async function recLog(b: Row, me: { name: string; first: string }, o: { wait?: number } = {}): Promise<Row> {
  const ref = REF.test(s(b.ref)) ? s(b.ref) : "", bad = recProblem(b, me.first);
  if (bad) {
    if (ref) await sql`insert into ama_os.rec_blocked (ref, why, by_name) values (${ref}, ${bad}, ${me.name}) on conflict (ref) do nothing`;
    await act(me.name, "Recommendation", "Recommendation blocked", "", bad.slice(0, 80));
    return { ok: false, error: bad + " The joining link from this send will not work. Ask Mark, Sarah or Busra." };
  }
  const now = new Date(), today = ymd(now), loc = s(b.loc), mobile = e164(b.mobile), first = s(b.first), last = s(b.last), staff = s(b.staff), kids = s(b.students);
  const cid = await contactByPhone(mobile).catch(() => "");
  // the tag has to be read before GHL saves the new recommendation
  let tags: string[] = []; if (cid) try { const { ghl } = await import("./ghl.ts"); tags = (((await ghl("/contacts/" + cid)).contact as Row)?.tags as string[] ?? []).map((t) => String(t).toLowerCase()); } catch (_) { /* no text then */ }
  const live = (await sql`select data->'trials' as t from ama_os.cache where key = 'trials_live'`)[0]?.t as Row[] ?? [];
  const booked = !!cid && live.some((x) => !x.walkin && !s(x.promo) && s(x.cid) === cid && s(x.loc) === loc && ymd(new Date(Number(x.t))) === today);
  const recs = await tab("Recommendations", "Ref", true), again = recs.some((r) => s(r["Date"]).slice(0, 10) === today && m9(r["Mobile"]) === m9(mobile));
  let wid = "";
  if (!booked && !b.fix) { // a walk-in: on the after-trial list too (a corrected recommendation is not a new walk-in)
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
    wid = "W" + p.year + p.month + p.day + p.hour + p.minute + p.second;
    const time = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(now).replace(/\s/g, " ").toLowerCase();
    await writeRecord("Trial follow-up", "trial_followups", wid, { "Event ID": wid, "Trial date": today, "Trial time": time, "Location": loc, "Child": kids, "Class": "Walk-in", "Parent": (first + " " + last).trim(), "Mobile": mobile, "Contact ID": cid,
      "Attended": "Attended", "Recommendation sent": "Yes", "Notes": "Walk-in, no trial booked. Recommendation sent by " + (staff || me.name) + ".", "Reported by": me.name, "Reported at": { $date: now.toISOString() } }, me.name, "add", "Event ID");
  }
  let snap = ""; try { snap = b.snap ? JSON.stringify(b.snap).slice(0, 45000) : ""; } catch (_) { /* no copy */ }
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Recommendations', ${ref}, 'Ref', 'add', ${sql.json({ "Logged at": { $date: now.toISOString() }, "Date": today, "Location": loc, "Parent first": first, "Parent last": last,
    "Mobile": mobile, "Email": s(b.email), "Students": kids, "Staff member": staff, "Logged by": me.name, "Contact ID": cid, "Trial booked today": booked ? "yes" : "no", "Walk-in ID": wid, "Ref": ref, "Snapshot": snap, "Correction": b.fix ? "yes" : "" } as never)}, ${me.name})`;
  // The recommendation is saved. Nothing below may undo that: each part says so in the log if it fails.
  const step = async (n: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.log("reclog " + n + ": " + String((e as Error).message ?? e).slice(0, 160)); } };
  await step("referrals", async () => { for (const r of ((b.referrals as Row[]) ?? []).slice(0, 6)) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Referral rewards', ${mobile}, 'Mobile', 'add', ${sql.json({ "Logged at": { $date: now.toISOString() },
    "Family": (first + " " + last).trim(), "Student": s(r.student).slice(0, 80), "Referred by": s(r.by).slice(0, 80), "Recommended by": staff || me.name, "School": loc, "Reward": "$50 Visa gift card, in class", "Status": b.fix ? "Changed recommendation: check it is not a duplicate" : "Award once they join" } as never)}, ${me.name})`; });
  if (cid && tags.includes("in joining chase")) bg(changedNotify(cid, mobile, first, loc, ref, o.wait ?? 25000).then((r) => console.log("reclog changed text: " + r)).catch((e) => console.log("reclog changed text: " + String(e).slice(0, 160))));
  if (b.fix && cid) await step("note", () => ghlPost("/contacts/" + cid + "/notes", { body: "Recommendation changed by " + (staff || me.name) + (b.summary ? ": " + s(b.summary).slice(0, 600) : "") + ". The earlier joining link no longer works.\n\n(" + me.name + ", AMA OS)" }));
  await step("activity", () => act(staff ? staff.split(/\s+/)[0] : me.name, "Sales", b.fix ? "Recommendation changed" : again ? "Recommendation resent" : "Recommendation sent", cid, s(b.summary || kids).slice(0, 80)));
  let later = ""; if (/^\d{4}-\d{2}-\d{2}$/.test(s(b.startLater))) await step("later start", async () => { later = await laterStart(s(b.startLater), { fam: (first + " " + last).trim() || "A family", kids, by: staff || me.name, mobile, cid, loc, ref: ref || String(now.getTime()) }, me.name); });
  return { ok: true, native: true, walkin: !!wid, later };
}

/** The family wants to start later: tagged and noted in GHL, the front desk told, and on the Later starts list (hub laterLog_, same words). */
async function laterStart(day: string, x: { fam: string; kids: string; by: string; mobile: string; cid: string; loc: string; ref: string }, actor: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).formatToParts(new Date(day + "T12:00:00Z")).map((q) => [q.type, q.value]));
  const when = `${p.weekday} ${p.day} ${p.month.replace("Sept", "Sep")} ${p.year}`;
  if (x.cid) { await ghlPost("/contacts/" + x.cid + "/tags", { tags: ["start later"] });
    await ghlPost("/contacts/" + x.cid + "/notes", { body: "Wants to start on " + when + " (recommended by " + x.by + "). They fill in the joining form now to lock in the class and price. Manual billing: set the first EFC payment for " + when + "." }); }
  const txt = "AMA later start: " + x.fam + (x.kids ? " (" + x.kids + ")" : "") + ", " + x.loc + ", wants to start on " + when + ". When their joining form comes in, set them up in EFC with the first payment on " + when + " (Manual billing). Recommended by " + x.by + ".";
  // 29 Dec 2026 (Tate): kept for the joining form, so the family's own EFC link starts on this day (efcjoin.ts)
  if (x.cid) await sql`insert into ama_os.cache (key, data, at) values (${"later_start:" + x.cid}, ${sql.json({ day, by: x.by } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  const sent: string[] = [];
  for (const n of ["Bianca", "Mady"]) if (await staffTell("recl:" + x.ref + ":" + n, "reclog", "rec:" + x.ref, "startlater", n, txt, "", { title: "Later start", tag: "staff-later" })) sent.push(n);
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Later starts', ${x.mobile}, 'Mobile', 'add', ${sql.json({ "Logged at": { $date: new Date().toISOString() }, "Start date": { $day: day }, "Family": x.fam, "Contact ID": x.cid, "School": x.loc,
    "Students": x.kids, "Recommended by": x.by, "Office prompted": sent.join(", ") || "not sent", "Status": "waiting for joining form" } as never)}, ${actor})`;
  return when;
}
export const recOwned = () => owns("reclog");
