// 29 Dec 2026 (Tate): enrol each child in EFC once the family has completed their own payment link (efcjoin.ts makes it).
// When the link is made, the family is queued here (ama_os.join_enrol). A timer (joinenrol, every 5 minutes) asks EFC where that
// sign-up stands; once it is complete, each child is put in place:
//   - the first child is the member the link was made for (the family head); each brother or sister is created in that family
//     (familyHeadId), so they share the same parent contact;
//   - each child is enrolled on their program with their classes a week (1 Per Week 1, Kickstarter 2, Gold 3, Unlimited no limit);
//   - each child goes in their class group, by martial art and age on the start day;
//   - a note on each child says what was set;
//   - the emergency contact on their form goes under Other contacts in EFC (efccontact.ts).
// Only families whose link AMA OS made are queued, so the joining form switch (off / test / on) decides who this reaches.
import { sql } from "./amaos.ts";
import { efcGetFull, efcWrite, efcLoc } from "./efc.ts";
import { readEmergency, saveEmergency } from "./efccontact.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const list = (b: unknown): Row[] => { const x = b as Row; for (const k of ["records", "items", "data", "members", "programmes", "groups"]) if (Array.isArray(x?.[k])) return x[k] as Row[]; return Array.isArray(b) ? b as Row[] : []; };

export const ARTS = ["Taekwondo", "Kung Fu", "Kickboxing", "BJJ"];
export const CLASSES: Record<string, number | null> = { W: 1, K: 2, G: 3, U: null };

/** The tier code from a package name the recommendation tool saved ("Kickstarter Special Rate" -> K). */
export function codeOf(pkg: string) { return /unlimited/i.test(pkg) ? "U" : /gold/i.test(pkg) ? "G" : /kickstart/i.test(pkg) ? "K" : /1\s*per\s*week/i.test(pkg) ? "W" : ""; }

/** Age in whole years on a day (both YYYY-MM-DD). */
export function ageOn(dob: string, day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = dob.split("-").map(Number), [Y, M, D] = day.split("-").map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
}

/** Which EFC program and group a child goes in, by martial art and age (names as EFC has them at every school, Dec 2026).
 *  Taekwondo groups: Mini Dragons, Little Dragons, Dragons 6-8, Ninjas 9-12, Teens 13-18, Adults. Kung Fu: Cubs 5-8, Tigers 9-12,
 *  Falcons 13-18 (Tate, 29 Dec 2026: "Cubs is kung fu"); under 5 they start in the Dragons classes. Kickboxing is from 5 too (Tate, 2 Jan 2027). */
export function planOf(art: string, age: number | null) {
  const a = ARTS.includes(art) ? art : "Taekwondo";
  if (age === null) return { programme: a === "Kung Fu" ? "Kung Fu" : a === "Kickboxing" ? "Kick Boxing" : a === "BJJ" ? "BJJ" : "Taekwondo", group: "" };
  if (a === "BJJ") return age < 13 ? { programme: "BJJ Kids", group: "Kids BJJ" } : { programme: "BJJ", group: "BJJ" };
  if (age < 3) return { programme: "Taekwondo - Mini Dragon", group: "Mini Dragons" };
  if (a === "Kickboxing" && age >= 5) return { programme: "Kick Boxing", group: age < 18 ? "Teens" : "Adults" };
  if (a === "Kung Fu") {
    if (age < 5) return { programme: "Taekwondo - Little Dragon", group: "Little Dragons" };
    return { programme: "Kung Fu", group: age < 9 ? "Cubs" : age < 13 ? "Tigers" : age < 18 ? "Falcons" : "Adults" };
  }
  if (age < 6) return { programme: "Taekwondo - Little Dragon", group: "Little Dragons" };
  return { programme: "Taekwondo", group: age < 9 ? "Dragons" : age < 13 ? "Ninjas" : age < 18 ? "Teens" : "Adults" };
}

export type Student = { name: string; dob: string; code: string; art: string; member?: string }; // member: already in EFC (an existing family), so left as they are
export type Family = { first: string; last: string; phone: string; email: string };

