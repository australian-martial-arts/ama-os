// Family emails (14 Dec 2026, Mark: "build it"): an email to AMA families from AMA OS, by school and age group or to everyone, with each
// school's own version if wanted. Sent one by one from the info@ Gmail mailbox (so replies land in the info@ inbox), a batch every few minutes,
// with a record of every family it went to. Mark and Tate only. Families come from the main-school list (where each family's children
// signed in over the last 4 weeks, matched to their GHL contact); "Refresh the list" rebuilds it.
// 14 Dec 2026 (Mark: "look at what mailchimp does ... all the main features"): saved emails, scheduled sends, A/B subject tests (a test
// group first, then the better subject to the rest), open and click reports by school, a resend to families who didn't open, and an
// unsubscribe link in every email (the family is skipped on every later family email; their GHL contact is tagged so staff can see it).
import { sql } from "./amaos.ts";
import { INFO_EMAIL as INFO } from "./send.ts";

type Fam = { parent: string; email: string; mobile: string; main: string; students?: string[]; groups?: string[] };
type Item = { cid: string; email: string; first: string; school: string; st: string; v?: "a" | "b"; w?: 1 };
type Job = { id: string; by: string; at: number; subject: string; subjectB?: string; html: Record<string, string>; items: Item[]; links?: Record<string, string[]>;
  sendAt?: number; started?: number; paused?: string; lastBatch?: number; ab?: { pct: number; hours: number; winner?: "a" | "b"; at?: number; why?: string }; of?: string; done?: boolean; stopped?: boolean };
