// 23 Dec 2026 (Mark: "keep moving across"): the "Send absent text" button on a trial marked Absent (hub tcAbsentText_), done by AMA OS:
// same words, a preview first, sent only when staff press Send, once (unless "send again"), noted on the trial, on the GHL contact and in
// the Activity log. It is a staff button, not an automation, and it has its own switch in Messages ("trialfu:absent").
import { rows, writeRecord } from "./holds.ts";
import { sql } from "./amaos.ts";
import { m9, passMobiles } from "./friendlink.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const kidsOf = (w: unknown) => { const x = s(w); if (!x || /\(parent\)$/.test(x)) return ""; return x.split(" & ").map((y) => y.trim().split(" ")[0]).filter(Boolean).join(" and "); };
const isSelf = (first: string, kids: string, cls: unknown) => { const f = first.toLowerCase().split(/\s+/)[0], k = kids.toLowerCase(); if (/adult|women|18\+/i.test(s(cls))) return true; if (!k || !f) return false;
  const n = k.split(/\s*(?:,|&|\band\b)\s*/).filter(Boolean); return n.length === 1 && n[0].split(/\s+/)[0] === f; };
const ymdOf = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t)); return t.slice(0, 10); };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const eeeDMMM = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); return DOW[dt.getUTCDay()] + " " + d + " " + MON[m - 1]; };
const stampNow = () => { const P = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${P.day} ${s(P.month).replace("Sept", "Sep")} ${P.hour}:${P.minute}${s(P.dayPeriod).toUpperCase()}`; };
const e164 = (v: unknown) => { let m = s(v).replace(/[^\d+]/g, ""); if (/^0\d{9}$/.test(m)) m = "+61" + m.slice(1); else if (/^61\d{9}$/.test(m)) m = "+" + m; else if (/^4\d{8}$/.test(m)) m = "+61" + m; return /^\+61\d{9}$/.test(m) ? m : ""; };

export function absentTextFor(r: Row) {
  const first = s(r["Parent"]).split(/\s+/)[0], kids = kidsOf(r["Child"]) || s(r["Child"]) || "your child", ymd = ymdOf(r["Trial date"]), when = /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? eeeDMMM(ymd) : s(r["Trial date"]);
  const self = isSelf(first, kids, r["Class"]);
  return "Hi " + (first ? first.charAt(0).toUpperCase() + first.slice(1) : "there") + ", we missed " + (self ? "you at your" : kids + " at their") + " trial class at AMA " + s(r["Location"]) + " on " + when +
    ". No problem at all. Would you like to book another time? Just reply to this message and we'll find a class that suits.";
}
export async function tcAbsentNative(me: { name: string }, b: Row) {
  const id = s(b.id), r = (await rows("trial_followups", "Trial follow-up")).find((x) => s(x["Event ID"]) === id);
  if (!r) return { ok: false, error: "Not found. Refresh and try again." };
  if (s(r["Attended"]) !== "Absent") return { ok: false, error: "This trial is not marked absent." };
  const notes = s(r["Notes"]);
  if (/Absent text sent/.test(notes) && !b.again) return { ok: false, error: "Already sent: " + ((notes.match(/Absent text sent[^|]*/) || [""])[0]).trim() };
  const mob = e164(r["Mobile"]); if (!mob) return { ok: false, error: "No mobile on this trial." };
  const txt = (await passMobiles()).has(m9(mob)) ? absentTextFor(r).replace(" trial class at AMA ", " class at AMA ") : absentTextFor(r); // paid for a class pass: not a trial
  if (b.preview) return { ok: true, preview: txt, to: mob };
  const MC = await import("./msgcat.ts"); if (!(await MC.msgOn("trialfu:absent"))) return { ok: false, error: "This text is switched off in Messages." };
  const S = await import("./send.ts"), res = await S.sendSms(mob, txt);
  if (res !== "sent") return { ok: false, error: "The text did not send (" + res + ")." };
  const stamp = "Absent text sent " + stampNow() + " by " + (me.name || "AMA OS");
  await writeRecord("Trial follow-up", "trial_followups", id, { Notes: (notes ? notes + " | " : "") + stamp }, me.name, "set", "Event ID");
  const cid = s(r["Contact ID"]); if (cid) await S.ghlPost("/contacts/" + cid + "/notes", { body: stamp + ": " + txt }).catch(() => {});
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Activity log', ${me.name}, 'Staff', 'add', ${sql.json({ When: { $date: new Date().toISOString() }, Area: "Trial follow-up", Action: "Absent text sent", "Family / ref": s(r["Child"]).slice(0, 120), Detail: (s(r["Location"]) + " " + (ymdOf(r["Trial date"]) ? eeeDMMM(ymdOf(r["Trial date"])) : "")).slice(0, 300) } as never)}, ${me.name})`;
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, body, status) values (${"tfa:" + id + ":" + Date.now()}, 'trialfu', ${id}, 'absent', 'sms', ${mob}, ${txt}, 'sent')`.catch(() => {});
  return { ok: true, note: stamp };
}

// 27 Dec 2026 (Mark: "I want to move off the hub ASAP"): marking a trial Absent is now saved by AMA OS, and AMA OS sends the text the hub
// sent at that moment (hub tcSave_): on the trial day, the hub's "sorry we missed" words (call24AbsentText_); marked 1 to 3 days late, the
// approved missed-your-trial text above. Only when the trial is newly marked Absent. Each has its own switch in Messages.
export async function absentOnSave(me: { name: string }, id: string, tr: Row, date: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  if (date === today) {
    const MC = await import("./msgcat.ts"); if (!(await MC.msgOn("hub:absent-sameday"))) return "switched off";
    const cid = s(tr.cid); if (!cid) return "no contact";
    const { ghl, ghlPost } = await import("./ghl.ts");
    const c = ((await ghl("/contacts/" + cid).catch(() => ({}))) as { contact?: Row }).contact ?? {};
    const mob = s(c.phone); if (!mob) return "no mobile";
    const first = s(c.firstName); let kids = kidsOf(tr.kidsFull ?? tr.child);
    if (isSelf(first, kids, tr.cls)) kids = "";
    const txt = "Hi " + (first || "there") + ", sorry we missed " + (kids || "you") + " today. No problem at all. Would you like another time? " + ((await passMobiles()).has(m9(mob)) ? "Just reply and we'll book it in." : "Book here: train.australianmartialarts.com.au/book") + " AMA " + s(tr.loc);
    const S = await import("./send.ts"), res = await S.sendSms(mob, txt), ok = res === "sent";
    await ghlPost("/contacts/" + cid + "/notes", { body: "Absent rebook text " + (ok ? "sent" : "NOT sent") + ": " + txt }).catch(() => {});
    await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, body, status) values (${"tfs:" + id}, 'trialfu', ${id}, 'absent-sameday', 'sms', ${mob}, ${txt}, ${ok ? "sent" : String(res)}) on conflict do nothing`.catch(() => {});
    return ok ? "sent" : "not sent";
  }
  const [y, m, d] = date.split("-").map(Number), day = Date.UTC(y, m - 1, d) - 11 * 36e5;
  if (Date.now() - day > 4 * 864e5) return "too late";
  const MC = await import("./msgcat.ts"); if (!(await MC.msgOn("hub:absent-late"))) return "switched off";
  const r = await tcAbsentNative(me, { id });
  return r.ok ? "sent" : s((r as Row).error);
}
