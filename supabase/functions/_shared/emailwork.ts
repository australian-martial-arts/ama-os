// 10 Dec 2026 (Mark: "yes do all"): Email in AMA OS as a working queue, joined to AMA OS's own family data.
//  - the family panel beside each email (children, belts, classes, last class, open holds/cancellations/requests)
//  - every info@ email on the family's page
//  - an AI tag for each conversation (cancellation, hold, enquiry, billing...) and a one-line summary; filter the inbox by tag
//  - one-tap actions: log a cancellation or hold request (Requests received, as the hub does), book a trial (prefilled)
//  - AI drafts that use the family's real details; email templates (used only after Mark approves each one)
//  - "I'm handling this" / Done, private team notes, the "waiting for a reply" count on My Day, and an alert when one waits too long
// Nothing here sends an email by itself: every email is a person pressing Send.
import { sql } from "./amaos.ts";
import { key } from "./keys.ts";
import { g, hdr, GMAIL_BOX } from "./gmail.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
type Me = { name: string; first: string; role: string };
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";
export const TAGS: Record<string, string> = { cancel: "Cancellation", hold: "Hold", enquiry: "Enquiry / trial", billing: "Billing", classes: "Classes and gradings", events: "Parties and camps", staff: "Staff and jobs", supplier: "Suppliers and admin", spam: "Newsletters and spam", system: "Automatic emails", other: "Other" };
const NOT_WAITING = ["spam", "supplier", "system"];
// Senders and subjects that are never a person waiting for us: our own systems (GHL reminders, booking notices), Google, Amazon, banks, software.
const AUTO_FROM = /(no-?reply|do-?not-?reply|notifications?@|notify@|alerts?@|mailer-daemon|postmaster|bounce|news(letter)?@|marketing@|hello@mail|@lc\.train-ama\.com|@msgsndr|@gohighlevel|@leadconnectorhq|@email\.usercontent|@google\.com|@accounts\.google|@amazon\.|@stripe\.com|@xero|@deputy|@facebookmail|@zapier|@square|@calendly)/i;
const AUTO_SUBJ = /^(reminder: upcoming|new recommendation|new (trial|booking|lead|enquiry form|form submission)|appointment (booked|confirmed|cancelled|rescheduled)|your (receipt|invoice|statement|order)|ama daily team report|ama hub)/i;
export const decodeEnt = (t: string) => t.replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
// The alert when a family email has had no reply for a while. Off until Mark OKs the wording and who gets it.
export const EMAIL_ALERT = { on: false, hours: 4, to: [] as string[], title: "Email waiting for a reply", body: (who: string, h: number, subj: string) => `${who} has waited ${h} working hours for a reply: ${subj}` };

// An alert when a family (or anyone real) emails info@. Off until Mark OKs the wording and who gets it.
export const EMAIL_NEW_ALERT = { on: false, to: [] as string[], title: "New email to info@", body: (who: string, subj: string) => `${who}: ${subj}` };
const addrOf = (f: string) => (f.match(/<([^>]+)>/)?.[1] ?? f).trim().toLowerCase();
const nameOf = (f: string) => (f.match(/^\s*"?([^"<]*?)"?\s*</)?.[1] ?? "").trim() || addrOf(f);
const isUs = (f: string) => addrOf(f) === GMAIL_BOX;
/** 23 Dec 2026 (Tate: "why is this email in unread"): a conversation is unread only if a message AFTER AMA's last reply is unread. A reply sent
 *  from Gmail or the hub doesn't mark the family's email read in Gmail, so it used to stay in Unread although someone had answered it. */
export function threadUnread(ms: Row[]) {
  const live = ms.filter((m) => !((m.labelIds ?? []) as string[]).includes("DRAFT"));
  let i = live.length - 1; while (i >= 0 && !isUs(hdr(live[i], "From"))) i--;
  return live.slice(i + 1).some((m) => ((m.labelIds ?? []) as string[]).includes("UNREAD"));
}

async function ai(prompt: string, model = "claude-sonnet-5-5", max = 2500): Promise<string> {
  const k = await key("ANTHROPIC_API_KEY"); if (!k) throw new Error("No AI key set up.");
  const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: max, messages: [{ role: "user", content: prompt }] }) });
  const j = await r.json() as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
  if (!r.ok) throw new Error(j.error?.message ?? "The AI didn't answer.");
  return (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim();
}
const jsonIn = (t: string) => { const m = t.match(/[[{][\s\S]*[\]}]/); try { return m ? JSON.parse(m[0]) : null; } catch (_) { return null; } };

const hasUnread = (ms: Row[]) => ms.some((m) => ((m.labelIds ?? []) as string[]).includes("UNREAD"));
/** 29 Dec 2026 (Tate: "make it work like gmail works with reading emails"): read or unread in Gmail and in AMA OS's copy together, so the list is right
 *  straight away. "Mark as unread" sticks on an answered email until it is next opened. */
export async function setRead(ids: string[], read: boolean) {
  const ok: string[] = [];
  for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map((id) => g("/threads/" + encodeURIComponent(id) + "/modify", { method: "POST", body: JSON.stringify(read ? { removeLabelIds: ["UNREAD"] } : { addLabelIds: ["UNREAD"] }) }).then(() => { ok.push(id); }, () => {})));
  if (ok.length) await sql`update ama_os.email_threads set unread = ${!read}, hand_unread = ${!read} where id = any(${ok})`;
  return ok.length;
}

/** Save what a Gmail thread (metadata format) says into email_threads. */
export async function upsertThread(th: Row) {
  const ms = (th.messages ?? []) as Row[]; if (!ms.length) return null;
  // 23 Dec 2026: answered (AMA's reply is newest) but Gmail still has the family's email unread: mark it read in Gmail too, so Gmail's count agrees
  // (29 Dec 2026: unless someone pressed "Mark as unread" on it)
  const hand = hasUnread(ms) && !threadUnread(ms) && !!(await sql`select 1 from ama_os.email_threads where id = ${s(th.id)} and hand_unread`).length;
  if (!hand && !threadUnread(ms) && hasUnread(ms)) {
    try { await g("/threads/" + encodeURIComponent(s(th.id)) + "/modify", { method: "POST", body: JSON.stringify({ removeLabelIds: ["UNREAD"] }) }); for (const m of ms) m.labelIds = ((m.labelIds ?? []) as string[]).filter((x) => x !== "UNREAD"); } catch { /* the copy still says read */ }
  }
  const sent = ms.filter((m) => !((m.labelIds ?? []) as string[]).includes("DRAFT")); // 18 Dec 2026: a draft is not a reply
  const first = ms[0], last = sent[sent.length - 1] ?? ms[ms.length - 1], other = ms.find((m) => !isUs(hdr(m, "From"))) ?? first;
  const fromH = isUs(hdr(other, "From")) ? hdr(other, "To") : hdr(other, "From");
  const labels = new Set(ms.flatMap((m) => (m.labelIds ?? []) as string[]));
  const v = { id: s(th.id), subject: hdr(first, "Subject") || "(no subject)", from_addr: addrOf(fromH), from_name: nameOf(fromH), snippet: decodeEnt(s(last.snippet)).slice(0, 300), n: sent.length || ms.length,
    last_at: new Date(Number(last.internalDate) || Date.now()), last_in: !isUs(hdr(last, "From")), unread: hand || threadUnread(ms),
    in_inbox: labels.has("INBOX"), hist: s(th.historyId), starred: labels.has("STARRED") };
  await sql`insert into ama_os.email_threads (id, subject, from_addr, from_name, snippet, n, last_at, last_in, unread, in_inbox, hist, starred, updated_at)
    values (${v.id}, ${v.subject}, ${v.from_addr}, ${v.from_name}, ${v.snippet}, ${v.n}, ${v.last_at}, ${v.last_in}, ${v.unread}, ${v.in_inbox}, ${v.hist}, ${v.starred}, now())
    on conflict (id) do update set subject = excluded.subject, from_addr = excluded.from_addr, from_name = excluded.from_name, snippet = excluded.snippet, n = excluded.n, last_at = excluded.last_at,
      last_in = excluded.last_in and coalesce(ama_os.email_threads.ext_reply_at, 'epoch') < excluded.last_at, unread = excluded.unread, hand_unread = ama_os.email_threads.hand_unread and excluded.unread, in_inbox = excluded.in_inbox, hist = excluded.hist, starred = excluded.starred, updated_at = now(),
      fam_checked = case when excluded.from_addr <> ama_os.email_threads.from_addr then false else ama_os.email_threads.fam_checked end,
      status = case when ama_os.email_threads.status = 'done' and excluded.last_in and excluded.last_at > coalesce(ama_os.email_threads.done_at, 'epoch') then 'open' else ama_os.email_threads.status end,
      alerted_at = case when excluded.last_at > coalesce(ama_os.email_threads.last_at, 'epoch') then null else ama_os.email_threads.alerted_at end`;
  if (AUTO_FROM.test(v.from_addr) || AUTO_SUBJ.test(v.subject)) await sql`update ama_os.email_threads set tag = 'system', tag_n = n, summary = case when summary = '' then 'Automatic email' else summary end where id = ${v.id} and (tag = '' or tag_n <> n)`;
  return v;
}

