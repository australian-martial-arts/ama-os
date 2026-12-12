// One-off data fixes Mark asked for, run once by the 5-minute timer (each is recorded in ama_os.cache "fix_<name>" and the audit log).
// 10 Dec 2026 (Mark): "Khim is actually Kriz, Mady entered it wrong" - Kriz Poudel's 20 Nov Auburn trial was booked under "Khim poudel"
// (0421 087 050). The parent is Manju Poudel (0431 564 777). Move the trial records to Manju; rename the Khim contact to Kriz and tag it
// as a duplicate (nothing deleted); copy the fact finding onto Manju's contact; note tomorrow's second trial for the desk. Sends nothing.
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
  const name = "fix_kriz_poudel_1";
  if ((await sql`select 1 from ama_os.cache where key = ${name}`).length) return { done: true };
  const log: string[] = [];
  try {
    const khim = await cidOf("+61421087050"), manju = await cidOf("+61431564777");
    log.push("contacts: khim " + (khim ? "found" : "none") + ", manju " + (manju ? "found" : "none"));
    // 1. trial records (hub tabs, through the outbox so the hub copies them in)
    for (const [source, keyCol] of [["Trial follow-up", "Event ID"], ["Hub trial bookings", "Event ID"]]) {
      const rows = (await tab(source, "_none")).filter((r) => s(r["Mobile"]).replace(/\D/g, "").slice(-9) === "421087050" && !s(r["Event ID"]).startsWith("W"));
      for (const r of rows) {
        const f: Row = { Parent: "Manju Poudel", Mobile: "0431564777", Child: "Kriz Poudel", ...(manju ? { "Contact ID": manju } : {}),
          Notes: (s(r["Notes"]) ? s(r["Notes"]) + " | " : "") + "Moved from 'Khim poudel' (0421 087 050): Kriz's parent is Manju Poudel (Mark, 10 Dec)." };
        if (source === "Hub trial bookings") { delete f.Notes; }
        await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${source}, ${s(r[keyCol])}, ${keyCol}, 'set', ${sql.json(f as never)}, 'Mark (tidy-up)')`;
        log.push(source + " " + s(r[keyCol]) + " moved");
      }
    }
    // 2. the Khim contact: renamed to Kriz, tagged as a duplicate, with a note (not deleted)
    if (khim) {
      await ghl("PUT", "/contacts/" + khim, { firstName: "Kriz", lastName: "Poudel" }); log.push("khim contact renamed Kriz Poudel");
      await ghl("POST", "/contacts/" + khim + "/tags", { tags: ["duplicate - use manju poudel"] }).catch(() => null);
      await ghl("POST", "/contacts/" + khim + "/notes", { body: "This contact was entered as 'Khim poudel' by mistake. It is Kriz Poudel (the child). Kriz's parent is Manju Poudel, 0431 564 777: use that contact. Kriz's 20 Nov Auburn trial is recorded under Manju. (Tidied up for Mark in AMA OS, 10 Dec 2026)" });
      // 3. the fact finding from the trial booking, copied onto Manju's contact as a note
      if (manju) {
        const notes = ((await ghl("GET", "/contacts/" + khim + "/notes")).notes as Row[] || []).filter((n) => /fact|confirm|main reason|why now/i.test(s(n.body)));
        for (const n of notes.slice(0, 3)) await ghl("POST", "/contacts/" + manju + "/notes", { body: "From Kriz's 20 Nov trial booking (was under 'Khim poudel'):\n\n" + s(n.body).slice(0, 3000) });
        log.push("fact finding notes copied: " + Math.min(3, notes.length));
      }
    }
    // 4. tomorrow's trial under Manju is Kriz's second trial: a note for the desk (no message to the family)
    if (manju) await ghl("POST", "/contacts/" + manju + "/notes", { body: "For the desk: Kriz already trialled at Auburn on 20 Nov and was sent a recommendation on 10 Dec. The 11 Dec trial is the same child (a second trial). Check with the family before tomorrow. (Mark, 10 Dec)" });
    await sql`insert into ama_os.cache (key, data, at) values (${name}, ${sql.json({ log } as never)}, now()) on conflict (key) do nothing`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Mark', '', 'owner', 'tidy-up: Kriz Poudel records', ${sql.json({ log } as never)})`.catch(() => {});
    return { done: true, log };
  } catch (e) {
    log.push("error: " + String((e as Error).message ?? e).slice(0, 160));
    await sql`insert into ama_os.cache (key, data, at) values (${name}, ${sql.json({ log, error: true } as never)}, now()) on conflict (key) do nothing`; // run once only, even when part of it failed
    return { done: false, log };
  }
}
