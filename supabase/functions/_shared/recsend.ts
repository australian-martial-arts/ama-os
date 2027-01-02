// 8 Dec 2026 (Mark): "Agree & send" from the recommendation tool in AMA OS. The GHL page submits its intake form, which starts the
// workflow "Enrolment 2026 - 1. Recommendation to Joining Link" (tag, opportunity, joining-link text and email, staff alert).
// AMA OS saves the same fields on the GHL contact and puts the contact into that same workflow, so the same messages go out
// from the same place (one owner). Nothing here sends a message itself.
import { key as secretKey } from "./keys.ts";
import { sql } from "./amaos.ts";
import { existOn, lookUp, stopFor, type Look, whoLine } from "./recexist.ts";

const BASE = "https://services.leadconnectorhq.com", LOCATION = "mJHWOMMUzCTf7U6UVESA";
const WORKFLOW = "ad6bee50-a9d7-49f0-80f4-4b0eef41adf7"; // Enrolment 2026 - 1. Recommendation to Joining Link
// data-q on the GHL intake form -> GHL custom field id (from the form, pages/staff-recommend-fields.json)
const CF: Record<string, string> = {
  efc_link: "0LezTwJAuJXiCw0UrDJF", student_4_date_of_birth: "hq3JKtOpcv2qSj2d2WO4", student_3_date_of_birth: "8oeJnhRZBL1BEPXEWn9y", student_2_date_of_birth: "8hipQD1ARouWme7lUlDj",
  staff_member: "4Kju42sAiEeqIz7NOTOT", student_1_date_of_birth: "UUs0AXBey0dweoqtL6bq", timeframe: "UpIxFBNdvA86S2XYUMpr", importance_score: "0tHXlxZoH2pbNGF6ZI3u",
  "why_-_problem_identified": "XRepRs2KmpAjwZ6qzoRl", referral: "SVyKGUyVzZDHQKOMw3qs", referred_by_member: "X4IK5ALLuEj7ycDLW0RT", why_now: "AWJI6DZK2UUhnQjPPsQB",
  membership_combination_key: "iXw03xG7y7ZMEzF2HVnH", recommendation_summary: "JOTO7ZiazslBKzZpSQen", needs_manual_billing: "bOeX84FOpkswU8hbwlnQ", joining_link_params: "LwJWZtNU9EL1Iqy9x8HI",
  recommended_memberships: "dnzz95LxLHj3ks8rt25I", location: "xM7ipPRLADGnUba0UWYP", student_1_package: "O0htSbSSrCxkNVMrmRBe", student_2_package: "2oL5eUAco68KAOHasSkK",
  student_3_package: "ICXrijQjlJjLKMIY61tc", student_4_package: "zO0NTgw3mBcPCcjBWPG0", student_1_weekly_rate: "iV39ioGPWuqx9qIYR3Lo", student_2_weekly_rate: "vI0uRqA8PDk9JKgjilFh",
  student_3_weekly_rate: "e1DhGx4dqD2imeUbj24w", student_4_weekly_rate: "XkRVEIyu1d2KFb9Im9vi", family_size: "Vhl5ohTdFcYgLuhRr4qr", family_weekly: "QMD6qJroUahqukBeNrGc",
  family_due_today: "u8qWQTnSFyXGWkNmMPVW", promotion: "cS1VKS2J3Lu9USdNy7Jt" };