export const SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
export const FM_USERS = ["mark", "tate"];
// 14 Dec 2026 (Mark: "Send through info@ Gmail"): GHL could only send from its own address (newsletter@lc.train-ama.com) and kept the
// replies in GHL, so Family emails now go from the info@ Gmail mailbox itself (gmailSendHtml), at most DAY_CAP a day.
const DAY_CAP = 1500, BATCH = 100, BATCH_GAP = 5;
void INFO;
const LOC = "mJHWOMMUzCTf7U6UVESA";
const MAILFN = (Deno.env.get("SUPABASE_URL") ?? "https://ptdrcxngaptcgswfbjhg.supabase.co") + "/functions/v1/amaos-mail";
const SITE = "https://ama-os.train-ama.com";
export const UNSUB_TAG = "unsubscribed family emails";
const keyOf = (r: { mobile: string; email: string }) => r.mobile || r.email;
const firstOf = (n: string) => { const f = String(n ?? "").trim().split(/\s+/)[0] ?? ""; return f ? f[0].toUpperCase() + f.slice(1).toLowerCase() : ""; };
const audit = (who: string, action: string, detail: unknown) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who}, ${""}, ${"staff"}, ${action}, ${sql.json(detail as never)})`;

// ---- each email's own code: which send and which family on it (signed, so it can't be made up) ----
const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function mhmac(data: string) {
  const k = Deno.env.get("AMAOS_TOKEN_KEY") ?? ""; if (k.length < 32) throw new Error("token key missing");
  const key = await crypto.subtle.importKey("raw", enc.encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("mail|" + data)))).slice(0, 22);
}
export async function mailTok(job: string, n: number) { const p = job + "." + n.toString(36); return p + "." + await mhmac(p); }
export async function mailParse(t: string): Promise<{ job: string; n: number } | null> {
  const m = /^([A-Z0-9]{3,20})\.([0-9a-z]{1,6})\.([A-Za-z0-9_-]{22})$/.exec(String(t ?? "")); if (!m) return null;
  const want = await mhmac(m[1] + "." + m[2]); let diff = 0; for (let i = 0; i < 22; i++) diff |= want.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff ? null : { job: m[1], n: parseInt(m[2], 36) };
}

// ---- age groups ----
// 14 Dec 2026 (Mark): "add age group": each family's age groups from their students' ages in EFC
export const GROUPS = ["Mini Dragons", "Little Dragons", "Dragons", "Ninjas", "Teens", "Adults"];
const groupOf = (age: number) => age < 3 ? "Mini Dragons" : age <= 5 ? "Little Dragons" : age <= 8 ? "Dragons" : age <= 12 ? "Ninjas" : age <= 17 ? "Teens" : "Adults";
async function groupsByFamily() {
  const { members } = await import("./checkday.ts"), out: Record<string, Set<string>> = {};
  for (const m of await members()) { const mob = String(m["Mobile"] ?? "").replace(/\D/g, "").slice(-9), em = String(m["Email"] ?? "").trim().toLowerCase(), k = mob ? "0" + mob : em, age = Number(m["Age"]);
    if (!k || !(age >= 0) || String(m["Age"]) === "") continue; (out[k] ??= new Set()).add(groupOf(age)); if (mob && em) (out[em] ??= new Set()).add(groupOf(age)); }
  return out;
}

// ---- the family list (the cache key keeps its first name, xmas26_families) ----
type List = { rows: Fam[]; done: Record<string, string>; built?: number };
const cidIn = (v: string | undefined) => (/^(?:tagged|found) (\S+)/.exec(v ?? "") ?? [])[1] ?? "";
async function suppressed() { const r = await sql`select email from ama_os.mail_suppress`; return new Set(r.map((x) => String(x.email))); }
async function families(): Promise<(Fam & { cid: string })[]> {
  const c = await sql`select data, at from ama_os.cache where key = 'xmas26_families'`; if (!c.length) return [];
  const D = c[0].data as List, G = await groupsByFamily().catch(() => ({} as Record<string, Set<string>>));
  // 14 Dec 2026: one row per email address (two family rows can share a parent's email), so the screen's count and the send match
  const seen = new Set<string>();
  return D.rows.map((r) => ({ ...r, cid: cidIn(D.done[keyOf(r)]), groups: [...(G[keyOf(r)] ?? G[r.email.toLowerCase()] ?? [])] })).filter((r) => r.cid && r.email)
    .filter((r) => { const k = r.email.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}
export async function fmAudience() {
  const c = await sql`select at, data->'rows' as rows, data->'done' as done from ama_os.cache where key = 'xmas26_families'`, X = await suppressed();
  const all = await families(), F = all.filter((f) => !X.has(f.email.toLowerCase())), by: Record<string, number> = {};
  for (const f of F) by[f.main] = (by[f.main] || 0) + 1;
  const rows = (c[0]?.rows ?? []) as Fam[], done = (c[0]?.done ?? {}) as Record<string, string>, looking = rows.filter((r) => !done[keyOf(r)]).length;
  // each family as [school, its age groups], so the screen can count any mix of schools and age groups
  const fams = F.map((f) => [SCHOOLS.indexOf(f.main), (f.groups ?? []).map((g) => GROUPS.indexOf(g)).filter((i) => i >= 0)]);
  return { ok: true, total: F.length, by, listAt: c[0]?.at ?? null, groups: GROUPS, fams, unsub: all.length - F.length, looking };
}
/** The GHL contact for a family: by mobile, then exact email, then exact number. */
async function findCid(r: Fam) {
  const { ghl } = await import("./ghl.ts"), { contactByPhone } = await import("./send.ts");
  let cid = r.mobile ? await contactByPhone("+61" + r.mobile.replace(/^0/, "")).catch(() => "") : "";
  if (!cid && r.email) { const q = await ghl("/contacts/search/duplicate", { locationId: LOC, email: r.email }).catch(() => ({})) as Record<string, unknown>; cid = String((q.contact as Record<string, unknown> | undefined)?.id ?? ""); }
  if (!cid && r.mobile) { const q = await ghl("/contacts/search/duplicate", { locationId: LOC, number: "+61" + r.mobile.replace(/^0/, "") }).catch(() => ({})) as Record<string, unknown>; cid = String((q.contact as Record<string, unknown> | undefined)?.id ?? ""); }
  return cid;
}
/** Find the GHL contact of families on the list that haven't been looked up yet (after a refresh). */
export async function fmLookup(budgetMs = 60000) {
  const c = await sql`select data from ama_os.cache where key = 'xmas26_families'`; if (!c.length) return 0;
  const D = c[0].data as List, todo = D.rows.filter((r) => !D.done[keyOf(r)]), t0 = Date.now(); if (!todo.length) return 0;
  let n = 0;
  for (let i = 0; i < todo.length && Date.now() - t0 < budgetMs; i += 5) await Promise.all(todo.slice(i, i + 5).map(async (r) => { const cid = await findCid(r).catch(() => ""); D.done[keyOf(r)] = cid ? "found " + cid : "no contact"; n++; }));
  await sql`update ama_os.cache set data = ${sql.json(D as never)} where key = 'xmas26_families'`;
  return n;
}
/** Rebuild the list: each family's main school from EFC sign-ins over the last 4 weeks (else their EFC home school). Contacts already
 *  found are kept; new families are looked up now and over the next few runs. */
export async function fmRefresh(me: { name: string }, days = 28) {
  const E = await import("./efc.ts"), CD = await import("./checkday.ts");
  const ymdOf = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)), jobs: [string, string][] = [];
  for (const sc of SCHOOLS) for (let i = 1; i <= days; i++) jobs.push([sc, ymdOf(Date.now() - i * 864e5)]);
  const att: Record<string, Record<string, number>> = {}, locs: Record<string, string> = {}; let bad = 0;
  for (const sc of SCHOOLS) locs[sc] = await E.efcLoc(sc);
  for (let i = 0; i < jobs.length; i += 12) await Promise.all(jobs.slice(i, i + 12).map(async ([sc, d]) => {
    const r = await E.efcGet(sc, "/version/1/locations/" + locs[sc] + "/calendar/sessions/" + d + "/bookings"); if (r.code !== 200) { bad++; return; }
    for (const x of (Array.isArray(r.body) ? r.body as Record<string, unknown>[] : [])) { if (x.status === "cancelled") continue; const mid = String((x.member as Record<string, unknown>)?.id ?? "");
      if (!mid || !(x.attended || (x.checkIn as Record<string, unknown>)?.status === "present")) continue; (att[mid] = att[mid] || {})[sc] = (att[mid][sc] || 0) + 1; } }));
  if (bad > jobs.length / 4) return { ok: false, error: "EFC didn't answer for " + bad + " of " + jobs.length + " days. Try again in a few minutes." };
  const fam: Record<string, Fam & { by: Record<string, number>; home: string }> = {};
  for (const m of await CD.members()) {
    const mob = String(m["Mobile"] ?? "").replace(/\D/g, "").slice(-9), em = String(m["Email"] ?? "").trim().toLowerCase(), key = mob || em; if (!key) continue;
    const f = fam[key] = fam[key] || { parent: String(m["Parent"] || m["Student"] || ""), email: em, mobile: mob ? "0" + mob : "", students: [], by: {}, home: String(m.school), main: "" };
    const st = String(m["Student"] ?? ""); if (st && !f.students!.includes(st)) f.students!.push(st);
    for (const [sc, n] of Object.entries(att[String(m["Member ID"])] ?? {})) f.by[sc] = (f.by[sc] || 0) + n;
  }
  const rows: Fam[] = Object.values(fam).map((f) => { const best = Object.entries(f.by).sort((a, b) => b[1] - a[1])[0]; return { parent: f.parent, email: f.email, mobile: f.mobile, students: f.students, main: best ? best[0] : f.home }; })
    .filter((r) => SCHOOLS.includes(r.main));
  const old = await sql`select data from ama_os.cache where key = 'xmas26_families'`, was = (old[0]?.data as List | undefined)?.done ?? {}, done: Record<string, string> = {};
  for (const r of rows) { const v = was[keyOf(r)]; if (v && v !== "no contact" && !/^failed/.test(v)) done[keyOf(r)] = v; }
  await sql`insert into ama_os.cache (key, data, at) values ('xmas26_families', ${sql.json({ rows, done, built: Date.now() } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await audit(me.name, "family email list refreshed", { families: rows.length, toLookUp: rows.length - Object.keys(done).length });
  const n = await fmLookup(40000);
  return { ok: true, families: rows.length, lookedUp: n, left: Math.max(0, rows.filter((r) => !done[keyOf(r)]).length - n) };
}

// ---- the email each family gets ----
const LINK = /href\s*=\s*"(https?:\/\/[^"]+)"/gi;
const linksOf = (html: string) => { const out: string[] = []; for (const m of html.matchAll(LINK)) if (!out.includes(m[1])) out.push(m[1]); return out; };
const htmlFor = (j: { html: Record<string, string> }, school: string) => j.html[school] ?? j.html["*"] ?? "";
const verOf = (j: { html: Record<string, string> }, school: string) => j.html[school] !== undefined ? school : "*";
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&middot;/g, "·").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 4000);
/** Personalise one email: first name, school, tracked links, the open pixel and the unsubscribe link. */
async function build(html: string, links: string[], x: { first: string; school: string }, job: string, n: number) {
  const tok = await mailTok(job, n), unsub = SITE + "/unsub/?t=" + tok, test = job === "TEST", own = /\{\{\s*unsubscribe\s*\}\}/.test(html);
  let h = html.replace(/\{\{\s*contact\.first_name\s*\}\}/g, x.first || "there").replace(/\{\{\s*school\s*\}\}/g, x.school || "AMA");
  if (!test) h = h.replace(LINK, (all, u) => { const i = links.indexOf(u); return i < 0 ? all : 'href="' + MAILFN + "?k=c&t=" + tok + "&l=" + i + '"'; });
  h = h.replace(/\{\{\s*unsubscribe\s*\}\}/g, unsub);
  const foot = own ? "" : '<div style="text-align:center;font:12px/1.5 Arial,Helvetica,sans-serif;color:#8a8a8a;padding:14px 12px 26px">You are getting this because your family trains at Australian Martial Arts Academy' +
    (x.school ? " " + x.school : "") + '.<br><a href="' + unsub + '" style="color:#8a8a8a;text-decoration:underline">Unsubscribe from these emails</a></div>';
  const pixel = test ? "" : '<img src="' + MAILFN + "?k=o&t=" + tok + '" width="1" height="1" alt="" style="display:block;border:0;width:1px;height:1px;overflow:hidden">';
  h = /<\/body>/i.test(h) ? h.replace(/<\/body>(?![\s\S]*<\/body>)/i, foot + pixel + "</body>") : h + foot + pixel;
  return { html: h, text: textOf(h) + "\n\nUnsubscribe: " + unsub, unsub: { url: unsub, post: MAILFN + "?k=u&t=" + tok } };
}
const subjOf = (j: Job, x: Item) => (x.v === "b" && j.subjectB ? j.subjectB : j.subject).replace(/\[school\]|\{\{\s*school\s*\}\}/gi, x.school).replace(/\s{2,}/g, " ").trim();

