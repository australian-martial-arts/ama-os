// 23 Dec 2026 (Mark: "let's get it done"): the win-back reminder text (hub winbackTick_): 7 days before a cancelled family's "back by"
// date on the Win-back list, 10am to 6pm, once. Words and offer as Mark approved them on 2 Nov 2026. Paused 21 Dec to 10 Jan like the
// hub. Sent by AMA OS once "Win-back texts" is switched to AMA OS in Automations (the hub stops at the same moment: AMAOS_OWNS winback).
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { deliver, e164, owns, sendSms } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
export const WB = { remindDaysBefore: 7, offer: "Resume now and the joining fee is waived!",
  text: "Hi {first}, it is the team at Australian Martial Arts {school}. When {students} finished up, you mentioned coming back around now, so we wanted to check in.{offer} Reply to this message or call us and we will find a class time that suits." };
export function wbText(x: { family: string; students: string; school: string }) {
  const first = s(x.family).split(/\s+/)[0] || "there";
  const kids = s(x.students).split(/[,&+]| and /).map((v) => v.trim().split(/\s+/)[0]).filter(Boolean);
  const students = kids.length ? (kids.length > 1 ? kids.slice(0, -1).join(", ") + " and " + kids[kids.length - 1] : kids[0]) : "your family";
  return WB.text.replace("{first}", first).replace("{school}", x.school || "").replace("{students}", students).replace("{offer}", WB.offer ? " " + WB.offer.trim() : "").replace(/\s+/g, " ").trim();
}
export async function wbTick() {
  if (!(await owns("winback"))) return { ok: true, skipped: "the hub sends these" };
  const now = new Date(), xd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now), h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now));
  if (xd >= "2026-12-21" && xd <= "2027-01-10") return { ok: true, skipped: "Christmas pause" };
  if (h < 10 || h >= 18) return { ok: true, skipped: "10am to 6pm" };
  const out: string[] = [];
  for (const r of await tab("Win-back", "ID")) {
    if (s(r["Outcome"]) || s(r["Reminder sent at"])) continue;
    const by = new Date(s(r["Back by"])).getTime(); if (!by || by - WB.remindDaysBefore * 864e5 > Date.now()) continue;
    const id = s(r["ID"]), to = e164(r["Mobile"]);
    if (!to) { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Win-back', ${String(r._row)}, '_row', 'set', ${sql.json({ "Reminder sent at": "No mobile" } as never)}, 'AMA OS')`; continue; }
    const body = wbText({ family: s(r["Family"]), students: s(r["Students"]), school: s(r["School"]) });
    const res = await deliver("wb:" + id, { flow: "winback", record: id, kind: "remind", channel: "sms", to, body }, () => sendSms(to, body));
    if (/^sent/.test(res)) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Win-back', ${String(r._row)}, '_row', 'set', ${sql.json({ "Reminder sent at": { $date: new Date().toISOString() } } as never)}, 'AMA OS')`;
    out.push(res.slice(0, 16));
  }
  return { ok: true, n: out.length, out };
}
