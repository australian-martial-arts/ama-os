// 2 Jan 2027 (Tate: "Look is good, build it"): AMA OS sends the staff emails in the new layout (staffmail.ts) in place of GHL's.
// Every 2 minutes it looks at what has just happened in records that already exist (recommendations sent, joining forms signed, GHL's Enrolled
// stage and Enquiries pipeline, trial bookings), so nothing here sits in the way of a family's form or a recommendation.
// One owner: each email has its own switch on the Messages screen (setting staffmail_<kind>), OFF until Mark OKs it and the matching email
// step in the GHL workflow is switched off at the same moment. 'test' = only contacts with "test" in their name. Only things that happen
// after the switch was turned on are emailed, so nothing old goes out.
import { sql } from "./amaos.ts";
import { cached, chaseOpps, ghl, promoCids, trialEvents } from "./ghl.ts";
import { contactForAddress, deliver, ghlPost, INFO_EMAIL, sendEmailHtml } from "./send.ts";
import { JF } from "./efcjoin.ts";
import { claim, err, type Row, s, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";
import { leadChannel } from "./enqalert.ts";
import { enquiryMail, enrolledMail, manualMail, recMail, signedMail, type StaffMail, staffHtml, staffText, type Student, trialMail } from "./staffmail.ts";

const LOCATION = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney", LOOK = 6 * 3600e3;
export const KINDS = ["rec", "signed", "manual", "enrolled", "enquiry", "trial"] as const;
export type Kind = typeof KINDS[number];
const LINK = { text: "Open AMA OS", url: "https://ama-os.australianmartialarts.com.au/" };
const CF = { dob: ["UUs0AXBey0dweoqtL6bq", "8hipQD1ARouWme7lUlDj", "8oeJnhRZBL1BEPXEWn9y", "hq3JKtOpcv2qSj2d2WO4"], name: ["8QGGhG1QgsH3ru76Xbfk", "BiDFU9Nl0hcpAvCxDjAV", "4J60dVvoz0MLMRwSN8Gw", "H1dBMKqpj8MqK23FrtjK"],
  staff: "4Kju42sAiEeqIz7NOTOT", time: "UpIxFBNdvA86S2XYUMpr", score: "0tHXlxZoH2pbNGF6ZI3u", why: "XRepRs2KmpAjwZ6qzoRl", whyNow: "AWJI6DZK2UUhnQjPPsQB", ref: "X4IK5ALLuEj7ycDLW0RT", plans: "dnzz95LxLHj3ks8rt25I", school: "Fz28lP3y9dThheEkipX5",
  days: "GgPWagaqPfm2Yy5T6ltA", medical: "cxwjg5iOAUzgzfDW8L9l" };
const isTest = (v: unknown) => /test/i.test(s(v)), ms = (v: unknown) => Date.parse(s(v)) || 0;
const num = (v: unknown) => { const x = s(v).replace(/[$,\s]/g, ""); return x && Number.isFinite(Number(x)) ? Number(x) : NaN; };
const usd = (v: unknown) => { const n = num(v); return Number.isFinite(n) ? "$" + n.toFixed(2) : ""; };
const local = (p: unknown) => { const d = s(p).replace(/\D/g, ""), x = d.length === 11 && d.startsWith("61") ? "0" + d.slice(2) : d; return /^04\d{8}$/.test(x) ? x.replace(/(\d{4})(\d{3})(\d{3})/, "$1 $2 $3") : s(p); };
const dayText = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00Z")).replace(/,/g, "");
const when = (t: number) => { const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }).format(new Date(t)); return f({ weekday: "short", day: "numeric", month: "short" }).replace(/,/g, "") + ", " + f({ hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, "").toLowerCase(); };
export function ageText(v: unknown, today = ymd()) { // a GHL date: 2018-03-02, a date-time or milliseconds
  const x = s(v); if (!x) return ""; const d = /^\d{4}-\d\d-\d\d/.test(x) ? x.slice(0, 10) : (() => { const t = new Date(/^-?\d{9,}$/.test(x) ? Number(x) : x); return isNaN(t.getTime()) ? "" : ymd(t); })(); if (!d) return "";
  const n = Number(today.slice(0, 4)) - Number(d.slice(0, 4)) - (today.slice(5) < d.slice(5) ? 1 : 0); return n >= 0 && n < 100 ? n + (n === 1 ? " year old" : " years old") : "";
}
export type Con = { id: string; name: string; phone: string; email: string; post: string; address: string; cf: Record<string, unknown>; attr: Row; kids?: Kid[] };
type Kid = { name: string; since?: string; what?: string }; // a family that already trained when this was sent (recsend.ts)
async function contact(cid: string): Promise<Con> {
  const d = await ghl("/contacts/" + cid), c = (d.contact ?? d) as Row, cf: Record<string, unknown> = {}; for (const f of (c.customFields ?? []) as Row[]) cf[s(f.id)] = f.value ?? f.field_value;
  const kids = new URLSearchParams(s(cf[JF.params])).get("xr") === "1" ? ((await sql`select data from ama_os.cache where key = ${"rec_exist:" + cid}`)[0]?.data as { kids?: Kid[] } | undefined)?.kids : undefined;
  return { kids, id: cid, name: (s(c.firstName) + " " + s(c.lastName)).trim() || s(c.email) || "No name", phone: local(c.phone), email: s(c.email), post: s(c.postalCode), address: [c.address1, c.city, [s(c.state), s(c.postalCode)].filter(Boolean).join(" ")].map(s).filter(Boolean).join(", "), cf, attr: (c.attributionSource ?? c.lastAttributionSource ?? {}) as Row };
}
/** What was agreed, from the contact's recommendation fields. GHL keeps old answers in the unused student boxes, so only as many as this recommendation has are read. */
export function agreed(cf: Record<string, unknown>, today = ymd(), laterWas = "", given: { name: string; dob?: string }[] = []) {
  const q = new URLSearchParams(s(cf[JF.params])), key = s(cf[JF.combo]).split(",").map((x) => x.trim()).filter(Boolean);
  const listed = s(q.get("m")).split("|").map((x) => x.split(":")[0].trim()).filter(Boolean), plans = s(cf[CF.plans]).split(/\n|;|\|/).map((x) => x.split(/\s+[—–-]\s+/)[0].trim()).filter(Boolean);
  const n = given.length || Math.min(4, key.length || listed.length || 1), same = !key.length || key.length === n; // a form with a different number of students: don't guess who has which membership
  const students: Student[] = Array.from({ length: n }, (_, i) => ({ name: given[i]?.name || listed[i] || (plans.length === n ? plans[i] : "") || (n === 1 ? s(cf[CF.name[0]]) : ""), info: ageText(given[i]?.dob ?? cf[CF.dob[i]], today), plan: same ? s(cf[JF.pkg[i]]) : "", price: same && usd(cf[JF.rate[i]]) ? usd(cf[JF.rate[i]]) + " a week" : "" }));
  const weekly = usd(cf[JF.weekly]) || usd(q.get("w")), fees = usd(q.get("f")), due = usd(cf[JF.dueToday]) || usd(q.get("u")), later = [s(q.get("ls")), laterWas].find((d) => /^\d{4}-\d\d-\d\d$/.test(d) && d > today) ?? "";
  const withWeek = !!fees && !!weekly && Math.abs(num(due) - num(fees) - num(weekly)) < 0.01;
  return { students, weekly, fees, due: due && withWeek ? due + " (fees " + fees + " + first week)" : due, later, far: !!later && later > shift(today, 14), promo: s(cf[JF.promotion]), manual: /^yes/i.test(s(cf[JF.manual])),
    payLink: /^https:\/\//.test(s(cf[JF.efc])), plans: students.map((k) => s(k.plan)).filter(Boolean).join(", "), school: s(cf[JF.recLocation]) };
}
const perWeek = (k: Student) => num(s(k.price).replace(/ a week$/, ""));
/** 2 Jan 2027 (Tate): someone added to a family that already trains: who is new, who was here, and what each pays for each class, adding up to the
 *  family's total. A member's classes are only split when the split saved in AMA OS is exactly what they'll pay. Any other family is left as it is. Pure. */
export function familyPays<T extends { students: Student[]; weekly: string }>(a: T, cf: Record<string, unknown>, kids: Kid[] = []): T & { total?: string } {
  const first = (n: string) => s(n).toLowerCase().split(/\s+/)[0]; if (!kids.length) return a;
  const students = a.students.map((k, i) => { const now = kids.find((x) => first(x.name) && first(x.name) === first(k.name)), pkg = s(cf[JF.pkg[i]]), plan = s(k.plan).replace(/ (current|joined) rate$/i, ""), rate = perWeek(k);
    const P = s(now?.what).split(" + ").map((x) => /^(.+) \$(\d+(?:\.\d+)?)$/.exec(x)), known = !!now && /current rate$/i.test(pkg) && P.every(Boolean) && Math.abs(P.reduce((t, x) => t + Number(x![2]), 0) - rate) < 0.01;
    const who = !now ? "New member" : "Current member" + (now.since ? " since " + dayText(now.since).replace(/^\w+,? /, "") : "") + (/current rate$/i.test(pkg) ? ", keeps their rate" : plan ? ", changing to " + plan : "");
    return { ...k, plan, info: [k.info, who].filter(Boolean).join(". "), ...(known ? { parts: P.map((x) => [x![1], usd(x![2])] as [string, string]) } : {}) }; });
  const two = new URLSearchParams(s(cf[JF.params])).get("fq") === "2", adds = students.every((k) => k.price) && Math.abs(students.reduce((t, k) => t + perWeek(k), 0) - num(a.weekly)) < 0.03;
  return { ...a, students, ...(adds ? { total: a.weekly + " a week" + (two ? " (" + usd(num(a.weekly) * 2) + " a fortnight)" : "") } : {}) };
}
const fam = (c: Con, school: string, students: Student[], total?: string) => ({ name: c.name, phone: c.phone, email: c.email, school, students, total, link: LINK });
export function recOf(c: Con, o: { by?: string; fix?: boolean; loc?: string } = {}, today = ymd()): StaffMail {
  const a = familyPays(agreed(c.cf, today), c.cf, c.kids); return recMail(fam(c, a.school || s(o.loc), a.students, a.total), { by: s(c.cf[CF.staff]) || s(o.by), weekly: a.weekly, today: a.due, promo: a.promo, start: a.later ? dayText(a.later) : "", why: s(c.cf[CF.why]), whyNow: s(c.cf[CF.whyNow]), score: s(c.cf[CF.score]), time: s(c.cf[CF.time]), referred: s(c.cf[CF.ref]), manual: a.manual, changed: !!o.fix });
}
/** A signed form: what the family typed (from the form itself), with what was agreed. Also the payment-by-hand email when the office has to set it up. */
export function joinOf(d: Row, c: Con, at: number, laterWas = "", today = ymd()): { signed: StaffMail; manual: StaffMail | null } {
  const names = ((d.names ?? []) as unknown[]).map(s), dobs = ((d.dobs ?? []) as unknown[]).map(s), n = Math.max(1, Number(d.count) || 1), a = familyPays(agreed(c.cf, today, laterWas, Array.from({ length: n }, (_, i) => ({ name: names[i] ?? "", dob: dobs[i] ?? "" }))), c.cf, c.kids);
  const byHand = a.manual || !a.payLink, f = { ...fam(c, s(d.location) || a.school, a.students, a.total), name: (s(d.first_name) + " " + s(d.last_name)).trim() || c.name, phone: local(d.phone) || c.phone, email: s(d.email) || c.email };
  return { signed: signedMail(f, { days: s(d.days), programs: ((d.programs ?? []) as unknown[]).map(s).join(", "), medical: s(d.medical), emergency: s(d.emergency), heard: s(d.heard) + (s(d.heard_who) ? " (" + s(d.heard_who) + ")" : ""), photoNo: !!d.photo_no, address: [d.address, d.city, [s(d.state), s(d.postal_code)].filter(Boolean).join(" ")].map(s).filter(Boolean).join(", "), signedAt: when(at), weekly: a.weekly, manual: byHand }),
    manual: byHand ? manualMail(f, { start: a.later ? dayText(a.later) : "", far: a.far, weekly: a.weekly, fees: a.fees, memberships: a.plans }) : null };
}
const later = async (cid: string) => s(((await sql`select data from ama_os.cache where key = ${"later_start:" + cid}`)[0]?.data as Row | undefined)?.day);

type Due = { kind: Kind; key: string; record: string; name: string; make: () => Promise<StaffMail | null> };
const FIND: Record<Kind, (from: number) => Promise<Due[]>> = {
  rec: async (from) => { // sent from AMA OS (recsend), and any logged from the hub's own page
    const [sent, logs, rows] = await Promise.all([sql`select id, at, actor, detail from ama_os.audit where action = 'recsend' and at > ${new Date(from)} and at < now() - interval '45 seconds' order by at`,
      sql`select at, detail->'body' as b from ama_os.audit where action = 'hub reclog' and at > ${new Date(from - 600e3)}`, tab("Recommendations", "Ref", true)]), m9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9), out: Due[] = [], t = (r: Row) => ms((r["Logged at"] as Row)?.$date ?? r["Logged at"]);
    for (const x of sent) { const cid = s((x.detail as Row).cid), at = ms(new Date(x.at as string).toISOString()); if (!cid) continue;
      out.push({ kind: "rec", key: "rec:" + x.id, record: cid, name: "", make: async () => { const c = await contact(cid), l = logs.find((y) => Math.abs(new Date(y.at as string).getTime() - at) < 180e3 && m9((y.b as Row)?.mobile) === m9(c.phone)); return recOf(c, { by: s(x.actor), fix: !!(l?.b as Row | undefined)?.fix, loc: s((x.detail as Row).loc) }); } }); }
    const all = await sql`select detail->>'cid' as cid, at from ama_os.audit where action = 'recsend' and at > ${new Date(from - 1800e3)}`;
    for (const r of rows) { const at = t(r), cid = s(r["Contact ID"]); if (!(at > from) || Date.now() - at < 600e3 || !cid || all.some((y) => s(y.cid) === cid && Math.abs(new Date(y.at as string).getTime() - at) < 900e3)) continue;
      out.push({ kind: "rec", key: "recref:" + s(r["Ref"]), record: cid, name: "", make: async () => recOf(await contact(cid), { by: s(r["Staff member"]), fix: /^y/i.test(s(r["Correction"])), loc: s(r["Location"]) }) }); }
    return out; },
  signed: (from) => joins("signed", from), manual: (from) => joins("manual", from),
  enrolled: async (from) => { const L = (await chaseOpps()).filter((o) => /^enrolled/i.test(o.stage) && ms(o.since) > from); // every page of GHL's Enrolment 2026 cards, kept 2 minutes
    return L.map((o) => { const cid = o.cid;
      return { kind: "enrolled", key: "enrolled:" + o.id + ":" + ms(o.since), record: cid, name: o.name, make: async () => { const c = await contact(cid), j = (await sql`select data from ama_os.joins where cid = ${cid} and result like 'ok%' order by at desc limit 1`)[0]?.data as Row | undefined;
        const a = familyPays(agreed(c.cf, ymd(), "", j ? Array.from({ length: Number(j.count) || 1 }, (_, i) => ({ name: s(((j.names ?? []) as unknown[])[i]), dob: s(((j.dobs ?? []) as unknown[])[i]) })) : []), c.cf, c.kids);
        return enrolledMail(fam(c, s(j?.location) || s(c.cf[CF.school]) || a.school, a.students, a.total), { weekly: a.weekly, days: s(j?.days ?? c.cf[CF.days]), medical: s(j?.medical ?? c.cf[CF.medical]), address: c.address }); } } as Due; }); },
  enquiry: async (from) => { const P = await pipe(/enquir/i), L = ((await ghl("/opportunities/search", { location_id: LOCATION, pipeline_id: P.id, limit: 50 })).opportunities ?? []) as Row[];
    return L.filter((o) => ms(o.createdAt) > from).map((o) => { const cid = s(o.contactId ?? (o.contact as Row)?.id); return { kind: "enquiry", key: "enquiry:" + o.id, record: cid, name: s((o.contact as Row)?.name ?? o.name),
      make: async () => { const c = await contact(cid), ch = leadChannel(c.attr); return enquiryMail(fam(c, s(c.cf[CF.school]) || s(c.cf[JF.recLocation]), []), { postcode: c.post, source: ch === "Unknown" ? "" : ch }); } } as Due; }); },
  trial: async (from) => { const now = Date.now(), [evs, promo] = await Promise.all([trialEvents(now - 3600e3, now + 60 * 864e5, "ghl_staffmail_events", 110), promoCids().catch(() => [] as string[])]), P = new Set(promo);
    return evs.filter(({ e }) => e.contactId && ms(e.dateAdded) > from && ms(e.startTime) > now && !P.has(s(e.contactId)) && firstOne(e.title)).map(({ loc, e }) => ({ kind: "trial", key: "trial:" + e.id, record: s(e.contactId), name: "", make: async () => { const c = await contact(s(e.contactId)), t = trialTitle(e.title); return trialMail(fam(c, loc, t.kids.map((name) => ({ name }))), { when: when(ms(e.startTime)), cls: t.cls }); } } as Due)); },
};
/** Later classes of a paid pass or a one-month trial were booked in one go: only the first is news. */
export const firstOne = (title: unknown) => { const m = /\b(\d+) of \d+\)/i.exec(s(title)); return !m || Number(m[1]) === 1; };
export function trialTitle(title: unknown) { const m = /^(.+?) - (.+?) trial$/i.exec(s(title)); return { kids: m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : [], cls: m ? m[2].trim() : "" }; }
async function pipe(re: RegExp) { const L = await cached("ghl_staffmail_pipes", 21600, async () => ((await ghl("/opportunities/pipelines", { locationId: LOCATION })).pipelines ?? []) as { id: string; name: string; stages: { id: string; name: string }[] }[]), p = L.find((x) => re.test(x.name)); if (!p) throw new Error("No GHL pipeline like " + re.source); return p; }
async function joins(kind: "signed" | "manual", from: number): Promise<Due[]> {
  return (await sql`select id, cid, data, at from ama_os.joins where result like 'ok%' and at > ${new Date(from)} order by at`).map((j) => { const d = j.data as Row, cid = s(j.cid);
    return { kind, key: kind + ":" + j.id, record: cid, name: s(d.first_name) + " " + s(d.last_name), make: async () => joinOf(d, await contact(cid), new Date(j.at as string).getTime(), await later(cid))[kind] }; });
}

