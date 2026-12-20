// 19 Dec 2026 (Tate: "make the birthday party system in AMA OS so they book the party, the invites get generated, the waiver link gets
// generated and they get an SMS and email to access it, the waiver should also be placed on the invitation, then when they come in they
// either sign in from their responses for the party or if needed sign up").
// Each party (the parties AMA OS already runs, party.ts) gets one invitation: a page the host shares with their guests
// (site/party/invite/?t=), with the RSVP and the party waiver on it, signed; a printable card with a QR code (site/party/card/?t=);
// and a check-in page for the tablet on the day (site/party/?d=): guests tap their family (already signed) or sign up there.
// The public calls are in amaos-party (no sign-in); the staff calls (make, list guests, send to the host) are amaos-dash act "partyinv".
// Sending the host the link by SMS and email: OFF until Mark OKs the exact wording (INVITE_SEND_ON); staff can copy the text meanwhile.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
export const SITE = "https://ama-os.train-ama.com";
export const INVITE_SEND_ON = false; // Mark approves the SMS and email wording first (CLAUDE.md: families see nothing until he has)
export const ADDRESS: Record<string, string> = { Auburn: "27 Queen Street, Auburn", Concord: "Concord Community Centre, Gipps Street, Concord", Marrickville: "Studio 35, 142 Addison Road, Marrickville", Sydenham: "47-51 Unwins Bridge Road, Sydenham", Sylvania: "17 Bellingara Road, Sylvania" };
export const WAIVER = [
  "I understand that martial arts activities may involve physical movement and that there is a small risk of injury.",
  "I confirm that my child is in good physical condition and able to participate safely in the activities provided during the birthday party.",
  "I agree to release and hold harmless Australian Martial Arts Academy, its instructors, staff, and representatives from any liability, claims, or damages that may arise from participation in this event.",
  "I also understand that photos or videos may be taken during the party and may be used by Australian Martial Arts Academy for social media or promotional purposes. I consent to this unless I notify the school otherwise.",
  "By signing below, I confirm that I have read and understood this waiver and release of liability, and I voluntarily agree to its terms.",
];
const MAX_GUESTS = 80;
// AMA's invitation designs (site/party/designs.js: m01 to m17, Marrickville).
const designOf = (v: unknown) => { const t = s(v); return /^m(0[1-9]|1[0-7])$/.test(t) ? t : ""; };

// ---- small helpers
const first = (n: unknown) => s(n).split(/\s+/)[0] ?? "";
const tok = (n: number) => { const a = "abcdefghjkmnpqrstuvwxyz23456789", b = crypto.getRandomValues(new Uint8Array(n)); return Array.from(b, (x) => a[x % a.length]).join(""); };
const hm12 = (hm: string) => { const m = /^(\d{1,2}):(\d\d)/.exec(hm); if (!m) return hm; const h = +m[1]; return ((h % 12) || 12) + (m[2] === "00" ? "" : ":" + m[2]) + (h < 12 ? "am" : "pm"); };
const timeOf = (a: string, b: string) => !a ? "" : !b ? hm12(a) : hm12(a).replace(/(am|pm)$/, (x) => (hm12(b).endsWith(x) ? "" : x)) + "\u2013" + hm12(b);
const dayOf = (ymd: string) => { if (!/^\d{4}-\d\d-\d\d$/.test(ymd)) return ""; return new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(ymd + "T12:00:00Z")); };
const ord = (n: string) => { const k = +n, t = k % 100; return n + (t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][k % 10] ?? "th"); };
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const ymdOf = (v: unknown) => { if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10); const t = s(v); return /^\d{4}-\d\d-\d\d/.test(t) ? t.slice(0, 10) : ""; };
const phoneOk = (v: string) => /^0[2-478]\d{8}$/.test(v.replace(/[^\d+]/g, "").replace(/^\+?61/, "0"));
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const kidsOf = (v: unknown) => (Array.isArray(v) ? v : []).map((k) => s(k).slice(0, 60)).filter(Boolean).slice(0, 8);
export const links = (r: Row) => ({ invite: SITE + "/party/invite/?t=" + s(r.token), card: SITE + "/party/card/?t=" + s(r.token), door: SITE + "/party/?d=" + s(r.door), waiver: r.waiver_tok ? SITE + "/party/waiver/?w=" + s(r.waiver_tok) : "" });