/** 28 Dec 2026 (Laurie): where a test goes. A login named after a mobile (hub-...@staff.amatoolkit.local) isn't an inbox, so the staff
 *  member's contact email is used; only ever the sender's own (a "to" from the browser is ignored). */
async function myInbox(login?: string) {
  const l = String(login ?? "").trim().toLowerCase();
  const c = String((await sql`select contact_email from ama_os.staff where lower(email) = ${l}`.catch(() => []))[0]?.contact_email ?? "").trim().toLowerCase();
  return c || (/@staff\.amatoolkit\.local$/.test(l) ? "" : l);
}
/** A test to the person sending it (their own email), one per school version (and per subject in an A/B test), marked TEST. */
export async function fmTest(me: { name: string; email?: string }, b: Record<string, unknown>) {
  const { gmailSendHtml } = await import("./gmail.ts");
  const html = (b.html ?? {}) as Record<string, string>, subject = String(b.subject ?? "").trim(), subjectB = String(b.subjectB ?? "").trim(), to = await myInbox(me.email);
  if (!subject || !Object.keys(html).length) return { ok: false, error: "Add a subject and the email first." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { ok: false, error: "There's no email address saved for you in AMA OS, so the test has nowhere to go. Ask Tate to add yours." };
  const out: string[] = [];
  for (const [sc, h] of Object.entries(html).slice(0, 6)) for (const s of subjectB ? [subject, subjectB] : [subject]) {
    const school = sc === "*" ? "" : sc, e = await build(h, [], { first: firstOf(me.name), school }, "TEST", 0);
    out.push((sc === "*" ? "Everyone" : sc) + (subjectB ? (s === subject ? " A" : " B") : "") + ": " + await gmailSendHtml(to, "[TEST] " + s.replace(/\[school\]|\{\{\s*school\s*\}\}/gi, school).replace(/\s{2,}/g, " ").trim(), e.html, e.text, e.unsub));
  }
  return { ok: true, to, out };
}

const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
/** Start a send (now or at a set time). The families are fixed now; the batches go out over the next minutes. */
export async function fmSend(me: { name: string }, b: Record<string, unknown>) {
  const html = (b.html ?? {}) as Record<string, string>, subject = String(b.subject ?? "").trim(), subjectB = String(b.subjectB ?? "").trim(), schools = ((b.schools ?? []) as string[]).filter((x) => SCHOOLS.includes(x));
  if (!subject || !Object.keys(html).length || !schools.length) return { ok: false, error: "Add a subject, the email and at least one school." };
  const sendAt = Number(b.sendAt ?? 0) || 0; if (sendAt && (sendAt < Date.now() - 60000 || sendAt > Date.now() + 60 * 864e5)) return { ok: false, error: "Pick a time in the next 60 days." };
  const ages = ((b.groups ?? []) as string[]).filter((g) => GROUPS.includes(g)), allAges = !ages.length || ages.length === GROUPS.length, X = await suppressed();
  const F = (await families()).filter((f) => schools.includes(f.main) && (allAges || (f.groups ?? []).some((g) => ages.includes(g)))), seen = new Set<string>(), items: Item[] = [];
  for (const f of F) { const k = f.email.toLowerCase(); if (seen.has(k) || X.has(k)) continue; seen.add(k); if (!htmlFor({ html }, f.main)) continue; items.push({ cid: f.cid, email: f.email, first: firstOf(f.parent), school: f.main, st: "" }); }
  if (!items.length) return { ok: false, error: "Nobody to send to." };
  if (Number(b.expect) !== items.length) return { ok: false, error: "The count changed (" + items.length + " now). Check and send again.", count: items.length };
  let ab: Job["ab"];
  if (subjectB) { // A/B: a test group gets A or B; after the wait the subject with more opens goes to everyone else. 100% = a plain half and half.
    const pct = Math.max(10, Math.min(100, Number(b.abPct ?? 20) || 20)), hours = Math.max(1, Math.min(24, Number(b.abHours ?? 3) || 3)), testN = pct >= 100 ? items.length : Math.max(2, Math.round(items.length * pct / 100));
    shuffle(items).forEach((x, i) => { if (i < testN) x.v = i % 2 ? "b" : "a"; else x.w = 1; });
    ab = { pct, hours };
  }
  const id = "FM" + Date.now().toString(36).toUpperCase(), links: Record<string, string[]> = {}; for (const [k, h] of Object.entries(html)) links[k] = linksOf(h);
  const job: Job = { id, by: me.name, at: Date.now(), subject, ...(subjectB ? { subjectB, ab } : {}), html, items, links, ...(sendAt > Date.now() ? { sendAt } : {}) };
  await sql`insert into ama_os.cache (key, data, at) values (${"fammail_" + id}, ${sql.json(job as never)}, now())`;
  await audit(me.name, "family email send", { id, subject, subjectB: subjectB || undefined, schools, ages: allAges ? "all" : ages, count: items.length, sendAt: job.sendAt ? new Date(job.sendAt).toISOString() : "now" });
  return { ok: true, id, count: items.length, sendAt: job.sendAt ?? null };
}
/** Who on a finished send hasn't opened or clicked it (and hasn't unsubscribed). */
async function notOpened(j: Job) {
  const ev = await sql`select distinct n from ama_os.mail_events where job = ${j.id} and kind in ('open', 'click', 'unsub')`, saw = new Set(ev.map((e) => Number(e.n))), X = await suppressed();
  return j.items.filter((x, i) => /^sent/.test(x.st) && !saw.has(i) && !X.has(x.email.toLowerCase()));
}
/** A new send of the same email to the families on an earlier send who haven't opened it. */
export async function fmResend(me: { name: string }, b: Record<string, unknown>) {
  const r = await sql`select data from ama_os.cache where key = ${"fammail_" + String(b.id ?? "")}`; if (!r.length) return { ok: false, error: "Not found." };
  const j = r[0].data as Job; if (!j.done) return { ok: false, error: "Wait until that send has finished." };
  const items: Item[] = (await notOpened(j)).map((x) => ({ cid: x.cid, email: x.email, first: x.first, school: x.school, st: "" }));
  if (!items.length) return { ok: false, error: "Everyone on that send has opened it." };
  if (Number(b.expect) !== items.length) return { ok: false, error: "The count changed (" + items.length + " now). Check and send again.", count: items.length };
  const subject = String(b.subject ?? "").trim() || j.subject, id = "FM" + Date.now().toString(36).toUpperCase(), sendAt = Number(b.sendAt ?? 0) || 0;
  const job: Job = { id, by: me.name, at: Date.now(), subject, html: j.html, items, links: j.links, of: j.id, ...(sendAt > Date.now() ? { sendAt } : {}) };
  await sql`insert into ama_os.cache (key, data, at) values (${"fammail_" + id}, ${sql.json(job as never)}, now())`;
  await audit(me.name, "family email resend", { id, of: j.id, subject, count: items.length });
  return { ok: true, id, count: items.length };
}
export async function fmResendCount(id: string) {
  const r = await sql`select data from ama_os.cache where key = ${"fammail_" + id}`; if (!r.length) return { ok: false, error: "Not found." };
  const j = r[0].data as Job; return { ok: true, count: (await notOpened(j)).length, subject: j.subject };
}

/** Unique opens (an open or a click) per A/B subject, for the test group. */
async function abOpens(j: Job) {
  const ev = await sql`select distinct n from ama_os.mail_events where job = ${j.id} and kind in ('open', 'click')`, saw = new Set(ev.map((e) => Number(e.n)));
  const c = { a: { sent: 0, opened: 0 }, b: { sent: 0, opened: 0 } };
  j.items.forEach((x, i) => { if (!x.v || x.w || !/^sent/.test(x.st)) return; c[x.v].sent++; if (saw.has(i)) c[x.v].opened++; });
  return c;
}
/** Each run: the next batch of every unfinished send that's due; and any new families still to look up. */
export async function fmTick(budgetMs = 90000) {
  const { gmailSendHtml } = await import("./gmail.ts"), t0 = Date.now(), out: string[] = [];
  // 14 Dec 2026 (Mark): sent from info@ Gmail, which allows about 2,000 a day; Family emails uses at most DAY_CAP and carries on the next day
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date()), dc = await sql`select data from ama_os.cache where key = 'fammail_gmail_day'`;
  const day = (dc[0]?.data as { d: string; n: number } | undefined)?.d === today ? dc[0].data as { d: string; n: number } : { d: today, n: 0 };
  const saveDay = () => sql`insert into ama_os.cache (key, data, at) values ('fammail_gmail_day', ${sql.json(day as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  const jobs = await sql`select key, data from ama_os.cache where key like 'fammail_FM%' and coalesce((data->>'done')::boolean, false) = false and coalesce((data->>'stopped')::boolean, false) = false order by at limit 10`;
  for (const r of jobs) {
    const j = r.data as Job; if (j.sendAt && j.sendAt > Date.now()) continue;
    if (Date.now() - t0 > budgetMs) break;
    j.started ??= Date.now();
    if (j.ab && !j.ab.winner && !j.items.some((x) => !x.w && !x.st) && j.items.some((x) => x.w)) { // test group done: pick the winner once the wait is over
      j.ab.at ??= Date.now();
      if (Date.now() - j.ab.at >= j.ab.hours * 3600000) { const c = await abOpens(j), ra = c.a.sent ? c.a.opened / c.a.sent : 0, rb = c.b.sent ? c.b.opened / c.b.sent : 0;
        const win: "a" | "b" = rb > ra ? "b" : "a"; j.ab.winner = win; j.ab.why = "A opened by " + c.a.opened + " of " + c.a.sent + ", B by " + c.b.opened + " of " + c.b.sent;
        j.items.forEach((x) => { if (x.w) { delete x.w; x.v = win; } }); out.push(j.id + ": subject " + win.toUpperCase() + " won (" + j.ab.why + ")"); }
      else { await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`; continue; }
    }
    j.items.forEach((x) => { if (/^failed - Gmail Quota/i.test(x.st)) x.st = ""; }); // tried again
    const todo = j.items.map((x, i) => [x, i] as [Item, number]).filter(([x]) => !x.st && !x.w); let n = 0;
    if (day.n >= DAY_CAP && todo.length) { j.paused = "Today's limit reached; the rest go tomorrow morning"; await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`; continue; }
    // 14 Dec 2026 (Mark: "limit it to 100 email batches"): at most BATCH emails per send per run, a batch every BATCH_GAP minutes
    if (j.lastBatch && Date.now() - j.lastBatch < BATCH_GAP * 60000) continue;
    // claim the batch in one statement, so two runs at the same moment can't both send it
    const now = Date.now(), claim = await sql`update ama_os.cache set data = jsonb_set(data, '{lastBatch}', to_jsonb(${now}::bigint)) where key = ${r.key} and coalesce((data->>'lastBatch')::bigint, 0) < ${now - BATCH_GAP * 60000} returning key`;
    if (!claim.length) continue;
    delete j.paused; j.lastBatch = now; const cap = Math.min(BATCH, todo.length);
    // 14 Dec 2026: Gmail allows only so many sends a minute, so two at a time with a short pause (a batch of 100 takes about 2 minutes);
    // a send turned away for that limit is simply tried again in the next batch
    for (let i = 0; i < cap && Date.now() - t0 < budgetMs && day.n < DAY_CAP; i += 2) {
      if (i) await new Promise((r) => setTimeout(r, 1800));
      await Promise.all(todo.slice(i, Math.min(i + 2, cap)).slice(0, Math.max(0, DAY_CAP - day.n)).map(async ([x, k]) => { day.n++; const v = verOf(j, x.school), e = await build(htmlFor(j, x.school), j.links?.[v] ?? [], x, j.id, k);
        x.st = await gmailSendHtml(x.email, subjOf(j, x), e.html, e.text, e.unsub).catch((err) => "failed - " + String(err).slice(0, 80));
        if (/quota|rate limit|too many/i.test(x.st)) { x.st = ""; day.n--; } else n++; }));
      await saveDay();
      await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`; // saved after every pair, so a restart never sends to the same family twice
    }
    if (j.ab && !j.ab.winner && !j.items.some((x) => !x.w && !x.st)) j.ab.at ??= Date.now();
    if (!j.items.some((x) => !x.st)) j.done = true;
    await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`;
    if (n) out.push(j.id + ": " + n + " sent this run" + (j.done ? ", finished" : ""));
  }
  if (Date.now() - t0 < budgetMs - 20000) { const n = await fmLookup(Math.min(40000, budgetMs - (Date.now() - t0) - 15000)).catch(() => 0); if (n) out.push("looked up " + n + " new families"); }
  return out;
}

/** The sends, newest first, each with its report: opens, clicks, unsubscribes, by school, top links, the A/B result. */
export async function fmStatus() {
  const rows = await sql`select data from ama_os.cache where key like 'fammail_FM%' order by at desc limit 12`, ids = rows.map((r) => String((r.data as Job).id));
  const ev = ids.length ? await sql`select distinct job, n, kind, link from ama_os.mail_events where job = any(${ids})` : [];
  return { ok: true, jobs: rows.map((r) => { const j = r.data as Job, sentI = new Set<number>(), failed: Item[] = [];
    j.items.forEach((x, i) => { if (/^sent/.test(x.st)) sentI.add(i); else if (x.st) failed.push(x); });
    const E = ev.filter((e) => e.job === j.id), opened = new Set<number>(), clicked = new Set<number>(), unsub = new Set<number>(), linkHits: Record<string, Set<number>> = {};
    for (const e of E) { const n = Number(e.n); if (!sentI.has(n)) continue; if (e.kind === "open" || e.kind === "click") opened.add(n); if (e.kind === "unsub") unsub.add(n);
      if (e.kind === "click") { clicked.add(n); const x = j.items[n], u = x ? (j.links?.[verOf(j, x.school)] ?? [])[Number(e.link)] : ""; if (u) (linkHits[u] ??= new Set()).add(n); } }
    const by: Record<string, { total: number; sent: number; opened: number; clicked: number }> = {};
    j.items.forEach((x, i) => { const s = by[x.school] ??= { total: 0, sent: 0, opened: 0, clicked: 0 }; s.total++; if (sentI.has(i)) s.sent++; if (opened.has(i)) s.opened++; if (clicked.has(i)) s.clicked++; });
    let abRes: Record<string, unknown> | null = null;
    if (j.subjectB) { const c = { a: { sent: 0, opened: 0 }, b: { sent: 0, opened: 0 } }; j.items.forEach((x, i) => { if (!x.v || !sentI.has(i)) return; c[x.v].sent++; if (opened.has(i)) c[x.v].opened++; });
      abRes = { a: j.subject, b: j.subjectB, pct: j.ab?.pct, hours: j.ab?.hours, winner: j.ab?.winner ?? null, why: j.ab?.why ?? "", waitUntil: j.ab?.at && !j.ab.winner ? j.ab.at + j.ab.hours * 3600000 : null, counts: c }; }
    return { id: j.id, by: j.by, at: j.at, sendAt: j.sendAt ?? null, started: j.started ?? null, subject: j.subject, of: j.of ?? null, total: j.items.length, sent: sentI.size, waiting: j.items.filter((x) => !x.st).length,
      failed: failed.length, paused: j.paused ?? null, done: !!j.done, stopped: !!j.stopped, opened: opened.size, clicked: clicked.size, unsub: unsub.size, schools: by, ab: abRes,
      links: Object.entries(linkHits).map(([u, s]) => ({ u: u.replace(/&amp;/g, "&"), n: s.size })).sort((a, b) => b.n - a.n).slice(0, 8),
      notSent: failed.slice(0, 40).map((x) => ({ email: x.email, school: x.school, why: x.st.slice(0, 90) })) }; }) };
}
export async function fmStop(me: { name: string }, id: string) {
  const r = await sql`select data from ama_os.cache where key = ${"fammail_" + id}`; if (!r.length) return { ok: false, error: "Not found." };
  const j = r[0].data as Job; j.stopped = true; await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${"fammail_" + id}`;
  await audit(me.name, j.sendAt && !j.started ? "family email schedule cancelled" : "family email stopped", { id });
  return { ok: true };
}

