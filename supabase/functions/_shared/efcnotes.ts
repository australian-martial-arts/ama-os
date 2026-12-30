// 30 Dec 2026 (Tate): the EFC payment breakdowns (ama_os.efc_pay_notes) onto each student's EFC notes, once each.
// Only adds notes; payments and memberships are never changed. Off unless the setting efc_pay_notes is 'on'.
// A student whose family payments changed since the breakdown was made is skipped ('changed'), so no wrong note goes in.
import { sql } from "./amaos.ts";
import { efcLoc, efcWrite } from "./efc.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
/** Are the payments still the ones the note was worked out from? */
export function same(expect: Record<string, string[]>, now: Map<string, Row[]>) {
  return Object.entries(expect).every(([id, want]) => JSON.stringify((now.get(id) ?? []).map((x) => s(x.i) + "|" + Number(x.a)).sort()) === JSON.stringify([...want].sort()));
}
export async function notesTick(max = 300) {
  if (s((await sql`select value from ama_os.settings where key = 'efc_pay_notes'`)[0]?.value) !== "on") return { ok: true, off: true };
  const t0 = Date.now(), n: Record<string, number> = { sent: 0, changed: 0, failed: 0 };
  // EFC remembers a key for 24 hours, so an unanswered try is only repeated well inside that; after that it is left for a person
  await sql`update ama_os.efc_pay_notes set status = 'failed', error = 'EFC never answered: check for the note by hand' where status = 'sending' and first_try < now() - interval '20 hours'`;
  while (n.sent + n.changed + n.failed < max && Date.now() - t0 < 55000) {
    const x = (await sql`update ama_os.efc_pay_notes set status = 'sending', tries = tries + 1, first_try = coalesce(first_try, now()), at = now()
      where member_id = (select member_id from ama_os.efc_pay_notes where status = 'queued' or (status = 'sending' and at < now() - interval '10 minutes') order by at limit 1 for update skip locked) returning *`)[0];
    if (!x) break;
    const set = async (status: string, error = "") => { await sql`update ama_os.efc_pay_notes set status = ${status}, error = ${error}, at = now() where member_id = ${x.member_id}`; n[status] = (n[status] ?? 0) + 1; };
    const expect = (x.expect ?? {}) as Record<string, string[]>, ids = Object.keys(expect);
    const now = new Map((await sql`select member_id, subs from ama_os.efc_subs where member_id in ${sql(ids.length ? ids : [""])}`).map((r) => [s(r.member_id), (r.subs ?? []) as Row[]]));
    if (!same(expect, now)) { await set("changed"); continue; }
    const school = s(x.school), r = await efcWrite(school, "POST", "/version/1/locations/" + await efcLoc(school) + "/members/" + encodeURIComponent(s(x.member_id)) + "/notes", { content: s(x.body) }, { "Idempotency-Key": s(x.idem) });
    if (r.code >= 200 && r.code < 300) await set("sent");
    else if (r.code >= 400 && r.code < 500 && r.code !== 408 && r.code !== 429) await set("failed", "EFC " + r.code + " " + s(r.text).slice(0, 120));
    else break; // busy or no answer: this one stays 'sending' and is asked again with the same key
  }
  return { ok: true, ...n };
}