/** Queue a family when their link is made. */
export async function queueEnrol(cid: string, school: string, head: string, fam: Family, students: Student[], start: string, pay?: { url: string; expires: string; terms: Row }) {
  await sql`insert into ama_os.join_enrol (cid, school, head, data, status, url, expires, terms) values (${cid}, ${school}, ${head}, ${sql.json({ fam, students, start } as never)}, 'waiting', ${pay?.url ?? null}, ${pay?.expires ?? null}, ${pay ? sql.json(pay.terms as never) : null})`;
  // a family who sent the form again has one place in the queue, so one payment never enrols them twice
  await sql`update ama_os.join_enrol set status = 'replaced' where cid = ${cid} and status = 'waiting' and id < (select max(id) from ama_os.join_enrol where cid = ${cid})`;
}

const syd = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();

async function catalog(school: string, loc: string) {
  const [p, g] = await Promise.all([efcGetFull(school, "/version/1/locations/" + loc + "/programmes"), efcGetFull(school, "/version/1/locations/" + loc + "/groups")]);
  const P: Record<string, string> = {}, G: Record<string, string> = {};
  for (const x of list(p.body)) P[norm(s(x.name))] = s(x.id);
  for (const x of list(g.body)) G[norm(s(x.name))] = s(x.id);
  return { P, G };
}

const ok = (r: { code: number }) => r.code >= 200 && r.code < 300;
const key = () => ({ "Idempotency-Key": crypto.randomUUID() });
const PUT_KEYS = ["title", "firstName", "middleName", "lastName", "gender", "dob", "contactTitle", "contactFirstName", "contactLastName", "contactDob", "contactInformation", "address1", "address2", "town", "county", "postCode", "email", "telephoneHome", "telephoneMobile", "telephoneWork", "mediaConsent", "alerts", "customProperty1", "customProperty2", "customProperty3", "customProperty4", "customProperty5", "customProperty6", "customProperty7", "customProperty8", "customProperty9", "customProperty10", "referrerId", "enrolmentReference", "enrolmentRank", "enrolmentReason", "licenceNumber", "licenceExpiryDate", "uniformSize", "beltSize"];

/** Add a group to an existing member (and their date of birth if EFC has none). EFC's update replaces the whole member, so it is
 *  read first and sent back as it was, with only those two things changed. */
async function addGroup(school: string, loc: string, id: string, group: string, dob: string) {
  const g = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + id);
  if (g.code !== 200) throw new Error("read member " + g.code);
  const m = g.body as Row, body: Row = {};
  for (const k of PUT_KEYS) if (k in m) body[k] = m[k];
  if (!s(body.gender)) body.gender = "unspecified";
  if (!s(body.dob) && dob) body.dob = dob;
  const have = ((m.groups ?? []) as Row[]).map((x) => s(x.id)).filter(Boolean);
  body.groupIds = group && !have.includes(group) ? [...have, group] : have;
  const r = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + id, body, key());
  if (!ok(r)) throw new Error("update member " + r.code + " " + s(r.text).slice(0, 120));
}

async function note(school: string, loc: string, id: string, text: string) {
  for (const f of ["content", "text"]) { const r = await efcWrite(school, "POST", "/version/1/locations/" + loc + "/members/" + id + "/notes", { [f]: text }, key()); if (ok(r)) return "ok"; if (r.code !== 400 && r.code !== 422) return "failed " + r.code; }
  return "failed";
}

/** The emergency contact on the family's latest joining form, on each of these students in turn (one contact, shared by the household). */
export async function emergencyFor(cid: string, school: string, loc: string, rows: Row[], phone: string) {
  const e = cid ? readEmergency(s((await sql`select data->>'emergency' as e from ama_os.joins where cid = ${cid} and result like 'ok%' order by id desc limit 1`.catch(() => []))[0]?.e)) : null; if (!e) return;
  const base = "/version/1/locations/" + loc + "/members";
  for (const r of rows) if (s(r.member)) r.contact = await saveEmergency((p) => efcGetFull(school, base + p), (m, p, b) => efcWrite(school, m, base + p, b, key()), s(r.member), e, phone);
}

