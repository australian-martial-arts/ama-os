// 29 Dec 2026 (Tate: "the payment link isn't always correct": manual billing, manager edits and promotions all got the normal link).
// When a family submits the joining form, AMA OS makes THEIR OWN EFC sign-up link with the agreed terms (EFC API, 26 Nov 2026:
// POST …/members/{id}/sign-up) and puts it in the GHL field efc_link. The existing workflow "Enrolment 2026 - 2. Joining Form to
// Payment Setup" still texts and emails it, so families get the same messages with the right link. EFC's own send is never used.
// Terms come from the GHL contact at submit time (what the recommendation tool saved, or a manager changed since):
//   package  = the recommendation page's package for the membership mix (same IDs at every school)
//   fee      = family_due_today less the first week (taken today, unless a promotion makes it free: then debits start a week later)
//   weekly   = family_weekly. A note with each student's breakdown goes on the EFC profile.
// Existing family members still go to the office, as now. Switch (ama_os.settings join_efc_links): off | test (only contacts whose
// name contains "test") | on. Off by default.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { codeOf, emergencyFor, queueEnrol } from "./efcenrol.ts";
import { listOf, pageIds } from "./efcpkg.ts";
import { namesWrong } from "./joinnames.ts";
import { PAY_URL, payLinkOn } from "./efcpay.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const JF = { combo: "iXw03xG7y7ZMEzF2HVnH", promotion: "cS1VKS2J3Lu9USdNy7Jt", summary: "JOTO7ZiazslBKzZpSQen", efc: "0LezTwJAuJXiCw0UrDJF",
  manual: "bOeX84FOpkswU8hbwlnQ", weekly: "QMD6qJroUahqukBeNrGc", dueToday: "u8qWQTnSFyXGWkNmMPVW", params: "LwJWZtNU9EL1Iqy9x8HI", recLocation: "xM7ipPRLADGnUba0UWYP",
  pkg: ["O0htSbSSrCxkNVMrmRBe", "2oL5eUAco68KAOHasSkK", "ICXrijQjlJjLKMIY61tc", "zO0NTgw3mBcPCcjBWPG0"], rate: ["iV39ioGPWuqx9qIYR3Lo", "vI0uRqA8PDk9JKgjilFh", "e1DhGx4dqD2imeUbj24w", "XkRVEIyu1d2KFb9Im9vi"] };
// The recommendation page (Part 5): "due today" = uniform + joining + the first week, except on a promotion, where the first week is free
// and debits start 7 days later. One package still takes the first week on a promotion (single Unlimited).
const PROMO_STILL_CHARGES_FIRST_WEEK = ["U"];
const ON_SPOT_AFTER_DAYS = 14; // a start later than this pays the uniform and joining fees at sign-up

export async function joinMode(): Promise<"off" | "test" | "on"> {
  const v = s((await sql`select value from ama_os.settings where key = 'join_efc_links'`.catch(() => []))[0]?.value);
  return v === "on" || v === "test" ? v : "off";
}
const WEEK = "1W", TWO = "2W"; // the keys for AMA's own weekly and fortnightly packages
/** 2 Jan 2027 (Tate: "use these packages"): EFC has one AMA package for each way of paying, "AMA Weekly" and "AMA Fortnightly", (DDR) from a bank
 *  account and (Credit) from a card. The amounts are always the family's own. "" when the school doesn't have it: never the other way of paying. */
export function amaPkg(body: unknown, per: number, card: boolean) {
  const p = listOf(body).find((x) => { const n = s(x.name ?? x.title); return (per === 2 ? /^ama fortnightly\b/i : /^ama weekly\b/i).test(n) && /credit|card/i.test(n) === card && s((x.subscription as Row | undefined)?.frequency) === (per === 2 ? "twoWeeks" : "week"); });
  return p ? s(p.id ?? p.packageId) : "";
}
export const byCard = (cf: Row) => new URLSearchParams(s(cf[JF.params])).get("pm") === "c";
export const fortnightly = (cf: Row) => new URLSearchParams(s(cf[JF.params])).get("fq") === "2";
const money = (v: unknown) => { const x = s(v).replace(/[$,\s]/g, ""); if (!x) return NaN; return /^nothing$/i.test(x) ? 0 : Number(x); };
const sydDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

let PKG: Record<string, string> | null = null;
async function packages() {
  if (PKG && Object.keys(PKG).length) return PKG;
  const page = await fetch("https://ama-os.australianmartialarts.com.au/recommend/", { signal: AbortSignal.timeout(15000) }).then((r) => r.ok ? r.text() : "").catch(() => "");
  PKG = pageIds(page); return PKG;
}

/** Referral discounts and management's one-offs on the first payment (signed total). The recommendation tool saves it (x); older sends have
 *  it only in the summary: "First payment includes: Referral: Ava (referred by Sam) -$50.00; Gloves +$40.00. Referrers get ...". */
