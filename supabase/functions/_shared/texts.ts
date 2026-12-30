// 15 Dec 2026 (Mark: "an SMS feature ... see the entire SMS history (import GHL) here and have it set as its own system").
// Texts in AMA OS, like Email: every GHL text conversation copied into ama_os.sms_threads / sms_messages (the whole history,
// then new texts every 2 minutes), plus AMA OS's own working state (done, handler, team notes). GHL still sends every text and
// still owns its automatic ones (one owner); a reply typed here is sent through GHL as the staff member, never automatically.
import { sql } from "./amaos.ts";
import { ghl, ghlPost } from "./ghl.ts";
import { key as secretKey } from "./keys.ts";
import { claudeFetch } from "./claude.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const fname = (n: string) => n.trim().split(/\s+/)[0] || "";
const LOC = "mJHWOMMUzCTf7U6UVESA", BASE = "https://services.leadconnectorhq.com";
const AUTO_SRC = /workflow|campaign|bulk|automation|trigger|drip|sequence/i;
// 15 Dec 2026 (Tate): Facebook Messenger and Instagram direct messages are kept too (not comments). GHL's message types are
// TYPE_SMS, TYPE_FACEBOOK, TYPE_INSTAGRAM and so on; any other type is counted in cache 'sms_types' so a new one shows up.
export function chanOf(type: string) { const u = type.toUpperCase();
  if (/COMMENT/.test(u)) return "";
  if (/INSTAGRAM|(^|_)IG($|_)/.test(u)) return "ig";
  if (/FACEBOOK|MESSENGER|(^|_)FB($|_)/.test(u)) return "fb";
  if (/SMS|MMS|^1$|^2$/.test(u) && !/EMAIL|CALL|ACTIVITY/.test(u)) return "sms";
  return ""; }
const SKIPPED: Record<string, number> = {};
export const CHAN_NAME: Record<string, string> = { sms: "Text", fb: "Facebook Messenger", ig: "Instagram" };
export const TEXT_PREVIEW = ["mark", "tate"]; // 15 Dec 2026: Mark OK'd Texts for the Email staff; the Staff box (alerts about other staff) stays Mark and Tate

// ---------- sync ----------
async function lput(k: string, v: unknown) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
async function lget(k: string) { return ((await sql`select data from ama_os.cache where key = ${k}`)[0]?.data ?? null) as Row | null; }

async function users(): Promise<Record<string, string>> {
  const c = await sql`select data from ama_os.cache where key = 'ghl_users' and at > now() - interval '12 hours'`;
  if (c.length) return c[0].data as Record<string, string>;
  const o: Record<string, string> = {};
  try { const j = await ghl("/users/", { locationId: LOC }); for (const u of ((j.users ?? []) as Row[])) o[s(u.id)] = s(u.name || [u.firstName, u.lastName].filter(Boolean).join(" ")); } catch (_) { /* names stay blank */ }
  await lput("ghl_users", o); return o;
}

const convRow = (c: Row) => ({ id: s(c.id), contact_id: s(c.contactId), name: s(c.fullName || c.contactName || c.email || c.phone).slice(0, 120), phone: s(c.phone),
  unread: Number(c.unreadCount) || 0, conv_at: c.lastMessageDate ? new Date(Number(c.lastMessageDate) || s(c.lastMessageDate)) : null });

/** 27 Dec 2026 (CPU limit): the page of conversations saved in one go (it was a write for each, 100 of them every 20 seconds). In id order, so
 *  the quick sync and the 2-minute one can't block each other; a conversation listed twice counts once, the later one with any blanks filled in. */
export async function saveConvs(list: Row[]) {
  const by = new Map<string, ReturnType<typeof convRow>>();
  for (const c of list) { const r = convRow(c), was = by.get(r.id); if (!r.id) continue; by.set(r.id, was ? { ...r, name: r.name || was.name, phone: r.phone || was.phone } : r); }
  const rows = [...by.values()].sort((a, b) => a.id < b.id ? -1 : 1); if (!rows.length) return;
  await sql`insert into ama_os.sms_threads ${sql(rows as never, "id", "contact_id", "name", "phone", "unread", "conv_at")}
      on conflict (id) do update set contact_id = excluded.contact_id, name = case when excluded.name <> '' then excluded.name else sms_threads.name end,
      phone = case when excluded.phone <> '' then excluded.phone else sms_threads.phone end, unread = excluded.unread, conv_at = excluded.conv_at, updated_at = now()`;
}
async function convPage(after?: number) {
  const q: Record<string, string | number> = { locationId: LOC, limit: 100, sort: "desc", sortBy: "last_message_date" }; if (after) q.startAfterDate = after;
  const j = await ghl("/conversations/search", q); return ((j.conversations ?? []) as Row[]);
}

/** 29 Dec 2026 (Tate: "make text opens up a convo in texts"): the conversation for a mobile. The one already here; if there's none, GHL's own,
 *  and if they've never been messaged, an empty one is started in GHL. Nothing is sent. */
async function convFor(phone: string, seeStaff: boolean): Promise<{ id: string } | { error: string }> {
  const m9 = phone.replace(/\D/g, "").slice(-9); if (m9.length < 9) return { error: "That mobile number doesn't look right." };
  const here = (await sql`select id, ${STAFF} as is_staff from ama_os.sms_threads where right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${m9} order by (n > 0) desc, (status <> 'spam') desc, last_at desc nulls last limit 1`)[0];
  if (here) return here.is_staff && !seeStaff ? { error: "That's a staff number, so its texts aren't shown here." } : { id: s(here.id) };
  try {
    const c = (await ghl("/contacts/search/duplicate", { locationId: LOC, number: "+61" + m9 })).contact as Row | null, cid = s(c?.id);
    if (!cid) return { error: "There's no GHL contact with this mobile yet, so AMA OS can't text them. Add them in GHL first." };
    let v = ((await ghl("/conversations/search", { locationId: LOC, contactId: cid })).conversations as Row[] ?? [])[0];
    if (!v) { const b = ((await ghlPost("/conversations/", { locationId: LOC, contactId: cid })).body ?? {}) as Row; v = (b.conversation as Row) ?? b; }
    const id = s(v?.id); if (!id) return { error: "GHL couldn't open a conversation for this mobile. Try again in a minute." };
    await saveConvs([{ ...v, id, contactId: cid, phone: s(v.phone || c?.phone) || "+61" + m9, fullName: s(v.fullName || v.contactName) || [c?.firstName, c?.lastName].map(s).filter(Boolean).join(" ") }]);
    const t = (await sql`select ${STAFF} as is_staff from ama_os.sms_threads where id = ${id}`)[0]; if (t?.is_staff && !seeStaff) return { error: "That's a staff number, so its texts aren't shown here." };
    await readConv(id, true, await users()).catch((e) => console.log("texts convFor read " + s(e).slice(0, 200)));
    return { id };
  } catch (e) { console.log("texts convFor " + s(e).slice(0, 200)); return { error: "GHL didn't answer, so the conversation couldn't be opened. Try again in a minute." }; }
}