async function sendTo(to: string, m: StaffMail): Promise<string> { // goes from GHL's own address, as today, so it stays with the automatic emails in the inbox
  let cid = await contactForAddress(to);
  if (!cid) cid = s(((await ghlPost("/contacts/upsert", { locationId: LOCATION, email: to, firstName: "AMA", lastName: "Staff emails", source: "AMA OS" })).json?.contact as Row | undefined)?.id);
  return cid ? await sendEmailHtml(cid, to, m.subject, staffHtml(m), staffText(m)) : "failed - no GHL contact has the email " + to;
}
/** Every 2 minutes. Nothing is read from GHL while every switch is off. */
export async function staffMailTick(): Promise<Row> {
  const set = await sql`select key, value, set_at from ama_os.settings where key like 'staffmail_%' or key like 'msg:staffmail:%'`, S = new Map(set.map((r) => [s(r.key), r]));
  const on = KINDS.filter((k) => /^(on|test)$/.test(s(S.get("staffmail_" + k)?.value)) && s(S.get("msg:staffmail:" + k)?.value) !== "off"); if (!on.length) return { off: true };
  if (!(await claim("staffmail_run", 1))) return { busy: true };
  const to = s(S.get("staffmail_to")?.value) || INFO_EMAIL, out: string[] = [];
  for (const k of on) try {
    const g = S.get("staffmail_" + k)!, testOnly = s(g.value) === "test";
    for (const x of await FIND[k](Math.max(Date.now() - LOOK, new Date(g.set_at as string).getTime()))) {
      const key = "staffmail:" + x.key; if ((await sql`select 1 from ama_os.flow_sends where key = ${key} and (status <> 'failed' or tries >= 3)`).length) continue;
      try { const m = await x.make(); if (!m || (testOnly && !isTest(x.name || m.who) && !isTest(m.who))) continue;
        out.push(k + ": " + await deliver(key, { flow: "staffmail", record: x.record, kind: k, channel: "email", to, subject: m.subject, body: "(staff email: " + m.label + ")" }, () => sendTo(to, m)));
      } catch (e) { out.push(k + " " + x.key + " failed: " + err(e)); }
    }
  } catch (e) { out.push(k + " not read: " + err(e)); }
  if (out.length) console.log("staffmail " + JSON.stringify(out).slice(0, 800));
  return { ok: true, out };
}

