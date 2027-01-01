// 23 Dec 2026 (Tate: "why dont we just move it all to ama os"): Parents' Night Out bookings run by AMA OS. Tables: migration 0184
// (ama_os.pno_nights, ama_os.pno_bookings). A port of the hub's PNOPUB code (Code.gs pnoPubInfo_, pnoPubBook_, pnoPubRef_,
// pnoPubCheckPaid_, pnoPubAfterPaid_, pnoPubRemindTick_, pnoPubEmail_) with the night's details in a table instead of the code.
//
// Safety:
//  - A night takes real bookings only while pno_nights.open is true (Mark's OK). Closed: the page says "Bookings open soon";
//    staff can make TEST bookings with ?preview=1 (no payment, nothing sent, not copied to the hub).
//  - Texts and emails to families go only while AMA OS owns the 'pno_texts' automation and 'sending' is on (canSend). Each goes once
//    (ama_os.flow_sends). Before that they are recorded as "would send", so the exact words can be checked.
//  - The hub's own PNO booking code (PNOPUB) is on its past Christmas night. A paid booking is copied into the hub's 'PNO bookings'
//    tab as 'Booked' with its texts already marked, so the hub's paid check and texts never act on it (one owner).
import { canSend, sql } from "./amaos.ts";
import { designedIf, type FamMail, fromText } from "./cxmail.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney", LOC = "mJHWOMMUzCTf7U6UVESA";
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hourOf = (d: Date) => Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(d)) % 24;
const dMMM = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(d);
export const PNO = { where: "AMA Marrickville, Studio 35/142 Addison Rd, Marrickville", refundHours: 48, coordinator: "Hakan", staffAlertOn: false,
  admins: ["mark", "hakan", "tate", "laurie"], /* 23 Dec 2026 (Tate): Laurie runs Parents' Night Out */ view: ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate", "bianca"] };
export type Night = { id: string; date: string; title: string; label: string; day_word: string; start_lbl: string; end_lbl: string; price: number; cap: number;
  min_age: number; max_age: number; theme: string; dress: string; page_url: string; hub_event: string; open: boolean };
const firstOf = (n: unknown) => s(n).trim().toLowerCase().split(/\s+/)[0];

/** The night the page is for: the next one (today or later), soonest first. */
export async function night(id?: string): Promise<Night | null> {
  const r = id ? await sql`select * from ama_os.pno_nights where id = ${id}` : await sql`select * from ama_os.pno_nights where date >= (now() at time zone ${TZ})::date order by date limit 1`;
  if (!r.length) return null; const n = r[0] as Row;
  return { ...(n as unknown as Night), date: n.date instanceof Date ? n.date.toISOString().slice(0, 10) : s(n.date).slice(0, 10) };
}
const LIVE = ["paid", "paid (cash)", "paid (card)", "paid (comp)"];
async function taken(n: Night) { // places: paid, and checkouts from the last 2 hours (someone is paying)
  const r = await sql`select count(*)::int as n from ama_os.pno_bookings where night_id = ${n.id} and (status in ${sql(LIVE)} or (status = 'checkout' and at > now() - interval '2 hours'))`;
  return Number(r[0]?.n) || 0;
}
const urgency = (t: number, cap: number) => t >= cap ? "Full" : t >= cap - 6 ? "Only a few spots left" : t >= cap / 2 ? "Filling up" : "Book now";
const share = (n: Night, id: string) => n.page_url + "?ref=" + encodeURIComponent(id);
const kidsOf = (names: string[]) => { const k = [...new Set(names.map((x) => s(x).trim().split(/\s+/)[0]).filter(Boolean))]; return k.length < 2 ? (k[0] || "your child") : k.slice(0, -1).join(", ") + " and " + k[k.length - 1]; };

// ---------------------------------------------------------------- public (the booking page)
export async function pnoInfo() {
  const n = await night(); if (!n) return { ok: true, live: false, none: true };
  if (n.open) await checkPaidSoon();
  const t = await taken(n);
  return { ok: true, live: n.open, title: n.title, date: n.date, label: n.label, start: n.start_lbl, end: n.end_lbl, price: n.price,
    ages: n.min_age + " to " + n.max_age, minAge: n.min_age, maxAge: n.max_age, where: PNO.where, full: t >= n.cap, urgency: urgency(t, n.cap), refundHours: PNO.refundHours };
}
export async function pnoRef(ref0: unknown) {
  const ref = s(ref0).toUpperCase().replace(/[^A-Z0-9]/g, ""); if (!/^PX\d{4}[A-Z2-9]{5}$/.test(ref)) return { ok: false };
  const n = await night(); if (!n) return { ok: false };
  const rs = await sql`select child from ama_os.pno_bookings where booking_id = ${ref} and (status in ${sql(LIVE)} or (not ${n.open} and status = 'TEST'))`;
  const kids = [...new Set(rs.map((r) => s(r.child).trim().split(/\s+/)[0]).filter(Boolean))].slice(0, 4);
  return kids.length ? { ok: true, kids } : { ok: false };
}
async function newId() {
  const AB = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", md = ymdOf(new Date()).slice(5).replace("-", "");
  for (let i = 0; i < 20; i++) { const id = "PX" + md + [...crypto.getRandomValues(new Uint8Array(5))].map((x) => AB[x % 32]).join("");
    if (!(await sql`select 1 from ama_os.pno_bookings where booking_id = ${id} limit 1`).length) return id; }
  throw new Error("no booking id");
}
async function ghlContact(n: Night, first: string, last: string, mobile: string, email: string, b: Row) { // hub pnoPubGhl_
  const { ghlPost, e164 } = await import("./send.ts"), u = (b.utm ?? {}) as Row, cf: Row[] = [], put = (id: string, v: unknown) => { if (v) cf.push({ id, field_value: s(v).slice(0, 200) }); };
  put("moKJKbk1FJKAuJAfwghM", u.utm_source); put("FBiZd4E6FUFaCzKY5ucy", u.utm_medium); put("WhcWyM6wUmMwIe0s2hFe", u.utm_campaign); put("DpBXLGVE1QXISeIAWkuT", u.utm_term); put("qVLXWkxiHSxuM6BVWKlT", u.gclid);
  cf.push({ id: "vNV52sCafezzChPAoQhi", field_value: b.marketing ? "Yes - Please keep me updated about AMA programs and events via SMS and email" : "No thank you" });
  cf.push({ id: "eZFgyHNPh2U5Us0PBoNq", field_value: b.photos ? "Yes - happy for photos of these students to be shared" : "No thank you" });
  const r = await ghlPost("/contacts/upsert", { locationId: LOC, firstName: first, lastName: last, email: email || undefined, phone: e164(mobile) || undefined,
    tags: ["parents night out", "pno " + n.id], source: "Parents' Night Out page" + (u.utm_source ? " (" + s(u.utm_source).slice(0, 40) + ")" : ""), customFields: cf });
  if (!r.ok) console.log("pno ghl " + r.status + " " + r.text.slice(0, 200));
}
/** Public: a booking, one row per child. Open night: a Square link; the booking counts once Square has the payment. */
export async function pnoBook(b: Row) {
  const n = await night(); if (!n) return { ok: false, error: "There isn't a Parents' Night Out to book just now. Please call us on (02) 9569 1943." };
  const test = !n.open; if (test && !b.preview) return { ok: false, notLive: true, error: "Bookings open soon. Please call us on (02) 9569 1943 to hear when they are live." };
  const cl = (x: unknown, m = 200) => s(x).replace(/[<>]/g, "").trim().slice(0, m);
  const first = cl(b.first, 60), last = cl(b.last, 60), mobile = cl(b.mobile, 20), email = cl(b.email, 120).toLowerCase();
  if (!first || !last) return { ok: false, error: "Please add your first and last name." };
  const mob = mobile.replace(/\D/g, "").replace(/^61(?=4)/, "0");
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Please enter an Australian mobile number, like 0412 345 678." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Please add a valid email." };
  const emergency = cl(b.emergency, 200), collectors = cl(b.collectors, 300);
  if (!emergency) return { ok: false, error: "Please add an emergency contact and phone number." };
  const kids = ((Array.isArray(b.kids) ? b.kids : []) as Row[]).slice(0, 6).map((k) => ({ name: cl(k.name, 80), age: Number(k.age) || 0,
    member: /^y/i.test(s(k.member)) ? "Yes" : /^n/i.test(s(k.member)) ? "No" : "Not sure", medical: cl(k.medical, 400), allergies: cl(k.allergies, 300) })).filter((k) => k.name);
  if (!kids.length) return { ok: false, error: "Please add at least one child." };
  const bad = kids.find((k) => !(Number.isInteger(k.age) && k.age >= n.min_age && k.age <= n.max_age));
  if (bad) return { ok: false, error: "Parents' Night Out is for ages " + n.min_age + " to " + n.max_age + ". Please check " + bad.name + "'s age, or call us on (02) 9569 1943." };
  if (!test && (await taken(n)) + kids.length > n.cap) return { ok: false, full: true, error: "Sorry, there aren't enough places left for " + kids.length + (kids.length > 1 ? " children" : " child") + ". Please call us on (02) 9569 1943." };
  const ref = s(b.ref).replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 12);
  const rb = ref ? await sql`select parent_first, parent_last from ama_os.pno_bookings where booking_id = ${ref} limit 1` : [];
  const refBy = rb.length ? (s(rb[0].parent_first) + " " + s(rb[0].parent_last)).trim() + " (" + ref + ")" : "";
  const id = await newId(), total = n.price * kids.length, utm = (b.utm && typeof b.utm === "object" ? b.utm : {}) as Row;
  const none = (x: string) => /^(none|nil|no|n\/a)$/i.test(x) ? "" : x;
  for (const k of kids) await sql`insert into ama_os.pno_bookings (booking_id, night_id, status, parent_first, parent_last, mobile, email, child, age, member, medical, allergies,
      collectors, emergency, heard, notes, photos, marketing, utm, ref_by, price, updated_by)
    values (${id}, ${n.id}, ${test ? "TEST" : "checkout"}, ${first}, ${last}, ${mob}, ${email}, ${k.name}, ${k.age}, ${k.member}, ${none(k.medical)}, ${none(k.allergies)},
      ${collectors || first + " " + last}, ${emergency}, ${cl(b.heard, 80)}, ${cl(b.notes, 400)}, ${!!b.photos}, ${!!b.marketing}, ${sql.json(utm as never)}, ${refBy}, ${n.price}, 'Booking page')`;
  if (test) return { ok: true, id, total, live: false, share: share(n, id), pay: "", message: "This was a test booking. Bookings open soon, so no payment was taken and nothing was sent." };
  try { await ghlContact(n, first, last, mob, email, b); } catch (e) { console.log("pno ghl " + String(e).slice(0, 160)); }
  let pay = "";
  try {
    const C = await import("./camp.ts");
    const L = await C.payLink("pno-" + id, id, total, email, mob, { name: n.title + " (booking " + id + ")", description: "AMA Parents' Night Out " + id, note: "Parents' Night Out booking " + id,
      redirect: n.page_url + "?paid=" + encodeURIComponent(id) });
    pay = L.url; await sql`update ama_os.pno_bookings set order_id = ${L.order}, link = ${L.url}, updated_at = now() where booking_id = ${id}`;
  } catch (e) { console.log("pno pay link " + String(e).slice(0, 200)); }
  if (!pay) { await sql`update ama_os.pno_bookings set status = 'not paid - closed', notes = notes || ' [no payment page]', updated_at = now() where booking_id = ${id}`;
    return { ok: false, error: "We couldn't open the payment page just now. Please try again, or call us on (02) 9569 1943." }; }
  return { ok: true, id, total, live: true, share: share(n, id), pay, message: "" };
}

