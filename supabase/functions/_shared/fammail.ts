// Family emails (14 Dec 2026, Mark: "build it"): an email to AMA families from AMA OS, by school or to everyone, with each school's own
// version if wanted. Sent one by one through GHL (so unsubscribes are respected and replies land in GHL conversations), a batch every few
// minutes, with a record of every family it went to. Mark and Tate only. Families come from the main-school list (where each family's
// children signed in over the last 4 weeks, matched to their GHL contact); "Refresh the list" rebuilds it.
import { sql } from "./amaos.ts";
import { INFO_EMAIL as INFO } from "./send.ts";

type Fam = { parent: string; email: string; mobile: string; main: string; students?: string[]; groups?: string[] };
type Item = { cid: string; email: string; first: string; school: string; st: string };
type Job = { id: string; by: string; at: number; subject: string; html: Record<string, string>; items: Item[]; done?: boolean; stopped?: boolean };
export const SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
export const FM_USERS = ["mark", "tate"];
// 14 Dec 2026 (Mark): from info@, so a family's reply goes to the info@ inbox (the one in AMA OS). GHL's API has no separate reply-to.
const FROM = "Australian Martial Arts Academy <" + INFO + ">";
const keyOf = (r: { mobile: string; email: string }) => r.mobile || r.email;
const firstOf = (n: string) => { const f = String(n ?? "").trim().split(/\s+/)[0] ?? ""; return f ? f[0].toUpperCase() + f.slice(1).toLowerCase() : ""; };

// 14 Dec 2026 (Mark): "add age group": each family's age groups from their students' ages in EFC
export const GROUPS = ["Mini Dragons", "Little Dragons", "Dragons", "Ninjas", "Teens", "Adults"];
const groupOf = (age: number) => age < 3 ? "Mini Dragons" : age <= 5 ? "Little Dragons" : age <= 8 ? "Dragons" : age <= 12 ? "Ninjas" : age <= 17 ? "Teens" : "Adults";
async function groupsByFamily() {
  const { members } = await import("./checkday.ts"), out: Record<string, Set<string>> = {};
  for (const m of await members()) { const mob = String(m["Mobile"] ?? "").replace(/\D/g, "").slice(-9), em = String(m["Email"] ?? "").trim().toLowerCase(), k = mob ? "0" + mob : em, age = Number(m["Age"]);
    if (!k || !(age >= 0) || String(m["Age"]) === "") continue; (out[k] ??= new Set()).add(groupOf(age)); if (mob && em) (out[em] ??= new Set()).add(groupOf(age)); }
  return out;
}
async function families(): Promise<(Fam & { cid: string })[]> {
  const c = await sql`select data, at from ama_os.cache where key = 'xmas26_families'`; if (!c.length) return [];
  const D = c[0].data as { rows: Fam[]; done: Record<string, string> };
  const G = await groupsByFamily().catch(() => ({} as Record<string, Set<string>>));
  return D.rows.map((r) => ({ ...r, cid: (/^tagged (\S+)/.exec(D.done[keyOf(r)] ?? "") ?? [])[1] ?? "", groups: [...(G[keyOf(r)] ?? G[r.email.toLowerCase()] ?? [])] })).filter((r) => r.cid && r.email);
}
export async function fmAudience() {
  const c = await sql`select at from ama_os.cache where key = 'xmas26_families'`, F = await families(), by: Record<string, number> = {};
  for (const f of F) by[f.main] = (by[f.main] || 0) + 1;
  // each family as [school, its age groups], so the screen can count any mix of schools and age groups
  const fams = F.map((f) => [SCHOOLS.indexOf(f.main), (f.groups ?? []).map((g) => GROUPS.indexOf(g)).filter((i) => i >= 0)]);
  return { ok: true, total: F.length, by, listAt: c[0]?.at ?? null, groups: GROUPS, fams };
}
const fill = (html: string, first: string) => html.replace(/\{\{\s*contact\.first_name\s*\}\}/g, first || "there");
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&middot;/g, "·").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 4000);
const htmlFor = (j: { html: Record<string, string> }, school: string) => j.html[school] ?? j.html["*"] ?? "";

/** A test to the person sending it (their own GHL contact), one per school version, subject marked TEST. */
export async function fmTest(me: { name: string; email?: string }, b: Record<string, unknown>) {
  const { ghl } = await import("./ghl.ts"), { sendEmailHtml } = await import("./send.ts");
  const html = (b.html ?? {}) as Record<string, string>, subject = String(b.subject ?? "").trim(), to = String(b.to ?? me.email ?? "").trim().toLowerCase();
  if (!subject || !Object.keys(html).length) return { ok: false, error: "Add a subject and the email first." };
  const q = await ghl("/contacts/search/duplicate", { locationId: "mJHWOMMUzCTf7U6UVESA", email: to }).catch(() => ({})) as Record<string, unknown>;
  const cid = String((q.contact as Record<string, unknown> | undefined)?.id ?? ""); if (!cid) return { ok: false, error: "No GHL contact for " + to + "." };
  const out: string[] = [];
  for (const [sc, h] of Object.entries(html).slice(0, 6)) out.push((sc === "*" ? "Everyone" : sc) + ": " + await sendEmailHtml(cid, to, "[TEST] " + subject.replace(/\[school\]/gi, sc === "*" ? "" : sc).replace(/\s{2,}/g, " "), fill(h, firstOf(me.name)), textOf(h), FROM));
  return { ok: true, to, out };
}