/** AI tags + one-line summaries for conversations that don't have one yet (or have grown since). */
export async function tagThreads(ids?: string[]) {
  const rows = ids?.length
    ? await sql`select id, subject, from_name, from_addr, snippet, n from ama_os.email_threads where id in ${sql(ids)} and (tag = '' or tag_n <> n) limit 30`
    : await sql`select id, subject, from_name, from_addr, snippet, n from ama_os.email_threads where in_inbox and (tag = '' or tag_n <> n) order by last_at desc limit 30`;
  if (!rows.length) return 0;
  const list = rows.map((r, i) => `${i}. From: ${s(r.from_name)} <${s(r.from_addr)}>\nSubject: ${s(r.subject)}\nLatest: ${s(r.snippet).slice(0, 240)}`).join("\n\n");
  const t = await ai("Sort these emails to the front desk of Australian Martial Arts (a family martial arts school in Sydney). For each, give a tag and a summary of 12 words or fewer.\n" +
    "Tags: cancel (a family wants to cancel or stop), hold (pause/hold a membership, holiday, injury break), enquiry (new family asking about classes or a trial), billing (payments, invoices, direct debits, refunds), " +
    "classes (class times, make-ups, absences, belts, gradings including missing a grading, uniforms for current students), events (only birthday parties, holiday camps and Parents' Night Out; a grading is never an event), staff (job applications, staff matters), supplier (suppliers, accounts, councils, software, business admin), " +
    "system (automatic emails: AMA's own trial reminders, booking or recommendation notices, reports, and notifications from Google, Amazon, banks or software), spam (newsletters, marketing), other.\nAnswer with JSON only: [{\"i\":0,\"tag\":\"...\",\"summary\":\"...\"}]\n\n" + list, "claude-sonnet-5-5", 3000);
  const out = (jsonIn(t) ?? []) as { i: number; tag: string; summary: string }[];
  for (const o of out) { const r = rows[Number(o.i)]; if (!r) continue; const tag = TAGS[o.tag] ? o.tag : "other";
    await sql`update ama_os.email_threads set tag = ${tag}, tag_n = ${Number(r.n)}, summary = ${s(o.summary).slice(0, 160)} where id = ${s(r.id)}`; }
  return out.length;
}

/** Working hours (Mon to Sat, 9am to 6pm Sydney) between two times. */
function workHours(from: Date, to: Date) {
  let n = 0; const step = 15 * 60000; const f = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", hour: "numeric", hour12: false });
  for (let t = Math.max(from.getTime(), to.getTime() - 7 * 864e5); t < to.getTime(); t += step) {
    const p = f.formatToParts(new Date(t)), wd = p.find((x) => x.type === "weekday")?.value, h = Number(p.find((x) => x.type === "hour")?.value);
    if (wd !== "Sun" && h >= 9 && h < 18) n += 0.25;
  }
  return Math.floor(n);
}