// ---------------------------------------------------------------- sending (once only; only while AMA OS owns pno_texts)
async function send(key: string, kind: string, channel: "sms" | "email" | "staff", to: string, subject: string, body: string, run: () => Promise<string>): Promise<string> {
  const have = await sql`select status from ama_os.flow_sends where key = ${key}`;
  if (have.length && /^(sent|queued)$/.test(s(have[0].status))) return "already sent";
  const auto = channel === "email" ? "pno_email" : kind === "paylink" ? "pno_paylink" : "pno_texts", live = await canSend(auto); // the pay-link text: its own switch (new words) // 23 Dec 2026: Mark OK'd the texts only; the email has its own switch
  let status = "would send", result = "AMA OS does not own this yet (automation " + auto + ", or sending is off)";
  if (live) { try { result = await run(); } catch (e) { result = "failed - " + String((e as Error)?.message ?? e).slice(0, 200); }
    status = /^sent/.test(result) ? "sent" : /^not sent/.test(result) ? "skipped" : "failed"; }
  await sql`insert into ama_os.flow_sends (key, flow, record_id, kind, channel, to_who, subject, body, status, result)
    values (${key}, 'pno', ${key.split(":")[2] ?? ""}, ${kind}, ${channel}, ${to}, ${subject}, ${body}, ${status}, ${result})
    on conflict (key) do update set status = excluded.status, result = excluded.result, body = excluded.body, tries = ama_os.flow_sends.tries + 1, at = now()`;
  return live ? result : "would send";
}
async function sms(key: string, kind: string, mobile: unknown, text: string) {
  const { sendSms, e164, smsClean } = await import("./send.ts"), to = e164(mobile); if (!to) return "not sent - no mobile";
  return await send(key, kind, "sms", to, "", smsClean(text), () => sendSms(to, smsClean(text)));
}