/** Start a send. The families are fixed now; the batches go out over the next minutes. */
export async function fmSend(me: { name: string }, b: Record<string, unknown>) {
  const html = (b.html ?? {}) as Record<string, string>, subject = String(b.subject ?? "").trim(), schools = ((b.schools ?? []) as string[]).filter((x) => SCHOOLS.includes(x));
  if (!subject || !Object.keys(html).length || !schools.length) return { ok: false, error: "Add a subject, the email and at least one school." };
  const ages = ((b.groups ?? []) as string[]).filter((g) => GROUPS.includes(g)), allAges = !ages.length || ages.length === GROUPS.length;
  const F = (await families()).filter((f) => schools.includes(f.main) && (allAges || (f.groups ?? []).some((g) => ages.includes(g)))), seen = new Set<string>(), items: Item[] = [];
  for (const f of F) { const k = f.email.toLowerCase(); if (seen.has(k)) continue; seen.add(k); if (!htmlFor({ html }, f.main)) continue; items.push({ cid: f.cid, email: f.email, first: firstOf(f.parent), school: f.main, st: "" }); }
  if (!items.length) return { ok: false, error: "Nobody to send to." };
  if (Number(b.expect) !== items.length) return { ok: false, error: "The count changed (" + items.length + " now). Check and send again.", count: items.length };
  const id = "FM" + Date.now().toString(36).toUpperCase(), job: Job = { id, by: me.name, at: Date.now(), subject, html, items };
  await sql`insert into ama_os.cache (key, data, at) values (${"fammail_" + id}, ${sql.json(job as never)}, now())`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"family email send"}, ${sql.json({ id, subject, schools, ages: allAges ? "all" : ages, count: items.length } as never)})`;
  return { ok: true, id, count: items.length };
}

/** Each run: the next batch of every unfinished send. */
export async function fmTick(budgetMs = 90000) {
  const { sendEmailHtml } = await import("./send.ts"), t0 = Date.now(), out: string[] = [];
  const jobs = await sql`select key, data from ama_os.cache where key like 'fammail_FM%' and coalesce((data->>'done')::boolean, false) = false and coalesce((data->>'stopped')::boolean, false) = false order by at limit 3`;
  for (const r of jobs) {
    const j = r.data as Job, todo = j.items.filter((x) => !x.st); let n = 0;
    for (let i = 0; i < todo.length && Date.now() - t0 < budgetMs; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async (x) => { const h = htmlFor(j, x.school), subj = j.subject.replace(/\[school\]/gi, x.school);
        x.st = await sendEmailHtml(x.cid, x.email, subj, fill(h, x.first), textOf(h), FROM).catch((e) => "failed - " + String(e).slice(0, 80)); n++; }));
      if (n % 40 < 4) await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`;
    }
    if (!j.items.some((x) => !x.st)) j.done = true;
    await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${r.key}`;
    out.push(j.id + ": " + n + " sent this run" + (j.done ? ", finished" : ""));
  }
  return out;
}

export async function fmStatus() {
  const rows = await sql`select data from ama_os.cache where key like 'fammail_FM%' order by at desc limit 10`;
  return { ok: true, jobs: rows.map((r) => { const j = r.data as Job, sent = j.items.filter((x) => /^sent/.test(x.st)).length, failed = j.items.filter((x) => x.st && !/^sent/.test(x.st));
    const by: Record<string, number> = {}; j.items.forEach((x) => { by[x.school] = (by[x.school] || 0) + 1; });
    return { id: j.id, by: j.by, at: j.at, subject: j.subject, total: j.items.length, sent, waiting: j.items.filter((x) => !x.st).length, failed: failed.length, done: !!j.done, stopped: !!j.stopped, schools: by,
      notSent: failed.slice(0, 40).map((x) => ({ email: x.email, school: x.school, why: x.st.slice(0, 90) })) }; }) };
}
export async function fmStop(me: { name: string }, id: string) {
  const r = await sql`select data from ama_os.cache where key = ${"fammail_" + id}`; if (!r.length) return { ok: false, error: "Not found." };
  const j = r[0].data as Job; j.stopped = true; await sql`update ama_os.cache set data = ${sql.json(j as never)} where key = ${"fammail_" + id}`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${""}, ${"staff"}, ${"family email stopped"}, ${sql.json({ id } as never)})`;
  return { ok: true };
}