export function extraOf(cf: Row) {
  const x = money(new URLSearchParams(s(cf[JF.params])).get("x")); if (Number.isFinite(x)) return x;
  const l = s(cf[JF.summary]).split("\n").find((y) => y.startsWith("First payment includes:")); if (!l) return 0;
  return Math.round(l.replace(/\.\s*Referrers get.*$/, "").split("; ").reduce((t, p) => { const m = /([+\u2212-])\$([\d,]+(?:\.\d+)?)$/.exec(p.trim()); return t + (m ? (m[1] === "+" ? 1 : -1) * Number(m[2].replace(/,/g, "")) : 0); }, 0) * 100) / 100;
}
/** The agreed terms, from the GHL contact's custom fields (cf) and the recommendation params. Pure, so it is tested. */
export function termsOf(cf: Row, pkg: Record<string, string>, today: Date, school: string, later = "") {
  const q = new URLSearchParams(s(cf[JF.params]));
  const key = s(cf[JF.combo]).split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
  if (q.get("xr") !== "1" && /existing family member:\s*yes/i.test(s(cf[JF.summary]))) return { ok: false as const, why: "existing family: the office sets up payment" };
  if (!SCHOOLS.includes(school)) return { ok: false as const, why: "no school" };
  // 2 Jan 2027 (Tate): paid fortnightly (fq=2 from the recommendation). How often EFC takes it comes from the package, so these use the one named
  // "AMA Fortnightly" (amaPkg); the amounts are always this family's own, two weeks at a time
  const per = q.get("fq") === "2" ? 2 : 1, card = q.get("pm") === "c", packageId = pkg[per === 2 ? TWO : WEEK] || (per === 2 || card ? "" : pkg[key]); if (!packageId) return { ok: false as const, why: per === 2 || card ? "no " + (per === 2 ? "fortnightly" : "weekly") + (card ? " card" : "") + " package in EFC" : "no package for " + (key || "this mix") };
  const weekly = [money(cf[JF.weekly]), money(q.get("w"))].find((n) => Number.isFinite(n) && n > 0);
  const fee = [money(cf[JF.dueToday]), money(q.get("u"))].find((n) => Number.isFinite(n) && n >= 0);
  if (weekly === undefined) return { ok: false as const, why: "no weekly amount" };
  if (fee === undefined) return { ok: false as const, why: "no amount due today" };
  const promo = /^(none|no promotion)?$/i.test(s(cf[JF.promotion])) ? "" : s(cf[JF.promotion]); // the page saves "None" when there is none
  const weekToday = !promo || PROMO_STILL_CHARGES_FIRST_WEEK.includes(key);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  // the uniform and joining fees, saved on their own by the recommendation tool (f); older sends: due today less the first week
  const fees = money(q.get("f"));
  // 2 Jan 2027: f leaves out referral discounts and one-off adjustments, so they're added here ("due today" already has them)
  const extra = extraOf(cf), signUp = r2(Number.isFinite(fees) && fees >= 0 ? fees + extra : fee - (weekToday ? weekly : 0)); // the first week is its own payment
  if (signUp < 0 && extra >= 0) return { ok: false as const, why: "due today is less than the first week" };
  // a later start ("Start at a later date" in the recommendation): the first debit falls on that day (a week after it with a promotion)
  if (!later) later = s(q.get("ls")); // saved with the recommendation itself (the hub's later-start log may not reach AMA OS)
  const start = /^\d{4}-\d{2}-\d{2}$/.test(later) && later > sydDate(today) ? new Date(later + "T02:00:00Z") : today;
  // 29 Dec 2026 (Tate): "put the joining fee in the first payment": nothing is taken at sign-up; the first debit is the uniform and joining
  // fees plus a week (on a promotion the free week is skipped by the date, as before), then the weekly amount
  // 31 Dec 2026 (Tate): "if they pick start at a later date, the joining fee must be paid on the spot unless the start date is within 2 weeks",
  // "same for uniform": both go in EFC's own joining fee (signUpFee, taken as they sign up); the first debit is then just the week
  const far = start !== today && later > sydDate(new Date(today.getTime() + ON_SPOT_AFTER_DAYS * 864e5));
  const now = far ? Math.max(0, signUp) : 0;
  const each = r2(weekly * per);
  if (r2(signUp - now + each) <= 0) return { ok: false as const, why: "the discount covers the whole first payment" };
  const body: Row = { packageId, signUpFee: now, firstPaymentDate: sydDate(weekToday ? start : new Date(start.getTime() + 7 * 864e5)), firstPaymentAmount: r2(signUp - now + each), followingPaymentAmount: each };
  return { ok: true as const, key, per, promo, weekToday, later: start === today ? "" : later, body };
}

/** 2 Jan 2027 (Tate: "have this show correctly for different dates"): what the family is told they pay and when, from the same terms as
 *  their EFC link, so the joining form can't say something else. Amounts never include the package, which only EFC needs. */
export type Plan = { today: number; first: number; date: string; weekly: number; fees: string; freeWeek: boolean; per?: number }; // per 2: taken every fortnight (weekly is still a week's worth)
export function planFrom(cf: Row, today: Date, school: string, later = ""): Plan | null {
  const any = new Proxy({} as Record<string, string>, { get: () => "any" });
  const t = termsOf(cf, any, today, SCHOOLS.includes(school) ? school : SCHOOLS[0], later); if (!t.ok) return null; // existing families: the office sets payment up
  return { today: Number(t.body.signUpFee), first: Number(t.body.firstPaymentAmount), date: s(t.body.firstPaymentDate), weekly: Math.round(Number(t.body.followingPaymentAmount) / t.per * 100) / 100, ...(t.per === 2 ? { per: 2 } : {}),
    fees: t.promo || extraOf(cf) ? "joining costs" : "uniform and joining fees", freeWeek: !t.weekToday }; // a promotion or a one-off changes what is in it
}
/** 2 Jan 2027 (Tate): a family already paying by direct debit never gets a second sign-up, even when the recommendation said "existing family: No":
 *  the office changes the payment they have. Only payments that repeat count. */