/** Put one queued family in place. Returns what was done, child by child. */
export async function enrolFamily(job: Row, force = false) {
  const school = s(job.school), head = s(job.head), d = job.data as Row, fam = d.fam as Family, students = (d.students ?? []) as Student[];
  const loc = await efcLoc(school);
  if (!force) {
    const su = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + head + "/sign-up");
    const st = s((su.body as Row)?.state);
    if (st !== "complete") return { wait: st || "unknown " + su.code };
  }
  const start = s(d.start) > syd() ? s(d.start) : syd();
  const { P, G } = await catalog(school, loc);
  const q = await efcGetFull(school, "/version/1/locations/" + loc + "/members/query?telephone=" + encodeURIComponent(fam.phone) + "&pageSize=50");
  const known = q.code === 200 ? list(q.body) : [];
  const out: Row[] = [], old = students.some((x) => x.member); let famHead = head, headName = "";
  { const h = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + head); if (h.code !== 200) throw new Error("read member " + h.code); famHead = s((h.body as Row).familyHeadId) || head; headName = norm(s((h.body as Row).firstName)); }
  for (const [i, st] of students.entries()) {
    const [first, ...rest] = s(st.name).split(/\s+/), last = rest.join(" ") || fam.last;
    const plan = planOf(st.art, ageOn(st.dob, start)), pid = P[norm(plan.programme)] ?? "", gid = plan.group ? G[norm(plan.group)] ?? "" : "";
    const sessions = st.code in CLASSES ? CLASSES[st.code] : null;
    if (st.member) { out.push({ name: st.name, member: st.member, already: true }); continue; }
    const row: Row = { name: st.name, programme: plan.programme, group: plan.group, sessionsPerWeek: sessions };
    try {
      let id = i === 0 && !old && headName === norm(first) ? head : // never someone else's profile because the payment is on it (2 Jan 2027)
        s((known.find((m) => norm(s(m.firstName)) === norm(first) && norm(s(m.lastName)) === norm(last)) ?? {}).id);
      if (!id) { // a brother or sister: created in the head's family, so the parent contact is shared
        const r = await efcWrite(school, "POST", "/version/1/locations/" + loc + "/members", {
          firstName: first, lastName: last, gender: "unspecified", ...(st.dob ? { dob: st.dob } : {}), familyHeadId: famHead,
          contactFirstName: fam.first, contactLastName: fam.last, email: fam.email, telephoneMobile: fam.phone, pipeline: false, ...(gid ? { groupIds: [gid] } : {}) }, key());
        id = s((r.body ?? {}).id ?? (r.body ?? {}).memberId);
        if (!ok(r) || !id) throw new Error("create member " + r.code + " " + s(r.text).slice(0, 120));
        row.created = true;
      } else {
        // already training: enrolling again would replace their classes and start date, so they're left as they are
        if (!force) { const e0 = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + id + "/enrolment"); if (e0.code !== 200 && e0.code !== 404) throw new Error("read enrolment " + e0.code); if (s((e0.body as Row | null)?.status).toLowerCase() === "enrolled") { out.push({ name: st.name, member: id, already: true }); continue; } }
        await addGroup(school, loc, id, gid, st.dob);
      }
      row.member = id;
      if (!pid) throw new Error("no EFC program called " + plan.programme);
      const e = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + id + "/enrolment/enrol", { enrolledOn: start, programmes: [{ programmeId: pid, sessionsPerWeek: sessions }] }, key());
      if (!ok(e)) throw new Error("enrol " + e.code + " " + s(e.text).slice(0, 120));
      row.enrolled = true;
      row.note = await note(school, loc, id, "AMA OS enrolled " + st.name + " from the joining form: " + plan.programme + ", " + (sessions ? sessions + " class" + (sessions > 1 ? "es" : "") + " a week" : "unlimited classes") + (plan.group ? ", group " + plan.group + (gid ? "" : " (not found in EFC)") : ", no group (no date of birth)") + ", from " + start + ".");
    } catch (err) { row.error = String((err as Error).message ?? err).slice(0, 200); }
    out.push(row);
  }
  await emergencyFor(s(job.cid), school, loc, out, fam.phone); // never stops the enrolment: the result is kept beside each student
  return { done: true, start, students: out };
}