// ---------------------------------------------------------------- the words (hub pnoPubConfirmText_ etc., theme from the night, no emoji)
type B = { child: string; age?: number | null; parent_first: string; parent_last?: string; mobile?: string; medical?: string; allergies?: string; booking_id: string; price?: number };
export function confirmText(n: Night, rs: B[]) {
  return "Hi " + s(rs[0].parent_first).trim() + "! " + kidsOf(rs.map((r) => r.child)) + (rs.length > 1 ? " are" : " is") + " booked for AMA's " + n.title + " on " + n.label + ".\n" +
    "Drop-off " + n.start_lbl + ", pick-up " + n.end_lbl + " at AMA Marrickville, Studio 35/142 Addison Rd. Dinner and snacks are included. " + n.dress + "\n\n" +
    "Got a friend who'd love a night off too? Send them this link to save their spot: " + share(n, rs[0].booking_id) + "\n\nAny questions, just reply or call (02) 9569 1943. Enjoy your night! AMA";
}
export function remindText(n: Night, first: string, kids: string) {
  return "Hi " + first + "! See " + kids + " tomorrow for our " + n.title + ", " + n.start_lbl + " to " + n.end_lbl + " at AMA Marrickville. Dinner is on us. " + n.dress + " " +
    "Please let us know about any changes to medical details or who is picking up. Enjoy your night off! AMA";
}
export function staffText(n: Night, rs: B[]) {
  return "New Parents' Night Out booking: " + (s(rs[0].parent_first) + " " + s(rs[0].parent_last)).trim() + " (" + s(rs[0].mobile) + ")\n" +
    rs.map((r) => "- " + r.child + (r.age ? ", " + r.age : "") + (r.medical || r.allergies ? " (" + [r.medical, r.allergies && "Allergies: " + r.allergies].filter(Boolean).join(". ") + ")" : "")).join("\n") +
    "\n" + n.label + ". Full list in AMA OS: Parents' Night Out.";
}
export function emailText(n: Night, rs: B[]) {
  const first = s(rs[0].parent_first).trim(), tot = rs.reduce((a, r) => a + (Number(r.price) || n.price), 0);
  const L = ["Hi " + first + ",", "", "You're all booked for AMA's " + n.title + "! Here are your details.", "", "Booking: " + rs[0].booking_id];
  for (const r of rs) L.push(r.child.trim() + (r.age ? " (age " + r.age + ")" : ""));
  L.push("Total paid: $" + tot, "", "When: " + n.label + ". Drop-off " + n.start_lbl + ", pick-up " + n.end_lbl, "Where: AMA Marrickville, Studio 35/142 Addison Rd, Marrickville", "",
    "The night includes " + n.theme + ". " + n.dress, "", "Pick-up: we'll only release children to the people you listed on your booking.", "",
    "Know another family who'd love a night off? Send them this link to save their spot: " + share(n, rs[0].booking_id), "",
    "Need to change something or have a question? Just reply to this email or call us on (02) 9569 1943.", "", "See you on the " + n.day_word + "!", "The AMA team");
  return { subject: "You're booked for AMA's " + n.title, text: L.join("\n") };
}