/** 30 Dec 2026 (Tate: a picture a parent texted didn't show): the links to a message's pictures and files. The table holds them as a list or, for
 *  nearly every message, as that list written out as text, which the screen can't read. */
export function fileList(x: unknown): string[] | null {
  let l = x; if (typeof l === "string") { try { l = JSON.parse(l); } catch { return null; } }
  const u = (Array.isArray(l) ? l : []).filter((v): v is string => typeof v === "string" && /^https:\/\//i.test(v)); return u.length ? u : null;
}

/** Read one conversation's texts from GHL. All of them the first time; after that, only until a text already here. */
async function readConv(id: string, full: boolean, U: Record<string, string>, until = Infinity) {
  let last = "", pages = 0, added = 0, cut = false; // until: stop paging at this time (the background pass), and read it again next time
  while (pages < (full ? 40 : 3)) {
    if (Date.now() > until) { cut = true; break; }
    const j = await ghl("/conversations/" + id + "/messages", { limit: 100, ...(last ? { lastMessageId: last } : {}) });
    const M = (j.messages ?? {}) as Row, list = (Array.isArray(M) ? M : (M.messages ?? [])) as Row[]; pages++;
    if (!list.length) break;
    const rows: Row[] = [], calls: Row[] = [];
    for (const m of list) {
      const t = s(m.messageType || m.type), ch = chanOf(t);
      if (/CALL/i.test(t) && !/ACTIVITY/i.test(t)) { const cm = ((m.meta as Row)?.call ?? {}) as Row, uid = s(m.userId); // 16 Dec 2026: calls, for Calls and the incoming-call banner
        calls.push({ id: s(m.id), conv_id: id, contact_id: s(m.contactId), dir: /in/i.test(s(m.direction)) ? "in" : "out", status: s(cm.status || m.status).toLowerCase(),
          duration: Math.round(Number(cm.duration) || 0), at: new Date(s(m.dateAdded) || Date.now()), user_id: uid, by_name: uid ? (U[uid] ?? "") : "", meta: JSON.stringify(m.meta ?? {}) }); continue; }
      if (!ch) { SKIPPED[t || "?"] = (SKIPPED[t || "?"] ?? 0) + 1; continue; } // texts, Messenger and Instagram only
      const dir = /in/i.test(s(m.direction)) ? "in" : "out", src = s(m.source), uid = s(m.userId);
      rows.push({ id: s(m.id), conv_id: id, contact_id: s(m.contactId), dir, body: s(m.body), at: new Date(s(m.dateAdded) || Date.now()), status: s(m.status), source: src,
        auto: dir === "out" && (AUTO_SRC.test(src) || !uid), user_id: uid, by_name: uid ? (U[uid] ?? "") : "",
        files: Array.isArray(m.attachments) && (m.attachments as unknown[]).length ? JSON.stringify(m.attachments) : null, channel: ch });
    }
    if (calls.length) await sql`insert into ama_os.calls ${sql(calls as never, "id", "conv_id", "contact_id", "dir", "status", "duration", "at", "user_id", "by_name", "meta")}
        on conflict (id) do update set status = excluded.status, duration = excluded.duration, meta = excluded.meta, by_name = case when excluded.by_name <> '' then excluded.by_name else calls.by_name end, updated_at = now()`;
    let known = 0;
    if (rows.length) { // one insert per page of texts
      const r = await sql`insert into ama_os.sms_messages ${sql(rows as never, "id", "conv_id", "contact_id", "dir", "body", "at", "status", "source", "auto", "user_id", "by_name", "files", "channel")}
        on conflict (id) do update set status = excluded.status returning (xmax = 0) as fresh`;
      for (const x of r) { if (x.fresh) added++; else known++; }
    }
    if (!full && known) break;
    const nx = M.nextPage; last = s(M.lastMessageId || list[list.length - 1]?.id); if (!nx || !last) break;
  }
  // the thread's summary from its texts
  await sql`update ama_os.sms_threads t set n = x.n, last_at = x.at, last_in = x.dir = 'in', last_body = left(x.body, 300), last_auto = x.auto,
      synced_at = coalesce(t.conv_at, now()), full_done = true, updated_at = now(), last_channel = x.channel, social_done = t.social_done or ${full && !cut},
      social = coalesce((select string_agg(distinct c.channel, ',' order by c.channel) from ama_os.sms_messages c where c.conv_id = ${id} and c.channel <> 'sms'), ''),
      fb_in_at = (select max(c.at) from ama_os.sms_messages c where c.conv_id = ${id} and c.channel = 'fb' and c.dir = 'in'),
      ig_in_at = (select max(c.at) from ama_os.sms_messages c where c.conv_id = ${id} and c.channel = 'ig' and c.dir = 'in'),
      status = case when x.dir = 'in' and t.status in ('done', 'snoozed') and x.at > coalesce(t.done_at, 'epoch') then 'open' else t.status end,
      snooze_until = case when x.dir = 'in' and t.status = 'snoozed' and x.at > coalesce(t.done_at, 'epoch') then null else t.snooze_until end
    from (select (select count(*)::int from ama_os.sms_messages where conv_id = ${id}) n, m.at, m.dir, m.body, m.auto, m.channel from ama_os.sms_messages m where m.conv_id = ${id} order by m.at desc limit 1) x
    where t.id = ${id}`;
  await sql`update ama_os.sms_threads set synced_at = coalesce(conv_at, now()), full_done = true where id = ${id} and synced_at is null`; // no texts (email-only or calls)
  if (full && !cut) await sql`update ama_os.sms_threads set social_done = true where id = ${id} and not social_done`;
  return added;
}

/** From the 2-minute timer. New conversations first, then the history import a few hundred at a time, for up to ~100 seconds. */
/** 15 Dec 2026: texts with no GHL user are AMA's own system texts (the hub's and AMA OS's automatic ones), once. */
async function fixAuto() { if (await lget("sms_autofix1")) return; await sql`update ama_os.sms_messages set auto = true where dir = 'out' and user_id = '' and source <> 'amaos' and not auto`;
  await sql`update ama_os.sms_threads t set last_auto = m.auto from (select distinct on (conv_id) conv_id, auto from ama_os.sms_messages order by conv_id, at desc) m where m.conv_id = t.id and t.last_auto <> m.auto`; await lput("sms_autofix1", { at: Date.now() }); }
export async function textsSync() {
  const T0 = Date.now(), left = () => 100000 - (Date.now() - T0);
  if ((await sql`select 1 from ama_os.cache where key = 'sms_lock' and at > now() - interval '3 minutes'`).length) return { ok: true, busy: true };
  await lput("sms_lock", {});
  const out: Row = { convs: 0, read: 0, texts: 0 };
  try {
    const U = await users(); await fixAuto();
    // 1. the newest conversations, until one that hasn't changed
    const head = Number((await lget("sms_head"))?.at ?? 0); let after: number | undefined, top = 0;
    for (let p = 0; p < 5 && left() > 60000; p++) {
      const list = await convPage(after); if (!list.length) break; await saveConvs(list); out.convs = Number(out.convs) + list.length;
      const dates = list.map((c) => Number(c.lastMessageDate) || 0); top = Math.max(top, ...dates);
      if (Math.min(...dates) <= head) break; after = Math.min(...dates);
    }
    if (top) await lput("sms_head", { at: Math.max(top, head) });
    // 2. the history: older conversation pages, until GHL has no more
    const H = (await lget("sms_hist")) ?? {};
    if (!H.done) { let cur = Number(H.after ?? 0) || undefined;
      for (let p = 0; p < 6 && left() > 50000; p++) { const list = await convPage(cur); if (!list.length) { H.done = true; break; } await saveConvs(list); out.convs = Number(out.convs) + list.length; cur = Math.min(...list.map((c) => Number(c.lastMessageDate) || 0)); H.after = cur; H.n = Number(H.n ?? 0) + list.length; }
      await lput("sms_hist", H); }
    // 3. texts for the conversations that changed (newest first), then the ones never read
    const todo = await sql`select id, full_done from ama_os.sms_threads where synced_at is null or conv_at > synced_at order by full_done desc, conv_at desc nulls last limit 400`;
    for (let i = 0; i < todo.length && left() > 8000; i += 10) {
      const r = await Promise.all(todo.slice(i, i + 10).map((t) => readConv(s(t.id), !t.full_done, U).catch((e) => { console.log("texts read " + String(e).slice(0, 120)); return -1; })));
      out.read = Number(out.read) + r.filter((x) => x >= 0).length; out.texts = Number(out.texts) + r.filter((x) => x > 0).reduce((a, b) => a + b, 0);
    }
    // 4. 15 Dec 2026: read every conversation once more for its older Facebook and Instagram messages (newest first)
    // (15 Dec 2026: each read stops paging at T0 + 70 s, so the run always ends well inside the function's time limit and writes sms_sync)
    if (left() > 40000) { const back = await sql`select id from ama_os.sms_threads where not social_done order by conv_at desc nulls last limit 300`; out.social = 0;
      for (let i = 0; i < back.length && left() > 35000; i += 10) {
        await Promise.all(back.slice(i, i + 10).map((t) => readConv(s(t.id), true, U, T0 + 70000).catch(async (e) => { console.log("texts social " + String(e).slice(0, 120));
          await sql`update ama_os.sms_threads set social_done = true where id = ${s(t.id)}`; }))); // a conversation GHL won't give is not tried again and again
        out.social = Number(out.social) + Math.min(10, back.length - i);
      } }
    out.socialLeft = Number((await sql`select count(*)::int n from ama_os.sms_threads where not social_done`)[0]?.n) || 0;
    if (Object.keys(SKIPPED).length) { const was = (await lget("sms_types")) ?? {}; for (const [k, v] of Object.entries(SKIPPED)) { was[k] = Number(was[k] ?? 0) + v; delete SKIPPED[k]; } await lput("sms_types", was); }
    out.left = Number((await sql`select count(*)::int n from ama_os.sms_threads where synced_at is null or conv_at > synced_at`)[0]?.n) || 0;
    out.histDone = !!H.done;
  } finally { await sql`delete from ama_os.cache where key = 'sms_lock'`.catch(() => {}); }
  await lput("sms_sync", { ...out, ms: Date.now() - T0 });
  return { ok: true, ...out };
}

/** 18 Dec 2026 (Tate: "add spam filter"): open conversations nobody at AMA has ever replied to, from a sender someone marked spam,
 *  or whose messages read like spam (prize and parcel scams, SEO and "verification" offers, overseas uniform and gear manufacturers).
 *  They move to the Spam box; "Not spam" brings one back for good. Runs after each quick sync. */
const SPAM_RE = "(bit\\.ly|tinyurl|cutt\\.ly|rb\\.gy|is\\.gd|shorturl|you('|’)?ve won|claim your (prize|reward|gift)|gift ?card|crypto|bitcoin|forex|investment opportunit|unpaid toll|toll (notice|payment|invoice)|linkt|e-?toll|parcel (is|has been|was) (held|on hold|returned)|redeliver|delivery (failed|attempt)|auspost|usps|verify your (account|identity)|account (has been )?(suspended|locked)|mygov|ato (refund|debt)|tax refund|loan approv|pre-?approved|cash advance|\\mseo\\M|backlinks|rank your (site|website)|web ?design services|marketing services|whatsapp me|telegram|verification (icon|badge|tick)|blue (tick|badge)|meta (support|team)|page (will be|has been|is) (disabled|restricted|suspended|deleted)|copyright (violation|infringement)|increase your (account|page) visibility|manufactur(er|ers|e|ing)|exporter|sialkot|wholesale|b2b|alibaba|hello boss|\\mdear (sir|madam)|sir/madam)";
export async function spamSweep() {
  const r = await sql`update ama_os.sms_threads t set status = 'spam', spam_by = 'Spam filter', spam_at = now(), updated_at = now(),
      spam_why = case when exists (select 1 from ama_os.sms_spam_senders x where x.key = 'p:' || right(regexp_replace(t.phone, '\\D', '', 'g'), 9) or x.key = 'c:' || t.contact_id) then 'Sender marked spam before' else 'Reads like spam' end
    where t.status = 'open' and not t.spam_ok and t.last_in and t.n > 0 and not ${STAFF}
      and not exists (select 1 from ama_os.sms_messages o where o.conv_id = t.id and o.dir = 'out' and not o.auto)
      and (exists (select 1 from ama_os.sms_spam_senders x where (length(regexp_replace(t.phone, '\\D', '', 'g')) >= 9 and x.key = 'p:' || right(regexp_replace(t.phone, '\\D', '', 'g'), 9)) or (t.contact_id <> '' and x.key = 'c:' || t.contact_id))
        or exists (select 1 from ama_os.sms_messages m where m.conv_id = t.id and m.dir = 'in' and m.body ~* ${SPAM_RE}))
    returning t.id`;
  return r.length;
}
/** 15 Dec 2026 (Tate: "it takes 5 min after GHL's notification"): every 20 seconds, only the newest page of conversations and the
 *  ones that changed (new texts, Messenger and Instagram messages). The 2-minute textsSync still does the history and the background pass. */
export async function textsQuick() {
  if ((await sql`select 1 from ama_os.cache where key = 'sms_qlock' and at > now() - interval '50 seconds'`).length) return { ok: true, busy: true };
  await lput("sms_qlock", {}); const T0 = Date.now(), out: Row = { convs: 0, read: 0, texts: 0 };
  try {
    const list = await convPage(); if (list.length) { await saveConvs(list); out.convs = list.length;
      const top = Math.max(...list.map((c) => Number(c.lastMessageDate) || 0)), head = Number((await lget("sms_head"))?.at ?? 0);
      if (top > head) await lput("sms_head", { at: top }); }
    // 16 Dec 2026: a call still ringing when it was read: read its conversation again until GHL says how it ended
    await sql`update ama_os.sms_threads set synced_at = null where id in (select conv_id from ama_os.calls where status ~ 'ringing|in-progress|initiated|queued' and at > now() - interval '2 hours' and updated_at < now() - interval '15 seconds')`.catch(() => {});
    const todo = await sql`select id, full_done from ama_os.sms_threads where synced_at is null or conv_at > synced_at order by conv_at desc nulls last limit 20`;
    if (todo.length) { const U = await users();
      const r = await Promise.all(todo.map((t) => readConv(s(t.id), !t.full_done, U).catch((e) => { console.log("texts quick " + String(e).slice(0, 120)); return -1; })));
      out.read = r.filter((x) => x >= 0).length; out.texts = r.filter((x) => x > 0).reduce((a, b) => a + b, 0); }
  } finally { await sql`delete from ama_os.cache where key = 'sms_qlock'`.catch(() => {}); }
  out.spam = await spamSweep().catch((e) => { console.log("spam sweep " + String(e).slice(0, 120)); return 0; });
  return { ok: true, ...out, ms: Date.now() - T0 };
}

/** Ask GHL for calls happening now (at most every 3 seconds for everyone together). Used by the call card and the phone AI. */
export async function callProbe() {
  try { const won = await sql`insert into ama_os.cache (key, data, at) values ('call_probe', '{}', now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '1500 milliseconds' returning key`;
        if (won.length) { const list = await ghl("/conversations/search", { locationId: LOC, limit: 20, sort: "desc", sortBy: "last_message_date" }) as { conversations?: Row[] };
          const cv = (list.conversations ?? []).filter((c) => /CALL/i.test(s(c.lastMessageType)) && Date.now() - (Number(c.lastMessageDate) || 0) < 5 * 60000).slice(0, 4);
          if (cv.length) { await saveConvs(cv); const U = await users(); await Promise.all(cv.map((c) => readConv(s(c.id), false, U).catch(() => 0))); } } } catch (e) { console.log("call probe " + String(e).slice(0, 120)); }
}

// ---------- the screen ----------
// 15 Dec 2026 (Mark): texts with AMA staff (their shift and clock-in alerts) are kept apart from families
const STAFF = sql`(right(regexp_replace(phone, '\\D', '', 'g'), 9) in (select right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) from ama_os.staff where length(regexp_replace(coalesce(phone, ''), '\\D', '', 'g')) >= 9) or name ilike '%(staff)%')`;
// unread in AMA OS: the family texted after anyone here last opened it (GHL's unread count until it is first opened here)
const UNREAD = sql`(seen_at = 'epoch'::timestamptz or (last_in and case when seen_at is null then unread > 0 else seen_at < last_at end))`; // epoch = marked unread by hand
const SEL = sql`id, contact_id, name, phone, n, last_at, last_in, left(last_body, 160) as last_body, last_auto, ${UNREAD} as unread, handler, status, done_by, done_at, snooze_until, snooze_by, social, last_channel, fb_in_at, ig_in_at, spam_by, spam_why`;
/** The AMA family for a mobile (children, belts, school, what's open), as the Email side panel shows it. */
async function familyByMobile(phone: string) {
  const d = s(phone).replace(/\D/g, ""); if (d.length < 9) return null; const m9 = d.slice(-9);
  const { familyGet } = await import("./family.ts"); const { tab } = await import("./wave1.ts");
  const f = await familyGet({ key: m9 }, tab as never, false).catch(() => null) as Row | null; if (!f || !f.ok) return null;
  const now = Date.now(), DAY = 864e5, need: string[] = [];
  for (const ev of ((f.events as Row[]) || [])) { const tx = s(ev.text), st = (/\(([^)]+)\)/.exec(tx) || [])[1] || "", t = Number(ev.t) || 0;
    if (ev.area === "Hold" && /^Hold /.test(tx) && !/declined|withdrawn|cancel/i.test(st) && now - t < 120 * DAY) need.push("Hold: " + tx);
    if (ev.area === "Cancel" && /^Cancellation /.test(tx) && now - t < 90 * DAY && !/withdrawn|saved|stayed|declined|closed/i.test(st)) need.push("Cancellation: " + tx);
    if (/^Request \(/.test(tx) && now - t < 30 * DAY) { const rs = tx.split(" · ").pop() || ""; if (!/done|closed|logged|handled|replied|actioned|spam/i.test(rs)) need.push(tx); } }
  ((f.trials as Row[]) || []).forEach((x) => { if (Number(x.t) > now) need.push("Trial booked " + s(x.date) + ": " + s(x.child) + (x.cls ? ", " + s(x.cls) : "") + (x.loc ? " at " + s(x.loc) : "")); });
  return { key: m9, title: s(f.title), email: s(f.email), school: s(f.school),
    students: ((f.students as Row[]) || []).slice(0, 6).map((x) => ({ name: s(x.name), belt: s(x.belt), program: s(x.program || x.pkg), school: s(x.school), last: s(x.last), trial: !!x.trial })),
    need: need.slice(0, 6), recent: ((f.events as Row[]) || []).slice(0, 5).map((x) => ({ when: s(x.when), area: s(x.area), text: s(x.text).slice(0, 160) })) };
}
// 17 Dec 2026: snoozed conversations whose time has come go back to Open (run from the minute tick).
export async function snoozeWake() { const r = await sql`update ama_os.sms_threads set status = 'open', snooze_until = null, updated_at = now() where status = 'snoozed' and snooze_until is not null and snooze_until <= now() returning id`; return r.length; }

export async function textsApi(me: { name: string; first: string }, b: Row) {
  const op = s(b.op || "list"), first = me.first.toLowerCase(), canSend = true, seeStaff = TEXT_PREVIEW.includes(first); // everyone who can open Texts can reply (Mark, 15 Dec 2026)
  if (op === "list") { // every box newest first (Quo, Front, Messages)
    const box = s(b.box || "open"), q = s(b.q).trim(), lim = Math.min(100, Number(b.limit) || 50), off = Math.max(0, Number(b.offset) || 0);
    const like = "%" + q.toLowerCase() + "%", digits = q.replace(/\D/g, "");
    const W = q ? sql`n > 0 and (lower(name) like ${like} or (${digits} <> '' and length(${digits}) >= 4 and phone like ${"%" + digits.slice(-8) + "%"}) or id in (select conv_id from ama_os.sms_messages where to_tsvector('simple', body) @@ plainto_tsquery('simple', ${q}) limit 300))`
      : box === "waiting" ? sql`n > 0 and status = 'open' and last_in`
      : box === "unread" ? sql`n > 0 and ${UNREAD}`
      : box === "mine" ? sql`n > 0 and status = 'open' and lower(split_part(handler, ' ', 1)) = ${first}`
      : box === "done" ? sql`n > 0 and status = 'done'`
      : box === "snoozed" ? sql`n > 0 and status = 'snoozed'`
      : box === "staff" ? sql`n > 0 and ${STAFF}`
      : box === "fb" ? sql`n > 0 and social like '%fb%'`
      : box === "ig" ? sql`n > 0 and social like '%ig%'`
      : box === "all" ? sql`n > 0` : sql`n > 0 and status = 'open'`;
    const W1 = box === "spam" && !q ? sql`n > 0 and status = 'spam'` : sql`${W} and status <> 'spam'`; // 18 Dec 2026: spam only in the Spam box
    const W2 = (box === "staff" || q) && seeStaff ? W1 : sql`${W1} and not ${STAFF}`; // staff conversations (alerts to staff) have their own box
    const rows = await sql`select ${SEL} from ama_os.sms_threads where ${W2} order by ${box === "done" && !q ? sql`done_at desc nulls last` : box === "snoozed" && !q ? sql`snooze_until asc nulls last` : box === "spam" && !q ? sql`spam_at desc nulls last` : sql`last_at desc nulls last`} limit ${lim} offset ${off}`;
    const c = (await sql`select (case when ${seeStaff} then count(*) filter (where n > 0 and ${STAFF}) else 0 end)::int staff, count(*) filter (where n > 0 and status = 'open' and not ${STAFF})::int open, count(*) filter (where n > 0 and status = 'open' and last_in and not ${STAFF})::int waiting,
      count(*) filter (where n > 0 and status = 'open' and last_in and not ${UNREAD} and not ${STAFF})::int waiting_read, count(*) filter (where n > 0 and ${UNREAD} and status <> 'spam' and not ${STAFF})::int unread, count(*) filter (where n > 0 and status = 'spam')::int spam,
      count(*) filter (where n > 0 and status = 'open' and lower(split_part(handler, ' ', 1)) = ${first})::int mine, count(*) filter (where n > 0)::int total, count(*) filter (where n > 0 and status = 'snoozed' and not ${STAFF})::int snoozed,
      count(*) filter (where n > 0 and status = 'open' and social like '%fb%' and not ${STAFF})::int fb, count(*) filter (where n > 0 and status = 'open' and social like '%ig%' and not ${STAFF})::int ig from ama_os.sms_threads`)[0];
    const sync = await lget("sms_sync"), hist = await lget("sms_hist");
    return { ok: true, rows, counts: c, canSend, sync: { ...(sync ?? {}), histDone: !!hist?.done, histConvs: hist?.n ?? 0 } };
  }
  if (op === "calls" || op === "callnow") { // 16 Dec 2026 (Tate): who is calling, the calls list; Mark and Tate first
    if (op === "callnow") { // 16 Dec 2026 (Tate: "make it faster"): at most every 3 seconds (5 until 17 Dec) (for everyone together), ask GHL for its newest
      // conversations and read any with a call in the last 5 minutes, so a ringing call shows in seconds, not at the next 20-second sync
      await callProbe();
    }
    const q = s(b.q).trim(), digits = q.replace(/\D/g, ""), like = "%" + q.toLowerCase() + "%";
    const W = op === "callnow" ? sql`(c.at > now() - interval '3 minutes' or (c.status ~ 'in-progress' and coalesce(c.duration, 0) = 0 and c.at > now() - interval '2 hours'))` /* 22 Dec 2026 (Tate: a 9:55 call stuck on "Calling out now"): GHL sometimes never says how a call ended, so one still "ringing" after 3 minutes is over */ /* 18 Dec 2026 (Tate): a call still going stays on the card however long it runs */ // 17 Dec 2026 (Tate): outbound calls too
      : q ? sql`(lower(t.name) like ${like} or (length(${digits}) >= 4 and t.phone like ${"%" + digits.slice(-8) + "%"}))`
      : s(b.box) === "problems" ? sql`a.problem` // 17 Dec 2026: calls the AI flagged
      : s(b.box) === "missed" ? sql`c.dir = 'in' and (c.duration = 0 or c.status ~ 'no-answer|missed|busy|cancel|voicemail|fail')` : sql`true`;
    const rows = await sql`select c.id, c.conv_id, c.contact_id, c.dir, c.status, c.duration, c.at, c.by_name, coalesce(t.name, '') as name, coalesce(t.phone, '') as phone,
        right(regexp_replace(coalesce(t.phone, ''), '\\D', '', 'g'), 9) as fam_key, a.summary as ai_summary, a.problem as ai_problem, a.kind as ai_kind, a.severity as ai_sev, a.why as ai_why, a.status as ai_status
      from ama_os.calls c left join ama_os.sms_threads t on t.id = c.conv_id left join ama_os.call_ai a on a.call_id = c.id where not c.hidden and ${W} order by c.at desc limit ${op === "callnow" ? 5 : Math.min(100, Number(b.limit) || 60)} offset ${Math.max(0, Number(b.offset) || 0)}`;
    // 20 Dec 2026 (Tate: one caller showed twice): a call through the menu or the AI receptionist that is then put through to staff is two calls
    // in GHL (the menu part, then the transfer). "On the phone now" shows each caller once: the latest call (the transfer when there is one).
    if (op === "callnow") { const seen = new Set<string>(), live = rows.filter((r) => { const k = String(r.conv_id || r.id); if (seen.has(k)) return false; seen.add(k); return true; });
      // 20 Dec 2026 (Tate: "have it tell me if they are talking to Kate or what"): who the caller is with. Kate putting them through (she set
      // connect_at in the last 3 minutes), a staff phone that picked up (GHL's user on the call), or Kate herself (she has used a tool for this mobile).
      // 21 Dec 2026 (Tate: "every time we update the status it acts like a new call; show how long they have actually been on the phone with us"):
      // the time counts from the first part of this caller's call (Kate or the menu, then the transfer), not from the latest part
      for (const r of live) { const ch = await sql`select at, coalesce(duration, 0)::int as d from ama_os.calls where conv_id = ${r.conv_id} and at > ${r.at}::timestamptz - interval '45 minutes' and at <= ${r.at}::timestamptz order by at desc`;
        let since = new Date(r.at as string).getTime(); for (const x of ch) { const t = new Date(x.at as string).getTime(); if (t >= since) continue; if (x.d === 0 || t + x.d * 1000 >= since - 120000) since = t; else break; }
        r.since = new Date(since).toISOString(); }
      for (const r of live) { const m9 = s(r.fam_key); r.with = "";
        if (r.dir === "out") { // 22 Dec 2026 (Tate: "if you know the phone and who is signed in then no need to show for everyone"): who made the call,
          // the person signed in on that desk phone at the time, or the GHL user's own name; the card then shows only to them
          const u = s((await sql`select user_id from ama_os.calls where id = ${r.id}`)[0]?.user_id);
          const on = u ? (await sql`select name from ama_os.phone_signins where ghl_user = ${u} and in_at <= ${r.at}::timestamptz + interval '1 minute' and coalesce(out_at, until) > ${r.at}::timestamptz order by in_at desc limit 1`)[0] : null;
          const nm = on ? s(on.name) : /^phone voip/i.test(s(r.by_name)) ? "" : s(r.by_name);
          r.owner = nm.split(/\s+/)[0].toLowerCase(); r.with = nm ? "Called by " + nm : ""; continue; }
        if (m9.length === 9 && (await sql`select 1 from ama_os.callbacks where right(regexp_replace(coalesce(mobile, ''), '\\D', '', 'g'), 9) = ${m9} and connect_at > now() - interval '3 minutes' limit 1`).length) { r.with = "Kate is putting them through to staff"; continue; }
        if (r.by_name) { r.with = "Talking to staff (" + s(r.by_name) + ")"; continue; }
        if (m9.length === 9 && (await sql`select 1 from ama_os.voice_calls where at > ${r.at}::timestamptz - interval '1 minute' and right(regexp_replace(coalesce(input->>'mobile', ''), '\\D', '', 'g'), 9) = ${m9} limit 1`).length) r.with = "Talking to Kate"; }
      return { ok: true, rows: live }; }
    const c = (await sql`select count(*) filter (where dir = 'in' and (duration = 0 or status ~ 'no-answer|missed|busy|cancel|voicemail|fail') and at > now() - interval '24 hours')::int missed, count(*)::int total, (select count(*) from ama_os.call_ai where problem and at > now() - interval '7 days')::int problems from ama_os.calls where not hidden`)[0];
    return { ok: true, rows, counts: c };
  }
  if (op === "why") { // 18 Dec 2026 (Tate: "can we see why it isnt delivered?"): GHL's own reason for a text that didn't arrive
    const mid = s(b.mid); if (!mid) return { ok: false, error: "Which text?" };
    const m = (await sql`select m.id, m.status, t.phone from ama_os.sms_messages m left join ama_os.sms_threads t on t.id = m.conv_id where m.id = ${mid}`)[0]; if (!m) return { ok: false, error: "Not found." };
    let j: Row = {}; try { j = await ghl("/conversations/messages/" + mid) as Row; } catch (e) { return { ok: false, error: "GHL didn't answer: " + String(e).slice(0, 120) }; }
    const msg = (j.message ?? j) as Row, found: string[] = [];
    const walk = (o: unknown, path: string, d: number) => { if (!o || typeof o !== "object" || d > 4) return; for (const [k, v] of Object.entries(o as Row)) {
      const p = path ? path + "." + k : k; if (/error|reason|fail|code|carrier|meta/i.test(k) && (typeof v === "string" || typeof v === "number") && String(v).trim()) found.push(p + ": " + String(v).slice(0, 300)); else walk(v, p, d + 1); } };
    walk(msg, "", 0);
    const all = found.join(" | "), code = (/\b(2\d{4}|3\d{4})\b/.exec(all) ?? [])[1] ?? "", ph = s(m.phone), overseas = !!ph && !/^\+?61/.test(ph.replace(/[^\d+]/g, "")) && /^\+/.test(ph);
    const CODES: Record<string, string> = { "21408": "Texting this country isn't switched on for AMA's number.", "21610": "They replied STOP, so texts to them are blocked.", "21211": "The number isn't a valid mobile number.",
      "21612": "AMA's number can't text this number (often an overseas or special number).", "21614": "The number isn't a mobile (probably a landline).", "30003": "Their phone was off or out of reach.", "30004": "Their phone or carrier blocked it.",
      "30005": "The number doesn't exist or isn't in use any more.", "30006": "The number is a landline or can't get texts.", "30007": "Their phone company filtered it as possible spam.", "30008": "Unknown error from their phone company.", "30034": "Blocked: the sending number isn't registered for this kind of message." };
    let why = CODES[code] ?? "";
    if (!why && /unsubscrib|opt.?out|stop/i.test(all)) why = "They unsubscribed (replied STOP), so texts to them are blocked.";
    if (!why && /dnd/i.test(all)) why = "Do Not Disturb is on for this contact in GHL, so texts are blocked.";
    if (!why && overseas) why = "It's an overseas number (" + ph + "). AMA's Australian number usually can't text overseas mobiles.";
    if (!why) why = all ? "GHL gave this reason: " + all.slice(0, 300) : "GHL marked it " + (s(msg.status) || s(m.status) || "failed") + " but didn't say why.";
    return { ok: true, why, code, status: s(msg.status) || s(m.status), detail: all.slice(0, 600), overseas };
  }
  if (op === "to") { const r = await convFor(s(b.phone), seeStaff); return "error" in r ? { ok: false, error: r.error } : { ok: true, id: r.id }; }
  const id = s(b.id); if (!id) return { ok: false, error: "Which conversation?" };
  if (op === "thread") {
    const t = (await sql`select ${SEL}, ${STAFF} as is_staff from ama_os.sms_threads where id = ${id}`)[0]; if (!t || (t.is_staff && !seeStaff)) return { ok: false, error: "Not found." };
    const msgs = await sql`select id, dir, body, at, status, auto, by_name, source, files, channel from ama_os.sms_messages where conv_id = ${id} order by at desc limit ${Math.min(2000, Number(b.limit) || 300)}`;
    for (const m of msgs) m.files = fileList(m.files);
    const notes = await sql`select id, by_name, at, text from ama_os.sms_notes where conv_id = ${id} order by at`;
    const calls = await sql`select c.id, c.dir, c.status, c.duration, c.at, c.by_name, a.summary as ai_summary, a.problem as ai_problem, a.kind as ai_kind, a.severity as ai_sev, a.why as ai_why, a.status as ai_status, a.transcript as ai_tr, a.staff_name as ai_staff, a.caller_name as ai_caller from ama_os.calls c left join ama_os.call_ai a on a.call_id = c.id where c.conv_id = ${id} and not c.hidden order by c.at desc limit 200`; // 17 Dec 2026: with the AI summary and transcript
    if (!b.peek) await sql`update ama_os.sms_threads set seen_at = now(), seen_by = ${me.name} where id = ${id}`; // opened = read (arrow keys only peek)
    return { ok: true, thread: { ...t, unread: b.peek ? t.unread : false }, msgs: msgs.reverse(), notes, calls: calls.reverse(), canSend };
  }
  if (op === "family") { const t = (await sql`select phone from ama_os.sms_threads where id = ${id}`)[0]; return { ok: true, family: t ? await familyByMobile(s(t.phone)).catch(() => null) : null }; }
  if (op === "unread" || op === "read") { await sql`update ama_os.sms_threads set seen_at = ${op === "read" ? new Date() : new Date(0)}, seen_by = ${me.name} where id = ${id}`;
    return { ok: true };
  }
  if (op === "snooze") { // 17 Dec 2026: until a time (b.until, ISO) or until they reply (no until). The family texting back reopens it.
    const u = s(b.until) ? new Date(s(b.until)) : null; if (u && (isNaN(+u) || +u < Date.now() + 60000 || +u > Date.now() + 60 * 864e5)) return { ok: false, error: "Pick a time in the next 60 days." };
    await sql`update ama_os.sms_threads set status = 'snoozed', snooze_until = ${u}, snooze_by = ${me.name}, done_by = ${me.name}, done_at = now(), updated_at = now() where id = ${id}`; return { ok: true }; }
  if (op === "done" || op === "undone") { await sql`update ama_os.sms_threads set status = ${op === "done" ? "done" : "open"}, snooze_until = null, done_by = ${op === "done" ? me.name : ""}, done_at = ${op === "done" ? new Date() : null}, updated_at = now() where id = ${id}`; return { ok: true }; }
  if (op === "spam" || op === "notspam") { // 18 Dec 2026 (Tate): the Spam button; the sender is remembered so their next message goes to Spam too
    const t = (await sql`select phone, contact_id from ama_os.sms_threads where id = ${id}`)[0]; if (!t) return { ok: false, error: "Not found." };
    const d = s(t.phone).replace(/\D/g, ""), keys = [d.length >= 9 ? "p:" + d.slice(-9) : "", s(t.contact_id) ? "c:" + s(t.contact_id) : ""].filter(Boolean);
    if (op === "spam") { await sql`update ama_os.sms_threads set status = 'spam', spam_by = ${me.name}, spam_at = now(), spam_why = '', spam_ok = false, snooze_until = null, updated_at = now() where id = ${id}`;
      for (const k of keys) await sql`insert into ama_os.sms_spam_senders (key, by_name) values (${k}, ${me.name}) on conflict (key) do nothing`; }
    else { await sql`update ama_os.sms_threads set status = 'open', spam_by = '', spam_at = null, spam_why = '', spam_ok = true, updated_at = now() where id = ${id}`;
      if (keys.length) await sql`delete from ama_os.sms_spam_senders where key = any(${keys})`; }
    return { ok: true }; }
  if (op === "take" || op === "drop") { await sql`update ama_os.sms_threads set handler = ${op === "take" ? me.name : ""}, handler_at = now(), updated_at = now() where id = ${id}`; return { ok: true }; }
  if (op === "note") { const tx = s(b.text).trim(); if (!tx) return { ok: false, error: "Type a note." }; await sql`insert into ama_os.sms_notes (conv_id, by_name, text) values (${id}, ${me.name}, ${tx.slice(0, 2000)})`; return { ok: true }; }
  if (op === "refresh") { const U = await users(); const t = (await sql`select full_done from ama_os.sms_threads where id = ${id}`)[0]; await readConv(id, !t?.full_done, U); return { ok: true }; }
  if (op === "tidy") { // 15 Dec 2026 (Mark): "a suggested response based on what i wrote, tidy it up". Nothing sends: the person picks it, edits, presses Send.
    const mode = s(b.mode) === "suggest" ? "suggest" : "edit", how = s(b.how).slice(0, 80); // how: Shorter, Warmer, More formal
    const draft = mode === "suggest" ? "" : s(b.text).trim(), th = (await sql`select name from ama_os.sms_threads where id = ${id}`)[0];
    const chan = ["fb", "ig"].includes(s(b.channel)) ? s(b.channel) : "sms", social = chan !== "sms";
    const recent = (await sql`select dir, body, auto, by_name, at, channel from ama_os.sms_messages where conv_id = ${id} order by at desc limit 12`).reverse();
    const conv = recent.map((m) => (m.dir === "in" ? "Family" : m.auto ? "AMA (automatic)" : "AMA (" + fname(s(m.by_name)) + ")") + (m.channel !== "sms" ? " [" + CHAN_NAME[s(m.channel)] + "]" : "") + ": " + s(m.body).slice(0, 600)).join("\n");
    const k = await secretKey("ANTHROPIC_API_KEY"); if (!k) return { ok: false, error: "No AI key set up." };
    const prompt = "You help AMA (Australian Martial Arts, a martial arts school for kids and adults in Sydney) staff reply to families by " + (social ? CHAN_NAME[chan] + " message (a direct message to AMA's " + (chan === "ig" ? "Instagram" : "Facebook page") + "; the person may not be a member yet, so if they are asking about classes, be welcoming and helpful)" : "text message") + ".\n" +
      "Rules: Australian English. Warm, clear, professional and kind, like a friendly front-desk team member; never stiff or salesy. Keep every fact, promise and detail the staff member wrote; do not add new facts, times, prices or promises. " +
      "Fix spelling, grammar and punctuation, and make it read naturally.  " + (social ? "Keep it short and conversational, a few sentences at most." : "Keep it short: one text (160 characters) if it fits, never more than three.") + " Plain characters only: straight quotes and apostrophes, no emoji, no curly quotes, no dashes like an en or em dash. " +
      "Start with 'Hi " + (fname(s(th?.name)) || "there") + ",' unless the conversation is mid-flow. Sign off with the staff member's first name (" + fname(me.name) + ") only if it reads naturally. No hashtags, no links unless the staff member wrote them.\n\n" +
      "The conversation so far (oldest first):\n" + (conv || "(none)") + "\n\n" +
      (draft ? "What the staff member wrote (tidy this up):\n" + draft : "The staff member has not written anything yet: suggest a reply to the family's latest text. If it needs facts you don't have (a time, a price, a yes or no), put them in [square brackets] for the staff member to fill in.") +
      (how ? "\n\nAlso make it: " + how + "." + (s(b.prev) ? " Start from this version: " + s(b.prev).slice(0, 1200) : "") : "") +
      "\n\nReply with the text message only, nothing else.";
    const r = await claudeFetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: AbortSignal.timeout(45000), headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 800, messages: [{ role: "user", content: prompt }] }) });
    const j = await r.json().catch(() => ({})) as { content?: { type?: string; text?: string }[]; error?: { message?: string } };
    if (!r.ok) return { ok: false, error: "AI didn't answer: " + s(j.error?.message).slice(0, 120) };
    const { smsClean } = await import("./send.ts");
    const out = smsClean((j.content ?? []).filter((c) => c.type === "text").map((c) => s(c.text)).join("\n").replace(/^["']|["']$/g, ""));
    return { ok: true, text: out, from: draft ? "tidy" : "suggest" };
  }
  if (op === "send") { // 15 Dec 2026: on the channel the staff member picked: a text, or Facebook Messenger / Instagram (Meta: within 24 hours of their last message)
    const chan = ["fb", "ig"].includes(s(b.channel)) ? s(b.channel) : "sms";
    if (!canSend) return { ok: false, error: "Replies from AMA OS are being checked by Mark first. Reply in GHL for now." };
    const { smsClean } = await import("./send.ts"); // curly quotes and dashes to plain ones (they turn one text into several)
    const text = smsClean(s(b.text).replace(/\r/g, "")); if (!text) return { ok: false, error: "Type the text first." };
    if (chan === "sms" && /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/u.test(text)) return { ok: false, error: "No emoji in texts (they make each text cost much more)." };
    const t = (await sql`select contact_id, fb_in_at, ig_in_at from ama_os.sms_threads where id = ${id}`)[0]; if (!t?.contact_id) return { ok: false, error: "No GHL contact on this conversation." };
    if (chan !== "sms") { const lastIn = t[chan + "_in_at"] as Date | null;
      if (!lastIn) return { ok: false, error: "They haven't messaged AMA on " + CHAN_NAME[chan] + ", so a reply can't go there." };
      if (Date.now() - new Date(lastIn).getTime() > 24 * 3600e3) return { ok: false, error: CHAN_NAME[chan] + " only lets AMA reply within 24 hours of their last message. Send a text instead, or wait for them to write again." };
      if (text.length > (chan === "ig" ? 1000 : 2000)) return { ok: false, error: "Too long for " + CHAN_NAME[chan] + " (" + (chan === "ig" ? 1000 : 2000) + " characters at most)." }; }
    const tok = await secretKey("GHL_TOKEN");
    const r = await fetch(BASE + "/conversations/messages", { method: "POST", signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + tok, Version: "2021-04-15", Accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ type: chan === "fb" ? "FB" : chan === "ig" ? "IG" : "SMS", contactId: s(t.contact_id), message: text.slice(0, 1500) }) });
    const j = await r.json().catch(() => ({})) as Row; if (!r.ok) return { ok: false, error: "GHL didn't send it (" + r.status + "): " + s(j.message).slice(0, 120) };
    const mid = s(j.messageId || (j.message as Row)?.id || j.id);
    if (mid) await sql`insert into ama_os.sms_messages (id, conv_id, contact_id, dir, body, at, status, source, auto, by_name, channel) values (${mid}, ${id}, ${s(t.contact_id)}, 'out', ${text}, now(), 'sent', 'amaos', false, ${me.name}, ${chan})
      on conflict (id) do update set by_name = excluded.by_name, auto = false`;
    await sql`update ama_os.sms_threads set last_at = now(), last_in = false, last_body = left(${text}, 300), last_auto = false, n = n + 1, last_channel = ${chan}, handler = case when handler = '' then ${me.name} else handler end, updated_at = now() where id = ${id}`;
    await sql`insert into ama_os.audit (actor, action, detail) values (${me.name}, ${chan === "sms" ? "text sent" : chan + " message sent"}, ${sql.json({ conv: id, chars: text.length, channel: chan } as never)})`.catch(() => {});
    return { ok: true, id: mid };
  }
  return { ok: false, error: "Unknown texts request." };
}