/** The timer: every queued family whose link is still live. */
export async function enrolTick() {
  const jobs = await sql`select id, cid, school, head, data, at, url from ama_os.join_enrol where status = 'waiting'
    and case when url is null then at > now() - interval '14 days' else expires > now() - interval '1 day' end order by checked_at nulls first, id limit 20`; // a lasting link is only asked about while an EFC link is live
  const res: Row[] = [];
  for (const j of jobs) {
    try {
      const r = await enrolFamily(j as Row);
      if ("wait" in r) { await sql`update ama_os.join_enrol set status = ${r.wait === "lapsed" && !j.url ? "lapsed" : "waiting"}, checked_at = now(), log = ${sql.json(r as never)} where id = ${j.id}`; res.push({ id: j.id, ...r }); continue; }
      const bad = (r.students as Row[]).some((x) => x.error);
      await sql`update ama_os.join_enrol set status = ${bad ? "partial" : "done"}, log = ${sql.json(r as never)}, done_at = now() where id = ${j.id}`;
      await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (enrolment)', 'joinenrol', ${sql.json({ cid: j.cid, school: j.school, ...r } as never)})`.catch(() => {});
      res.push({ id: j.id, status: bad ? "partial" : "done" });
    } catch (e) { await sql`update ama_os.join_enrol set checked_at = now() where id = ${j.id}`.catch(() => {}); res.push({ id: j.id, error: String((e as Error).message ?? e).slice(0, 160) }); }
  }
  await sql`update ama_os.join_enrol set status = 'expired' where status = 'waiting' and case when url is null then at <= now() - interval '14 days' else at <= now() - interval '60 days' and expires < now() - interval '1 day' end`.catch(() => {});
  return { ok: true, checked: jobs.length, res };
}

/** 29 Dec 2026 (Tate: "do it for my test record on Sydenham"): run the enrolment now, without waiting for a paid sign-up, on the
 *  member AMA OS last made a joining form link for. Only when that member's EFC name contains "test". One child: Kickstarter (2 a
 *  week), Kung Fu, with their EFC date of birth (or one that makes them 10, so the group is Tigers, when EFC has none). */
export async function enrolTest() {
  const a = (await sql`select detail from ama_os.audit where action = 'joinefclink' and detail->>'result' = 'ok' order by at desc limit 1`)[0]?.detail as Row | undefined;
  if (!a) return { ok: false, error: "No joining form link made yet." };
  const school = s(a.school), head = s(a.member), loc = await efcLoc(school);
  const g = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + head);
  if (g.code !== 200) return { ok: false, error: "EFC member " + g.code };
  const m = g.body as Row, name = (s(m.firstName) + " " + s(m.lastName)).trim();
  if (!/test/i.test(name + " " + s(m.contactFirstName) + " " + s(m.contactLastName))) return { ok: false, error: "Not a test record: " + name };
  const y = Number(new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" }).slice(0, 4)) - 10;
  const dob = s(m.dob).slice(0, 10) || y + "-01-01";
  const job = { cid: s(a.cid), school, head, data: { fam: { first: s(m.contactFirstName), last: s(m.contactLastName), phone: s(m.telephoneMobile), email: s(m.email) }, students: [{ name, dob, code: "K", art: "Kung Fu" }], start: "" } };
  const r = await enrolFamily(job as Row, true);
  await sql`insert into ama_os.join_enrol (cid, school, head, data, status, log, done_at) values (${s(a.cid)}, ${school}, ${head}, ${sql.json(job.data as never)}, ${(r as Row).students && ((r as Row).students as Row[]).some((x) => x.error) ? "partial" : "done"}, ${sql.json(r as never)}, now())`;
  await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (enrolment test)', 'joinenrol', ${sql.json({ cid: a.cid, school, test: true, ...r } as never)})`.catch(() => {});
  return { ok: true, school, member: head, name, ...r };
}
