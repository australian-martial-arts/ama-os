// 29 Dec 2026 (Tate: "the payment link isn't always correct": manual billing, manager edits and promotions all got the normal link).
// When a family submits the joining form, AMA OS makes THEIR OWN EFC sign-up link with the agreed terms (EFC API, 26 Nov 2026:
// POST …/members/{id}/sign-up) and puts it in the GHL field efc_link. The existing workflow "Enrolment 2026 - 2. Joining Form to
// Payment Setup" still texts and emails it, so families get the same messages with the right link. EFC's own send is never used.
// Terms come from the GHL contact at submit time (what the recommendation tool saved, or a manager changed since):
//   package  = the recommendation page's package for the membership mix (same IDs at every school)
//   fee      = family_due_today        weekly = family_weekly        promotion set = first debit a week later (first week free)
// Existing family members still go to the office, as now. Switch (ama_os.settings join_efc_links): off | test (only contacts whose
// name contains "test") | on. Off by default.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { listOf, pageIds } from "./efcpkg.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const JF = { combo: "iXw03xG7y7ZMEzF2HVnH", promotion: "cS1VKS2J3Lu9USdNy7Jt", summary: "JOTO7ZiazslBKzZpSQen", efc: "0LezTwJAuJXiCw0UrDJF",
  manual: "bOeX84FOpkswU8hbwlnQ", weekly: "QMD6qJroUahqukBeNrGc", dueToday: "u8qWQTnSFyXGWkNmMPVW", params: "LwJWZtNU9EL1Iqy9x8HI", recLocation: "xM7ipPRLADGnUba0UWYP" };

export async function joinMode(): Promise<"off" | "test" | "on"> {
  const v = s((await sql`select value from ama_os.settings where key = 'join_efc_links'`.catch(() => []))[0]?.value);
  return v === "on" || v === "test" ? v : "off";
}
const money = (v: unknown) => { const x = s(v).replace(/[$,\s]/g, ""); if (!x) return NaN; return /^nothing$/i.test(x) ? 0 : Number(x); };
const sydDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

let PKG: Record<string, string> | null = null;
async function packages() {
  if (PKG && Object.keys(PKG).length) return PKG;
  const page = await fetch("https://ama-os.australianmartialarts.com.au/recommend/", { signal: AbortSignal.timeout(15000) }).then((r) => r.ok ? r.text() : "").catch(() => "");
  PKG = pageIds(page); return PKG;
}

/** The agreed terms, from the GHL contact's custom fields (cf) and the recommendation params. Pure, so it is tested. */
export function termsOf(cf: Row, pkg: Record<string, string>, today: Date, school: string) {
  const q = new URLSearchParams(s(cf[JF.params]));
  const key = s(cf[JF.combo]).split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
  if (/existing family member:\s*yes/i.test(s(cf[JF.summary]))) return { ok: false as const, why: "existing family: the office sets up payment" };
  if (!SCHOOLS.includes(school)) return { ok: false as const, why: "no school" };
  const packageId = pkg[key]; if (!packageId) return { ok: false as const, why: "no package for " + (key || "this mix") };
  const weekly = [money(cf[JF.weekly]), money(q.get("w"))].find((n) => Number.isFinite(n) && n > 0);
  const fee = [money(cf[JF.dueToday]), money(q.get("u"))].find((n) => Number.isFinite(n) && n >= 0);
  if (weekly === undefined) return { ok: false as const, why: "no weekly amount" };
  if (fee === undefined) return { ok: false as const, why: "no amount due today" };
  const promo = s(cf[JF.promotion]);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const body: Row = { packageId, signUpFee: r2(fee), firstPaymentAmount: r2(weekly), followingPaymentAmount: r2(weekly) };
  if (promo) body.firstPaymentDate = sydDate(new Date(today.getTime() + 7 * 864e5)); // first week free
  return { ok: true as const, key, promo, body };
}

/** EFC member for the family's first student, with the parent as the contact: found by mobile and name, else created. */
async function memberFor(school: string, loc: string, fam: { first: string; last: string; phone: string; email: string; student: string; dob: string }) {
  const q = await efcGetFull(school, "/version/1/locations/" + loc + "/members/query?telephone=" + encodeURIComponent(fam.phone) + "&pageSize=20");
  const [sf, ...sl] = fam.student.split(/\s+/), studentLast = sl.join(" ") || fam.last;
  const same = (m: Row) => s(m.firstName).toLowerCase() === s(sf).toLowerCase() && s(m.lastName).toLowerCase() === studentLast.toLowerCase();
  const hit = q.code === 200 ? listOf(q.body).find(same) : undefined;
  if (hit) return { id: s(hit.id ?? hit.memberId), created: false };
  const r = await efcWrite(school, "POST", "/version/1/locations/" + loc + "/members", {
    firstName: sf, lastName: studentLast, ...(fam.dob ? { dateOfBirth: fam.dob } : {}), email: fam.email, telephoneMobile: fam.phone,
    contactFirstName: fam.first, contactLastName: fam.last }, { "Idempotency-Key": crypto.randomUUID() });
  const id = s((r.body ?? {}).id ?? (r.body ?? {}).memberId);
  if (r.code < 200 || r.code >= 300 || !id) throw new Error("EFC member create " + r.code + " " + s(r.text).slice(0, 160));
  return { id, created: true };
}

/** Called by the joining form on submit. Never throws: { link } on success, { skip } when the old way stays, { fail } on an error. */
export async function joinLink(cid: string, cf: Row, fam: { first: string; last: string; phone: string; email: string; student: string; dob: string; location: string }, preview = false) {
  const mode = await joinMode();
  const isTest = /test/i.test(fam.first + " " + fam.last);
  if (mode === "off" || (mode === "test" && !isTest)) return { skip: "switched " + mode };
  const school = SCHOOLS.includes(fam.location) ? fam.location : SCHOOLS.find((x) => x === s(cf[JF.recLocation])) ?? "";
  const t = termsOf(cf, await packages(), new Date(), school);
  if (!t.ok) return { skip: t.why };
  if (preview) return { skip: "preview", terms: t.body };
  const log = async (result: string, extra: Row) => { await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (joining form)', 'joinefclink', ${sql.json({ cid, school, mode, result, terms: t.body, ...extra } as never)})`.catch(() => {}); };
  try {
    const loc = await efcLoc(school);
    const m = await memberFor(school, loc, { ...fam });
    const r = await efcWrite(school, "POST", "/version/1/locations/" + loc + "/members/" + m.id + "/sign-up", t.body, { "Idempotency-Key": crypto.randomUUID() });
    const url = s((r.body ?? {}).url);
    if (r.code < 200 || r.code >= 300 || !/^https:\/\//.test(url)) throw new Error("EFC sign-up " + r.code + " " + s(r.text).slice(0, 160));
    await log("ok", { member: m.id, created: m.created, expires: s((r.body ?? {}).expiresAt) });
    return { link: url, terms: t.body };
  } catch (e) { const msg = String((e as Error).message ?? e).slice(0, 240); await log("failed", { error: msg }); return { fail: msg }; }
}
