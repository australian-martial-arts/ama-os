// amaos-join (11 Dec 2026, Mark: "rebuild them in the OS"): the family's joining form, served by AMA OS (site/join/), replacing the
// GHL join page. Public (no sign-in; deployed with --no-verify-jwt): the link carries the family's GHL contact id, as the old link did.
// - load: what we already know (the recommendation, contact details, earlier answers, and anything they typed before on any device)
//   read with AMA OS's own GHL key, so it never depends on the hub.
// - draft: saves what they've typed so far (picked up again if they come back on another device).
// - submit: saves the answers on the GHL contact (the same custom fields the GHL form filled), keeps the signature and a signed PDF,
//   then puts the contact into "Enrolment 2026 - 2. Joining Form to Payment Setup", the workflow the GHL form started. That workflow
//   still sends everything (signed copy, staff email, payment link, nudges), so nothing is sent twice and nothing changes for families.
//   2 Jan 2027: with the switch join_flow on, AMA OS does all of that itself (joinflow.ts) and the workflow isn't started.
// - preview: Mark/staff checking the page (?preview=1) can fill it in and see exactly what would be saved, with nothing saved or sent.
import { cors, sql } from "../_shared/amaos.ts";
import { key as secretKey } from "../_shared/keys.ts";
import { agreementPdf } from "../_shared/signpdf.ts";
import { joinPdf } from "../_shared/joinpdf.ts";
import { joiningTerms } from "../_shared/terms.ts";
import { fillStudents, namesWrong } from "../_shared/joinnames.ts";
import { type Agreed, agreedOf, agreedRows, breakdownOf, joinLink, laterDay, payerNow, planFor, planSent } from "../_shared/efcjoin.ts";
import { flowOurs, joinFlowRun } from "../_shared/joinflow.ts";
import { photoOn, readPhotos, savePhotos } from "../_shared/joinphoto.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const BASE = "https://services.leadconnectorhq.com", LOCATION = "mJHWOMMUzCTf7U6UVESA";
const WORKFLOW = "6e7904a4-0f6d-4693-a77a-22f44ca994ef"; // Enrolment 2026 - 2. Joining Form to Payment Setup (trigger: the GHL joining form)
const PHONE = "02 9569 1943";
// GHL custom field ids, from the GHL form "Enrolment 2026 - Joining Form" (pZcpyKds3aPpQbFwztzB)
const F = {
  name1: "8QGGhG1QgsH3ru76Xbfk", name2: "BiDFU9Nl0hcpAvCxDjAV", name3: "4J60dVvoz0MLMRwSN8Gw", name4: "H1dBMKqpj8MqK23FrtjK",
  dob1: "UUs0AXBey0dweoqtL6bq", dob2: "8hipQD1ARouWme7lUlDj", dob3: "8oeJnhRZBL1BEPXEWn9y", dob4: "hq3JKtOpcv2qSj2d2WO4",
  count: "YEAAb3PHKgSscp0QTlxy", location: "Fz28lP3y9dThheEkipX5", programs: "E4BLwv05I7Pl5AFTwkZP", days: "GgPWagaqPfm2Yy5T6ltA",
  medical: "cxwjg5iOAUzgzfDW8L9l", emergency: "3DJvipeR6dkB4PIdxWpJ", heard: "nawgHAWJdOkkQLw8Cmsz", photo: "Bmf6lEsAuQHGdBhqGqdg",
  summary: "nhpk5MQ99PhsoHnBaGd7", signature: "jg5s1JreuI7OlF4HtlLo",
  params: "LwJWZtNU9EL1Iqy9x8HI", efc: "0LezTwJAuJXiCw0UrDJF", manual: "bOeX84FOpkswU8hbwlnQ", recLocation: "xM7ipPRLADGnUba0UWYP", memberships: "dnzz95LxLHj3ks8rt25I", weekly: "QMD6qJroUahqukBeNrGc", dueToday: "u8qWQTnSFyXGWkNmMPVW",
};
export const LOCATIONS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
export const PROGRAMS = ["Mini Dragons", "Little Dragons", "Dragons", "Ninjas", "Teens", "Adults", "Family Sessions", "Kickboxing", "Kung Fu"];
const PHOTO_NO = "No thanks - please do NOT use photos or video of me or my children. Leave this unticked if you are happy for AMA to use them for coaching, promotional or internal purposes.";
export const TERMS = [
  "Flexible sessions. You may change class times and days to make the most of your membership. Missed classes may be made up in subsequent weeks. No refund is given for non-attendance. We expect students to miss up to four weeks over holidays, so the cost of those weeks is not included in your regular amount.",
  "Annual fee adjustment. Your weekly membership rate increases by 3% every 52 weeks from the start of your membership, rounded to the nearest 5 cents. This adjustment is automatic and continues for as long as your membership runs.",
  "How to cancel. Payments come out in advance for your sessions. To cancel, email info@australianmartialarts.com.au giving 30 days' written notice. If you received a discounted or free uniform or equipment and stop within the first 12 months, the balance of those items is payable on your final payment.",
  "Medical freeze. Payments can be paused with a medical certificate for a maximum of 6 weeks. All relevant medical issues must be disclosed to AMA in writing from your medical professional.",
  "Payment setup. Your direct debit is set up separately through our billing provider, Educational Funding Company. You'll receive a secure link by text message and email as soon as you submit this form. Your enrolment is confirmed once that step is complete.",
  "Family discount. The third family member onwards receives 25% off standard programs.",
  "Participation. I consent to my and/or my children's participation in training at Australian Martial Arts Academy. I understand that the school obligates to furnish me with competent instructors and suitable facilities. The school is not responsible for injuries or damages not caused by or resulting from negligence of the owners or employees.",
];
const TERMS_VERSION = "2026.2";
const AGREE = "I have read and accept the Membership Terms set out above, including that my weekly rate increases by 3% every 52 weeks from the start of my membership, automatically and for as long as my membership runs.";

