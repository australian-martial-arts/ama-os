// 30 Dec 2026 (Tate: "now build one for our class pass 2 classes and a free shirt"): the public class pass page (site/class-pass/), served
// by the amaos-trial function. $29.95 a person, the New Member Offer on the website. Same classes and checks as the free trial page.
// Money: Stripe's own Checkout page takes the card; AMA OS never sees it and never refunds. Nothing is booked until Stripe itself says the
// session is paid (never because the browser came back). passTick, on the usual timer, finishes anyone who paid and closed the page.
// A paid family is never left hanging: anything that doesn't book goes on Calls to return, saying it is paid.
// Preview until ama_os.settings 'class_pass' = 'on' (Mark's OK first): no Stripe session is made and nothing is booked.
import { sql } from "./amaos.ts";
import { friendBooked, friendUrl, makeLink, readLink } from "./friendlink.ts";
import { hitLimit } from "./seclimit.ts";
import { stripe } from "./shoptick.ts";
import { receptionistCalendars, trialBook, whyOptions } from "./trials.ts";
import { callBack, known, pageOn, picksFor, wtInfo } from "./webtrial.ts";
import { type Ask, isPurple, knowLine, PASS_CENTS, PASS_LABEL, type PassAsk, passMissed, readPass, SIZES, sizesFor } from "./webtrialck.ts";