/** What a guest sees on the invitation (nothing about the other guests). */
function pub(r: Row) {
  const ymd = ymdOf(r.ymd);
  return { child: first(r.child), turning: s(r.turning), ymd, day: dayOf(ymd), time: timeOf(s(r.start_hm), s(r.end_hm)), school: s(r.school), address: ADDRESS[s(r.school)] ?? "",
    host: first(r.host_name), message: s(r.message), design: s(r.design), rsvpBy: r.rsvp_by ? dayOf(ymdOf(r.rsvp_by)) : "", past: !!ymd && ymd < todayYmd(), waiver: WAIVER };
}
async function byToken(t: unknown) { const v = s(t); if (!/^[a-z0-9]{10,24}$/.test(v)) return null; const r = await sql`select * from ama_os.party_invites where token = ${v}`; return r[0] ?? null; }
async function byWaiver(w: unknown) { const v = s(w); if (!/^[a-z0-9]{10,24}$/.test(v)) return null; const r = await sql`select * from ama_os.party_invites where waiver_tok = ${v}`; return r[0] ?? null; }
async function byDoor(d: unknown) { const v = s(d); if (!/^[a-z0-9]{10,24}$/.test(v)) return null; const r = await sql`select * from ama_os.party_invites where door = ${v}`; return r[0] ?? null; }

/** The form a parent fills in (RSVP or at the door): checked here as well as on the page. */
function form(b: Row, needSig: boolean) {
  const v = { parent: s(b.parent).slice(0, 80), phone: s(b.phone).slice(0, 20), email: s(b.email).toLowerCase().slice(0, 120), kids: kidsOf(b.kids), notes: s(b.notes).slice(0, 500), sig: s(b.signature) };
  if (!v.parent) return { error: "Please add your name." };
  if (!phoneOk(v.phone)) return { error: "Please add a phone number, like 0412 345 678." };
  if (v.email && !emailOk(v.email)) return { error: "Please check your email address." };
  if (needSig) {
    if (!v.kids.length) return { error: "Please add your child's name." };
    if (!v.sig.startsWith("data:image/png;base64,") || v.sig.length < 800 || v.sig.length > 400000) return { error: "Please sign the waiver." };
  }
  return { v };
}

// ---- public (amaos-party)
export async function pubInvite(b: Row) { const r = await byToken(b.t); if (!r) return { ok: false, error: "This invitation link isn't complete. Please ask the birthday family to send it again." }; return { ok: true, party: pub(r) }; }

export async function pubRsvp(b: Row) {
  const r = await byToken(b.t); if (!r) return { ok: false, error: "This invitation link isn't complete. Please ask the birthday family to send it again." };
  const p = pub(r); if (p.past) return { ok: false, error: "This party has already happened." };
  const yes = s(b.rsvp) !== "no", f = form(b, yes); if ("error" in f) return { ok: false, error: f.error }; const v = f.v!;
  const n = await sql`select count(*)::int as n from ama_os.party_guests where party_id = ${r.party_id}`; if ((n[0]?.n as number) >= MAX_GUESTS) return { ok: false, error: "This party's guest list is full. Please contact the birthday family." };
  const ph = v.phone.replace(/\D/g, "").slice(-9), had = await sql`select id from ama_os.party_guests where party_id = ${r.party_id} and right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${ph} and source = 'rsvp' order by id desc limit 1`;
  const waiver = yes ? WAIVER.join("\n\n") : "", sig = yes ? v.sig : "";
  if (had.length) await sql`update ama_os.party_guests set rsvp = ${yes ? "yes" : "no"}, parent = ${v.parent}, phone = ${v.phone}, email = ${v.email}, kids = ${sql.json(v.kids as never)}, notes = ${v.notes},
      signature = ${sig}, waiver = ${waiver}, signed_at = ${yes ? new Date() : null}, created_at = now() where id = ${had[0].id}`;
  else await sql`insert into ama_os.party_guests (party_id, rsvp, parent, phone, email, kids, notes, signature, waiver, signed_at, source)
      values (${r.party_id}, ${yes ? "yes" : "no"}, ${v.parent}, ${v.phone}, ${v.email}, ${sql.json(v.kids as never)}, ${v.notes}, ${sig}, ${waiver}, ${yes ? new Date() : null}, 'rsvp')`;
  return { ok: true, updated: had.length > 0 };
}