const two: Student[] = [{ name: "Ruby Sampleton", info: "5 years old", plan: "Kickstarter", price: "$59.00 a week" }, { name: "Theo Sampleton", info: "9 years old", plan: "1 Per Week", price: "$35.00 a week" }];
/** Made-up families, for the Messages screen, the samples page and "Email me a sample". */
export function sampleOf(k: Kind): StaffMail[] {
  const c = { phone: "0400 000 000", email: "morgan@example.com", school: "Marrickville", link: LINK }, f = { name: "Morgan Sampleton", ...c, students: two }, med = "Theo has mild asthma and carries a puffer", ad = "1 Example St, Marrickville NSW 2204";
  const L: Record<Kind, () => StaffMail[]> = {
    rec: () => [recMail(f, { by: "Sam", weekly: "$94.00", today: "$504.00 (fees $410.00 + first week)", promo: "None", why: "Ruby is shy and Theo needs more focus at school", whyNow: "New school year starts in February", score: "9 out of 10", time: "This month", referred: "Alex Placeholder" }), recMail({ name: "Alex Placeholder", ...c, students: [{ name: "Alex Placeholder", plan: "Gold", price: "$65.00 a week" }] }, { by: "Sam", weekly: "$65.00", changed: true, whyNow: ".", manual: true })],
    signed: () => [signedMail(f, { medical: med, days: "Mon and Wed 4:40pm", programs: "Little Dragons, Ninjas", emergency: "Jules Sampleton, 0400 000 001", heard: "Friend", photoNo: true, address: ad, signedAt: "Fri 1 Jan, 10:24pm", weekly: "$94.00" })],
    manual: () => [manualMail(f, { start: "Mon 1 Feb 2027", far: true, weekly: "$94.00", fees: "$410.00", memberships: "Kickstarter, 1 Per Week" })],
    enrolled: () => [enrolledMail(f, { weekly: "$94.00", days: "Mon and Wed 4:40pm", medical: med, address: ad })],
    enquiry: () => [enquiryMail({ name: "Casey Example", ...c }, { postcode: "2204", source: "Google search (not paid)" })],
    trial: () => [trialMail({ name: "Casey Example", ...c, students: [{ name: "Noa Example" }] }, { when: "Fri 8 Jan, 5:15pm", cls: "Dragons (6-8 years)" })] };
  return L[k]();
}
export const sampleText = (k: Kind) => sampleOf(k).map((m) => "Subject: " + m.subject + "\n\n" + staffText(m)).join("\n\n----------\n\n");
/** "Email me a sample" on the Messages screen: made-up families, only to the person who pressed it. */
export async function staffSample(key: string, email: string): Promise<Row> {
  const fam = key.startsWith("cancels:") ? [(await import("./cxflow.ts")).cxSample(key.slice(8))] : key.startsWith("holds:") ? (await import("./holdflow.ts")).holdSample(key.slice(6)) : [await (await import("./eventmail.ts")).eventSample(key)]; // 2 Jan 2027 (Tate): the cancellation and hold emails families get
  if (fam[0] && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && !/\.local$/i.test(email)) { const G = await import("./gmail.ts");
    for (const x of fam) { const r = await G.gmailSendHtml(email, "SAMPLE: " + x!.m.subject, x!.html, x!.text); if (!/^sent/.test(r)) return { ok: false, error: "The sample did not send (" + r.slice(0, 120) + ")." }; }
    return { ok: true, msg: "Sent to " + email + "." }; }
  const k = KINDS.find((x) => "staffmail:" + x === key); if (!k) return { ok: false, error: "No sample for that one." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || /\.local$/i.test(email)) return { ok: false, error: "Your AMA OS login has no email address." };
  const { gmailSendHtml } = await import("./gmail.ts"), R: string[] = [];
  for (const m of sampleOf(k)) R.push(await gmailSendHtml(email, "SAMPLE: " + m.subject, staffHtml(m), staffText(m)));
  const bad = R.find((r) => !/^sent/.test(r)); return bad ? { ok: false, error: "The sample did not send (" + bad.slice(0, 120) + ")." } : { ok: true, msg: "Sent to " + email + "." };
}