export type Payer = { every: string; label: string };
const EVERY: Record<string, string> = { week: "a week", twoWeeks: "a fortnight", fourWeeks: "every four weeks", month: "a month", year: "a year" };
export function payerFrom(subs: { d: string; f: string; a: number }[]): Payer | null {
  const on = subs.filter((x) => EVERY[x.f] && x.a > 0).sort((a, b) => b.a - a.a); if (!on.length) return null;
  return { every: on.every((x) => x.f === on[0].f) ? on[0].f : "", label: on.map((x) => x.d + " $" + x.a + " " + EVERY[x.f]).join(" + ") };
}
/** From AMA OS's own daily copy of EFC (every school). */
export async function payerOf(phone: string): Promise<Payer | null> {
  const m9 = phone.replace(/\D/g, "").slice(-9); if (m9.length < 9) return null;
  const rows = await sql`select x.subs from ama_os.efc_people p join ama_os.efc_subs x using (member_id) where p.m9 = ${m9} and p.left_on is null`;
  return payerFrom(rows.flatMap((r) => ((r.subs ?? []) as Row[]).map((x) => ({ d: s(x.d), f: s(x.f), a: Number(x.a) || 0 }))));
}
/** From EFC itself, at the moment a link would be made. Throws when EFC doesn't answer, so no link is made on a guess. */
export async function payerLive(phone: string, get: (path: string) => Promise<{ code: number; body: unknown }>, today: string): Promise<Payer | null> {
  const soon = sydDate(new Date(new Date(today + "T02:00:00Z").getTime() + 45 * 864e5)); // cancelled in EFC with its last payment still to come: it's ending, so not one to change
  const q = await get("/members/query?telephone=" + encodeURIComponent(phone) + "&pageSize=20"); if (q.code !== 200) throw new Error("EFC member search " + q.code);
  const subs = (await Promise.all(listOf(q.body).map(async (m) => { const r = await get("/members/" + s(m.id ?? m.memberId) + "/subscriptions"); if (r.code !== 200) throw new Error("EFC subscriptions " + r.code);
    const o = (r.body ?? {}) as Row; return Array.isArray(r.body) || !Array.isArray(o.subscriptions) ? listOf(r.body) : o.subscriptions as Row[]; }))).flat();
  return payerFrom(subs.filter((x) => x.cancelled !== true && !s(x.cancelledOn) && (!s(x.endDate) || s(x.endDate).slice(0, 10) > soon)).map((x) => ({ d: s(x.description), f: s(x.frequency), a: Number(x.followingPaymentAmount) || 0 })));
}
/** What the form shows: the daily copy says they pay, so EFC is asked whether that's still so (the office may have cancelled it since). */
export async function payerNow(phone: string): Promise<Payer | null> {
  const own = await payerOf(phone); if (!own) return null;
  try {
    const at = await sql`select distinct p.school from ama_os.efc_people p join ama_os.efc_subs x using (member_id) where p.m9 = ${phone.replace(/\D/g, "").slice(-9)} and p.left_on is null and jsonb_array_length(coalesce(x.subs, '[]')) > 0`;
    for (const r of at) { const school = s(r.school), loc = await efcLoc(school), p = await payerLive(phone, (x) => efcGetFull(school, "/version/1/locations/" + loc + x), sydDate(new Date())); if (p) return p; }
    return null;
  } catch (e) { console.log("payer check " + String(e).slice(0, 120)); return own; } // EFC didn't answer: keep to what we know
}
export const laterDay = async (cid: string) => s(((await sql`select data from ama_os.cache where key = ${"later_start:" + cid}`.catch(() => []))[0]?.data as Row | undefined)?.day);
export async function planFor(cid: string, cf: Row, school: string) { return await joinMode() === "off" ? null : planFrom(cf, new Date(), school, await laterDay(cid)); }
/** The terms of the link a family already has (they come back to the form after sending it). */
export async function planSent(cid: string) {
  const r = (await sql`select terms from ama_os.join_enrol where cid = ${cid} order by id desc limit 1`.catch(() => []))[0]?.terms as Row | undefined; if (!r) return null;
  const now = sydDate(new Date()), d = s(r.firstPaymentDate); return { amount: Number(r.firstPaymentAmount), date: d > now ? d : now, today: Number(r.signUpFee) || 0 };
}