/** 19 Dec 2026 (Tate: "each party gets their own link and it links to their party booking"): the party's own waiver link
 *  (site/party/waiver/?w=). A guest family signs before the day; the signed waiver is a party_guests row on that party (source 'waiver'),
 *  so it shows on the party in AMA OS and the family just taps their name on the check-in tablet. Signing again from the same phone
 *  updates their row (more children, a new signature) rather than adding a second one. */
export async function pubWaiver(b: Row) {
  const r = await byWaiver(b.w); if (!r) return { ok: false, error: "This waiver link isn't complete. Please ask the birthday family to send it again." };
  return { ok: true, party: pub(r) };
}
export async function pubWaiverSign(b: Row) {
  const r = await byWaiver(b.w); if (!r) return { ok: false, error: "This waiver link isn't complete. Please ask the birthday family to send it again." };
  const p = pub(r); if (p.past) return { ok: false, error: "This party has already happened." };
  const f = form(b, true); if ("error" in f) return { ok: false, error: f.error }; const v = f.v!;
  const n = await sql`select count(*)::int as n from ama_os.party_guests where party_id = ${r.party_id}`; if ((n[0]?.n as number) >= MAX_GUESTS) return { ok: false, error: "This party's guest list is full. Please contact the birthday family." };
  const ph = v.phone.replace(/\D/g, "").slice(-9), had = await sql`select id from ama_os.party_guests where party_id = ${r.party_id} and right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${ph} order by id desc limit 1`;
  if (had.length) await sql`update ama_os.party_guests set rsvp = 'yes', parent = ${v.parent}, phone = ${v.phone}, email = ${v.email}, kids = ${sql.json(v.kids as never)}, notes = ${v.notes},
      signature = ${v.sig}, waiver = ${WAIVER.join("\n\n")}, signed_at = now() where id = ${had[0].id}`;
  else await sql`insert into ama_os.party_guests (party_id, rsvp, parent, phone, email, kids, notes, signature, waiver, signed_at, source)
      values (${r.party_id}, 'yes', ${v.parent}, ${v.phone}, ${v.email}, ${sql.json(v.kids as never)}, ${v.notes}, ${v.sig}, ${WAIVER.join("\n\n")}, now(), 'waiver')`;
  return { ok: true, updated: had.length > 0 };
}

/** The check-in tablet on the day: the party and who's coming (names only). */
export async function pubDoor(b: Row) {
  const r = await byDoor(b.d); if (!r) return { ok: false, error: "This check-in link isn't complete. Open it again from the party in AMA OS." };
  const g = await sql`select id, parent, kids, rsvp, signature <> '' as signed, checked_in_at, source from ama_os.party_guests where party_id = ${r.party_id} and rsvp = 'yes' order by lower(parent)`;
  return { ok: true, party: pub(r), guests: g.map((x) => ({ id: Number(x.id), parent: s(x.parent), kids: x.kids, signed: !!x.signed, in: x.checked_in_at ? new Date(x.checked_in_at as string).toISOString() : "", door: x.source === "door" })) };
}
export async function pubCheckin(b: Row) {
  const r = await byDoor(b.d); if (!r) return { ok: false, error: "This check-in link isn't complete." };
  const id = Number(b.id); if (!id) return { ok: false, error: "Pick a family." };
  const u = b.undo ? await sql`update ama_os.party_guests set checked_in_at = null, checked_in_by = '' where id = ${id} and party_id = ${r.party_id} returning id`
    : await sql`update ama_os.party_guests set checked_in_at = coalesce(checked_in_at, now()), checked_in_by = 'party tablet' where id = ${id} and party_id = ${r.party_id} and signature <> '' returning id`;
  return u.length ? { ok: true } : { ok: false, error: "That family hasn't signed the waiver yet: please sign up below." };
}
export async function pubSignup(b: Row) {
  const r = await byDoor(b.d); if (!r) return { ok: false, error: "This check-in link isn't complete." };
  const f = form(b, true); if ("error" in f) return { ok: false, error: f.error }; const v = f.v!;
  const id = Number(b.id) || 0; // a family on the list who hadn't signed yet signs here
  if (id) { const u = await sql`update ama_os.party_guests set parent = ${v.parent}, phone = ${v.phone}, email = ${v.email}, kids = ${sql.json(v.kids as never)}, notes = ${v.notes}, signature = ${v.sig},
      waiver = ${WAIVER.join("\n\n")}, signed_at = now(), checked_in_at = now(), checked_in_by = 'party tablet' where id = ${id} and party_id = ${r.party_id} returning id`; if (u.length) return { ok: true }; }
  await sql`insert into ama_os.party_guests (party_id, rsvp, parent, phone, email, kids, notes, signature, waiver, signed_at, source, checked_in_at, checked_in_by)
    values (${r.party_id}, 'yes', ${v.parent}, ${v.phone}, ${v.email}, ${sql.json(v.kids as never)}, ${v.notes}, ${v.sig}, ${WAIVER.join("\n\n")}, now(), 'door', now(), 'party tablet')`;
  return { ok: true };
}