/** 2 Jan 2027 (Tate): the same email in AMA's family look, used while the setting eventmail_design is 'on' (Mark sees it first). */
export function emailMail(n: { title: string }, m: { subject: string; text: string }): FamMail {
  return { subject: m.subject, label: n.title, title: "You're booked", school: "Marrickville", blocks: fromText(m.text, "Open", /save their spot|^Pick-up/, "Child") };
}
// ---------------------------------------------------------------- after paying: texts, email, the copy in the hub's tab
async function copyToHub(n: Night, id: string) {
  if (!n.hub_event) return;
  const rs = await sql`select * from ama_os.pno_bookings where booking_id = ${id} and status in ${sql(LIVE)} order by row_no`;
  for (const r of rs) {
    const key = "PNOOS" + s(r.row_no), have = await sql`select 1 from ama_os.hub_outbox where tab = 'PNO bookings' and record_id = ${key} limit 1`; if (have.length) continue;
    const med = [s(r.medical), s(r.allergies) ? "Allergies: " + s(r.allergies) : ""].filter(Boolean).join(". ") || "None";
    const data = { age: r.age, parent: (s(r.parent_first) + " " + s(r.parent_last)).trim(), email: s(r.email), medical: med, emergency: s(r.emergency), collectors: s(r.collectors),
      photos: r.photos ? "Yes" : "No", marketing: r.marketing ? "Yes" : "No", paid: "Paid", paidAt: dMMM(new Date()), price: Number(r.price) || n.price, bookingId: id, broughtBy: s(r.ref_by),
      source: s(r.ref_by) ? "Brought by a member" : "Booking page", notes: s(r.notes), payRef: s(r.order_id), texts: "AMA OS", by: "AMA OS" };
    const f = { "Event id": n.hub_event, Name: s(r.child), Mobile: "'" + s(r.mobile), Type: s(r.ref_by) ? "Friend of a member" : s(r.member) === "Yes" ? "Member" : "Non-member",
      Status: "Booked", Data: JSON.stringify(data), "Updated by": "AMA OS", "Updated at": { $date: new Date().toISOString() } };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('PNO bookings', ${key}, 'Id', 'add', ${sql.json(f as never)}, 'AMA OS (PNO)')`;
  }
}
async function afterPaid(id: string) {
  const rs = await sql`select * from ama_os.pno_bookings where booking_id = ${id} and status in ${sql(LIVE)} order by row_no` as unknown as (B & Row)[]; if (!rs.length) return;
  const n = await night(s(rs[0].night_id)); if (!n) return;
  try { await copyToHub(n, id); } catch (e) { console.log("pno hub copy " + String(e).slice(0, 160)); }
  if (rs.some((r) => /confirm sent/i.test(s(r.texts)))) return;
  const out: string[] = [];
  if (/^sent/.test(await sms("pno:confirm:" + id, "confirm", rs[0].mobile, confirmText(n, rs)))) out.push("confirm sent");
  if (PNO.staffAlertOn) { /* the hub had this off too; Mark to OK first */ }
  try {
    const to = s(rs[0].email).trim();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
      const m = emailText(n, rs), html = m.text.split("\n").map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>')).join("<br>");
      const r = await send("pno:email:" + id, "email", "email", to, m.subject, m.text, async () => {
        const S = await import("./send.ts"), cid = await S.contactByPhone(rs[0].mobile); if (!cid) return "not sent - no GHL contact for that mobile";
        return await S.sendEmailHtml(cid, to, m.subject, (await designedIf("eventmail_design", () => emailMail(n, m))).html ?? html, m.text); });
      if (/^sent/.test(r)) out.push("email sent");
    }
  } catch (e) { console.log("pno email " + String(e).slice(0, 160)); }
  if (out.length) await sql`update ama_os.pno_bookings set texts = texts || ${" [" + dMMM(new Date()) + " " + out.join(", ") + "]"}, updated_at = now() where booking_id = ${id}`;
}

// ---------------------------------------------------------------- the timer
async function lease(name: string, secs: number) {
  const r = await sql`insert into ama_os.cache (key, data, at) values (${"pnolock:" + name}, '{}'::jsonb, now())
    on conflict (key) do update set at = now() where ama_os.cache.at < now() - ${secs} * interval '1 second' returning key`;
  return r.length > 0;
}
async function checkPaid() {
  const C = await import("./camp.ts"); if (!C.sqReady()) return 0;
  const open = await sql`select booking_id, order_id, min(at) as at from ama_os.pno_bookings where status = 'checkout' group by booking_id, order_id`; if (!open.length) return 0;
  const paid = await C.paidOrders(open.map((r) => s(r.order_id))); let n = 0;
  for (const r of open) {
    const id = s(r.booking_id);
    if (s(r.order_id) && paid.has(s(r.order_id))) {
      await sql`update ama_os.pno_bookings set status = 'paid', paid_at = now(), paid_how = 'Square', updated_at = now(), updated_by = 'Square' where booking_id = ${id} and status = 'checkout'`; n++;
      try { await afterPaid(id); } catch (e) { console.log("pno afterPaid " + String(e).slice(0, 160)); }
    } else if (Date.now() - new Date(r.at as string).getTime() > 864e5) // as the hub: let go of a checkout nobody finished after a day
      await sql`update ama_os.pno_bookings set status = 'not paid - closed', updated_at = now(), updated_by = 'Booking page' where booking_id = ${id} and status = 'checkout'`;
  }
  return n;
}
async function checkPaidSoon() { try { if (await lease("paidsoon", 60)) await checkPaid(); } catch (e) { console.log("pno paid check " + String(e).slice(0, 160)); } }
async function remindTick(n: Night) { // the day before, from 10am Sydney (as the hub)
  const now = new Date(); if (hourOf(now) < 10 || ymdOf(new Date(now.getTime() + 864e5)) !== n.date) return { skipped: "not the day before" };
  if (!(await canSend("pno_texts"))) return { skipped: "AMA OS doesn't own PNO texts yet" };
  const fam = new Map<string, { first: string; kids: string[] }>(), { e164 } = await import("./send.ts");
  for (const r of await sql`select * from ama_os.pno_bookings where night_id = ${n.id} and status in ${sql(LIVE)} order by row_no`) {
    const m = e164(r.mobile); if (!m) continue; const f = fam.get(m) ?? { first: s(r.parent_first).trim(), kids: [] }; f.kids.push(s(r.child)); fam.set(m, f); }
  let sent = 0; for (const [m, f] of fam) { if (/^sent/.test(await sms("pno:remind:" + n.id + ":" + m, "remind", m, remindText(n, f.first, kidsOf(f.kids))))) sent++; }
  return { families: fam.size, sent };
}
export async function pnoTick() {
  const out: Row = { ok: true };
  try { out.paid = await checkPaid(); } catch (e) { out.paidErr = String((e as Error).message ?? e).slice(0, 200); }
  try { const n = await night(); if (n?.open) out.remind = await remindTick(n); } catch (e) { out.remindErr = String((e as Error).message ?? e).slice(0, 200); }
  return out;
}

// ---------------------------------------------------------------- staff add a booking (Tate: "add people ... choice of sending link to pay or taking payment")
export function payLinkText(n: Night, first: string, kids: string, total: number, link: string) {
  return "Hi " + first + ", here is the link to pay for " + kids + " at AMA's " + n.title + " on " + n.label + " (" + n.start_lbl + " to " + n.end_lbl + ", Marrickville): $" + total + ". " +
    "The place is saved once it's paid: " + link + " Any questions, call us on (02) 9569 1943. AMA";
}
async function staffAdd(me: { name: string }, n: Night, b: Row, who: string) {
  const cl = (x: unknown, m = 200) => s(x).replace(/[<>]/g, "").trim().slice(0, m);
  const first = cl(b.first, 60), last = cl(b.last, 60), email = cl(b.email, 120).toLowerCase(), mob = cl(b.mobile, 20).replace(/\D/g, "").replace(/^61(?=4)/, "0");
  if (!first) return { ok: false, error: "Add the parent's first name." };
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Add the parent's mobile, like 0412 345 678." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That email doesn't look right (or leave it empty)." };
  const kids = ((Array.isArray(b.kids) ? b.kids : []) as Row[]).slice(0, 6).map((k) => ({ name: cl(k.name, 80), age: Number(k.age) || 0,
    member: /^y/i.test(s(k.member)) ? "Yes" : /^n/i.test(s(k.member)) ? "No" : "Not sure", medical: cl(k.medical, 400), allergies: cl(k.allergies, 300) })).filter((k) => k.name);
  if (!kids.length) return { ok: false, error: "Add at least one child." };
  const bad = kids.find((k) => !(Number.isInteger(k.age) && k.age >= n.min_age && k.age <= n.max_age));
  if (bad) return { ok: false, error: "Ages " + n.min_age + " to " + n.max_age + ": check " + bad.name + "'s age." };
  const pay = s(b.pay), why = cl(b.reason, 200);
  if (!["link", "cash", "card", "comp"].includes(pay)) return { ok: false, error: "Choose how they're paying." };
  if (pay === "comp" && !["mark", "hakan", "tate"].includes(who)) return { ok: false, error: "Only Mark, Hakan or Tate can make a booking free." };
  if (pay === "comp" && !why) return { ok: false, error: "Say why it's free." };
  if ((await taken(n)) + kids.length > n.cap) return { ok: false, error: "Not enough places left for " + kids.length + (kids.length > 1 ? " children." : " child.") };
  const id = await newId(), total = n.price * kids.length, none = (x: string) => /^(none|nil|no|n\/a)$/i.test(x) ? "" : x;
  const st = pay === "link" ? "checkout" : "paid (" + pay + ")", how = pay === "cash" ? "Cash, " + me.name : pay === "card" ? "Card at the desk, " + me.name : pay === "comp" ? "Comp by " + me.name + ": " + why : "";
  for (const k of kids) await sql`insert into ama_os.pno_bookings (booking_id, night_id, status, parent_first, parent_last, mobile, email, child, age, member, medical, allergies,
      collectors, emergency, notes, photos, marketing, price, paid_at, paid_how, updated_by)
    values (${id}, ${n.id}, ${st}, ${first}, ${last}, ${mob}, ${email}, ${k.name}, ${k.age}, ${k.member}, ${none(k.medical)}, ${none(k.allergies)},
      ${cl(b.collectors, 300) || (first + " " + last).trim()}, ${cl(b.emergency, 200)}, ${(cl(b.notes, 400) + " [Added by " + me.name + " " + dMMM(new Date()) + "]").trim()}, ${!!b.photos}, false,
      ${pay === "comp" ? 0 : n.price}, ${pay === "link" ? null : new Date()}, ${how}, ${me.name})`;
  if (pay !== "link") { try { await afterPaid(id); } catch (e) { console.log("pno afterPaid " + String(e).slice(0, 160)); } return { ok: true, id, total: pay === "comp" ? 0 : total }; }
  let link = "";
  try {
    const C = await import("./camp.ts");
    const L = await C.payLink("pno-" + id, id, total, email, mob, { name: n.title + " (booking " + id + ")", description: "AMA Parents' Night Out " + id, note: "Parents' Night Out booking " + id + " (added by " + me.name + ")",
      redirect: n.page_url + "?paid=" + encodeURIComponent(id) });
    link = L.url; await sql`update ama_os.pno_bookings set order_id = ${L.order}, link = ${L.url}, updated_at = now() where booking_id = ${id}`;
  } catch (e) { console.log("pno pay link " + String(e).slice(0, 200)); }
  if (!link) { await sql`update ama_os.pno_bookings set status = 'not paid - closed', notes = notes || ' [no payment link]', updated_at = now() where booking_id = ${id}`;
    return { ok: false, error: "Square didn't make a payment link just now. Try again, or take the payment at the desk." }; }
  const text = payLinkText(n, first, kidsOf(kids.map((k) => k.name)), total, link);
  const sent = b.text === false ? "not sent - you chose to send it yourself" : await sms("pno:paylink:" + id, "paylink", mob, text);
  return { ok: true, id, total, link, text, texted: /^sent/.test(sent), held: sent === "would send" };
}

// ---------------------------------------------------------------- staff (AMA OS Parents' Night Out screen)
export async function pnoStaff(me: { name: string }, b: Row) {
  const who = firstOf(me.name); if (!PNO.view.includes(who)) return { ok: false, error: "Management only." };
  const admin = PNO.admins.includes(who), act = s(b.act || "list");
  const n = await night(s(b.night) || undefined); if (!n) return { ok: true, night: null, rows: [] };
  if (act === "list") {
    await checkPaidSoon();
    const rows = await sql`select row_no, booking_id, status, parent_first, parent_last, mobile, email, child, age, member, medical, allergies, collectors, emergency, heard, notes, photos,
      ref_by, price, paid_at, paid_how, texts, at, link from ama_os.pno_bookings where night_id = ${n.id} and status <> 'not paid - closed' order by at, row_no`;
    const t = await taken(n), owned = await canSend("pno_texts"), emailOwned = await canSend("pno_email");
    const ex: B[] = [{ child: "Leo Smith", age: 7, parent_first: "Sarah", parent_last: "Smith", mobile: "0400 000 000", allergies: "peanuts", booking_id: "PX1223EXAMP", price: n.price }];
    const { smsClean } = await import("./send.ts");
    return { ok: true, admin, night: n, taken: t, rows, textsOwned: owned, emailOwned,
      words: { confirm: smsClean(confirmText(n, ex)), remind: smsClean(remindText(n, "Sarah", "Leo")), paylink: smsClean(payLinkText(n, "Sarah", "Leo", n.price, "https://square.link/u/EXAMPLE")), email: emailText(n, ex) }, linkOwned: await canSend("pno_paylink") };
  }
  if (!admin) return { ok: false, error: "Only Mark, Hakan, Laurie and Tate can change Parents' Night Out bookings." };
  if (act === "add") return await staffAdd(me, n, b, who);
  if (act === "open") { // Mark's OK: real bookings and Square on, or off again
    if (!["mark", "tate"].includes(who)) return { ok: false, error: "Only Mark or Tate can open bookings." };
    await sql`update ama_os.pno_nights set open = ${!!b.on}, updated_at = now(), updated_by = ${me.name} where id = ${n.id}`;
    return { ok: true, open: !!b.on };
  }
  const id = s(b.id); if (!id) return { ok: false, error: "Which booking?" };
  if (act === "cash" || act === "comp") {
    const why = s(b.reason).trim().slice(0, 200); if (act === "comp" && !why) return { ok: false, error: "Say why it's free." };
    const st = act === "cash" ? "paid (cash)" : "paid (comp)";
    const r = await sql`update ama_os.pno_bookings set status = ${st}, paid_at = now(), paid_how = ${act === "cash" ? "Cash, " + me.name : "Comp by " + me.name + ": " + why},
      price = case when ${act} = 'comp' then 0 else price end, updated_at = now(), updated_by = ${me.name} where booking_id = ${id} and status in ('checkout', 'not paid - closed') returning row_no`;
    if (!r.length) return { ok: false, error: "That booking isn't waiting for payment." };
    try { await afterPaid(id); } catch (e) { console.log("pno afterPaid " + String(e).slice(0, 160)); }
    return { ok: true, n: r.length };
  }
  if (act === "cancel") {
    const r = await sql`update ama_os.pno_bookings set status = 'cancelled', updated_at = now(), updated_by = ${me.name}, notes = notes || ${" [Cancelled by " + me.name + " " + dMMM(new Date()) + (s(b.reason) ? ": " + s(b.reason).slice(0, 160) : "") + "]"}
      where booking_id = ${id} and status <> 'cancelled' returning row_no`;
    for (const x of r) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) select 'PNO bookings', ${"PNOOS" + s(x.row_no)}, 'Id', 'set', ${sql.json({ Status: "Cancelled" } as never)}, ${me.name}
      where exists (select 1 from ama_os.hub_outbox where tab = 'PNO bookings' and record_id = ${"PNOOS" + s(x.row_no)} and op = 'add')`;
    return { ok: true, n: r.length };
  }
  return { ok: false, error: "Unknown action" };
}