const $ = (n: number) => "$" + n.toFixed(2);
/** The note on the family's EFC profile: what each student pays and why (discounts, special rate, promotion) and the link's terms. Pure. */
export function noteOf(cf: Row, t: { promo: string; weekToday: boolean; later?: string; per?: number; body: Row }, names: string[], school: string, today: Date) {
  const sum = s(cf[JF.summary]), line = (k: string) => (sum.split("\n").find((l) => l.toLowerCase().startsWith(k.toLowerCase())) ?? "").slice(k.length).trim();
  const rows = JF.pkg.map((id, i) => ({ name: s(names[i]) || "Student " + (i + 1), pkg: s(cf[id]), rate: money(cf[JF.rate[i]]) })).filter((r) => r.pkg);
  const disc = Math.max(0, rows.length - 2); // 25% off from the third member, on the cheapest (the page's rule)
  const off = new Set(rows.map((r, i) => i).filter((i) => !/(special|current|joined) rate/i.test(rows[i].pkg)).sort((a, b) => (rows[a].rate || 0) - (rows[b].rate || 0)).slice(0, disc));
  const special = (s(sum).match(/SPECIAL RATE approved by[^\n]*/) ?? [""])[0].replace(/\s*(MANUAL BILLING - do not use the standard EFC package\.|Payment: the family gets their own EFC link[^\n]*)$/, "").trim();
  const two = t.per === 2, b = t.body, each = Number(b.followingPaymentAmount), wk = two ? each / 2 : each, spot = Number(b.signUpFee || 0), fee = Math.round((Number(b.firstPaymentAmount) - each) * 100) / 100; // the fees in the first debit
  const out = ["AMA OS: membership breakdown (" + school + ", joining form " + sydDate(today) + ")", ""];
  out.push("Students:");
  for (const [i, r] of rows.entries()) out.push("- " + r.name + ": " + r.pkg + (Number.isFinite(r.rate) ? ", " + $(r.rate) + "/week" : "") + (off.has(i) && Number.isFinite(r.rate) ? " (25% family discount, normally " + $(r.rate / 0.75) + ")" : "") + (/special rate/i.test(r.pkg) ? " (special rate)" : /current rate/i.test(r.pkg) ? " (the rate they were on)" : /joined rate/i.test(r.pkg) ? " (the price from when they joined)" : ""));
  if (!rows.length && line("Members:")) out.push("- " + line("Members:"));
  out.push("", "Family weekly: " + $(wk) + (two ? ", taken as " + $(each) + " a fortnight" : "") + (disc ? " (family discount applied)" : ""));
  out.push("First debit: " + $(Number(b.firstPaymentAmount)) + " on " + s(b.firstPaymentDate) + " = " + (spot || !fee ? "" : fee < 0 ? "discount -" + $(-fee) + " + " : "uniform and joining " + $(fee) + " + ") + (two ? "first fortnight " : t.weekToday ? "first week " : "second week (first week free) ") + $(each) + ". " + (spot ? "Uniform and joining " + $(spot) + " is paid at sign-up, as they start more than 2 weeks away." : "Nothing is taken at sign-up."));
  const inc = line("First payment includes:").replace(/\.\s*Referrers get.*$/, ""); if (inc) out.push("Fees include: " + inc);
  if (t.later) out.push("Starts later: " + t.later + ". First debit " + s(b.firstPaymentDate) + ".");
  if (t.promo) out.push("Promotion: " + t.promo + " (free uniform, first week free; debits start " + s(b.firstPaymentDate) + ")");
  if (special) out.push("Special rate: " + special.replace(/^SPECIAL RATE /, ""));
  const by = line("Recommended by:"); if (by) out.push("Recommended by: " + by);
  out.push("", "Payment link terms (made by AMA OS): sign-up " + $(Number(b.signUpFee || 0)) + ", first debit " + $(Number(b.firstPaymentAmount)) + " on " + s(b.firstPaymentDate) + ", then " + $(each) + (two ? " a fortnight." : " a week."));
  return out.join("\n");
}
/** 2 Jan 2027 (Tate): "click here to see your fee breakdown", for a family that already trains: what each person pays a week, and who stays on the
 *  rate they have now. null unless every rate is known and they add up to the family's weekly price exactly. Pure. */
export function breakdownOf(cf: Row, members: { name: string; tier: string; now?: boolean }[]) {
  if (new URLSearchParams(s(cf[JF.params])).get("xr") !== "1" || !members.some((m) => m.now)) return null;
  const rows = members.map((m, i) => ({ name: m.name, tier: m.tier, week: money(cf[JF.rate[i]]), kept: !!m.now && /current rate/i.test(s(cf[JF.pkg[i]])), now: !!m.now })), total = money(cf[JF.weekly]);
  return rows.every((r) => Number.isFinite(r.week) && r.week >= 0) && Math.abs(rows.reduce((a, r) => a + r.week, 0) - total) < 0.03 ? { rows, total } : null;
}
/** 3 Jan 2027 (Tate: "the joining form should also have attached a pdf of what they agreed to"): the memberships and amounts for the signed PDF, in
 *  the same words and sums as the form's own screen (site/join payRows; tabjoinflow.test.ts holds the two together). Pure. */