// ---- staff (amaos-dash act "partyinv")
export function hostTexts(r: Row) {
  const L = links(r), p = pub(r), who = p.child + (p.turning ? "'s " + ord(p.turning) : "'s"), when = [p.day, p.time].filter(Boolean).join(", ");
  const sms = "Hi " + (first(r.host_name) || "there") + ", " + who + " birthday party invitation is ready to send to your guests: " + L.invite +
    " Each family RSVPs and signs the party waiver on it, so check-in on the day is quick. " + when + " at AMA " + p.school + ". Australian Martial Arts";
  const subject = p.child + "'s party invitation (AMA " + p.school + ")";
  const email = "Hi " + (first(r.host_name) || "there") + ",\n\n" + who + " birthday party invitation is ready.\n\nParty: " + when + " at AMA " + p.school + (p.address ? ", " + p.address : "") + ".\n\n" +
    "Send this link to your guests (by text, WhatsApp or email). Each family RSVPs and signs the party waiver on it, so check-in on the day is quick:\n" + L.invite + "\n\n" +
    "Prefer paper invitations? Print them here (each one has a QR code to the same page):\n" + L.card + "\n\n" +
    "Guests who don't RSVP can still sign the waiver when they arrive.\n\nSee you at the party!\nAustralian Martial Arts";
  return { sms, subject, email };
}
const view = async (r: Row) => {
  const g = await sql`select id, rsvp, parent, phone, email, kids, notes, signature <> '' as signed, signed_at, source, created_at, checked_in_at from ama_os.party_guests where party_id = ${s(r.party_id)} order by created_at`;
  return { invite: { party: s(r.party_id), ...pub(r), ...links(r), // links last: pub() also has "waiver" (the wording), which hid the waiver link (19 Dec 2026) host: s(r.host_name), hostMobile: s(r.host_mobile), hostEmail: s(r.host_email), rsvpByYmd: ymdOf(r.rsvp_by), createdBy: s(r.created_by),
      smsAt: r.sms_at ? new Date(r.sms_at as string).toISOString() : "", emailAt: r.email_at ? new Date(r.email_at as string).toISOString() : "", sentBy: s(r.sent_by) },
    texts: hostTexts(r), sendOn: INVITE_SEND_ON,
    guests: g.map((x) => ({ id: Number(x.id), rsvp: s(x.rsvp), parent: s(x.parent), phone: s(x.phone), email: s(x.email), kids: x.kids, notes: s(x.notes), signed: !!x.signed, source: s(x.source),
      at: new Date(x.created_at as string).toISOString(), in: x.checked_in_at ? new Date(x.checked_in_at as string).toISOString() : "" })) };
};