const s = (v: unknown) => String(v ?? "").trim();
async function token() { return await secretKey("GHL_TOKEN"); } // 8 Dec 2026: saved key, else the Supabase secret
async function ghl(path: string, method: string, body?: unknown, version = "2021-07-28") {
  const r = await fetch(BASE + path, { method, headers: { Authorization: "Bearer " + (await token()), Version: version, Accept: "application/json", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error("GHL " + r.status + ": " + s((j as { message?: string }).message ?? JSON.stringify(j)).slice(0, 160));
  return j as Record<string, unknown>;
}
const mobile = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 && d[0] === "0" ? "+61" + d.slice(1) : d.length === 11 && d.startsWith("61") ? "+" + d : p; };

export async function recSend(f: Record<string, unknown>, me: { name: string }) {
  const first = s(f.first_name), phone = s(f.phone), email = s(f.email);
  if (!first || !phone || !email) return { ok: false, error: "First name, mobile and email are needed" };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That email doesn't look right" };
  // 2 Jan 2027 (Tate): a family that already trains gets one new payment in place of the old one. EFC is asked now, whatever the screen said:
  // nothing is saved or sent while the old payment is still on, or if EFC doesn't answer
  const existing = /existing family member:\s*yes/i.test(s(f.recommendation_summary)); let look: Look | null = null;
  if (existOn(me.name)) {
    try { look = await lookUp(phone, s(f.location), existing ? (/existing family member:\s*yes\s*\(([^)\n]*)\)/i.exec(s(f.recommendation_summary)) ?? [])[1] ?? "" : ""); } catch { if (existing) return { ok: false, error: "EFC didn't answer, so we can't tell if the old payment is cancelled" }; }
    const q = new URLSearchParams(s(f.joining_link_params)), names = s(q.get("m")).split("|").map((x) => x.split(":")[0]), no = look ? stopFor(existing, look, s(q.get("ls")), names) : ""; if (no) return { ok: false, error: no };
    if (existing) f = { ...f, needs_manual_billing: "No", joining_link_params: s(f.joining_link_params) + "&xr=1", ...(look?.ok ? { recommendation_summary: s(f.recommendation_summary) + "\n" + whoLine(look.kids, names) } : {}) };
  }
  const customFields = Object.entries(CF).filter(([q]) => s(f[q]) !== "").map(([q, id]) => ({ id, field_value: s(f[q]) }));
  // 8 Dec 2026: a test send matched Mark's own contact by email and renamed it. Before saving anything, look up who already has
  // this email and this mobile. If it's someone with a different first name, or the email and mobile are on two different
  // contacts, stop: nothing is saved or sent, and staff check the contact in GHL first.
  const dup = async (q: string) => { try { const j = await ghl(`/contacts/search/duplicate?locationId=${LOCATION}&${q}`, "GET"); return (j.contact ?? null) as { id?: string; firstName?: string; lastName?: string } | null; } catch { return null; } };
  const [byEmail, byPhone] = await Promise.all([dup("email=" + encodeURIComponent(email)), dup("number=" + encodeURIComponent(mobile(phone)))]);
  if (byEmail?.id && byPhone?.id && byEmail.id !== byPhone.id) return { ok: false, error: `that email is on GHL contact "${s(byEmail.firstName)} ${s(byEmail.lastName)}" and that mobile is on "${s(byPhone.firstName)} ${s(byPhone.lastName)}". Check both in GHL` };
  const firstOf = (x: string) => x.toLowerCase().split(/\s+/)[0] ?? "";
  // 29 Dec 2026 (Tate): a test send may reuse a test contact under another test name (both names contain "test"); real families stay protected
  const testy = (c: { firstName?: string; lastName?: string }) => /test/i.test(s(c.firstName) + " " + s(c.lastName)) && /test/i.test(first + " " + s(f.last_name));
  for (const c of [byEmail, byPhone]) if (c?.id && s(c.firstName) && firstOf(s(c.firstName)) !== firstOf(first) && !testy(c)) return { ok: false, error: `that ${c === byEmail ? "email" : "mobile"} is already on GHL contact "${s(c.firstName)} ${s(c.lastName)}", a different name. Check it in GHL` };
  const up = await ghl("/contacts/upsert", "POST", { locationId: LOCATION, firstName: first, lastName: s(f.last_name), phone: mobile(phone), email, customFields, source: "AMA OS recommendation" });
  const cid = s((up.contact as { id?: string })?.id ?? up.id);
  if (!cid) return { ok: false, error: "GHL didn't return the family's contact" };
  // GHL keeps one contact per mobile and per email: if this email is on a contact whose mobile belongs to someone else, the mobile isn't saved and the text can't go
  const saved = (up.contact ?? {}) as { phone?: string };
  const warn = s(saved.phone) ? "" : "GHL didn't save the mobile on this family's contact (it may already be on another contact), so only the email went. Check the contact in GHL and text them the link.";
  // who is already a member and what the new payment replaces, for their link and enrolling (efcjoin.ts); saved before anything goes out
  if (existing && look?.ok) await sql`insert into ama_os.cache (key, data, at) values (${"rec_exist:" + cid}, ${sql.json({ name: (first + " " + s(f.last_name)).trim(), school: look.school, kids: look.kids.map((k) => ({ id: k.id, name: k.name, since: k.since ?? "", what: k.what })), payer: look.pays[0]?.mid ?? "", was: look.pays.map((p) => p.label + " $" + p.amount + " " + p.freq) } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  else await sql`delete from ama_os.cache where key = ${"rec_exist:" + cid}`;
  await ghl(`/contacts/${cid}/workflow/${WORKFLOW}`, "POST", {}, "2021-07-28");
  await sql`insert into ama_os.audit (actor, action, detail) values (${me.name}, 'recsend', ${sql.json({ cid, loc: s(f.location), memberships: s(f.recommended_memberships), weekly: s(f.family_weekly) } as never)})`;
  return { ok: true, cid, warn };
}