export type Agreed = { members: { name: string; tier: string; price: string; now: boolean }[]; total: string; pays: [string, string, string][]; free: boolean };
export function agreedOf(cf: Row, members: { name: string; tier: string; now?: boolean }[], plan: Plan | null, payer: { every: string } | null, today: string): Agreed {
  const q = new URLSearchParams(s(cf[JF.params])), W = money(q.get("w")), up = money(q.get("u")), m = (n: number) => "$" + n.toFixed(2);
  const rates = members.map((_, i) => money(cf[JF.rate[i]])), total = money(cf[JF.weekly]), known = members.length > 0 && rates.every((r) => Number.isFinite(r) && r >= 0) && Math.abs(rates.reduce((a, r) => a + r, 0) - total) < 0.03;
  return { members: members.map((x, i) => ({ name: x.name || "Member", tier: x.tier, price: known ? m(rates[i]) + " a week" : "", now: !!x.now })), total: known && members.length > 1 ? m(total) + " a week" : "",
    pays: payLines(plan, payer, W, up, today).map(([k, n, what]) => [k, m(n), what]), free: !!plan?.freeWeek && !payer };
}
/** The same, as plain lines (kept with the form, and for the plain PDF). */
export function agreedRows(a: Agreed): [string, string][] {
  return [...a.members.map((x, i): [string, string] => [i ? "" : a.members.length > 1 ? "Memberships" : "Membership", x.name + ": " + x.tier + (x.price ? ", " + x.price : "") + (x.now ? " (current member)" : "")]),
    ...(a.total ? [["Family total", a.total] as [string, string]] : []), ...a.pays.map(([k, n, what]): [string, string] => [k, n + (what ? " (" + what + ")" : "")]), ...(a.free ? [["Included", "Your first week is free"] as [string, string]] : [])];
}
export function payLines(p: Plan | null, payer: { every: string } | null, W: number, up: number, today: string): [string, number, string][] {
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1), m = (n: number) => "$" + n.toFixed(2);
  const nice = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00Z")).replace(/,/g, ""), plus = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  if (payer && W) { const u = up - W, two = payer.every === "twoWeeks", on = "on the direct debit you already have";
    return [...(u > 0.005 ? [["To get started", u, "Joining costs"] as [string, number, string]] : []), two ? ["Each fortnight", W * 2, m(W) + " a week, " + on] : ["Each week", W, cap(on)]]; }
  const w = p ? p.weekly || W : W; if (!p || !p.date || !w) return Number.isFinite(W) && W ? [...(Number.isFinite(up) && up ? [["To get started", up, ""] as [string, number, string]] : []), ["Each week", W, ""]] : [];
  const two = p.per === 2, each = two ? w * 2 : w, wks = two ? "fortnight" : "week", now = p.date <= today, same = Math.abs(p.first - each) < 0.005, out: [string, number, string][] = [];
  if (p.today) out.push(["When you set up your payment", p.today, cap(p.fees)]);
  if (!same) out.push([now ? "First payment, when you set it up" : "First payment, " + nice(p.date), p.first, p.first > each ? cap(p.fees) + (p.freeWeek ? " and a " + wks + " of classes" : " and first " + wks) : "Your first " + wks + ", less your discount"]);
  out.push([same ? (now ? "Each " + wks + ", from when you set it up" : "Each " + wks + " from " + nice(p.date)) : "Then each " + wks + " from " + nice(plus(p.date, two ? 14 : 7)), each, two ? m(w) + " a week, paid in advance" : "Direct debit, paid in advance"]);
  return out;
}
async function addNote(school: string, loc: string, memberId: string, text: string) {
  const path = "/version/1/locations/" + loc + "/members/" + memberId + "/notes";
  let r = await efcWrite(school, "POST", path, { content: text }, { "Idempotency-Key": crypto.randomUUID() });
  if (r.code === 400 || r.code === 422) r = await efcWrite(school, "POST", path, { text }, { "Idempotency-Key": crypto.randomUUID() }); // field name not in EFC's page
  return r.code >= 200 && r.code < 300 ? "ok" : "failed " + r.code + " " + s(r.text).slice(0, 120);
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

/** EFC's sign-up. A package with no sign-up fee refuses the field even at 0 ("signUpFee was sent, but this package charges no sign-up fee"), so a
 *  0 is left out and asked again; the terms come back as EFC took them. A real fee is never dropped. */
export async function askSignUp(post: (body: Row) => Promise<{ code: number; text?: string; body?: Row | null }>, body: Row) {
  let sent = body, r = await post(sent);
  if (r.code === 409 && Number(body.signUpFee) === 0 && /charges no sign-up fee/i.test(s(r.text) + JSON.stringify(r.body ?? ""))) { const { signUpFee: _0, ...rest } = body; sent = rest; r = await post(sent); }
  return { r, sent };
}
/** Called by the joining form on submit. Never throws: { link } on success, { skip } when the old way stays, { fail } on an error. */
/** 29 Dec 2026 (Tate): each child for enrolling once the family has paid: name, date of birth, membership code (from the package the
 *  recommendation saved) and martial art (params a=T,F,X,B from the recommendation tool; Taekwondo when not given). */
export function studentsOf(cf: Row, names: string[], dobs: string[]) {
  const arts = s(new URLSearchParams(s(cf[JF.params])).get("a")).split(","), ART: Record<string, string> = { T: "Taekwondo", F: "Kung Fu", X: "Kickboxing", B: "BJJ" };
  return JF.pkg.map((id, i) => ({ name: s(names[i]), dob: s(dobs[i]), code: codeOf(s(cf[id])), art: ART[s(arts[i])] ?? "Taekwondo" })).filter((x) => x.name && x.code);
}
/** Which of them are EFC members already (first name, within this family), so enrolling leaves them as they are. Pure. */
export function memberIds<T extends { name: string }>(L: T[], kids: { id: string; name: string }[]): (T & { member?: string })[] {
  const f = (x: string) => s(x).toLowerCase().split(/\s+/)[0]; return L.map((x) => { const k = kids.find((y) => f(y.name) === f(x.name)); return k ? { ...x, member: k.id } : x; });
}
/** Would the usual EFC link take the wrong amount? It's weekly from a bank account at the standard price, so never for a fortnightly, card or existing family, nor
 *  (2 Jan 2027: told $110 with no uniform, the link asked for $240) when the first payment was changed. Without their own link the office sets these up. Pure. */
export const needsOwn = (cf: Row) => fortnightly(cf) || byCard(cf) || new URLSearchParams(s(cf[JF.params])).get("xr") === "1" || extraOf(cf) !== 0;
export async function joinLink(cid: string, cf: Row, fam: { first: string; last: string; phone: string; email: string; student: string; dob: string; location: string; names?: string[]; dobs?: string[] }, preview = false, start = "") {
  const mode = await joinMode();
  const isTest = /test/i.test(fam.first + " " + fam.last);
  if (mode === "off" || (mode === "test" && !isTest)) return { skip: "switched " + mode };
  const school = SCHOOLS.includes(fam.location) ? fam.location : SCHOOLS.find((x) => x === s(cf[JF.recLocation])) ?? "";
  const own = await payerNow(fam.phone).catch(() => null);
  const pays = (p: Payer) => ({ skip: "already pays EFC " + p.label, payer: p });
  if (own) return pays(own);
  const later = start || await laterDay(cid);
  const two = fortnightly(cf), card = byCard(cf), xr = new URLSearchParams(s(cf[JF.params])).get("xr") === "1", fixed = two || card || xr, office = needsOwn(cf); const mix = await packages(); let pk = mix;
  if (SCHOOLS.includes(school)) try { const r = await efcGetFull(school, "/version/1/locations/" + (await efcLoc(school)) + "/packages"); if (r.code === 200) pk = { ...mix, [two ? TWO : WEEK]: amaPkg(r.body, two ? 2 : 1, card) }; } catch { /* weekly from a bank account keeps the package for the mix; anything else goes to the office */ }
  const t = termsOf(cf, pk, new Date(), school, later);
  if (!t.ok) { if (!preview) await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (joining form)', 'joinefclink', ${sql.json({ cid, school, mode, result: "skipped", error: t.why } as never)})`.catch(() => {}); return { skip: t.why, office }; } // the usual link is weekly, so it's never kept for a fortnightly family
  if (preview) return { skip: "preview", terms: t.body, per: t.per, note: noteOf(cf, t, fam.names ?? [fam.student], school, new Date()) };
  const log = async (result: string, extra: Row) => { await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (joining form)', 'joinefclink', ${sql.json({ cid, school, mode, result, terms: t.body, ...extra } as never)})`.catch(() => {}); };
  try {
    const loc = await efcLoc(school);
    const live = await payerLive(fam.phone, (p) => efcGetFull(school, "/version/1/locations/" + loc + p), sydDate(new Date())); if (live) { await log("skipped", { error: "already pays EFC" }); return pays(live); }
    // an existing family's link goes on the member who paid before (their details are in EFC already)
    const was = xr ? (await sql`select data from ama_os.cache where key = ${"rec_exist:" + cid}`)[0]?.data as { kids?: { id: string; name: string }[]; payer?: string; was?: string[]; school?: string } | undefined : undefined;
    if (xr) { // adding to a family that trains: everyone who trains now is on the form, and EFC still says the old payment is cancelled (the whole family, not one mobile)
      if (!was?.kids?.length) throw new Error("no record of who already trains: send the recommendation again"); const no = namesWrong(fam.names ?? [fam.student], was.kids.map((k) => k.name)); if (no) throw new Error(no);
      const L = await (await import("./recexist.ts")).lookUp(fam.phone, was.school || school, was.kids[0].name); if (!L.ok) throw new Error(L.error); if (!L.clear) throw new Error("the old payment is on again in EFC: " + L.pays.filter((p) => p.on).map((p) => p.label + " $" + p.amount).join(", ")); }
    const head = was && was.school === school ? was.payer || was.kids?.[0]?.id || "" : "", m = head ? { id: head, created: false } : await memberFor(school, loc, { ...fam });
    const ask = (b: Row) => askSignUp((x) => efcWrite(school, "POST", "/version/1/locations/" + loc + "/members/" + m.id + "/sign-up", x, { "Idempotency-Key": crypto.randomUUID() }), b);
    let { r, sent } = await ask(t.body);
    // "AMA Weekly" may charge no sign-up fee: a family paying their joining fees today gets the weekly package for their mix, which does
    if (r.code === 409 && !fixed && Number(t.body.signUpFee) > 0 && /charges no sign-up fee/i.test(s(r.text) + JSON.stringify(r.body ?? "")) && mix[t.key] && mix[t.key] !== t.body.packageId) ({ r, sent } = await ask({ ...t.body, packageId: mix[t.key] }));
    t.body = sent as typeof t.body;
    const url = s((r.body ?? {}).url);
    if (r.code < 200 || r.code >= 300 || !/^https:\/\//.test(url)) throw new Error("EFC sign-up " + r.code + " " + s(r.text).slice(0, 160));
    let note = ""; try { note = await addNote(school, loc, m.id, noteOf(cf, t, fam.names ?? [fam.student], school, new Date()) + (was?.was?.length ? "\nReplaces: " + was.was.join(", ") + "." : "")); } catch (e) { note = "failed " + String(e).slice(0, 120); }
    const expires = s((r.body ?? {}).expiresAt), keep = await payLinkOn(isTest); // 2 Jan 2027: the link that doesn't expire (efcpay.ts)
    let enrol = ""; try { await queueEnrol(cid, school, m.id, { first: fam.first, last: fam.last, phone: fam.phone, email: fam.email }, memberIds(studentsOf(cf, fam.names ?? [fam.student], fam.dobs ?? [fam.dob]), was?.kids ?? []), t.later || "", keep ? { url, expires: expires || new Date(Date.now() + 6 * 864e5).toISOString(), terms: t.body } : undefined); enrol = "queued"; } catch (e) { enrol = "failed " + String(e).slice(0, 120); }
    await log("ok", { member: m.id, created: m.created, expires, note, enrol, lasting: keep && enrol === "queued" });
    return { link: keep && enrol === "queued" ? PAY_URL + cid : url, terms: t.body };
  } catch (e) { const msg = String((e as Error).message ?? e).slice(0, 240); await log("failed", { error: msg }); return { fail: msg, office }; }
}

/** Mark/Tate check: replay a submitted joining form through the link step without making anything (why it was or wasn't made). */
export async function joinExplain(cid0: string) {
  const row = (cid0 ? await sql`select cid, data, at from ama_os.joins where cid = ${cid0} order by at desc limit 1` : await sql`select cid, data, at from ama_os.joins where result like 'ok%' order by at desc limit 1`)[0];
  if (!row) return { ok: false, error: "No joining form found." };
  const cid = s(row.cid), v = row.data as Row;
  const { key } = await import("./keys.ts");
  const r = await fetch("https://services.leadconnectorhq.com/contacts/" + cid, { headers: { Authorization: "Bearer " + (await key("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({})) as Row; const c = (j.contact ?? j) as Row;
  const cf: Row = {}; for (const x of (c.customFields ?? []) as Row[]) cf[s(x.id)] = x.value ?? x.field_value;
  const names = ((v.names ?? []) as string[]).slice(0, Number(v.count) || 1);
  const fam = { first: s(v.first_name), last: s(v.last_name), phone: s(v.phone), email: s(v.email), student: names[0] ?? "", dob: s(((v.dobs ?? []) as string[])[0]), location: s(v.location), names };
  const L = await joinLink(cid, cf, fam, true);
  const pick = (id: string) => s(cf[id]);
  return { ok: true, cid, submitted: row.at, mode: await joinMode(), result: L,
    saw: { combo: pick(JF.combo), weekly: pick(JF.weekly), dueToday: pick(JF.dueToday), promotion: pick(JF.promotion), manual: pick(JF.manual), students: JF.pkg.map((id, i) => pick(id) + " " + pick(JF.rate[i])).filter((x) => x.trim()) } };
}

/** 2 Jan 2027 (Tate): a family sent their form but no link was made. Mark or Tate make it from the form they already signed, after seeing the
 *  amounts. Nothing is texted or emailed: the link is saved on their contact (so their joining form shows it) and shown to copy. */
export async function joinRemake(b: Row, by: string) {
  if (b.list) return { ok: true, items: (await sql`select distinct on (j.cid) j.cid, j.at, j.data->>'first_name' as first, j.data->>'last_name' as last, j.data->>'location' as school, j.result from ama_os.joins j
    where (j.result ~ 'no link made|link failed' or (j.result = 'ok' and not exists (select 1 from ama_os.efc_people p join ama_os.efc_subs u on u.member_id = p.member_id
      where p.m9 = right(regexp_replace(j.data->>'phone', '\\D', '', 'g'), 9) and jsonb_array_length(coalesce(u.subs, '[]'::jsonb)) > 0))) and j.at > now() - interval '30 days' and not exists (select 1 from ama_os.join_enrol e where e.cid = j.cid and e.at >= j.at)
    and not exists (select 1 from ama_os.joins k where k.cid = j.cid and k.id > j.id and k.result like 'ok%') order by j.cid, j.id desc`).map((r) => ({ cid: s(r.cid), at: r.at, name: (s(r.first) + " " + s(r.last)).trim(), school: s(r.school), why: s(r.result) === "ok" ? "Signed, but no payment in EFC yet. If they got the usual link and the amount was wrong, make their own here." : s(r.result).replace(/^ok;\s*/, "").slice(0, 220) })) };
  if (b.kids) return await joinKids(b, by);
  if (b.waiting) return await (await import("./recexist.ts")).waiting();
  const cid = s(b.cid), start = s(b.start), today = sydDate(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < today) return { ok: false, error: "Pick the first payment day: today or later." };
  const row = (await sql`select id, at, data from ama_os.joins where cid = ${cid} and result like 'ok%' order by id desc limit 1`)[0]; if (!row) return { ok: false, error: "No joining form found." };
  if ((await sql`select 1 from ama_os.join_enrol where cid = ${cid} and at >= ${row.at} and status <> 'replaced'`).length) return { ok: false, error: "They already have a link." };
  if ((await sql`select 1 from ama_os.audit where action = 'recsend' and detail->>'cid' = ${cid} and at > ${row.at}`).length) return { ok: false, error: "A newer recommendation has been sent, so they need to do that form first." };
  const { key } = await import("./keys.ts"), H = { Authorization: "Bearer " + (await key("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, U = "https://services.leadconnectorhq.com/contacts/" + cid;
  const g = await fetch(U, { headers: H, signal: AbortSignal.timeout(15000) }); if (!g.ok) return { ok: false, error: "GHL didn't answer. Try again." };
  const j = await g.json() as Row, c = (j.contact ?? j) as Row, cf: Row = {}; for (const x of (c.customFields ?? []) as Row[]) cf[s(x.id)] = x.value ?? x.field_value;
  const v = row.data as Row, n = Number(v.count) || 1, names = ((v.names ?? []) as string[]).slice(0, n), dobs = ((v.dobs ?? []) as string[]).slice(0, n);
  const fam = { first: s(v.first_name), last: s(v.last_name), phone: s(c.phone) || s(v.phone), email: s(v.email), student: names[0] ?? "", dob: s(dobs[0]), location: s(v.location), names, dobs };
  const look = await joinLink(cid, cf, fam, true, start); if (!("terms" in look) || !look.terms) return { ok: false, error: "No link can be made: " + (("skip" in look && look.skip) || "unknown") + "." };
  const T = look.terms as Row, sum = { today: Number(T.signUpFee) || 0, first: Number(T.firstPaymentAmount), date: s(T.firstPaymentDate), then: Number(T.followingPaymentAmount), every: "per" in look && look.per === 2 ? "fortnight" : "week" };
  if (!b.go) return { ok: true, preview: true, name: fam.first + " " + fam.last, sum };
  const saw = (b.sum ?? {}) as Row; if (Number(saw.first) !== sum.first || s(saw.date) !== sum.date || Number(saw.then) !== sum.then || Number(saw.today) !== sum.today || s(saw.every) !== sum.every) return { ok: false, error: "The amounts changed since you looked. Check them again." };
  const L = await joinLink(cid, cf, fam, false, start); if (!("link" in L) || !L.link) return { ok: false, error: "EFC didn't make the link: " + (("fail" in L && L.fail) || ("skip" in L && L.skip) || "unknown") };
  const put = await fetch(U, { method: "PUT", headers: H, body: JSON.stringify({ customFields: [{ id: JF.efc, field_value: L.link }, { id: JF.manual, field_value: "No" }] }), signal: AbortSignal.timeout(15000) }).then((r) => r.ok).catch(() => false);
  await sql`update ama_os.joins set result = ${"ok; link made by " + by} where id = ${row.id}`;
  await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'joinremake', ${sql.json({ cid, sum, saved: put } as never)})`;
  return { ok: true, link: L.link, sum, warn: put ? "" : "GHL didn't save the link on their contact, so their joining form won't show it. Send them this link yourself." };
}

/** The children on a form who aren't among the family's EFC members. A first name on its own is matched on first name. Pure. */
export function missingKids(names: string[], dobs: string[], known: Row[], last: string) {
  const n = (x: unknown) => s(x).toLowerCase().replace(/\s+/g, " ");
  return names.map((name, i) => { const [f, ...l] = s(name).split(/\s+/); return { first: f, last: l.join(" ") || last, dob: s(dobs[i]) }; })
    .filter((k) => k.first && !known.some((m) => n(m.firstName) === n(k.first) && n(m.lastName) === n(k.last)));
}
/** 2 Jan 2027 (Tate: "create Ashley's profile on EFC"): the office set the payment up in EFC itself, so AMA OS never enrolled the children. Shows which
 *  of them have no EFC profile, then makes those profiles in the same family. Only the profile: no enrolment, no payment, no message. */
async function joinKids(b: Row, by: string) {
  const row = (await sql`select id, data from ama_os.joins where cid = ${s(b.cid)} and result like 'ok%' order by id desc limit 1`)[0]; if (!row) return { ok: false, error: "No joining form found." };
  const v = row.data as Row, n = Number(v.count) || 1, school = s(v.location), phone = s(v.phone); if (!SCHOOLS.includes(school)) return { ok: false, error: "No school on their form." };
  const base = "/version/1/locations/" + await efcLoc(school) + "/members", q = await efcGetFull(school, base + "/query?telephone=" + encodeURIComponent(phone) + "&pageSize=50"); if (q.code !== 200) return { ok: false, error: "EFC didn't answer. Try again." };
  const known = listOf(q.body); if (!known.length) return { ok: false, error: "Nobody in EFC at " + school + " has their mobile, so there's no family to add to." };
  const kids = missingKids(((v.names ?? []) as string[]).slice(0, n), ((v.dobs ?? []) as string[]).slice(0, n), known, s(v.last_name)), have = known.map((m) => (s(m.firstName) + " " + s(m.lastName)).trim());
  if (!b.go) return { ok: true, kids, have, school };
  if (JSON.stringify(b.saw ?? null) !== JSON.stringify(kids)) return { ok: false, error: "This changed since you looked. Check again." };
  const id0 = s(known[0].id ?? known[0].memberId), full = await efcGetFull(school, base + "/" + id0); if (full.code !== 200) return { ok: false, error: "EFC didn't answer. Try again." };
  const head = s((full.body as Row).familyHeadId) || id0, made: string[] = [];
  for (const k of kids) {
    const r = await efcWrite(school, "POST", base, { firstName: k.first, lastName: k.last, gender: "unspecified", ...(k.dob ? { dob: k.dob } : {}), familyHeadId: head, contactFirstName: s(v.first_name), contactLastName: s(v.last_name), email: s(v.email), telephoneMobile: phone, pipeline: false }, { "Idempotency-Key": crypto.randomUUID() });
    const id = s((r.body ?? {}).id ?? (r.body ?? {}).memberId), ok = r.code >= 200 && r.code < 300 && !!id;
    await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'joinkid', ${sql.json({ cid: s(b.cid), school, member: id, result: ok ? "ok" : "failed " + r.code + " " + s(r.text).slice(0, 160) } as never)})`;
    if (!ok) return { ok: false, error: "EFC didn't make " + k.first + "'s profile (" + r.code + ")." + (made.length ? " Made: " + made.join(", ") + "." : "") }; made.push(k.first + " " + k.last);
  }
  await sql`update ama_os.joins set result = ${"ok; paid in EFC, profiles checked by " + by} where id = ${row.id}`;
  // the emergency contact on their form, on everyone it was for
  const N = ((v.names ?? []) as string[]).slice(0, n).map((x) => s(x).toLowerCase().replace(/\s+/g, " ")), now = await efcGetFull(school, base + "/query?telephone=" + encodeURIComponent(phone) + "&pageSize=50").catch(() => ({ code: 0, body: null }));
  const rows: Row[] = listOf(now.body).filter((m) => N.includes((s(m.firstName) + " " + s(m.lastName)).trim().toLowerCase().replace(/\s+/g, " "))).map((m) => ({ member: s(m.id ?? m.memberId) }));
  await emergencyFor(s(b.cid), school, await efcLoc(school), rows, phone); const bad = rows.find((r) => /^failed/.test(s(r.contact))); if (rows.length) await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'joincontact', ${sql.json({ cid: s(b.cid), school, rows } as never)})`;
  return { ok: true, made, done: true, ...(bad ? { contact: "The emergency contact didn't save in EFC. Add it by hand under Other contacts." } : {}) };
}