export async function partyInv(me: { name: string }, b: Row) {
  const op = s(b.op), pid = s(b.party).slice(0, 40); if (!pid) return { ok: false, error: "Pick a party." };
  const cur = (await sql`select * from ama_os.party_invites where party_id = ${pid}`)[0];
  if (op === "get") return cur ? { ok: true, ...(await view(cur)) } : { ok: true, invite: null, guests: [] };
  if (op === "make" || op === "update") { // the party's details as AMA OS has them (the Parties screen sends them)
    const p = (b.p ?? {}) as Row, ymd = ymdOf(p.date), rb = ymdOf(b.rsvpBy) || (ymd ? new Date(new Date(ymd + "T12:00:00Z").getTime() - 4 * 864e5).toISOString().slice(0, 10) : null);
    const f = { child: s(p.child).slice(0, 80), turning: s(p.turning).replace(/\D/g, "").slice(0, 2), ymd: ymd || null, start: s(p.start).slice(0, 5), end: s(p.end).slice(0, 5), school: s(p.school).slice(0, 40),
      host: s(p.parent).slice(0, 80), mobile: s(p.mobile).slice(0, 20), email: s(p.email).slice(0, 120), message: s(b.message ?? cur?.message).slice(0, 400), design: designOf(b.design ?? cur?.design) };
    if (!f.child) return { ok: false, error: "The party needs the birthday child's name first." };
    if (cur) await sql`update ama_os.party_invites set child = ${f.child}, turning = ${f.turning}, ymd = ${f.ymd}, start_hm = ${f.start}, end_hm = ${f.end}, school = ${f.school}, host_name = ${f.host},
        host_mobile = ${f.mobile}, host_email = ${f.email}, message = ${f.message}, design = ${f.design}, rsvp_by = ${rb}, updated_at = now() where party_id = ${pid}`;
    else await sql`insert into ama_os.party_invites (party_id, token, door, child, turning, ymd, start_hm, end_hm, school, host_name, host_mobile, host_email, message, design, rsvp_by, created_by)
        values (${pid}, ${tok(14)}, ${tok(16)}, ${f.child}, ${f.turning}, ${f.ymd}, ${f.start}, ${f.end}, ${f.school}, ${f.host}, ${f.mobile}, ${f.email}, ${f.message}, ${f.design}, ${rb}, ${me.name})`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', 'staff', ${cur ? "party invitation updated" : "party invitation made"}, ${sql.json({ party: pid } as never)})`.catch(() => {});
    return { ok: true, ...(await view((await sql`select * from ama_os.party_invites where party_id = ${pid}`)[0])) };
  }
  if (!cur) return { ok: false, error: "Make the invitation first." };
  if (op === "send") { // the host's link by text and/or email
    if (!INVITE_SEND_ON) return { ok: false, error: "Party texts and emails to families are off until Mark OKs the wording. Copy the text and send it yourself for now." };
    const { sendSms, sendEmail } = await import("./send.ts"), t = hostTexts(cur), out: string[] = [];
    if (b.sms !== false) { const r = await sendSms(cur.host_mobile, t.sms); out.push("Text: " + r); if (r === "sent") await sql`update ama_os.party_invites set sms_at = now(), sent_by = ${me.name} where party_id = ${pid}`; }
    if (b.email !== false && s(cur.host_email)) { const r = await sendEmail(cur.host_mobile, cur.host_email, t.subject, t.email); out.push("Email: " + r); if (r === "sent") await sql`update ama_os.party_invites set email_at = now(), sent_by = ${me.name} where party_id = ${pid}`; }
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', 'staff', 'party invitation sent to host', ${sql.json({ party: pid, out } as never)})`.catch(() => {});
    return { ok: true, out, ...(await view((await sql`select * from ama_os.party_invites where party_id = ${pid}`)[0])) };
  }
  if (op === "design") { // pick one of the invitation designs (or '' for the plain AMA one)
    await sql`update ama_os.party_invites set design = ${designOf(b.design)}, updated_at = now() where party_id = ${pid}`;
    return { ok: true, ...(await view((await sql`select * from ama_os.party_invites where party_id = ${pid}`)[0])) };
  }
  if (op === "checkin") { const id = Number(b.id); await sql`update ama_os.party_guests set checked_in_at = ${b.undo ? null : new Date()}, checked_in_by = ${b.undo ? "" : me.name} where id = ${id} and party_id = ${pid}`; return { ok: true, ...(await view(cur)) }; }
  if (op === "signature") { const g = await sql`select signature, waiver, signed_at, parent from ama_os.party_guests where id = ${Number(b.id)} and party_id = ${pid}`; return g.length ? { ok: true, ...g[0] } : { ok: false, error: "Not found." }; }
  return { ok: false, error: "Unknown action." };
}