type Row = Record<string, unknown>;
type Kid = PassAsk["students"][0] & { loc: string; cls: string; cal: string; cal2: string };
type Saved = Omit<PassAsk, "students"> & { from?: string; students: Kid[] };
const s = (v: unknown) => String(v ?? "").trim(), SOURCE = "Website class pass", WHO = "the website class pass page", PAGE = "https://ama-os.train-ama.com/class-pass/";
const money = (c: number) => "$" + (c / 100).toFixed(2), when = (iso: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export async function wpInfo() { const w = await wtInfo(); return { ...w, schools: w.schools.map((x) => ({ ...x, classes: x.classes.map((c) => ({ ...c, sizes: sizesFor(c.name) })) })), test: !await pageOn("class_pass"), cents: PASS_CENTS, sizes: SIZES }; }

export async function wpBook(b: Row, ip: string): Promise<Row> {
  if (s(b.website)) return { ok: false, error: "Please try again." }; // spam trap
  const got = readPass(b); if ("error" in got) return { ok: false, error: got.error };
  const a = got.ask, on = await pageOn("class_pass"), key = a.key || crypto.randomUUID();
  if (!await hitLimit(sql, "wpass_ip_" + ip, 12, 3600) || !await hitLimit(sql, "wpass_m_" + a.mobile, 8, 86400) || !await hitLimit(sql, "wpass_all", 80, 3600)) return { ok: false, error: "We've had a few tries from you already. Please call us on (02) 9569 1943." };
  // the same booking again (a double tap, or back from Stripe): the same payment page, or the answer if it is already paid
  const had = (await sql`select id, status, session_id from ama_os.class_passes where key = ${key}`)[0];
  if (had && had.status !== "expired") { const x = had.session_id ? await stripe("GET", "/checkout/sessions/" + encodeURIComponent(s(had.session_id))) : null;
    if (x?.ok && x.body.status === "open" && s(x.body.url)) return { ok: true, url: s(x.body.url) };
    if (had.status !== "pending" || x?.body.payment_status === "paid") return { ok: true, paid: s(had.id) };
    if (x?.ok && x.body.status === "expired") await sql`update ama_os.class_passes set status = 'expired' where id = ${had.id} and status = 'pending'`; else return { ok: false, error: "We're still setting up your payment. Give it a few seconds, then try again." }; }
  const ck = await picksFor(a.students, await receptionistCalendars()); if (!ck.picks) return ck.no; const picks = ck.picks;
  const wrong = a.students.find((x, i) => !sizesFor(picks[i].cal.cls).includes(x.size)); if (wrong) return { ok: false, error: "Please choose " + wrong.first + "'s t-shirt size again. That size doesn't come in the shirt for this class." };
  if (!on) { const url = await makeLink({ kind: "pass", calendarId: picks[0].cal.id, slot: picks[0].slots[0].iso, slot2: picks[0].slots[1]?.iso, first: a.first }); return { ok: true, test: true, friends: url ? [{ cls: picks[0].cal.cls, url }] : [] }; }
  const from = await readLink(b.friend);

  const id = crypto.randomUUID(), cents = PASS_CENTS * a.students.length;
  const saved: Saved = { ...a, friend: from ? s(from.name) || s(from.first) : "", from: s(from?.code), students: a.students.map((x, i) => ({ ...x, slot: picks[i].slots[0].iso, cal: picks[i].slots[0].cal, slot2: picks[i].slots[1]?.iso ?? "", cal2: picks[i].slots[1]?.cal ?? "", loc: picks[i].cal.loc, cls: picks[i].cal.cls })) };
  await sql`delete from ama_os.class_passes where key = ${key} and status = 'expired'`;
  if (!(await sql`insert into ama_os.class_passes (id, key, ask, cents) values (${id}, ${key}, ${sql.json(saved as never)}, ${cents}) on conflict (key) do nothing returning id`).length) return { ok: false, error: "We're still setting up your payment. Give it a few seconds, then try again." };
  const x = await stripe("POST", "/checkout/sessions", { mode: "payment", payment_method_types: { 0: "card" }, submit_type: "pay", customer_email: a.email, client_reference_id: id, metadata: { class_pass: id }, expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    line_items: { 0: { quantity: a.students.length, price_data: { currency: "aud", unit_amount: PASS_CENTS, product_data: { name: "2 classes and an AMA t-shirt", description: "Price includes GST" } } } },
    success_url: PAGE + "?paid=" + id, cancel_url: PAGE + "?back=1", payment_intent_data: { description: "AMA class pass (2 classes and t-shirt) x" + a.students.length + " - " + saved.students[0].loc + " - " + (a.first + " " + a.last).slice(0, 60), metadata: { class_pass: id } } }, "ama-pass-" + id);
  if (!x.ok || !s(x.body.url)) { console.log("class pass, no Stripe page: " + s(x.error)); await sql`delete from ama_os.class_passes where id = ${id}`; return { ok: false, error: "We couldn't open the payment page. No payment was taken. Please try again, or call us on (02) 9569 1943." }; }
  await sql`update ama_os.class_passes set session_id = ${s(x.body.id)} where id = ${id}`;
  return { ok: true, url: s(x.body.url) };
}

/** What Stripe says about one try; books it, once, when it has been paid. */
async function settle(id: string): Promise<string> {
  const r = (await sql`select id, status, session_id, cents from ama_os.class_passes where id = ${id}`)[0]; if (!r) return ""; if (r.status !== "pending" || !r.session_id) return s(r.status);
  const x = await stripe("GET", "/checkout/sessions/" + encodeURIComponent(s(r.session_id))); await sql`update ama_os.class_passes set checked_at = now() where id = ${id}`; if (!x.ok) return "pending";
  if (x.body.payment_status !== "paid") { if (x.body.status !== "expired") return "pending"; await sql`update ama_os.class_passes set status = 'expired' where id = ${id} and status = 'pending'`; return "expired"; }
  if (s(x.body.client_reference_id) !== id || Number(x.body.amount_total) !== Number(r.cents)) { console.log("class pass " + id + ": Stripe's payment doesn't match"); return "pending"; }
  const got = (await sql`update ama_os.class_passes set status = 'booking', paid_at = now(), payment = ${s(x.body.payment_intent)} where id = ${id} and status = 'pending' returning ask`)[0]; // one of the page and the timer, never both
  return got ? await bookPaid(id, got.ask as Saved, Number(r.cents)) : "booking";
}
const wanted = (a: Saved) => a.students.map((x) => x.first + " " + x.last + " (" + x.size + (isPurple(x.cls) ? " purple" : "") + " shirt): " + x.cls + " at " + x.loc + ", " + when(x.slot) + (x.slot2 ? " and " + when(x.slot2) : ", second class still to choose")).join("; ");
async function bookPaid(id: string, a: Saved, cents: number): Promise<string> {
  const paid = "PAID " + money(cents) + " online for the class pass (2 classes and a t-shirt each).", label = { quiet: true, program: PASS_LABEL, programOf: 2 };
  let r: Row;
  try {
    const c = await known(a.mobile), had = c ? [s(c.firstName), s(c.lastName)].filter(Boolean).join(" ") : "", typed = a.first + " " + a.last; // as the trial page: a family we know keeps its own name and email
    const typedAs = c ? [had && had.toLowerCase() !== typed.toLowerCase() ? "Name typed: " + typed + "." : "", s(c.email) && s(c.email).toLowerCase() !== a.email ? "Email typed: " + a.email + "." : ""].filter(Boolean).join(" ") : "";
    r = await trialBook({ name: WHO }, { ...label, first: s(c?.firstName) || a.first, last: s(c?.firstName) ? s(c?.lastName) : a.last, email: s(c?.email) || a.email, phone: a.mobile, source: s(c?.source) || SOURCE,
      whyCat: (await whyOptions()).includes(a.why) ? a.why : "",
      students: a.students.map((x) => ({ name: x.first + " " + x.last, dob: x.dob, calendarId: x.cal, slot: x.slot, more: x.slot2 ? [{ calendarId: x.cal2, slot: x.slot2 }] : [] })),
      ff: { know: (paid + " Shirts: " + a.students.map((x) => x.first + " " + x.size + (isPurple(x.cls) ? " purple" : "")).join(", ") + ". " + knowLine(a as unknown as Ask, typedAs)).slice(0, 600), heard: a.heard || (a.from ? "Friend or family" : ""), ref: a.friend ?? "" } }, () => Promise.resolve()) as Row; // not on Hub trial bookings: My Day then shows it as an online booking to confirm
  } catch (e) { r = { ok: false, error: String((e as Error)?.message ?? e) }; }
  const missed = r.ok ? passMissed(a.students, ((r.bookings as Row[]) ?? []).map((x) => s(x.kids))) : a.students.map((x) => x.first), st = r.ok ? "booked" : "problem";
  await sql`update ama_os.class_passes set status = ${st}, missed = ${sql.json(missed as never)} where id = ${id}`;
  if (r.ok && r.cid) for (const x of a.students) await sql`insert into ama_os.trial_programs (cid, student, program, size, booked_by) values (${s(r.cid)}, ${(x.first + " " + x.last).slice(0, 80)}, ${PASS_LABEL}, 2, ${SOURCE})`.catch((e) => console.log("class pass program: " + e)); // Book a trial then shows the class they have left
  if (r.ok) { // one bring-a-friend link for each class and time, kept with the booking for its text and email
    for (const x of a.students) { const ev = ((r.bookings as Row[]) ?? []).find((y) => s(y.kids).toLowerCase() === (x.first + " " + x.last).toLowerCase()); if (ev) await makeLink({ kind: "pass", calendarId: x.calendarId, slot: x.slot, slot2: x.slot2, first: a.first, name: a.first + " " + a.last, cid: s(r.cid), eventId: s(ev.eventId), src: id, web: true }); }
    if (a.from) await friendBooked(a.from, a.first + " " + a.last, s(r.cid)); }
  if (missed.length) { console.log("class pass " + id + " not all booked: " + s(r.error || r.warn).slice(0, 300)); await callBack(a, a.students[0].loc, paid + " NOT all booked: " + missed.join(" and ") + ". Check GHL, then book in: " + wanted(a), SOURCE + " (paid) " + id.slice(0, 8)); }
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${SOURCE}, 'website', 'public', 'class pass paid', ${sql.json({ id, cents, ok: !!r.ok, n: a.students.length, missed: missed.length, error: r.ok ? s(r.warn).slice(0, 200) : s(r.error).slice(0, 200) } as never)})`.catch((e) => console.log("class pass audit: " + e));
  return st;
}
/** The page, back from Stripe. The id can't be guessed, and only first names and classes are given. */
export async function wpDone(b: Row): Promise<Row> {
  const id = s(b.id); if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, error: "We can't find that booking. Please call us on (02) 9569 1943." };
  const status = await settle(id); if (!status) return { ok: false, error: "We can't find that booking. Please call us on (02) 9569 1943." };
  const r = (await sql`select ask, missed from ama_os.class_passes where id = ${id}`)[0], a = r.ask as Saved;
  const friends: { cls: string; url: string }[] = []; for (const l of await sql`select distinct on (calendar_id, slot) code, calendar_id from ama_os.friend_links where src = ${id}`) friends.push({ cls: a.students.find((x) => x.calendarId === l.calendar_id)?.cls ?? "", url: friendUrl("pass", s(l.code)) });
  return { ok: true, status, friends, missed: r.missed, first: a.first, groups: a.students.map((x) => ({ school: x.loc, name: x.cls, slot: x.slot, slot2: x.slot2, kids: [{ first: x.first }] })) };
}
/** On the usual timer: people who paid and closed the page, and a booking that stopped half way (never booked again: staff check). */
export async function passTick(): Promise<string[]> {
  const out: string[] = [];
  for (const r of await sql`select id from ama_os.class_passes where status = 'pending' and session_id <> '' and at between now() - interval '3 days' and now() - interval '1 minute' and (checked_at is null or checked_at < now() - interval '2 minutes') order by at limit 10`) { const st = await settle(s(r.id)); if (st !== "pending") out.push(s(r.id).slice(0, 8) + " " + st); }
  for (const r of await sql`update ama_os.class_passes set status = 'problem', missed = (select jsonb_agg(x->>'first') from jsonb_array_elements(ask->'students') x) where status = 'booking' and paid_at < now() - interval '10 minutes' returning id, ask, cents`) { const a = r.ask as Saved;
    await callBack(a, a.students[0].loc, "PAID " + money(Number(r.cents)) + " online for the class pass, but the booking stopped half way. Check GHL, then book in: " + wanted(a), SOURCE + " (paid) " + s(r.id).slice(0, 8)); out.push(s(r.id).slice(0, 8) + " stopped half way"); }
  return out;
}
