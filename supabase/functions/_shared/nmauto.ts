// 23 Dec 2026 (Mark: "let's get it done"): the new-member day 7, 30 and 90 texts (hub nmAutoSend, 10am daily), sent by AMA OS once
// "New member texts" is switched to AMA OS in Automations (the hub stops at the same moment: AMAOS_OWNS newmember). Same words
// (approved by Mark 26 Oct 2026), same rules: only the text for the step they are on, not more than 3 days late, day 30 needs the
// school's review link. Each family's step is marked done and noted on the hub's "New members" tab, as the hub did.
import { sql } from "./amaos.ts";
import { NM, newMemberList } from "./wave1.ts";
import { deliver, e164, ghlPost, owns, sendSms, contactByPhone } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), LOC = "mJHWOMMUzCTf7U6UVESA";
export const NM_MSGS: Record<string, string> = {
  text7: "Hi {parent}, {student} has finished their first week at AMA {school}! How are they finding it? Any questions at all, just reply here.",
  text30: "Hi {parent}, {student} is one month in at AMA {school}! We'd love to hear how it's going. If you're happy, a quick Google review would mean a lot: {link}",
  text90: "Hi {parent}, {student} has completed their first 90 days at AMA {school}! That's a big milestone. Thanks for being part of the AMA family. See you on the mats!",
};
export function nmText(stage: string, x: { parentFirst: string; students: string[]; school: string }) {
  const links = (NM as unknown as { reviewLinks: Record<string, string> }).reviewLinks;
  return s(NM_MSGS[stage]).replace("{parent}", x.parentFirst || "there").replace("{student}", x.students.map((v) => v.split(" ")[0]).join(" and ")).replace("{school}", x.school || "").replace("{link}", links[x.school] || "");
}
const dMMM = () => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" }).format(new Date()).replace("Sept", "Sep");

export async function nmAutoTick(force = false) {
  if (!(await owns("newmember"))) return { ok: true, skipped: "the hub sends these" };
  const hr = Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (!force && (hr < 10 || hr >= 12)) return { ok: true, skipped: "runs 10am to 12pm" };
  const L = await newMemberList({ name: "AMA OS" }) as { items: Row[] }, links = (NM as unknown as { reviewLinks: Record<string, string> }).reviewLinks, out: string[] = [];
  for (const x of L.items) {
    if (x.group !== "auto" || !x.trow) continue;
    const stage = s(x.stage), key = "nm:" + s(x.key) + ":" + stage; let res: string;
    if (Number(x.days) > Number(x.stageDay) + 3) res = "skipped (too late)";
    else if (stage === "text30" && !links[s(x.school)]) { out.push("held"); continue; }
    else {
      const to = e164(x.mobile); if (!to) res = "no mobile";
      else {
        const body = nmText(stage, x as never);
        res = await deliver(key, { flow: "newmember", record: s(x.key), kind: stage, channel: "sms", to, body }, async () => {
          if (!(await contactByPhone(to))) await ghlPost("/contacts/upsert", { locationId: LOC, firstName: s(x.parentFirst), lastName: s(x.parent).split(" ").slice(1).join(" "), phone: to, tags: ["new member"] });
          return await sendSms(to, body);
        });
        if (/^already|switched off|would send/.test(res)) { out.push(res.slice(0, 20)); continue; }
        res = /^sent/.test(res) ? "sent" : "not sent";
      }
    }
    const done = ((x.done as string[]) ?? []).slice(); if (!done.includes(stage)) done.push(stage);
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('New members', ${String(x.trow)}, '_row', 'set', ${sql.json({ Done: done.join(",") } as never)}, 'AMA OS')`;
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('New members', ${String(x.trow)}, '_row', 'append', ${sql.json({ Notes: " | " + dMMM() + " System: " + stage.replace("text", "Day ") + " text " + res } as never)}, 'AMA OS')`;
    out.push(res);
  }
  return { ok: true, n: out.length, sent: out.filter((x) => x === "sent").length, other: out.filter((x) => x !== "sent") };
}
/** What would go out today (nothing is sent): counts and the stages only. */
export async function nmPreview() {
  const L = await newMemberList({ name: "AMA OS" }) as { items: Row[] }; const by: Record<string, number> = {};
  for (const x of L.items) if (x.group === "auto" && x.trow) by[s(x.stage) + (Number(x.days) > Number(x.stageDay) + 3 ? " (too late)" : "")] = (by[s(x.stage) + (Number(x.days) > Number(x.stageDay) + 3 ? " (too late)" : "")] || 0) + 1;
  return { ok: true, due: by };
}
