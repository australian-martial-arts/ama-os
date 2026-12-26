// 27 Dec 2026 (Tate: "can we make it in ama os and replace"): new EFC members go to GHL's inbound webhook from AMA OS,
// in place of the five Zapier Zaps "EFC Aquila new member to Webhooks <School>" (EFC New Member -> Webhooks POST).
// - Runs after each school's scheduled EFC pull (efc.ts pullSchool): a member ID that wasn't in that school's list before is new.
// - The first run for a school only notes everyone already there, so nobody old is sent.
// - Sends only while AMA OS owns 'efc_new_member_ghl' and the master switch is on (canSend). Until then: status 'would'.
// - Only members who enrolled in the last 14 days are sent; one who reappears (e.g. back from a hold) is noted as 'old'.
// - More than 15 new in one school at once looks like an EFC hiccup: noted, nothing sent.
// The webhook URL is the Supabase secret GHL_NEWMEMBER_HOOK (not in the repo).
import { canSend, sql } from "./amaos.ts";
import { key } from "./keys.ts";

type M = Record<string, unknown> & { id: string };
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";

export function hookBody(school: string, m: M) {
  return { ...m, school, location: school, memberId: m.id, studentName: [m.firstName, m.lastName].filter(Boolean).join(" ").trim(),
    parentName: [m.contactFirstName, m.contactLastName].filter(Boolean).join(" ").trim(), source: "AMA OS" };
}

export async function efcNewCheck(school: string, all: M[]) {
  const ids = all.map((m) => s(m.id)).filter(Boolean); if (!ids.length) return { school, skipped: "no members" };
  const known = new Set((await sql`select member_id from ama_os.efc_new_members where school = ${school}`).map((r) => s(r.member_id)));
  const nm = (m: M) => [m.firstName, m.lastName].filter(Boolean).join(" ").trim().slice(0, 120), en = (m: M) => s(m.enrolledOn).slice(0, 10);
  if (!known.size) { // first time: everyone here now is already a member
    const rows = all.filter((m) => m.id).map((m) => ({ school, member_id: s(m.id), name: nm(m), enrolled_on: en(m), status: "seen" }));
    for (let i = 0; i < rows.length; i += 500) await sql`insert into ama_os.efc_new_members ${sql(rows.slice(i, i + 500))} on conflict do nothing`;
    return { school, noted: rows.length };
  }
  const fresh = all.filter((m) => m.id && !known.has(s(m.id))); if (!fresh.length) return { school, fresh: 0 };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()), cut = new Date(Date.parse(today + "T00:00:00Z") - 14 * 864e5).toISOString().slice(0, 10);
  const recent = (m: M) => !en(m) || en(m) >= cut, burst = fresh.filter(recent).length > 15;
  const live = !burst && await canSend("efc_new_member_ghl"), hook = live ? await key("GHL_NEWMEMBER_HOOK") : "", out: string[] = [];
  for (const m of fresh) {
    let status = recent(m) ? (burst ? "would" : live ? "sent" : "would") : "old", result = burst && recent(m) ? "held: " + fresh.length + " new at once" : "";
    if (status === "sent") {
      if (!hook) { status = "failed"; result = "GHL_NEWMEMBER_HOOK isn't set"; }
      else try { const r = await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(hookBody(school, m)) });
        result = "GHL " + r.status; if (!r.ok) status = "failed"; await r.body?.cancel(); } catch (e) { status = "failed"; result = s((e as Error).message ?? e).slice(0, 160); }
    }
    await sql`insert into ama_os.efc_new_members (school, member_id, name, enrolled_on, status, sent_at, result)
      values (${school}, ${s(m.id)}, ${nm(m)}, ${en(m)}, ${status}, ${status === "sent" ? new Date() : null}, ${result}) on conflict do nothing`;
    out.push(nm(m) + " " + status);
  }
  console.log("efc new members " + school + ": " + out.join(", "));
  return { school, fresh: fresh.length, out };
}
