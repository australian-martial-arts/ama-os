// One-off data fixes Mark asked for, run once by the 5-minute timer (each is recorded in ama_os.cache "fix_<name>" and the audit log).
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const LOC = "mJHWOMMUzCTf7U6UVESA";
async function ghl(method: string, path: string, body?: unknown): Promise<Row> {
  const r = await fetch("https://services.leadconnectorhq.com" + path, { method, signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + (await key("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error("GHL " + r.status + " " + s(j.message).slice(0, 80)); return j;
}
const cidOf = async (e164: string) => s(((await ghl("GET", "/contacts/search/duplicate?locationId=" + LOC + "&number=" + encodeURIComponent(e164))).contact as Row)?.id);

export async function runFixups() {
  // 11 Dec 2026 10:18am: Mark OK'd the hold reminder-to-sign wording in chat ("yes good"), so it is switched on (once)
  if (!(await sql`select 1 from ama_os.cache where key = 'fix_hold_remind_on_1'`).length) {
    await sql`update ama_os.settings set value = 'on', set_by = 'Mark (OK in chat, 11 Dec 10:18am)', set_at = now() where key = 'hold_remind'`;
    await sql`insert into ama_os.cache (key, data, at) values ('fix_hold_remind_on_1', ${sql.json({ done: true } as never)}, now()) on conflict (key) do nothing`;
  }
  // 12 Dec 2026 (Mark, Joseph Ratana): his 9:20am trial was closed "Enrolled" by the automatic rule because his daughter Whina (same
  // contact) joined in August. He was absent (Justyn's after-trial check), so put him back on the follow-up list to rebook. Sends nothing.
  if (!(await sql`select 1 from ama_os.cache where key = 'fix_joseph_ratana_fu_2'`).length) { // _2: closed again at 1:20pm by the GHL-stage rule (Whina's card), fixed the same way
    const { writeRecord } = await import("./holds.ts");
    await writeRecord("Trial follow-up", "trial_followups", "2Ugl9wfthBylvB58Nci9", { "Follow-up": "", "Next follow-up": "", "Followed up by": "", "Followed up at": "" }, "AMA OS (Mark: Joseph wasn't enrolled)", "set", "Event ID");
    await sql`insert into ama_os.cache (key, data, at) values ('fix_joseph_ratana_fu_2', ${sql.json({ done: true } as never)}, now()) on conflict (key) do nothing`;
  }
  // 10 Dec 2026: the Kriz Poudel tidy-up ran (fix_kriz_poudel_1, in the audit log); its code, with the family's mobiles, was taken out 16 Dec.
  return { done: true };
}