async function ghl(path: string, method = "GET", body?: unknown) {
  const r = await fetch(BASE + path, { method, headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({})) as Row; if (!r.ok) throw new Error("GHL " + r.status + ": " + s((j as { message?: string }).message ?? JSON.stringify(j)).slice(0, 160));
  return j;
}
const mobile = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 && d[0] === "0" ? "+61" + d.slice(1) : d.length === 11 && d.startsWith("61") ? "+" + d : p; };
const localMobile = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 11 && d.startsWith("61") ? "0" + d.slice(2) : p; };
function ymd(v: unknown) {
  const x = s(v); if (!x) return ""; if (/^\d{4}-\d\d-\d\d/.test(x)) return x.slice(0, 10);
  const d = /^\d{9,}$/.test(x) ? new Date(Number(x)) : new Date(x); if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const nice = (d: string) => { if (!/^\d{4}-\d\d-\d\d$/.test(d)) return d; const [y, m, dd] = d.split("-").map(Number); return dd + " " + "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[m - 1] + " " + y; };

// 11 Dec 2026 (Mark's design): the family's own payment setup link, shown straight after the form (the workflow texts and emails it too).
// None when the office sets payments up by hand.
const payOf = (cf: Record<string, unknown>) => { const l = s(cf[F.efc]); return /^https:\/\//.test(l) && !/^yes/i.test(s(cf[F.manual])) ? l : ""; };
async function contact(cid: string) {
  const j = await ghl("/contacts/" + cid); const c = (j.contact ?? j) as Row;
  const cf: Record<string, unknown> = {}; for (const x of (c.customFields ?? c.customField ?? []) as Row[]) cf[s(x.id)] = x.value ?? x.field_value;
  return { c, cf };
}
// The recommendation (what staff agreed): loc, weekly, due today, members "Name:Tier|Name:Tier" (recommend page)
function rec(params: string) {
  const q = new URLSearchParams(params), members = s(q.get("m")).split("|").filter(Boolean).map((x) => { const i = x.indexOf(":"); return { name: i >= 0 ? x.slice(0, i).trim() : x.trim(), tier: i >= 0 ? x.slice(i + 1).trim() : "" }; });
  return { loc: s(q.get("loc")), weekly: s(q.get("w")), upfront: s(q.get("u")), members };
}

async function load(cid: string) {
  const { c, cf } = await contact(cid);
  const params = s(cf[F.params]); if (!params) return { ok: false, error: "This joining link has expired. Reply to our text and we will send you a new one." };
  const r = rec(params), list = (v: unknown) => Array.isArray(v) ? v.map(s).filter(Boolean) : s(v) ? s(v).split(/\s*,\s*/) : [];
  const D4 = [F.dob1, F.dob2, F.dob3, F.dob4], studs = fillStudents(r.members.map((m) => m.name), [F.name1, F.name2, F.name3, F.name4].map((id, i) => ({ name: s(cf[id]), dob: ymd(cf[D4[i]]) }))), names = studs.map((x) => x.name), dobs = studs.map((x) => x.dob);
  let programs = list(cf[F.programs]).filter((p) => PROGRAMS.includes(p));
  if (!programs.length) programs = PROGRAMS.filter((p) => r.members.some((m) => m.tier.toLowerCase().includes(p.toLowerCase())) && !(p === "Dragons" && r.members.every((m) => /little dragons|mini dragons/i.test(m.tier))));
  const loc = [s(cf[F.location]), r.loc, s(cf[F.recLocation])].find((x) => LOCATIONS.includes(x)) ?? "";
  const known: Row = {
    first_name: s(c.firstName), last_name: s(c.lastName), phone: localMobile(s(c.phone)), email: s(c.email),
    address: s(c.address1), city: s(c.city), state: s(c.state) || "NSW", postal_code: s(c.postalCode),
    count: Math.min(4, Math.max(1, r.members.length || names.filter(Boolean).length || 1)), names, dobs, location: loc, programs,
    days: s(cf[F.days]), medical: s(cf[F.medical]), emergency: s(cf[F.emergency]), heard: s(cf[F.heard]), photo_no: list(cf[F.photo]).length > 0,
  };
  const d = await sql`select data, step, at from ama_os.join_drafts where cid = ${cid}`;
  // 29 Dec 2026 (Tate): a recommendation sent after their last form (changed or resent) opens the form fresh, so they can submit the new one
  const done = await sql`select j.at from ama_os.joins j where j.cid = ${cid} and j.result like 'ok%'
    and not exists (select 1 from ama_os.audit a where a.action = 'recsend' and a.detail->>'cid' = ${cid} and a.at > j.at) order by j.at desc limit 1`;
  const members = await (await import("../_shared/recexist.ts")).sinceFor(cid, params, r.members) as { name: string; tier: string; now?: boolean }[]; // who already trains, and since when
  if (d.length && Array.isArray((d[0].data as Row)?.names)) members.forEach((m, i) => { if (m.now) ((d[0].data as Row).names as string[])[i] = names[i]; }); // typed before this recommendation
  const payer = await payerNow(s(c.phone)).catch(() => null); // already pays by direct debit: that payment is changed, so no first payment or link
  return { ok: true, known, payer: payer ? { every: payer.every } : null, plan: payer ? null : await planFor(cid, cf, loc), firstPay: done.length ? await planSent(cid) : null, photos: await photoOn(/test/i.test(s(c.firstName) + " " + s(c.lastName))), draft: d.length ? d[0].data : null, draftAt: d.length ? d[0].at : null, submittedAt: done.length ? done[0].at : null, pay: done.length ? payOf(cf) : "",
    rec: { arts: s(new URLSearchParams(params).get("a")).split(","), location: r.loc, weekly: r.weekly, upfront: r.upfront, members, fees: breakdownOf(cf, members),
      memberships: s(cf[F.memberships]) },
    ...(await joiningTerms(TERMS, TERMS_VERSION).then((t) => ({ terms: t.lines, version: t.version }))), agree: AGREE, photoNo: PHOTO_NO, locations: LOCATIONS, programs: PROGRAMS };
}

// What a submitted form is, checked (the same rules as the GHL form, plus a few that catch typing slips)
function check(a: Row) {
  const e: string[] = [], t = (k: string, n = 200) => s(a[k]).replace(/\s+/g, " ").slice(0, n);
  const count = Math.min(4, Math.max(1, Number(a.count) || 1));
  const names = ((a.names ?? []) as unknown[]).map((x) => s(x).replace(/\s+/g, " ").slice(0, 80)).slice(0, 4), dobs = ((a.dobs ?? []) as unknown[]).map((x) => ymd(x)).slice(0, 4);
  const v = {
    first_name: t("first_name", 60), last_name: t("last_name", 60), phone: t("phone", 30), email: t("email", 120).toLowerCase(),
    address: t("address", 150), city: t("city", 60), state: t("state", 20), postal_code: t("postal_code", 10),
    count, names, dobs, location: t("location", 40), programs: ((a.programs ?? []) as unknown[]).map(s).filter((p) => PROGRAMS.includes(p)),
    days: s(a.days).slice(0, 1000), medical: s(a.medical).slice(0, 2000), emergency: t("emergency", 200), heard: t("heard", 200), heard_who: t("heard_who", 120), photo_no: !!a.photo_no,
    agree: !!a.agree, sig_name: t("sig_name", 80),
  };
  if (!v.first_name) e.push("your first name"); if (!v.last_name) e.push("your last name");
  if (v.phone.replace(/\D/g, "").length < 8) e.push("your mobile"); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) e.push("your email");
  for (let i = 0; i < count; i++) { if (!names[i]) e.push("student " + (i + 1) + "'s name"); if (!dobs[i]) e.push("student " + (i + 1) + "'s date of birth"); }
  if (!LOCATIONS.includes(v.location)) e.push("the school you'll train at"); if (!v.programs.length) e.push("the programs you'll train in");
  if (v.emergency.length < 5) e.push("an emergency contact"); else if (v.emergency.replace(/\D/g, "").length < 8) e.push("a phone number for your emergency contact"); if (!v.agree) e.push("tick to accept the terms");
  return { v, missing: e };
}
function summaryOf(v: ReturnType<typeof check>["v"]) { return v.names.slice(0, v.count).map((n, i) => n + " (born " + nice(v.dobs[i]) + ")").join("\n"); }

const SIGS = "amaos-joins";
async function store(path: string, init: RequestInit) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return await fetch(url + "/storage/v1" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, ...(init.headers ?? {}) } });
}
let bucketOk = false;
async function save(path: string, bytes: Uint8Array, type: string) {
  if (!bucketOk) { await store("/bucket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: SIGS, name: SIGS, public: false, allowed_mime_types: ["application/pdf", "image/png"] }) }).catch(() => null); bucketOk = true; }
  const r = await store("/object/" + SIGS + "/" + path, { method: "POST", headers: { "content-type": type, "x-upsert": "true" }, body: bytes as unknown as BodyInit });
  return r.ok;
}
async function longLink(path: string) { // the signature image GHL shows in its emails (the GHL form kept its own copy the same way)
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const r = await store("/object/sign/" + SIGS + "/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 60 * 60 * 24 * 365 * 10 }) });
  const j = await r.json().catch(() => ({})) as Row; return j.signedURL ? url + "/storage/v1" + s(j.signedURL) : "";
}
const b64 = (d: string) => Uint8Array.from(atob(d.replace(/^data:image\/png;base64,/, "")), (ch) => ch.charCodeAt(0));

const PAYC = new Map<string, { at: number; state: string }>();
Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...c.headers, "content-type": "application/json" } });
  const BAD = { ok: false, error: "This link is not complete. Reply to our text and we will send it again, or call us on " + PHONE + "." };
  try {
    const b = await req.json().catch(() => ({})) as Row, act = s(b.act), cid = s(b.c);
    if (!/^[A-Za-z0-9]{12,40}$/.test(cid)) return json(BAD);
    if (act === "load") { try { return json(await load(cid)); } catch (e) { console.log("join load " + cid + " " + e); return json(/ 40[04]/.test(String(e)) ? BAD : { ok: false, error: "We couldn't open your form just now. Please try again in a minute, or call us on " + PHONE + "." }); } }
    if (act === "draft") {
      const data = (b.data ?? {}) as Row; delete data.sig; delete data.photos; const txt = JSON.stringify(data); if (txt.length > 20000) return json({ ok: false });
      await sql`insert into ama_os.join_drafts (cid, data, step, at) values (${cid}, ${sql.json(data as never)}, ${Number(b.step) || 0}, now())
        on conflict (cid) do update set data = excluded.data, step = excluded.step, at = now()`;
      return json({ ok: true });
    }
    if (act === "paystate") { // 29 Dec 2026 (Tate, preview): the done screen waits while EFC's page is open and shows "Payments set up" once EFC says the sign-up is complete
      const j = await sql`select school, head from ama_os.join_enrol where cid = ${cid} order by id desc limit 1`;
      if (!j.length) return json({ ok: true, state: "none" });
      const hit = PAYC.get(cid); if (hit && Date.now() - hit.at < 4000) return json({ ok: true, state: hit.state });
      try {
        const E = await import("../_shared/efc.ts"), school = String(j[0].school), loc = await E.efcLoc(school);
        const r = await E.efcGetFull(school, "/version/1/locations/" + loc + "/members/" + String(j[0].head) + "/sign-up");
        const state = r.code === 200 ? s((r.body as Row)?.state) || "unknown" : "unknown"; PAYC.set(cid, { at: Date.now(), state });
        return json({ ok: true, state });
      } catch (e) { console.log("join paystate " + cid + " " + e); return json({ ok: true, state: "unknown" }); }
    }
    if (act === "payopen") { // 2 Jan 2027 (Tate): the payment link that doesn't expire (site/pay/)
      const r = await (await import("../_shared/efcpay.ts")).payOpen(cid, async () => /^yes/i.test(s((await contact(cid)).cf[F.manual])));
      return json({ ok: true, ...r }); }
    if (act !== "submit") return json({ ok: false, error: "Unknown request" });
    const { v, missing } = check((b.data ?? {}) as Row), sig = s(b.sig), preview = !!b.preview;
    if (missing.length) return json({ ok: false, error: "Please add " + missing.join(", ") + "." });
    { const ps = s((await contact(cid)).cf[F.params]); if (new URLSearchParams(ps).get("xr") === "1") { // adding to a family: the members who train now stay on it, under their own names
      const now = (await (await import("../_shared/recexist.ts")).sinceFor(cid, ps, rec(ps).members) as { name: string; now?: boolean }[]).filter((m) => m.now).map((m) => m.name), no = namesWrong(v.names.slice(0, v.count), now); if (no) return json({ ok: false, error: no.charAt(0).toUpperCase() + no.slice(1) + "." }); } }
    if (!sig.startsWith("data:image/png;base64,") || sig.length < 1500 || sig.length > 400000) return json({ ok: false, error: "Please sign in the box." });
    const summary = summaryOf(v);
    const customFields: { id: string; field_value: unknown }[] = [
      ...[F.name1, F.name2, F.name3, F.name4].map((id, i) => ({ id, field_value: i < v.count ? v.names[i] : "" })),
      ...[F.dob1, F.dob2, F.dob3, F.dob4].map((id, i) => ({ id, field_value: i < v.count ? v.dobs[i] : "" })),
      { id: F.count, field_value: v.count + (v.count === 1 ? " student" : " students") }, { id: F.location, field_value: v.location }, { id: F.programs, field_value: v.programs },
      { id: F.days, field_value: v.days }, { id: F.medical, field_value: v.medical }, { id: F.emergency, field_value: v.emergency }, { id: F.heard, field_value: v.heard },
      { id: F.photo, field_value: v.photo_no ? [PHOTO_NO] : [] }, { id: F.summary, field_value: summary },
    ].filter((x) => !(x.field_value === "" && [F.name2, F.name3, F.name4, F.dob2, F.dob3, F.dob4].includes(x.id)));
    const top = { firstName: v.first_name, lastName: v.last_name, phone: mobile(v.phone), email: v.email, address1: v.address, city: v.city, state: v.state, postalCode: v.postal_code };
    if (preview) { const x = await contact(cid).catch(() => null); const L = x ? await joinLink(cid, x.cf, { first: v.first_name, last: v.last_name, phone: mobile(v.phone), email: v.email, student: v.names[0] ?? "", dob: v.dobs[0] ?? "", location: v.location, names: v.names.slice(0, v.count), dobs: v.dobs.slice(0, v.count) }, true).catch((e) => ({ fail: String(e) })) : null;
      return json({ ok: true, preview: true, pay: x ? payOf(x.cf) : "", efcLink: L, saved: { ...top, customFields, signature: "(saved as an image)", studentPhotos: readPhotos(b.photos, v.count).filter(Boolean).length, workflow: "Enrolment 2026 - 2. Joining Form to Payment Setup" } }); }
    const recent = await sql`select j.at from ama_os.joins j where j.cid = ${cid} and j.result like 'ok%' and j.at > now() - interval '30 minutes'
      and not exists (select 1 from ama_os.audit a where a.action = 'recsend' and a.detail->>'cid' = ${cid} and a.at > j.at) limit 1`;
    if (recent.length) { const p0 = await contact(cid).then((x) => payOf(x.cf)).catch(() => ""); return json({ ok: true, already: true, first: v.first_name, pay: p0 }); }
    const T = await joiningTerms(TERMS, TERMS_VERSION); // 11 Dec 2026: the published AMA T&Cs, recorded with the form
    const now = new Date(), stampTxt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", dateStyle: "medium", timeStyle: "short" }).format(now);
    const ip = s(req.headers.get("x-forwarded-for")).split(",")[0], ua = s(req.headers.get("user-agent")).slice(0, 200);
    // the signature and the signed PDF, kept in AMA OS whatever happens next
    const sigPath = cid + "/" + now.getTime() + "-signature.png"; const sigOk = await save(sigPath, b64(sig), "image/png");
    const sigUrl = sigOk ? await longLink(sigPath) : "";
    if (sigUrl) customFields.push({ id: F.signature, field_value: sigUrl });
    // 3 Jan 2027 (Tate): what they agreed to pay goes in the signed PDF, worked out as the form showed it. Never stops the form.
    const deal = await (async () => { const { c: cc, cf } = await contact(cid), payer = await payerNow(s(cc.phone)).catch(() => null), ms = await (await import("../_shared/recexist.ts")).sinceFor(cid, s(cf[F.params]), rec(s(cf[F.params])).members) as { name: string; tier: string; now?: boolean }[];
      return agreedOf(cf, ms.map((m, i) => ({ ...m, name: v.names[i] || m.name })), payer ? null : await planFor(cid, cf, v.location), payer, new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(now)); })().catch((e) => { console.log("join agreed " + cid + " " + e); return null as Agreed | null; }), agreed = deal ? agreedRows(deal) : [];
    let pdfPath = "";
    try {
      const bytes = await joinPdf({ version: T.version, school: v.location, agreed: deal, terms: T.lines, agree: AGREE, sig, name: v.sig_name || (v.first_name + " " + v.last_name), signed: stampTxt,
        details: [["Parent or guardian", v.first_name + " " + v.last_name], ["Students", summary], ["Mobile", v.phone], ["Email", v.email], ["Address", [v.address, v.city, v.state, v.postal_code].filter(Boolean).join(", ")], ["Emergency contact", v.emergency]],
        training: [["School", v.location], ["Programs", v.programs.join(", ")], ["Intended training times", v.days], ["Medical, injuries or allergies", v.medical || "None"], ["How you heard about AMA", v.heard + (v.heard_who ? " (" + v.heard_who + ")" : "")], ["Photos and video", v.photo_no ? "Do NOT use photos or video" : "OK to use"]],
      }).catch((e) => { console.log("join pdf design " + e); return null; }) ?? await agreementPdf({ title: "Membership joining form", sub: "Australian Martial Arts Academy - Signed joining form - Terms version " + T.version,
        rows: [["Name", v.first_name + " " + v.last_name], ["Mobile", v.phone], ["Email", v.email], ["Address", [v.address, v.city, v.state, v.postal_code].filter(Boolean).join(", ")],
          ["Students", summary], ["School", v.location], ...agreed, ["Programs", v.programs.join(", ")], ["Intended training times", v.days], ["Medical / injuries / allergies", v.medical || "None"],
          ["Emergency contact", v.emergency], ["How you heard about AMA", v.heard + (v.heard_who ? " (" + v.heard_who + ")" : "")], ["Photos and video", v.photo_no ? "Do NOT use photos or video" : "OK to use"]],
        terms: T.lines.join("\n\n"), agree: AGREE, sig, name: v.sig_name || (v.first_name + " " + v.last_name), signed: stampTxt });
      const p = cid + "/" + now.getTime() + "-joining-form.pdf"; if (await save(p, bytes, "application/pdf")) pdfPath = p;
    } catch (e) { console.log("join pdf " + e); }
    const ins = await sql`insert into ama_os.joins (cid, data, sig_path, pdf_path, result, ip, ua) values (${cid}, ${sql.json({ ...v, summary, agreed, terms_version: T.version } as never)}, ${sigOk ? sigPath : ""}, ${pdfPath}, 'saving', ${ip}, ${ua}) returning id`;
    const id = ins[0].id as number;
    let ours = false, result = "ok", warn = "", firstPay: { amount: number; date: string; today: number } | null = null;
    try {
      try { await ghl("/contacts/" + cid, "PUT", { ...top, customFields }); }
      catch (e) { // GHL keeps one contact per mobile and per email: save everything else, keep the contact's own mobile and email
        if (!/ 400| 422/.test(String(e))) throw e; warn = "mobile/email not changed (" + String(e).slice(0, 120) + ")";
        const { phone: _p, email: _e, ...rest } = top; await ghl("/contacts/" + cid, "PUT", { ...rest, customFields });
      }
      // 29 Dec 2026 (Tate): the family's own EFC link with the agreed terms, saved before the workflow texts it (switch: join_efc_links)
      try {
        const cf = (await contact(cid)).cf;
        const L = await joinLink(cid, cf, { first: v.first_name, last: v.last_name, phone: mobile(v.phone), email: v.email, student: v.names[0] ?? "", dob: v.dobs[0] ?? "", location: v.location, names: v.names.slice(0, v.count), dobs: v.dobs.slice(0, v.count) });
        if ("link" in L && L.link && "terms" in L && L.terms) firstPay = { amount: Number((L.terms as Row).firstPaymentAmount), date: s((L.terms as Row).firstPaymentDate), today: Number((L.terms as Row).signUpFee) || 0 };
        if ("link" in L && L.link) await ghl("/contacts/" + cid, "PUT", { customFields: [{ id: F.efc, field_value: L.link }, { id: F.manual, field_value: "No" }] });
        else if ("payer" in L && L.payer) { await ghl("/contacts/" + cid, "PUT", { customFields: [{ id: F.manual, field_value: "Yes" }] }); // the office's job, as for any existing family: no link goes out
          warn = (warn ? warn + "; " : "") + L.skip + ": change that payment, don't set up a second one"; }
        else if ("office" in L && L.office) { await ghl("/contacts/" + cid, "PUT", { customFields: [{ id: F.manual, field_value: "Yes" }] });
          warn = (warn ? warn + "; " : "") + "the usual link has the wrong amount for them, no link made: the office sets it up (" + String(("fail" in L && L.fail) || ("skip" in L && L.skip) || "").slice(0, 100) + ")"; }
        else if (await laterDay(cid)) { await ghl("/contacts/" + cid, "PUT", { customFields: [{ id: F.manual, field_value: "Yes" }] }); // 2 Jan 2027: the usual link starts now, so a later start without its own link is the office's job
          warn = (warn ? warn + "; " : "") + "later start, no link made: the office sets it up (" + String(("fail" in L && L.fail) || ("skip" in L && L.skip) || "").slice(0, 100) + ")"; }
        else if ("fail" in L && L.fail) warn = (warn ? warn + "; " : "") + "own EFC link failed, kept the usual link (" + String(L.fail).slice(0, 100) + ")";
      } catch (e) { console.log("join efc link " + cid + " " + e); }
      ours = await flowOurs(/test/i.test(v.first_name + " " + v.last_name)).catch(() => false); // 2 Jan 2027 (Tate): AMA OS or the GHL workflow, never both (joinflow.ts)
      if (!ours) await ghl(`/contacts/${cid}/workflow/${WORKFLOW}`, "POST", {});
    } catch (e) { result = "failed: " + String(e).slice(0, 200); }
    await sql`update ama_os.joins set result = ${result + (warn ? "; " + warn : "")} where id = ${id}`;
    if (ours && result === "ok") { await sql`update ama_os.joins set flow = '{"by":"amaos"}'::jsonb where id = ${id}`; // the timer picks it up too, so nothing is lost if this stops here
      (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(joinFlowRun(Number(id))); }
    if (result !== "ok") { console.log("join submit " + cid + " " + result); return json({ ok: false, error: "We couldn't save your form just now. Please press Submit again, or call us on " + PHONE + ". Nothing you typed has been lost." }); }
    await sql`delete from ama_os.join_drafts where cid = ${cid}`;
    let pics = 0; // 2 Jan 2027 (Tate): the student photos, if they added any (joinphoto.ts); never stops the form
    try { if (Array.isArray(b.photos) && await photoOn(/test/i.test(v.first_name + " " + v.last_name))) pics = await savePhotos(cid, { names: v.names.slice(0, v.count), phone: v.phone, school: v.location }, readPhotos(b.photos, v.count)); }
    catch (e) { console.log("join photos " + cid + " " + e); }
    await sql`insert into ama_os.audit (actor, action, detail) values (${v.first_name + " " + v.last_name + " (family, joining form)"}, 'joinform', ${sql.json({ cid, location: v.location, students: v.count, photos: pics, warn } as never)})`;
    const pay = await contact(cid).then((x) => payOf(x.cf)).catch(() => "");
    return json({ ok: true, first: v.first_name, pay, firstPay });
  } catch (e) { console.log("amaos-join " + e); return json({ ok: false, error: "Something went wrong. Please try again, or call us on " + PHONE + "." }); }
});