// ---- saved emails (drafts) ----
type Draft = { id: string; name: string; subject: string; subjectB?: string; mode: string; html: Record<string, string>; pick?: Record<string, boolean>; ages?: Record<string, boolean>; by: string; at: number; archived?: boolean };
export async function fmDrafts() {
  const r = await sql`select data->>'id' as id, data->>'name' as name, data->>'by' as by, data->>'at' as at from ama_os.cache where key like 'fammail_draft_%' and coalesce((data->>'archived')::boolean, false) = false order by at desc limit 40`;
  return { ok: true, drafts: r.map((x) => ({ id: x.id, name: x.name, by: x.by, at: Number(x.at) })) };
}
export async function fmDraft(id: string) { const r = await sql`select data from ama_os.cache where key = ${"fammail_draft_" + id}`; return r.length ? { ok: true, draft: r[0].data } : { ok: false, error: "Not found." }; }
export async function fmSave(me: { name: string }, b: Record<string, unknown>) {
  const name = String(b.name ?? "").trim().slice(0, 80); if (!name) return { ok: false, error: "Give it a name." };
  const id = /^D[A-Z0-9]{4,16}$/.test(String(b.did ?? "")) ? String(b.did) : "D" + Date.now().toString(36).toUpperCase();
  const html = (b.html ?? {}) as Record<string, string>; if (JSON.stringify(html).length > 900000) return { ok: false, error: "That email is too big to save." };
  const d: Draft = { id, name, subject: String(b.subject ?? ""), subjectB: String(b.subjectB ?? ""), mode: String(b.mode ?? "one"), html, pick: b.pick as Record<string, boolean>, ages: b.ages as Record<string, boolean>, by: me.name, at: Date.now() };
  await sql`insert into ama_os.cache (key, data, at) values (${"fammail_draft_" + id}, ${sql.json(d as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, id };
}
export async function fmArchive(me: { name: string }, id: string) {
  const r = await sql`select data from ama_os.cache where key = ${"fammail_draft_" + id}`; if (!r.length) return { ok: false, error: "Not found." };
  const d = r[0].data as Draft; d.archived = true; await sql`update ama_os.cache set data = ${sql.json(d as never)} where key = ${"fammail_draft_" + id}`;
  await audit(me.name, "family email draft archived", { id, name: d.name });
  return { ok: true };
}

// ---- unsubscribes ----
export async function fmSuppressed() {
  const r = await sql`select email, why, job, by, at from ama_os.mail_suppress order by at desc limit 300`;
  return { ok: true, list: r.map((x) => ({ email: x.email, why: x.why, job: x.job, by: x.by, at: x.at })) };
}
/** Staff add an email to the unsubscribed list (a family asked by phone or by reply). */
export async function fmSuppressAdd(me: { name: string }, email: string) {
  const e = String(email ?? "").trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return { ok: false, error: "That isn't an email." };
  await sql`insert into ama_os.mail_suppress (email, why, by) values (${e}, ${"asked staff"}, ${me.name}) on conflict (email) do nothing`;
  await audit(me.name, "family email unsubscribe added", { email: e });
  return { ok: true };
}
/** From the family's own link in the email (amaos-mail): look (what the page shows), unsubscribe, or undo a mistaken unsubscribe. */
export async function unsubscribe(t: string, ua: string, op: "look" | "unsub" | "undo") {
  const bad = { ok: false, error: "This link doesn't work. Reply to the email and we'll take you off the list." };
  const p = await mailParse(t); if (!p) return bad;
  if (p.job === "TEST") return { ok: true, test: true, email: "", school: "" };
  const r = await sql`select data->'items'->(${p.n}::int) as x from ama_os.cache where key = ${"fammail_" + p.job}`, x = r[0]?.x as Item | null; if (!x) return bad;
  const e = x.email.toLowerCase(), mask = e.replace(/^(.)([^@]*)(@.*)$/, (_a, a, b, c) => a + "*".repeat(Math.min(6, b.length)) + c);
  const now = await sql`select why from ama_os.mail_suppress where email = ${e}`;
  if (op === "look") return { ok: true, email: mask, school: x.school, off: !!now.length };
  if (op === "undo") {
    await sql`delete from ama_os.mail_suppress where email = ${e} and why = 'unsubscribed' and job = ${p.job}`;
    await sql`insert into ama_os.mail_events (job, n, kind, ua) values (${p.job}, ${p.n}, ${"resub"}, ${ua.slice(0, 200)})`;
    return { ok: true, email: mask, school: x.school, off: false };
  }
  const ins = await sql`insert into ama_os.mail_suppress (email, cid, why, job) values (${e}, ${x.cid}, ${"unsubscribed"}, ${p.job}) on conflict (email) do nothing returning email`;
  if (ins.length) { await sql`insert into ama_os.mail_events (job, n, kind, ua) values (${p.job}, ${p.n}, ${"unsub"}, ${ua.slice(0, 200)})`;
    if (x.cid) { const { ghlPost } = await import("./send.ts"); await ghlPost("/contacts/" + x.cid + "/tags", { tags: [UNSUB_TAG] }).catch(() => null); } }
  return { ok: true, email: mask, school: x.school, off: true };
}
/** An open (the pixel) or a click; a click returns where to send the family. Only links that were in that email. */
export async function track(t: string, k: string, l: number, ua: string): Promise<string | null> {
  const p = await mailParse(t); if (!p || p.job === "TEST") return null;
  if (k === "o") { await sql`insert into ama_os.mail_events (job, n, kind, ua) values (${p.job}, ${p.n}, ${"open"}, ${ua.slice(0, 200)})`; return null; }
  const r = await sql`select data->'links' as links, data->'items'->(${p.n}::int)->>'school' as school, jsonb_exists(data->'html', coalesce(data->'items'->(${p.n}::int)->>'school', '')) as own from ama_os.cache where key = ${"fammail_" + p.job}`; if (!r.length) return null;
  const links = (r[0].links ?? {}) as Record<string, string[]>, v = r[0].own ? String(r[0].school) : "*";
  const u = (links[v] ?? [])[l]; if (!u) return null;
  await sql`insert into ama_os.mail_events (job, n, kind, link, ua) values (${p.job}, ${p.n}, ${"click"}, ${l}, ${ua.slice(0, 200)})`;
  return u.replace(/&amp;/g, "&");
}