/** Brings AMA OS's copy of the inbox up to date with Gmail (only conversations that changed are read again), then tags and labels new ones. */
export async function emailSync(max = 100) {
  if (!(await sql`select 1 from ama_os.connections where name = 'GMAIL_REFRESH'`).length) return { ok: true, skipped: "not connected", changed: 0, fresh: [] as string[] };
  const L = await g("/threads?maxResults=" + max + "&q=" + encodeURIComponent("in:inbox")), T = (L.threads ?? []) as Row[];
  const have = new Map((await sql`select id, hist from ama_os.email_threads where id in ${sql(T.length ? T.map((t) => s(t.id)) : ["-"])}`).map((r) => [s(r.id), s(r.hist)]));
  const todo = T.filter((t) => have.get(s(t.id)) !== s(t.historyId)), fresh: string[] = [];
  for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(async (t) => {
    if (!have.has(s(t.id))) fresh.push(s(t.id));
    const th = await g("/threads/" + s(t.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject"); await upsertThread(th); }));
  let gone = 0;
  if (max >= 100 || T.length < max) { const ids = T.map((t) => s(t.id)); gone = (await sql`update ama_os.email_threads set in_inbox = false where in_inbox and not (id = any(${ids})) returning id`).length; }
  const tagged = await tagThreads().catch((e) => { console.log("email tag " + String(e).slice(0, 120)); return 0; });
  await labelFamilies().catch((e) => console.log("email fam " + String(e).slice(0, 120)));
  return { ok: true, inbox: T.length, changed: todo.length + gone, fresh, tagged };
}

/** The family name and "Member, Marrickville" / "Trial family" / "New enquiry" label for each conversation (from AMA OS's copy of the hub's tabs). */
async function labelFamilies() {
  const rows = await sql`select id, from_addr, tag from ama_os.email_threads where not fam_checked and in_inbox order by last_at desc limit 60`;
  for (const r of rows) {
    const e = s(r.from_addr).toLowerCase(); let name = "", label = "", key = "";
    if (e && e !== GMAIL_BOX && !AUTO_FROM.test(e)) {
      const m = await sql`select m.source, m.data from ama_os.mirror m where m.source in ('Enrolments', 'EFC parents', 'Trial follow-up', 'Parties', 'Cancellations', 'Holds', 'Requests received')
        and exists (select 1 from jsonb_each_text(m.data) x where x.key ilike '%email%' and lower(trim(x.value)) = ${e}) limit 12`;
      const src = new Set(m.map((x) => s(x.source))), d = (m.find((x) => ["Enrolments", "EFC parents"].includes(s(x.source))) ?? m[0])?.data as Row | undefined;
      if (d) {
        name = (s(d["Parent first name"]) + " " + s(d["Parent last name"])).trim() || s(d["Account holder"] || d["Parent name"] || d["Parent"] || d["From"]);
        const school = s(d["Location"] || d["School"]).trim();
        for (const [k, v] of Object.entries(d)) { if (!/mobile|phone/i.test(k)) continue; const dg = s(v).replace(/\D/g, ""); if (dg.length >= 9) { key = dg.slice(-9); break; } }
        label = src.has("Enrolments") || src.has("EFC parents") ? "Member" + (school ? ", " + school : "") : src.has("Trial follow-up") ? "Trial family" + (school ? ", " + school : "") : src.has("Parties") ? "Party booking" : "Known to AMA";
      } else if (s(r.tag) === "enquiry") label = "New enquiry";
    }
    await sql`update ama_os.email_threads set fam_checked = true, fam_name = ${name}, fam_label = ${label}, fam_key = ${key} where id = ${s(r.id)}`;
  }
}

/** 18 Dec 2026 (Tate: "some people under waiting for reply have already been replied to"): staff often answer an email from GHL (an email or a text),
 * with a call, or in a new Gmail email. Any of those after the family's last email counts as a reply, until the family writes again. */
const OUT_TYPE = /EMAIL|SMS|FACEBOOK|INSTAGRAM|WHATSAPP|LIVE_CHAT|GMB/i, AUTO_SRC = /workflow|campaign|bulk|automation|trigger|drip|sequence/i;
export async function repliedElsewhere(deadline = Date.now() + 40000, ids?: string[]) {
  const rows = ids?.length
    ? await sql`select id, from_addr, last_at from ama_os.email_threads where id = any(${ids}) and last_in`
    : await sql`select id, from_addr, last_at from ama_os.email_threads where in_inbox and status = 'open' and last_in and not (tag = any(${NOT_WAITING})) and from_addr <> ''
        and coalesce(ext_checked_at, 'epoch') < now() - interval '10 minutes' order by ext_checked_at asc nulls first, last_at desc limit 30`;
  const { ghl } = await import("./ghl.ts"); const LOC = "mJHWOMMUzCTf7U6UVESA";
  let checked = 0, found = 0;
  for (const r of rows) {
    if (Date.now() > deadline) break;
    const e = s(r.from_addr).toLowerCase(), since = new Date(r.last_at as string).getTime(); let at = 0, via = "", by = "";
    const take = (t: number, v: string, b = "") => { if (t > since && (!at || t < at)) { at = t; via = v; by = b; } };
    try {
      if (e === GMAIL_BOX || AUTO_FROM.test(e) || /@(.*\.)?(australianmartialarts\.com\.au|train-ama\.com|aquilamailservice\.net)$/.test(e)) { await sql`update ama_os.email_threads set ext_checked_at = now() where id = ${s(r.id)}`; continue; } // our own and system addresses: only a reply in the conversation counts
      const gm = await sql`select min(last_at) as at from ama_os.email_threads where from_addr = ${e} and id <> ${s(r.id)} and not last_in and last_at > ${r.last_at as string}`;
      if (gm[0]?.at) take(new Date(gm[0].at as string).getTime(), "email");
      {
        const q = await ghl("/contacts/search/duplicate", { locationId: LOC, email: e }).catch(() => ({})) as Row, cid = s((q.contact as Row)?.id);
        if (cid) {
          const c = await sql`select min(at) as at, (array_agg(by_name order by at))[1] as by from ama_os.calls where contact_id = ${cid} and dir = 'out' and duration > 0 and at > ${r.last_at as string}`;
          if (c[0]?.at) take(new Date(c[0].at as string).getTime(), "call", s(c[0].by));
          const cs = await ghl("/conversations/search", { locationId: LOC, contactId: cid }) as Row;
          for (const cv of ((cs.conversations ?? []) as Row[]).slice(0, 3)) {
            const lm = Number(cv.lastMessageDate) || Date.parse(s(cv.lastMessageDate)) || 0; if (lm <= since) continue;
            const j = await ghl("/conversations/" + s(cv.id) + "/messages", { limit: 60 }) as Row, M = (j.messages ?? {}) as Row;
            for (const m of (Array.isArray(M) ? M : (M.messages ?? [])) as Row[]) {
              const t = s(m.messageType || m.type), when = Date.parse(s(m.dateAdded)) || 0;
              if (/in/i.test(s(m.direction)) || !OUT_TYPE.test(t) || AUTO_SRC.test(s(m.source)) || when <= since) continue;
              let who = "";
              if (!s(m.userId)) { // sent by a system, not a person in GHL: counts only when a staff member sent it from AMA OS (automatic texts and emails don't)
                const st = await sql`select by_name from ama_os.sms_messages where id = ${s(m.id)} and not auto and by_name <> ''`; if (!st.length) continue; who = s(st[0].by_name); }
              take(when, /EMAIL/i.test(t) ? "GHL email" : /SMS/i.test(t) ? "text" : "message", who);
            }
          }
        }
      }
    } catch (err) { console.log("email elsewhere " + String(err).slice(0, 120)); continue; }
    checked++;
    if (at) { found++;
      await sql`update ama_os.email_threads set ext_checked_at = now(), ext_reply_at = ${new Date(at)}, ext_reply_via = ${via}, ext_reply_by = ${by},
        last_in = case when last_at < ${new Date(at)} then false else last_in end where id = ${s(r.id)}`;
      // 29 Dec 2026 (Tate: "replied to but are in unread"): answered in writing somewhere else, so it's read too. A call alone leaves it unread; so does "Mark as unread".
      if (via !== "call" && (await sql`select 1 from ama_os.email_threads where id = ${s(r.id)} and unread and not hand_unread`).length) await setRead([s(r.id)], true); }
    else await sql`update ama_os.email_threads set ext_checked_at = now() where id = ${s(r.id)}`;
  }
  return { checked, found };
}

/** The timer (every 5 minutes): sync, archive our own automatic emails after a day, write suggested replies ahead, alerts (off until Mark OKs). */
export async function emailScan() {
  const r = await emailSync(100) as Row; if (r.skipped) return r;
  // 21 Dec 2026: the names in Google's "left a review" emails, once an hour (_shared/reviews.ts)
  await import("./reviews.ts").then((m) => m.reviewScan()).catch((e) => console.log("reviews " + String(e).slice(0, 120)));
  // Our own automatic emails (trial reminders, recommendation notices) are copies of what was already sent: archived after a day. Nothing is deleted.
  const old = await sql`select id from ama_os.email_threads where in_inbox and tag = 'system' and last_at < now() - interval '1 day' limit 40`;
  for (const x of old) { await g("/threads/" + s(x.id) + "/modify", { method: "POST", body: JSON.stringify({ removeLabelIds: ["INBOX"] }) }).catch(() => {}); await sql`update ama_os.email_threads set in_inbox = false where id = ${s(x.id)}`; }
  const elsewhere = await repliedElsewhere(Date.now() + 25000).catch((e) => { console.log("email elsewhere " + String(e).slice(0, 120)); return null; });
  // Suggested replies and quick replies, written ahead for emails waiting for a reply (a few each run).
  let ahead = 0; const t0 = Date.now();
  const wait = await sql`select id, n, from_addr from ama_os.email_threads where in_inbox and status = 'open' and last_in and tag <> '' and not (tag = any(${NOT_WAITING})) order by last_at desc limit 12`;
  for (const w of wait) { if (Date.now() - t0 > 70000 || ahead >= 3) break;
    const has = await sql`select 1 from ama_os.cache where key = ${"em_sug_" + s(w.id) + "_" + Number(w.n)}`; if (has.length) continue;
    try { const fam = await familyByEmail(s(w.from_addr)).catch(() => null); await insight(s(w.id), fam);
      const { gmail } = await import("./gmail.ts"); await suggested({ name: "", first: "", role: "" }, s(w.id), () => gmail({ name: "{staff}", first: "", role: "" }, { op: "draft", id: w.id })); ahead++; } catch (e) { console.log("email ahead " + String(e).slice(0, 100)); } }
  let alerted = 0;
  const { notify } = await import("./push.ts");
  if (EMAIL_ALERT.on && EMAIL_ALERT.to.length) {
    const w = await sql`select id, subject, from_name, last_at from ama_os.email_threads where in_inbox and status = 'open' and last_in and alerted_at is null and not (tag = any(${NOT_WAITING})) and last_at < now() - interval '1 hour'`;
    for (const x of w) { const h = workHours(new Date(x.last_at as string), new Date()); if (h < EMAIL_ALERT.hours) continue;
      await notify(EMAIL_ALERT.to, { title: EMAIL_ALERT.title, body: EMAIL_ALERT.body(s(x.from_name), h, s(x.subject)), url: "/#/email", tag: "email-wait-" + s(x.id) });
      await sql`update ama_os.email_threads set alerted_at = now() where id = ${s(x.id)}`; alerted++; }
  }
  const fresh = (r.fresh as string[]) || [];
  if (EMAIL_NEW_ALERT.on && EMAIL_NEW_ALERT.to.length && fresh.length) {
    const f = await sql`select id, subject, from_name, fam_name from ama_os.email_threads where id = any(${fresh}) and last_in and not (tag = any(${NOT_WAITING}))`;
    for (const x of f) await notify(EMAIL_NEW_ALERT.to, { title: EMAIL_NEW_ALERT.title, body: EMAIL_NEW_ALERT.body(s(x.fam_name) || s(x.from_name), s(x.subject)), url: "/#/email", tag: "email-new-" + s(x.id) });
  }
  return { ...r, archived: old.length, ahead, alerted, elsewhere };
}

/** The family an email address belongs to, as AMA OS's family page sees it. */
export async function familyByEmail(email: string) {
  const e = email.toLowerCase().trim(); if (!e || e === GMAIL_BOX) return null;
  const r = await sql`select m.source, m.data from ama_os.mirror m where m.source in ('EFC parents', 'Enrolments', 'Requests received', 'Cancellations', 'Holds', 'Trial follow-up', 'Parties', 'Membership changes')
    and exists (select 1 from jsonb_each_text(m.data) x where x.key ilike '%email%' and lower(trim(x.value)) = ${e}) limit 20`;
  let m9 = "";
  for (const x of r) { const d = x.data as Row; for (const [k, v] of Object.entries(d)) { if (!/mobile|phone/i.test(k)) continue; const dg = s(v).replace(/\D/g, ""); if (dg.length >= 9) { m9 = dg.slice(-9); break; } } if (m9) break; }
  if (!m9) return null;
  const { familyGet } = await import("./family.ts"); const { tab } = await import("./wave1.ts");
  const f = await familyGet({ key: m9 }, tab as never, false).catch(() => null) as Row | null;
  if (!f || !f.ok) return null;
  const now = Date.now(), DAY = 864e5, need: string[] = [];
  for (const ev of ((f.events as Row[]) || [])) { const tx = s(ev.text), st = (/\(([^)]+)\)/.exec(tx) || [])[1] || "", t = Number(ev.t) || 0;
    if (ev.area === "Hold" && /^Hold /.test(tx) && !/declined|withdrawn|cancel/i.test(st) && now - t < 120 * DAY) need.push("Hold: " + tx);
    if (ev.area === "Cancel" && /^Cancellation /.test(tx) && now - t < 90 * DAY && !/withdrawn|saved|stayed|declined|closed/i.test(st)) need.push("Cancellation: " + tx);
    if (/^Request \(/.test(tx) && now - t < 30 * DAY) { const rs = tx.split(" · ").pop() || ""; if (!/done|closed|logged|handled|replied|actioned|spam/i.test(rs)) need.push(tx); } }
  ((f.trials as Row[]) || []).forEach((t) => { if (Number(t.t) > now) need.push("Trial booked " + s(t.date) + ": " + s(t.child) + (t.cls ? ", " + s(t.cls) : "") + (t.loc ? " at " + s(t.loc) : "")); });
  return { key: m9, mobile: "0" + m9, title: s(f.title), email: s(f.email) || e, school: s(f.school),
    students: ((f.students as Row[]) || []).slice(0, 6).map((x) => ({ name: s(x.name), belt: s(x.belt), program: s(x.program || x.pkg), school: s(x.school), last: s(x.last), lastMonth: s(x.lastMonth), joined: s(x.joined), trial: !!x.trial })),
    need: need.slice(0, 6), recent: ((f.events as Row[]) || []).slice(0, 5).map((x) => ({ when: s(x.when), area: s(x.area), text: s(x.text).slice(0, 200) })) };
}
const famText = (f: Row | null) => !f ? "No AMA family record matches this email address." :
  "AMA family: " + s(f.title) + " (mobile " + s(f.mobile) + (f.school ? ", " + s(f.school) : "") + ")\nChildren:\n" + ((f.students as Row[]) || []).map((x) => "- " + s(x.name) + (x.trial ? " (trial)" : "") + [x.belt && "belt " + s(x.belt), x.program && s(x.program), x.school && s(x.school), x.last && "last class " + s(x.last)].filter(Boolean).map((y) => ", " + y).join("")).join("\n") +
  (((f.need as string[]) || []).length ? "\nOpen right now:\n" + (f.need as string[]).map((n) => "- " + n).join("\n") : "") +
  (((f.recent as Row[]) || []).length ? "\nRecent history:\n" + (f.recent as Row[]).map((r) => "- " + s(r.when) + " " + s(r.area) + ": " + s(r.text)).join("\n") : "");

export const AMA_FACTS = "AMA facts you may rely on: five schools (Marrickville, Sydenham, Concord, Auburn, Sylvania). New families start with a free trial class. " +
  "Cancellations need 30 days' notice and a short cancellation form that AMA emails to sign. Holds are set up with a short hold form; payments pause during the hold. " +
  "Anything else (prices, dates, class times, gradings, refunds, discounts) you must not state: write [check: ...] so staff fill it in.";

/** Thread text for the AI (newest last). */
async function threadText(id: string) {
  const th = await g("/threads/" + encodeURIComponent(id) + "?format=full"), ms = (th.messages ?? []) as Row[];
  const { parts } = await import("./gmail.ts");
  return ms.slice(-6).map((m) => { const o = { text: "", html: "", files: [] as Row[] }; parts(m.payload as Row, o);
    return "From: " + hdr(m, "From") + "\nSubject: " + hdr(m, "Subject") + "\n" + (o.text || o.html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\n>.*$/gs, "").replace(/\s{3,}/g, "\n\n").slice(0, 2500); }).join("\n\n---\n\n");
}

/** What this conversation is about and what to do (cached per conversation size). */
async function insight(id: string, fam: Row | null) {
  const n = Number((await sql`select n from ama_os.email_threads where id = ${id}`)[0]?.n) || 0, ck = "em_ins5_" + id + "_" + n;
  const c = await sql`select data from ama_os.cache where key = ${ck}`; if (c.length) return c[0].data as Row;
  const t = await ai("You help the front desk of Australian Martial Arts (AMA), a family martial arts school in Sydney. Read this email conversation and the family's AMA record.\n" +
    "Answer with JSON only: {\"tag\": one of cancel|hold|enquiry|billing|classes (class times, absences, belts, gradings, uniforms)|events (only parties, holiday camps, Parents' Night Out)|staff|supplier|system|spam|other, \"summary\": \"what they want, 20 words or fewer\", " +
    "\"action\": one of cancel|hold|trial|none (cancel = they ask to cancel; hold = they ask to pause; trial = a new family who should book a trial), \"students\": \"children named, comma separated\", \"school\": \"AMA school if known\", " +
    "\"from\": \"the parent's full name\", \"mobile\": \"their mobile if written\", \"request\": \"for cancel/hold: one line to log, e.g. Cancel Ava and Leo from end of term, moving house\", " +
    "\"facts\": {for a new family: \"age\": \"child's age if given\", \"days\": \"days or times they prefer\", \"experience\": \"any martial arts before\", \"goals\": \"what they hope for (confidence, fitness...)\", \"school\": \"one of Marrickville, Sydenham, Concord, Auburn, Sylvania if clear\"; omit what isn't said}, " +
    "\"party\": {only for a birthday party enquiry: \"child\", \"turning\", \"kids\" (number), \"date\" (as written), \"school\"}, " +
    "\"private\": {only for a private lesson enquiry: \"student\", \"instructor\" (if named), \"times\" (as written)}, " +
    "\"go\": [AMA systems this email needs, from: trials, close (recommendation/joining), parties, privates (private lessons), camp (holiday camp), pno (Parents' Night Out), holds, cancels, grading, shop, referrals; empty if none], " +
    "\"quick\": [up to 3 short replies staff could send as they are, each {\"label\": \"3 to 5 words\", \"text\": \"the reply: Hi <first name>, then 1 to 3 short sentences, no sign-off\"}; only facts the email or the family record give; [check: ...] for anything staff must fill in; none for automatic emails or spam]}\n\n" + famText(fam) + "\n\nThe conversation:\n\n" + await threadText(id), "claude-sonnet-5-5", 2500);
  const o0 = jsonIn(t) as Row | null; if (!o0 || !o0.tag) throw new Error("The AI's answer was cut short. Open the email again."); const o = o0; if (!TAGS[s(o.tag)]) o.tag = "other";
  await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(o as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await sql`update ama_os.email_threads set tag = ${s(o.tag)}, tag_n = n, summary = ${s(o.summary).slice(0, 160)} where id = ${id}`;
  return o;
}

/** What the list shows beside each conversation. */
function metaOf(x: Row, me: Me) {
  const rp = s(x.replying_by) && x.replying_at && Date.now() - new Date(x.replying_at as string).getTime() < 90000 && s(x.replying_by) !== me.name ? s(x.replying_by) : "";
  return { tag: s(x.tag), summary: s(x.summary), handler: s(x.handler), status: s(x.status), waiting: !!x.last_in, fam: s(x.fam_name), label: s(x.fam_label), famKey: s(x.fam_key), replying: rp,
    draft: s(x.draft_by) && s(x.draft_by) === me.name ? "you" : s(x.draft_by), answered: !x.last_in && x.ext_reply_at && new Date(x.ext_reply_at as string) >= new Date(x.last_at as string) ? s(x.ext_reply_via) : "" };
}
const canTpl = (me: Me) => me.first === "mark" || me.first === "tate";

export async function emailWork(me: Me, b: Row): Promise<Row | null> {
  const op = s(b.op), id = s(b.id);
  if (op === "polish") { // 27 Dec 2026 (Tate: "have this add a polish feature"): tidy what the staff member wrote. Nothing sends: they read it, change it if they like, press Send.
    const text = s(b.text).trim().slice(0, 6000), sms = !!b.sms, to = s(b.to).split(/\s+/)[0].slice(0, 40), by = s(me.first || me.name).split(/\s+/)[0];
    if (text.length < 3) return { ok: false, error: "Write your reply first." };
    const k = await key("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key is set up." };
    const system = "You polish a reply that a staff member at AMA (Australian Martial Arts, a martial arts school for kids and adults in Sydney) wrote to a family" + (sms ? " as a text message" : " as an email") + ". " +
      "Fix spelling, grammar and punctuation and make it read clearly, warmly and professionally, like a friendly front-desk team member: never stiff or salesy. Australian English. " +
      "Keep every fact, amount, date, name and promise exactly as written; do not add new facts, times, prices, promises or links. Keep it about the same length. Plain characters only, no emoji. " +
      (sms ? "Keep it short enough for a text (640 characters at most). " : "Keep the greeting and sign-off if there are any; if there is no greeting, start with 'Hi " + (to || "there") + ",'. Do not add a signature block. ") +
      "Reply with the polished text only: no preamble, no quotes, no explanation.";
    const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(30000),
      headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1500, system, messages: [{ role: "user", content: text }] }) });
    const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
    if (!r.ok) return { ok: false, error: "The AI couldn't polish it just now." + (by ? "" : "") };
    const out = (j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").trim().replace(/^["“]|["”]$/g, "");
    return out ? { ok: true, text: sms ? out.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, "") : out } : { ok: false, error: "The AI didn't answer." };
  }
  if (op === "meta") { // tags, who is handling, done, notes count, for the conversations on screen
    const ids = ((b.ids ?? []) as string[]).map(s).slice(0, 60); if (!ids.length) return { ok: true, meta: {} };
    const r = await sql`select t.*, (select count(*) from ama_os.email_notes n where n.thread_id = t.id)::int as notes, (select d.by from ama_os.email_drafts d where d.thread_id = t.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads t where t.id in ${sql(ids)}`;
    return { ok: true, meta: Object.fromEntries(r.map((x) => [s(x.id), { ...metaOf(x, me), notes: Number(x.notes) }])), tags: TAGS };
  }
  // 21 Dec 2026 (Tate: "all holds should go into mady inbox, and also team"): every open email tagged Hold also shows in Mady's My inbox;
  // it stays in Team inbox for everyone (nothing is given to her, so the handler doesn't change)
  function holdsMine(m: { name: string }) { return /^mady\b/i.test(String(m.name || "")); }
  if (op === "queue") { // a tag, or "waiting": straight from AMA OS's copy (kept fresh every 5 minutes)
    const tg = s(b.tag), mine = s(b.who) === "me";
    const r = tg === "families" ? await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox and not (tag = any(${NOT_WAITING})) order by last_at desc limit 100`
      : tg === "inbox" ? await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox order by unread desc, last_at desc limit 100`
      : tg === "waiting"
      ? await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox and status = 'open' and last_in and not (tag = any(${NOT_WAITING})) order by last_at asc limit 80`
      : mine ? await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox and status = 'open' and (handler = ${me.name} or (${holdsMine(me)} and tag = 'hold')) order by last_at desc limit 80`
      : tg === "team" ? await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox and status = 'open' and handler = '' and not (tag = any(${NOT_WAITING})) order by last_at desc limit 100` // 16 Dec 2026: not given to anyone yet
      : await sql`select *, (select d.by from ama_os.email_drafts d where d.thread_id = email_threads.id order by d.updated_at desc limit 1) as draft_by from ama_os.email_threads where in_inbox and tag = ${tg} order by last_at desc limit 80`;
    return { ok: true, items: r.map((x) => ({ id: s(x.id), subject: s(x.subject), from: s(x.from_name) + " <" + s(x.from_addr) + ">", to: "", at: new Date(x.last_at as string).getTime(), snippet: s(x.snippet), n: Number(x.n), unread: !!x.unread, starred: !!x.starred,
      meta: metaOf(x, me) })), tags: TAGS };
  }
  if (op === "sync") { const r = await emailSync(Number(b.max) || 50) as Row; return { ok: true, changed: Number(r.changed) || 0 }; }
  if (op === "bulk") { // several at once: archive, done or mark read
    const ids = ((b.ids ?? []) as string[]).map(s).filter(Boolean).slice(0, 100), a = s(b.action); if (!ids.length) return { ok: false, error: "Pick some emails first." };
    if (a === "read" || a === "unread") { const n = await setRead(ids, a === "read"); if (!n) return { ok: false, error: "Gmail didn't take it. Try again." }; }
    const lab = { removeLabelIds: ["INBOX", ...(a === "done" ? ["UNREAD"] : [])] };
    if (a !== "read" && a !== "unread") for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map((id) => g("/threads/" + encodeURIComponent(id) + "/modify", { method: "POST", body: JSON.stringify(lab) }).catch(() => null)));
    if (a === "done") await sql`update ama_os.email_threads set status = 'done', done_by = ${me.name}, done_at = now(), in_inbox = false, unread = false, hand_unread = false where id = any(${ids})`;
    else if (a === "archive") await sql`update ama_os.email_threads set in_inbox = false where id = any(${ids})`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', ${me.role}, ${"email bulk " + a}, ${sql.json({ n: ids.length } as never)})`.catch(() => {});
    return { ok: true, n: ids.length };
  }
  if (op === "replying") { // "Busra is replying": set while someone has the reply box open (refreshed every 30 seconds)
    await sql`update ama_os.email_threads set replying_by = ${b.on ? me.name : ""}, replying_at = ${b.on ? new Date() : null} where id = ${id} and (${!!b.on} or replying_by = ${me.name})`; return { ok: true };
  }
  if (op === "draftsave") { // saved as you type: AMA OS keeps it (with who started it) and so does Gmail's Drafts folder in info@
    const did = Number(b.draftId) || 0, f = { to: s(b.to), cc: s(b.cc), subject: s(b.subject), body: s(b.body), html: s(b.html).slice(0, 200000), threadId: s(b.threadId), inReplyTo: s(b.inReplyTo), refs: s(b.refs) };
    let row = did ? (await sql`select * from ama_os.email_drafts where id = ${did}`)[0] : null;
    if (!row && f.threadId) row = (await sql`select * from ama_os.email_drafts where thread_id = ${f.threadId} and by = ${me.name} order by updated_at desc limit 1`)[0] ?? null;
    if (row) await sql`update ama_os.email_drafts set to_addr = ${f.to}, cc = ${f.cc}, subject = ${f.subject}, body = ${f.body}, html = ${f.html}, in_reply_to = ${f.inReplyTo}, refs = ${f.refs}, updated_at = now() where id = ${Number(row.id)}`;
    else row = (await sql`insert into ama_os.email_drafts (thread_id, by, to_addr, cc, subject, body, html, in_reply_to, refs) values (${f.threadId}, ${me.name}, ${f.to}, ${f.cc}, ${f.subject}, ${f.body}, ${f.html}, ${f.inReplyTo}, ${f.refs}) returning *`)[0];
    const { buildRaw } = await import("./gmail.ts"), raw = buildRaw({ ...f, files: [] });
    if (typeof raw === "string") { // mirror into Gmail's Drafts (best effort; AMA OS's copy is what the screen uses)
      const msg = { message: { raw, ...(f.threadId ? { threadId: f.threadId } : {}) } }, gid = s(row.gmail_id);
      const r = gid ? await g("/drafts/" + encodeURIComponent(gid), { method: "PUT", body: JSON.stringify({ id: gid, ...msg }) }).catch(() => null) : null;
      const nr = r ?? await g("/drafts", { method: "POST", body: JSON.stringify(msg) }).catch(() => null);
      if (nr && s(nr.id) && s(nr.id) !== gid) await sql`update ama_os.email_drafts set gmail_id = ${s(nr.id)} where id = ${Number(row.id)}`;
    }
    return { ok: true, draftId: Number(row.id), at: Date.now() };
  }
  if (op === "drafts") { // the Drafts list (everyone's, newest first)
    const r = await sql`select d.*, t.subject as t_subject, t.from_name, t.fam_name from ama_os.email_drafts d left join ama_os.email_threads t on t.id = d.thread_id order by d.updated_at desc limit 80`;
    return { ok: true, items: r.map((x) => ({ id: s(x.thread_id) || "draft:" + s(x.id), draftId: Number(x.id), threadId: s(x.thread_id), subject: s(x.subject) || s(x.t_subject) || "(no subject)", from: "Draft by " + s(x.by),
      to: s(x.to_addr), at: new Date(x.updated_at as string).getTime(), snippet: (s(x.fam_name) || s(x.from_name) ? "To " + (s(x.fam_name) || s(x.from_name)) + ": " : "") + s(x.body).replace(/\s+/g, " ").slice(0, 160), n: 1, unread: false, starred: false, draft: true, by: s(x.by), mine: s(x.by) === me.name,
      meta: { tag: "", summary: "", handler: "", status: "", waiting: false } })) };
  }
  if (op === "draftget") { // the draft for one email: yours first, then anyone else's
    const r = await sql`select * from ama_os.email_drafts where thread_id = ${s(b.threadId)} order by (by = ${me.name}) desc, updated_at desc limit 1`;
    const x = r[0]; if (!x) return { ok: true, draft: null };
    return { ok: true, draft: { draftId: Number(x.id), by: s(x.by), mine: s(x.by) === me.name, at: new Date(x.updated_at as string).getTime(), to: s(x.to_addr), cc: s(x.cc), subject: s(x.subject), body: s(x.body), html: s(x.html), threadId: s(x.thread_id), inReplyTo: s(x.in_reply_to), refs: s(x.refs) } };
  }
  if (op === "draftbyid") { const x = (await sql`select * from ama_os.email_drafts where id = ${Number(b.draftId) || 0}`)[0]; if (!x) return { ok: false, error: "That draft has gone (sent or discarded)." };
    return { ok: true, draft: { draftId: Number(x.id), by: s(x.by), mine: s(x.by) === me.name, at: new Date(x.updated_at as string).getTime(), to: s(x.to_addr), cc: s(x.cc), subject: s(x.subject), body: s(x.body), html: s(x.html), threadId: s(x.thread_id), inReplyTo: s(x.in_reply_to), refs: s(x.refs) } }; }
  if (op === "draftdel") { await draftDelete(String(Number(b.draftId) || 0)); return { ok: true }; }
  if (op === "counts") { // My Day and the tag chips
    const w = await sql`select count(*)::int as n, min(last_at) as oldest from ama_os.email_threads where in_inbox and status = 'open' and last_in and not (tag = any(${NOT_WAITING}))`;
    const t = await sql`select tag, count(*)::int as n from ama_os.email_threads where in_inbox and status = 'open' and tag <> '' group by tag`;
    const mine = await sql`select count(*)::int as n from ama_os.email_threads where in_inbox and status = 'open' and (handler = ${me.name} or (${holdsMine(me)} and tag = 'hold'))`;
    const team = await sql`select count(*)::int as n from ama_os.email_threads where in_inbox and status = 'open' and handler = '' and unread and not (tag = any(${NOT_WAITING}))`;
    const scan = await sql`select max(updated_at) as at from ama_os.email_threads`;
    const dr = await sql`select count(*)::int as n from ama_os.email_drafts`;
    // 15 Dec 2026 (Mark): how many are unread (Gmail's own count for the inbox), and how many waiting for a reply are already read
    const wu = await sql`select count(*)::int as n from ama_os.email_threads where in_inbox and status = 'open' and last_in and unread and not (tag = any(${NOT_WAITING}))`;
    // 15 Dec 2026 (Tate: "add an unread counter"): unread emails from families and real people (the Families list)
    const fu = await sql`select count(*)::int as n from ama_os.email_threads where in_inbox and unread and not (tag = any(${NOT_WAITING}))`;
    let unread = -1; try { const L = await g("/labels/INBOX"); unread = Number(L.threadsUnread); } catch { /* the copy below */ }
    if (!(unread >= 0)) unread = Number((await sql`select count(*)::int as n from ama_os.email_threads where in_inbox and unread`)[0]?.n) || 0;
    return { ok: true, waiting: Number(w[0]?.n) || 0, oldest: w[0]?.oldest ? new Date(w[0].oldest as string).getTime() : 0, oldestHours: w[0]?.oldest ? workHours(new Date(w[0].oldest as string), new Date()) : 0,
      mine: Number(mine[0]?.n) || 0, team: Number(team[0]?.n) || 0, unread, famUnread: Number(fu[0]?.n) || 0, waitingUnread: Number(wu[0]?.n) || 0, drafts: Number(dr[0]?.n) || 0, tags: Object.fromEntries(t.map((x) => [s(x.tag), Number(x.n)])), labels: TAGS, scanned: scan[0]?.at ? new Date(scan[0].at as string).getTime() : 0 };
  }
  if (op === "family") { // the family panel (thread view)
    return { ok: true, family: await familyByEmail(s(b.email)) };
  }
  if (op === "links") { // everything AMA OS knows about this family, from every system, with the screen to open each in
    const groups = await acrossAma(s(b.email), s(b.key)) as Row[];
    const refs = [...new Set(((b.refs ?? []) as string[]).map(s).filter((x) => /^[A-Z]{1,3}[0-9A-Z-]{4,20}$/.test(x)))].slice(0, 5);
    if (refs.length) { // a booking or request number written in the email (camp, Parents' Night Out, party, hold, cancellation...)
      const r = await sql`select source, data from ama_os.mirror where exists (select 1 from jsonb_each_text(data) x where x.value = any(${refs}) and (x.key ilike '%id%' or x.key ilike '%booking%' or x.key ilike '%ref%')) limit 10`;
      for (const x of r) { const S = SYSTEMS.find((y) => y.src === s(x.source)), d = x.data as Row;
        groups.unshift({ sys: "Mentioned in the email: " + (S?.sys ?? s(x.source)), screen: S?.screen ?? "", items: [{ when: dmy(pick(d, ["Date", "Created", "Received at", "Logged at", "Paid at"])), what: [pick(d, ["Id", "Booking ID", "Request ID", "ID"]), pick(d, ["Child", "Student", "Students", "Parent", "Account holder"])].filter(Boolean).join(" · "), status: pick(d, ["Status", "Stage"]), t: 0 }] }); }
    }
    return { ok: true, groups };
  }
  if (op === "insight") {
    const fam = b.email ? await familyByEmail(s(b.email)) : null;
    try { return { ok: true, insight: await insight(id, fam) }; } catch (e) { return { ok: false, error: String((e as Error).message).slice(0, 160) }; }
  }
  if (op === "work") { // who is handling it, done, notes
    const t = (await sql`select handler, handler_at, status, done_by, done_at, tag, summary from ama_os.email_threads where id = ${id}`)[0] ?? {};
    const notes = await sql`select by, text, at from ama_os.email_notes where thread_id = ${id} order by at`;
    const rp = (await sql`select replying_by, replying_at from ama_os.email_threads where id = ${id}`)[0];
    const replying = rp && s(rp.replying_by) && s(rp.replying_by) !== me.name && rp.replying_at && Date.now() - new Date(rp.replying_at as string).getTime() < 90000 ? s(rp.replying_by) : "";
    return { ok: true, me: me.name, replying, handler: s(t.handler), handlerAt: t.handler_at ? new Date(t.handler_at as string).getTime() : 0, status: s(t.status) || "open", doneBy: s(t.done_by), doneAt: t.done_at ? new Date(t.done_at as string).getTime() : 0,
      tag: s(t.tag), summary: s(t.summary), notes: notes.map((n) => ({ by: s(n.by), text: s(n.text), at: new Date(n.at as string).getTime() })), tags: TAGS };
  }
  if (op === "people") { // 16 Dec 2026 (Tate: "give it to a specific person"): who an email can be given to (active staff who can use Email)
    const r = await sql`select name from ama_os.staff s where active and name <> '' and (role = 'full'
      or exists (select 1 from ama_os.permissions p where p.email = s.email and p.perm in ('s.email', 'admin'))) order by name`;
    return { ok: true, people: [...new Set(r.map((x) => s(x.name)))] };
  }
  if (op === "assign") { // give the email to one person: it leaves the team inbox and goes into their own inbox (and their phone gets a note)
    const to = s(b.to).trim();
    if (to) { const ok = await sql`select 1 from ama_os.staff where active and name = ${to}`; if (!ok.length) return { ok: false, error: "That person isn't on the staff list." }; }
    const t = (await sql`update ama_os.email_threads set handler = ${to}, handler_at = ${to ? new Date() : null} where id = ${id} returning subject, from_name`)[0];
    await sql`insert into ama_os.email_notes (thread_id, by, text) values (${id}, ${me.name}, ${to ? (to === me.name ? "Took this email." : "Gave this email to " + to + ".") : "Put this email back in the team inbox."})`.catch(() => {});
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', ${me.role}, 'email given to', ${sql.json({ id, to } as never)})`.catch(() => {});
    if (to && to !== me.name && t) { try { const { notify } = await import("./push.ts");
      await notify([to.split(" ")[0]], { title: me.name.split(" ")[0] + " gave you an email", body: (s(t.from_name) ? s(t.from_name) + ": " : "") + s(t.subject), url: "/#/email", tag: "email-give-" + id }); } catch (_) { /* no phone set up */ } }
    return { ok: true };
  }
  if (op === "claim" || op === "unclaim") {
    await sql`update ama_os.email_threads set handler = ${op === "claim" ? me.name : ""}, handler_at = ${op === "claim" ? new Date() : null} where id = ${id}`;
    return { ok: true };
  }
  if (op === "done" || op === "reopen") {
    if (op === "done") { await sql`update ama_os.email_threads set status = 'done', done_by = ${me.name}, done_at = now(), in_inbox = false, unread = false, hand_unread = false where id = ${id}`;
      await g("/threads/" + encodeURIComponent(id) + "/modify", { method: "POST", body: JSON.stringify({ removeLabelIds: ["INBOX", "UNREAD"] }) }).catch(() => {}); }
    else { await sql`update ama_os.email_threads set status = 'open', done_by = '', done_at = null, in_inbox = true where id = ${id}`;
      await g("/threads/" + encodeURIComponent(id) + "/modify", { method: "POST", body: JSON.stringify({ addLabelIds: ["INBOX"] }) }).catch(() => {}); }
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', ${me.role}, ${"email " + op}, ${sql.json({ thread: id } as never)})`.catch(() => {});
    return { ok: true };
  }
  if (op === "note") {
    const t = s(b.text).trim().slice(0, 2000); if (!t) return { ok: false, error: "Write the note first." };
    await sql`insert into ama_os.email_notes (thread_id, by, text) values (${id}, ${me.name}, ${t})`;
    // also on the family's GHL contact, so it shows on their family page and in GHL (10 Dec 2026, Mark: "everything connects")
    let ghl = false; const key = s(b.key).replace(/\D/g, "").slice(-9);
    if (key.length === 9) { try { const F = await import("./family.ts"), L = await F.ghlLink({ phone: "0" + key }) as Row;
      if (L.ok) { const subj = s((await sql`select subject from ama_os.email_threads where id = ${id}`)[0]?.subject);
        const { famNote } = await import("./misc.ts"); ghl = !!(await famNote({ name: me.name }, { cid: L.cid, text: t + (subj ? "\n(About the email: " + subj + ")" : "") }) as Row).ok; } } catch (_e) { /* the email note is saved either way */ } }
    return { ok: true, ghl };
  }
  if (op === "partyenq") { // one tap: a party enquiry from an email onto Birthday parties (New enquiry), like the party page does. Sends nothing.
    const parent = s(b.parent).trim().slice(0, 80); let mob = s(b.mobile).replace(/\D/g, ""); if (/^61\d{9}$/.test(mob)) mob = "0" + mob.slice(2); if (/^4\d{8}$/.test(mob)) mob = "0" + mob;
    if (!parent) return { ok: false, error: "Add the parent's name." };
    const dup = await sql`select 1 from ama_os.hub_outbox where tab = 'Parties' and fields->>'Source' = 'Email to info@' and fields->>'Email thread' = ${id}`.catch(() => []);
    if (dup.length) return { ok: false, error: "This email's party enquiry is already on Birthday parties." };
    const d = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");
    const pid = "P" + d + "-" + crypto.randomUUID().slice(0, 4).toUpperCase(), now = { $date: new Date().toISOString() };
    const f: Row = { Id: pid, Created: now, Stage: "New enquiry", Parent: parent, Mobile: mob, Email: s(b.email).toLowerCase().slice(0, 120), Child: s(b.child).slice(0, 80), Turning: s(b.turning).slice(0, 4),
      School: s(b.school).slice(0, 20), Kids: Math.max(1, Math.min(40, Number(b.kids) || 20)), Deposit: "Not paid", Balance: "Not paid", Checklist: "{}",
      Notes: ("From an email to info@" + (s(b.date) ? ". Date asked for: " + s(b.date) : "") + (s(b.notes) ? ". " + s(b.notes) : "")).slice(0, 600), Source: "Email to info@", Updated: now, "Updated by": me.name, Extras: JSON.stringify({ dates: s(b.date).slice(0, 120) }) };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Parties', ${pid}, 'Id', 'add', ${sql.json({ ...f, "Email thread": id } as never)}, ${me.name})`;
    await sql`insert into ama_os.email_notes (thread_id, by, text) values (${id}, ${me.name}, ${"Party enquiry added to Birthday parties (" + pid + ")."})`;
    return { ok: true, id: pid, hub: true };
  }
  if (op === "logreq") { // one tap: a cancellation or hold request into Requests received (the hub's own list; nothing goes to the family)
    const type = s(b.type); if (type !== "cancel" && type !== "hold") return { ok: false, error: "Unknown request." };
    const { requestAdd } = await import("./wave1.ts");
    const r = await requestAdd({ type, source: "email", from: s(b.from), email: s(b.email), mobile: s(b.mobile), school: s(b.school), students: s(b.students), summary: s(b.summary).slice(0, 500), key: "gm:" + id + ":" + type }, me) as Row;
    if (r.ok) { await sql`insert into ama_os.email_notes (thread_id, by, text) values (${id}, ${me.name}, ${(type === "cancel" ? "Cancellation" : "Hold") + " request logged in Requests received (" + s(r.id) + ")."})`;
      await sql`update ama_os.email_threads set handler = case when handler = '' then ${me.name} else handler end, handler_at = coalesce(handler_at, now()) where id = ${id}`; }
    return { ...r, hub: !!r.ok };
  }
  if (op === "famemails") { // the family page: their emails with info@
    let e = s(b.email).trim().toLowerCase(); const m9 = s(b.mobile).replace(/\D/g, "").slice(-9);
    if (!/@/.test(e) && m9.length === 9) { const r = await sql`select x.value from ama_os.mirror m, jsonb_each_text(m.data) x where m.source in ('Enrolments', 'EFC parents', 'Trial follow-up', 'Parties', 'Holds', 'Cancellations')
        and exists (select 1 from jsonb_each_text(m.data) y where (y.key ilike '%mobile%' or y.key ilike '%phone%') and right(regexp_replace(y.value, '[^0-9]', '', 'g'), 9) = ${m9}) and x.key ilike '%email%' and x.value like '%@%' limit 1`; e = s(r[0]?.value).trim().toLowerCase(); }
    if (!/@/.test(e)) return { ok: true, items: [], email: "" };
    const L = await g("/threads?maxResults=10&q=" + encodeURIComponent("from:" + e + " OR to:" + e)), T = (L.threads ?? []) as Row[];
    const items = await Promise.all(T.map(async (t) => { const th = await g("/threads/" + s(t.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=Subject"); const ms = (th.messages ?? []) as Row[], last = ms[ms.length - 1] ?? {};
      return { id: s(t.id), subject: hdr(ms[0] ?? {}, "Subject") || "(no subject)", at: Number(last.internalDate) || 0, n: ms.length, ours: isUs(hdr(last, "From")), snippet: s(last.snippet).slice(0, 160) }; }));
    return { ok: true, email: e, items: items.sort((p, q) => q.at - p.at) };
  }
  if (op === "auto") { // the automatic (nurture) emails: view, edit, switch, AI, add. Still sent by the hub; nothing here sends.
    const a = s(b.a), k = s(b.key);
    if (a === "list") { const r = await sql`select key, system, stage, name, trigger, hub_subject, hub_text, subject, text, owner, want_on, note, custom, ord, edited_by, edited_at, (hub_html <> '') as has_html from ama_os.email_auto order by ord, name`;
      return { ok: true, canEdit: canTpl(me), items: r.map((x) => ({ key: s(x.key), system: s(x.system), stage: s(x.stage), name: s(x.name), trigger: s(x.trigger), hubSubject: s(x.hub_subject), hubText: s(x.hub_text), subject: s(x.subject), text: s(x.text),
        owner: s(x.owner), wantOn: !!x.want_on, note: s(x.note), custom: !!x.custom, html: !!x.has_html, edited: x.edited_at ? s(x.edited_by) + ", " + new Date(x.edited_at as string).toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short" }) : "" })) }; }
    if (a === "html") { const r = (await sql`select hub_html from ama_os.email_auto where key = ${k}`)[0]; return { ok: true, html: s(r?.hub_html) }; }
    if (!canTpl(me)) return { ok: false, error: "Only Mark and Tate change these." };
    if (a === "save") { await sql`update ama_os.email_auto set subject = ${s(b.subject).trim()}, text = ${s(b.text).trim()}, edited_by = ${me.name}, edited_at = now(), updated_at = now() where key = ${k}`; return { ok: true }; }
    if (a === "reset") { await sql`update ama_os.email_auto set subject = '', text = '', edited_by = ${me.name}, edited_at = now() where key = ${k}`; return { ok: true }; }
    if (a === "toggle") { await sql`update ama_os.email_auto set want_on = ${!!b.on}, edited_by = ${me.name}, edited_at = now() where key = ${k}`; return { ok: true }; }
    if (a === "meta") { await sql`update ama_os.email_auto set name = ${s(b.name).trim() || "Untitled"}, system = ${s(b.system).trim() || "Other"}, trigger = ${s(b.trigger).trim()}, note = ${s(b.note).trim()}, edited_by = ${me.name}, edited_at = now() where key = ${k}`; return { ok: true }; }
    if (a === "add") { const nk = "a" + Date.now().toString(36), mx = Number((await sql`select coalesce(max(ord), 0) as m from ama_os.email_auto`)[0]?.m) || 0;
      await sql`insert into ama_os.email_auto (key, system, name, trigger, subject, text, owner, custom, ord, edited_by, edited_at) values (${nk}, ${s(b.system).trim() || "Other"}, ${s(b.name).trim() || "New email"}, ${s(b.trigger).trim()}, ${s(b.subject).trim()}, ${s(b.text).trim() || "Hi [first],\n\n\n\nThe AMA team"}, 'none', true, ${mx + 10}, ${me.name}, now())`;
      return { ok: true, key: nk }; }
    if (a === "remove") { const r = await sql`delete from ama_os.email_auto where key = ${k} and custom returning key`; return r.length ? { ok: true } : { ok: false, error: "Only emails added here can be removed; switch the others off." }; }
    if (a === "ai") { const x = (await sql`select * from ama_os.email_auto where key = ${k}`)[0]; if (!x) return { ok: false, error: "Not found." };
      const t = await ai("You improve automatic emails that Australian Martial Arts Academy (AMA, a family martial arts school in Sydney with five schools) sends to families. This one: " + s(x.name) + " (sent " + s(x.trigger) + ", part of: " + s(x.system) + "). " +
        "Make it warmer, clearer and more likely to get the outcome (families coming to class, joining, staying, replying). Short paragraphs, Australian spelling, AMA's own voice, no emoji, no discounts or promises it can't keep. Keep every [placeholder] in square brackets exactly as written. " +
        "AMA doesn't think in school terms (avoid 'new term'). Answer with JSON only: {\"subject\": \"...\", \"text\": \"...\", \"why\": \"one or two sentences on what you changed and why\"}\n\nSubject: " + (s(x.subject) || s(x.hub_subject)) + "\n\n" + (s(x.text) || s(x.hub_text)), "claude-sonnet-5-5", 2500);
      const o = jsonIn(t) as Row | null; if (!o || !o.text) return { ok: false, error: "The AI didn't answer properly. Try again." };
      await sql`update ama_os.email_auto set ai = ${sql.json(o as never)} where key = ${k}`; return { ok: true, subject: s(o.subject), text: s(o.text), why: s(o.why) }; }
    return { ok: false, error: "Unknown." };
  }
  if (op === "tpl") { // email templates: everyone uses approved ones; Mark and Tate edit; Mark approves
    const a = s(b.a);
    if (a === "list") { const r = await sql`select * from ama_os.email_templates order by section, ord, name`;
      return { ok: true, canEdit: canTpl(me), canApprove: me.first === "mark", items: r.filter((x) => canTpl(me) || x.status === "approved").map((x) => ({ key: s(x.key), section: s(x.section), name: s(x.name), subject: s(x.subject), text: s(x.text), status: s(x.status), custom: !!x.custom,
        edited: x.edited_at ? s(x.edited_by) + ", " + new Date(x.edited_at as string).toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short" }) : "", approved: x.approved_at ? s(x.approved_by) + ", " + new Date(x.approved_at as string).toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short" }) : "" })) }; }
    if (!canTpl(me)) return { ok: false, error: "Only Mark and Tate change templates." };
    const k = s(b.key);
    if (a === "save") { const text = s(b.text).trim(); if (!text) return { ok: false, error: "The template is empty." };
      // any change goes back to draft until Mark approves it again
      const r = await sql`update ama_os.email_templates set text = ${text}, subject = ${s(b.subject).trim()}, name = ${s(b.name).trim() || "Untitled"}, section = ${s(b.section).trim() || "General"},
        status = case when ${me.first} = 'mark' and ${!!b.approve} then 'approved' else 'draft' end, approved_by = case when ${me.first} = 'mark' and ${!!b.approve} then ${me.name} else '' end,
        approved_at = case when ${me.first} = 'mark' and ${!!b.approve} then now() else null end, edited_by = ${me.name}, edited_at = now(), updated_at = now() where key = ${k} returning key`;
      return r.length ? { ok: true } : { ok: false, error: "Not found." }; }
    if (a === "approve") { if (me.first !== "mark") return { ok: false, error: "Only Mark approves templates." };
      await sql`update ama_os.email_templates set status = 'approved', approved_by = ${me.name}, approved_at = now() where key = ${k}`; return { ok: true }; }
    if (a === "off") { await sql`update ama_os.email_templates set status = 'off' where key = ${k}`; return { ok: true }; }
    if (a === "add") { const nk = "c" + Date.now().toString(36), mx = Number((await sql`select coalesce(max(ord), 0) as m from ama_os.email_templates`)[0]?.m) || 0;
      await sql`insert into ama_os.email_templates (key, section, name, subject, text, ord, custom, edited_by, edited_at) values (${nk}, ${s(b.section).trim() || "General"}, ${s(b.name).trim() || "New template"}, ${s(b.subject).trim()}, ${s(b.text).trim() || "Hi {first},\n\n\n\nKind regards,\n{staff}\nAustralian Martial Arts"}, ${mx + 10}, true, ${me.name}, now())`;
      return { ok: true, key: nk }; }
    if (a === "remove") { const r = await sql`delete from ama_os.email_templates where key = ${k} and custom returning key`; return r.length ? { ok: true } : { ok: false, error: "Only templates added here can be removed; switch the others off." }; }
    if (a === "ai") { const x = (await sql`select * from ama_os.email_templates where key = ${k}`)[0]; if (!x) return { ok: false, error: "Not found." };
      const t = await ai("Improve this email template for Australian Martial Arts (a family martial arts school in Sydney). Warm, clear, short paragraphs, Australian spelling, AMA's own voice. " +
        "Keep the placeholders {first} (parent first name), {child} (child's name), {school} (AMA school) and {staff} (staff first name) where they fit, and keep any [check: ...] parts for things staff must fill in. Never promise prices, dates, refunds or discounts. " + AMA_FACTS +
        "\nAnswer with JSON only: {\"subject\": \"...\", \"text\": \"...\", \"why\": \"one sentence on what you changed\"}\n\nSubject: " + s(x.subject) + "\n\n" + s(x.text), "claude-sonnet-5-5", 1500);
      const o = jsonIn(t) as Row | null; return o && o.text ? { ok: true, subject: s(o.subject), text: s(o.text), why: s(o.why) } : { ok: false, error: "The AI didn't answer properly. Try again." }; }
    return { ok: false, error: "Unknown." };
  }
  return null;
}

/** The suggested reply shown when an email is opened (kept per conversation size, so it isn't written twice). */
export async function suggested(me: Me, id: string, make: () => Promise<Row>) {
  const n = Number((await sql`select n from ama_os.email_threads where id = ${id}`)[0]?.n) || 0, ck = "em_sug_" + id + "_" + n; // written once (signed {staff}), shown signed by whoever opens it
  const sign = (r: Row) => r.ok ? { ...r, text: s(r.text).split("{staff}").join(me.name.split(" ")[0] || "") } : r;
  const c = await sql`select data from ama_os.cache where key = ${ck}`; if (c.length) return sign(c[0].data as Row);
  const r = await make(); if (r.ok) await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return sign(r);
}

/** Context for the AI reply draft: the family's record and AMA's facts. */
export async function draftContext(fromEmail: string) {
  const fam = await familyByEmail(fromEmail).catch(() => null);
  return famText(fam as Row | null) + "\n\n" + AMA_FACTS;
}

/** Removes a draft (after it is sent, or when someone presses Discard), from AMA OS and from Gmail's Drafts. */
export async function draftDelete(id: string) {
  const x = (await sql`delete from ama_os.email_drafts where id = ${Number(id) || 0} returning gmail_id`)[0];
  if (x && s(x.gmail_id)) await g("/drafts/" + encodeURIComponent(s(x.gmail_id)), { method: "DELETE" }).catch(() => null);
}

/* 10 Dec 2026 (Mark: "everything connects everywhere"): the family's records across every AMA system, found by mobile or email in
   AMA OS's copy of the hub's tabs, each with the AMA OS screen it lives on. Read only. */
const SYSTEMS: { src: string; sys: string; screen: string }[] = [
  { src: "Hub trial bookings", sys: "Trials", screen: "trials" }, { src: "Trial follow-up", sys: "Trials", screen: "trials" },
  { src: "Recommendations", sys: "Recommendation and joining", screen: "close" }, { src: "Sales chase", sys: "Recommendation and joining", screen: "close" },
  { src: "Enrolments", sys: "Enrolments", screen: "newmem" }, { src: "New members", sys: "New member calls", screen: "newmem" }, { src: "Later starts", sys: "Enrolments", screen: "newmem" },
  { src: "Requests received", sys: "Requests", screen: "requests" }, { src: "Holds", sys: "Holds", screen: "holds" }, { src: "Cancellations", sys: "Cancellations", screen: "cancels" },
  { src: "Membership changes", sys: "Membership changes", screen: "moves" }, { src: "Absentees", sys: "Absent follow-up", screen: "absent" },
  { src: "Parties", sys: "Birthday parties", screen: "parties" }, { src: "Private bookings", sys: "Private lessons", screen: "privates" },
  { src: "Camp bookings", sys: "Holiday camp", screen: "camp" }, { src: "Referral history", sys: "Referrals", screen: "referrals" },
  { src: "Shop sales", sys: "Shop", screen: "shop" }, { src: "Failed payments", sys: "Billing", screen: "failpay" }, { src: "Promotions", sys: "Promotions", screen: "promos" },
];
const pick = (d: Row, keys: string[]) => { for (const k of keys) { const v = d[k]; if (v !== undefined && v !== null && s(v).trim() !== "") return (v as Row)?.$date ? s((v as Row).$date) : s(v); } return ""; };
const dmy = (v: string) => { if (!v) return ""; const t = new Date(v); return isNaN(t.getTime()) || !/\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 30) : t.toLocaleDateString("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }); };
export async function acrossAma(email: string, key: string) {
  const e = email.toLowerCase().trim(), m9 = key.replace(/\D/g, "").slice(-9);
  if (!e && m9.length !== 9) return [];
  const r = await sql`select m.source, m.data from ama_os.mirror m where m.source = any(${SYSTEMS.map((x) => x.src)}) and exists (select 1 from jsonb_each_text(m.data) x where
      (${e} <> '' and x.key ilike '%email%' and lower(trim(x.value)) = ${e}) or (${m9.length === 9} and (x.key ilike '%mobile%' or x.key ilike '%phone%') and right(regexp_replace(x.value, '[^0-9]', '', 'g'), 9) = ${m9})) limit 120`;
  const out: Record<string, { sys: string; screen: string; items: { when: string; what: string; status: string; t: number; detail: string[][] }[] }> = {};
  const SKIP = /^(_|contact id|opportunity id|checklist|extras|key|row|mobile|phone|email|parent mobile|agreement pdf|link|signature|ip|user agent)/i;
  for (const x of r) {
    const S = SYSTEMS.find((y) => y.src === s(x.source)); if (!S) continue; const d = x.data as Row;
    const who = pick(d, ["Child", "Student", "Students", "Student name", "Student who joined", "Children", "Kids"]);
    const when = pick(d, ["Party date", "Date", "Trial date", "Booked for", "Lesson date", "Start", "Starts", "Hold start", "Enrolled date", "Received at", "Logged at", "Created", "Paid at", "Sent at", "Timestamp"]);
    const status = pick(d, ["Status", "Stage", "Outcome", "Action", "Result"]);
    const extra = pick(d, ["Package", "Class", "Program", "Programme", "Type", "Reason", "Items", "Location", "School", "Summary", "Current membership", "Instructor"]);
    const t = new Date(when).getTime() || 0;
    const g = out[S.sys] = out[S.sys] || { sys: S.sys, screen: S.screen, items: [] };
    const detail = Object.entries(d).filter(([k, v]) => !SKIP.test(k) && v !== null && v !== undefined && s((v as Row)?.$date ?? v).trim() !== "" && s(v).length < 400)
      .slice(0, 16).map(([k, v]) => [k, (v as Row)?.$date ? dmy(s((v as Row).$date)) : s(v).slice(0, 200)]);
    if (g.items.length < 6) g.items.push({ when: dmy(when), what: [who, extra].filter(Boolean).join(" · ").slice(0, 140), status: status.slice(0, 60), t, detail });
  }
  return Object.values(out).map((g) => ({ ...g, items: g.items.sort((a, b) => b.t - a.t) }));
}
