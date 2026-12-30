// 29 Dec 2026 (Tate: "the updated belt list from gradings, and when errors were fixed please update the belts on EFC"): the Toolkit's
// grading passes (ama_os.grading_new_belts: one row per pass; a corrected entry adds a newer row, so the newest pass per student and
// programme wins) are compared with the belt EFC holds. Step 1 (read only, timer beltplan every 5 minutes and "Check more"): each
// student's EFC belt is read and the row marked same / update / ahead / no belt / not enrolled in ama_os.belt_sync. Step 2 (only when
// a person presses Update): EFC's grade is set to the Toolkit's belt, dated the grading day, for the rows marked update. EFC is never
// moved down here: a student EFC has higher is shown, not changed. Moving a belt up runs EFC's own promotion automations.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite } from "./efc.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim();
const list = (b: unknown): Row[] => { const x = b as Row; for (const k of ["records", "items", "data", "grades", "programmes"]) if (Array.isArray(x?.[k])) return x[k] as Row[]; return Array.isArray(b) ? b as Row[] : []; };
/** "Green" and "Green Belt", "Red Two Belt" and "red two": the same belt. */
// 30 Dec 2026: black belts are written differently: the Toolkit "1st Dan Level 1" / "1st Dan Black Belt", EFC "Black Belt: First Dan Level 1"
const ORD: Record<string, string> = { "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth", "6th": "sixth", "7th": "seventh", "8th": "eighth", "9th": "ninth" };
export const beltKey = (v: unknown) => {
  let k = s(v).toLowerCase().replace(/\bbelt\b/g, "").replace(/[^a-z0-9/]+/g, " ").replace(/\s+/g, " ").trim();
  if (/\bdan\b/.test(k)) k = k.replace(/\b(\d+(?:st|nd|rd|th))\b/g, (m) => ORD[m] ?? m).replace(/\bblack\b/g, "").replace(/\s+/g, " ").trim();
  return k;
};
const progKey = (v: unknown) => s(v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SCHOOLS: Record<string, string> = { west: "Auburn", auburn: "Auburn", marrickville: "Marrickville", concord: "Concord", sydenham: "Sydenham", sylvania: "Sylvania" };

export type Ladder = { id: string; name: string; rank: number }[];
/** Where a student stands: the Toolkit's belt against EFC's belt on the same ladder. */
export function judge(ladder: Ladder, efcBelt: string, toolkitBelt: string) {
  const at = (b: string) => ladder.find((g) => beltKey(g.name) === beltKey(b));
  const want = at(toolkitBelt);
  if (!want) return { status: "nobelt", gradeId: "" };
  const have = efcBelt ? at(efcBelt) : undefined;
  if (have && have.id === want.id) return { status: "same", gradeId: want.id };
  if (have && have.rank > want.rank) return { status: "ahead", gradeId: want.id };
  return { status: "update", gradeId: want.id };
}

const ladders = new Map<string, Ladder>(), progs = new Map<string, Record<string, string>>(), locs = new Map<string, string>();
async function locOf(school: string) { if (!locs.has(school)) locs.set(school, await efcLoc(school)); return locs.get(school)!; }
async function progsOf(school: string) {
  if (!progs.has(school)) { const r = await efcGetFull(school, "/version/1/locations/" + await locOf(school) + "/programmes"); const m: Record<string, string> = {}; for (const p of list(r.body)) m[progKey(p.name)] = s(p.id); progs.set(school, m); }
  return progs.get(school)!;
}
async function ladderOf(school: string, pid: string) {
  const k = school + "|" + pid;
  if (!ladders.has(k)) { const r = await efcGetFull(school, "/version/1/locations/" + await locOf(school) + "/programmes/" + pid + "/grades"); ladders.set(k, list(r.body).map((g) => ({ id: s(g.id), name: s(g.name), rank: Number(g.rank) || 0 }))); }
  return ladders.get(k)!;
}

/** 30 Dec 2026 (Tate): the Toolkit says "BJJ" for kids and adults; kids' belts go on EFC's "BJJ Kids". A student on BJJ Kids gets it there,
 *  one on (adult) BJJ only stays on BJJ, and one on neither is placed by the belt: BJJ Kids when that belt is on BJJ Kids' ladder. */
async function pidFor(school: string, programme: string, enrolled: string[], belt: string) {
  const P = await progsOf(school), pid = P[progKey(programme)] ?? "";
  if (progKey(programme) !== "bjj") return pid;
  const kids = P["bjj kids"] ?? ""; if (!kids) return pid;
  if (enrolled.includes(kids)) return kids;
  if (pid && enrolled.includes(pid)) return pid;
  return (await ladderOf(school, kids)).some((g) => beltKey(g.name) === beltKey(belt)) ? kids : pid;
}

/** Step 1: read EFC for the next students not yet checked (or checked over 6 hours ago and not updated). */
export async function planTick(limit = 40) {
  await sql`insert into ama_os.belt_sync (mid, programme, name, school, belt, grading_date, passed_at)
    select distinct on (efc_member_id, programme) efc_member_id, programme, full_name, school, new_belt, grading_date, passed_at
      from ama_os.grading_new_belts where efc_member_id is not null and grading_date >= current_date - 60 order by efc_member_id, programme, passed_at desc
    on conflict (mid, programme) do update set name = excluded.name, school = excluded.school, belt = excluded.belt, grading_date = excluded.grading_date, passed_at = excluded.passed_at,
      status = case when ama_os.belt_sync.belt is distinct from excluded.belt then '' else ama_os.belt_sync.status end,
      checked_at = case when ama_os.belt_sync.belt is distinct from excluded.belt then null else ama_os.belt_sync.checked_at end`;
  const due = await sql`select mid, programme, school, belt, applied_at from ama_os.belt_sync where status not in ('done') and (checked_at is null or checked_at < now() - interval '6 hours' or (status in ('noprog', 'nobelt', 'error') and checked_at < now() - interval '20 minutes')) order by checked_at nulls first, grading_date desc limit ${limit}`;
  const t0 = Date.now(); let n = 0;
  for (const r of due) {
    if (Date.now() - t0 > 100000) break;
    const school = SCHOOLS[s(r.school).toLowerCase()] ?? s(r.school), mid = s(r.mid);
    let status = "", efc = "", gradeId = "", pid = "", err = "";
    try {
      const en = await efcGetFull(school, "/version/1/locations/" + await locOf(school) + "/members/" + mid + "/enrolment");
      pid = await pidFor(school, s(r.programme), list((en.body as Row)?.programmes ?? []).map((x) => s(x.programmeId)), s(r.belt));
      if (!pid) status = "noprog", err = "EFC has no programme called " + s(r.programme);
      else {
        const p = list((en.body as Row)?.programmes ?? []).find((x) => s(x.programmeId) === pid);
        if (en.code !== 200 || !p) status = "noprog", err = en.code !== 200 ? "EFC " + en.code : "not enrolled on " + s(r.programme) + " in EFC (on: " + (list((en.body as Row)?.programmes ?? []).map((x) => s(x.name)).join(", ") || "nothing") + ")";
        // a belt AMA OS set that was since corrected down in the Toolkit is corrected in EFC too
        else { efc = s((p.grade as Row)?.name); const j = judge(await ladderOf(school, pid), efc, s(r.belt)); status = j.status === "ahead" && r.applied_at ? "update" : j.status; gradeId = j.gradeId; if (status === "nobelt") err = "\"" + s(r.belt) + "\" isn't on EFC's " + s(r.programme) + " belt list"; }
      }
    } catch (e) { status = "error"; err = String((e as Error).message ?? e).slice(0, 160); }
    await sql`update ama_os.belt_sync set status = ${status}, efc_belt = ${efc}, grade_id = ${gradeId}, programme_id = ${pid}, error = ${err}, checked_at = now() where mid = ${mid} and programme = ${r.programme}`;
    n++;
  }
  return { ok: true, checked: n, left: Math.max(0, (await sql`select count(*)::int n from ama_os.belt_sync where status not in ('done') and checked_at is null`)[0].n) };
}

/** Step 2: set EFC's belt for the rows marked update (all, or the ones named). */
export async function applyBelts(by: string, mids: string[] = [], max = 60) {
  const rows = mids.length
    ? await sql`select * from ama_os.belt_sync where status = 'update' and mid in ${sql(mids)} limit ${max}`
    : await sql`select * from ama_os.belt_sync where status = 'update' order by grading_date limit ${max}`;
  const t0 = Date.now(), out: Row[] = [];
  for (const r of rows) {
    if (Date.now() - t0 > 100000) break;
    const school = SCHOOLS[s(r.school).toLowerCase()] ?? s(r.school);
    try {
      const w = await efcWrite(school, "PUT", "/version/1/locations/" + await locOf(school) + "/members/" + s(r.mid) + "/enrolment/programmes/" + s(r.programme_id) + "/grade",
        { gradeId: s(r.grade_id), promotedOn: s(r.grading_date).slice(0, 10) });
      if (w.code < 200 || w.code >= 300) throw new Error("EFC " + w.code + " " + s(w.text).slice(0, 140));
      const now = s(((w.body ?? {}) as Row).grade && (((w.body ?? {}) as Row).grade as Row).name);
      await sql`update ama_os.belt_sync set status = 'done', efc_belt = ${now || s(r.belt)}, applied_at = now(), applied_by = ${by}, error = '' where mid = ${r.mid} and programme = ${r.programme}`;
      out.push({ name: r.name, belt: r.belt, ok: true });
    } catch (e) {
      const msg = String((e as Error).message ?? e).slice(0, 160);
      await sql`update ama_os.belt_sync set error = ${msg} where mid = ${r.mid} and programme = ${r.programme}`;
      out.push({ name: r.name, belt: r.belt, error: msg });
    }
  }
  await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'efc belts', ${sql.json({ tried: out.length, ok: out.filter((x) => x.ok).length, rows: out.slice(0, 200) } as never)})`.catch(() => {});
  const left = (await sql`select count(*)::int n from ama_os.belt_sync where status = 'update'`)[0].n;
  return { ok: true, done: out.filter((x) => x.ok).length, failed: out.filter((x) => x.error).length, out, left };
}

/** The screen: counts, and the students in each state. */
export async function beltList() {
  const counts = await sql`select status, count(*)::int n from ama_os.belt_sync group by 1`;
  const items = await sql`select mid, name, school, programme, belt, efc_belt, status, error, grading_date::text gd, applied_at, applied_by from ama_os.belt_sync
    where status in ('update', 'ahead', 'nobelt', 'noprog', 'error') or (status = 'done' and applied_at > now() - interval '2 days') order by case status when 'update' then 0 when 'error' then 1 when 'nobelt' then 2 when 'ahead' then 3 when 'noprog' then 4 else 5 end, school, name limit 400`;
  const auto = s((await sql`select value, set_by from ama_os.settings where key = 'efc_belts_auto'`.catch(() => []))[0]?.value) || "off";
  return { ok: true, auto, counts: Object.fromEntries(counts.map((c) => [c.status || "unchecked", c.n])), items };
}

/** The timer: check the next students, then, while "keep going" is on (settings efc_belts_auto, pressed by Mark or Tate), update up to
 *  30 of those marked update. A refusal from EFC (not allowed, 401/403) switches keep going off so it never hammers EFC. */
export async function beltTick() {
  await bjjKidsFix().catch((e) => console.error("bjj kids fix " + String(e)));
  const plan = await planTick(40);
  const on = s((await sql`select value from ama_os.settings where key = 'efc_belts_auto'`.catch(() => []))[0]?.value) === "on";
  if (!on) return { plan, auto: "off" };
  const r = await applyBelts("AMA OS (keep going)", [], 30);
  if (r.out.some((x) => /EFC 40[13]/.test(s(x.error)))) await sql`update ama_os.settings set value = 'off', set_by = 'AMA OS (EFC refused)', set_at = now() where key = 'efc_belts_auto'`;
  return { plan, auto: "on", done: r.done, failed: r.failed, left: r.left };
}

/** 30 Dec 2026 (Tate: "enrol them"): put a student who graded in a programme on that programme in EFC, so their belt can follow.
 *  Only for current members (status "enrolled"). EFC's enrol call replaces the whole programme list, so the student's current programmes
 *  (with their sessions a week) are sent back with the new one, and the enrolment dates are left as they are (enrolledOn null, the
 *  current planned end kept). Anyone not a current member is left for a person: adding them would start an enrolment in EFC. */
export async function addProgrammes(by: string, mids: string[]) {
  const rows = await sql`select mid, programme, school, name, belt from ama_os.belt_sync where status = 'noprog' and (${mids.length === 0} or mid = any(${mids}))`;
  const out: { name: string; programme: string; ok: boolean; why: string }[] = [];
  for (const r of rows) {
    const school = SCHOOLS[s(r.school).toLowerCase()] ?? s(r.school), mid = s(r.mid), loc = await locOf(school);
    try {
      const en0 = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + mid + "/enrolment");
      const pid = await pidFor(school, s(r.programme), list((en0.body as Row)?.programmes ?? []).map((x) => s(x.programmeId)), s(r.belt));
      if (!pid) { out.push({ name: s(r.name), programme: s(r.programme), ok: false, why: "EFC has no programme called " + s(r.programme) }); continue; }
      const en = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + mid + "/enrolment"), b = (en.body ?? {}) as Row;
      if (en.code !== 200) { out.push({ name: s(r.name), programme: s(r.programme), ok: false, why: "EFC " + en.code }); continue; }
      if (s(b.status) !== "enrolled") { out.push({ name: s(r.name), programme: s(r.programme), ok: false, why: "not a current member in EFC (" + (s(b.status) || "no enrolment") + ")" }); continue; }
      const cur = list(b.programmes ?? []);
      if (cur.some((x) => s(x.programmeId) === pid)) { out.push({ name: s(r.name), programme: s(r.programme), ok: true, why: "already on it" }); }
      else {
        const programmes = [...cur.map((x) => ({ programmeId: s(x.programmeId), sessionsPerWeek: x.sessionsPerWeek == null ? null : Number(x.sessionsPerWeek) })), { programmeId: pid, sessionsPerWeek: null }];
        const w = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + mid + "/enrolment/enrol", { enrolledOn: null, expiredOn: b.expiredOn ?? null, programmes });
        const ok = w.code >= 200 && w.code < 300;
        out.push({ name: s(r.name), programme: s(r.programme), ok, why: ok ? "added" : "EFC " + w.code + " " + w.text.slice(0, 120) });
        if (!ok) continue;
      }
      await sql`update ama_os.belt_sync set checked_at = null, error = '' where mid = ${mid} and programme = ${s(r.programme)}`;
      await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'efc programme added', ${sql.json({ mid, name: s(r.name), programme: s(r.programme), school, before: cur.map((x) => s(x.name)) } as never)})`.catch(() => {});
    } catch (e) { out.push({ name: s(r.name), programme: s(r.programme), ok: false, why: String((e as Error).message ?? e).slice(0, 120) }); }
  }
  return out;
}

/** 30 Dec 2026 (Tate: "Yes, BJJ Kids"), runs once: takes adult BJJ off the kids AMA OS added it to (they go on BJJ Kids instead), and
 *  sends every BJJ grading back to be checked so the belt lands on BJJ Kids where the student is on it. Recorded in the audit. */
async function bjjKidsFix() {
  if ((await sql`select 1 from ama_os.audit where action = 'efc bjj kids fix' limit 1`).length) return;
  const added = await sql`select distinct on (detail->>'mid') detail from ama_os.audit where action = 'efc programme added' and detail->>'programme' = 'BJJ' order by detail->>'mid', at desc`;
  const out: Row[] = [];
  for (const a of added) {
    const d = a.detail as Row, school = SCHOOLS[s(d.school).toLowerCase()] ?? s(d.school), mid = s(d.mid), loc = await locOf(school);
    const P = await progsOf(school), adult = P["bjj"] ?? "";
    const en = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + mid + "/enrolment"), b = (en.body ?? {}) as Row;
    const cur = list(b.programmes ?? []);
    if (en.code !== 200 || !adult || !cur.some((x) => s(x.programmeId) === adult)) { out.push({ name: d.name, done: false, why: en.code !== 200 ? "EFC " + en.code : "not on adult BJJ" }); continue; }
    const programmes = cur.filter((x) => s(x.programmeId) !== adult).map((x) => ({ programmeId: s(x.programmeId), sessionsPerWeek: x.sessionsPerWeek == null ? null : Number(x.sessionsPerWeek) }));
    const kids = P["bjj kids"] ?? "", belt = s((await sql`select belt from ama_os.belt_sync where mid = ${mid} and programme = 'BJJ'`)[0]?.belt);
    const toKids = kids && !programmes.some((x) => x.programmeId === kids) && (await ladderOf(school, kids)).some((g) => beltKey(g.name) === beltKey(belt));
    if (toKids) programmes.push({ programmeId: kids, sessionsPerWeek: null }); // the kids who weren't on any BJJ go on BJJ Kids instead
    const w = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + mid + "/enrolment/enrol", { enrolledOn: null, expiredOn: b.expiredOn ?? null, programmes });
    out.push({ name: d.name, done: w.code >= 200 && w.code < 300, why: w.code >= 200 && w.code < 300 ? "adult BJJ taken off" + (toKids ? ", put on BJJ Kids" : "") : "EFC " + w.code });
  }
  await sql`update ama_os.belt_sync set status = '', checked_at = null where programme = 'BJJ'`;
  await sql`insert into ama_os.audit (actor, action, detail) values ('AMA OS (for Tate)', 'efc bjj kids fix', ${sql.json({ out } as never)})`;
}

/** 30 Dec 2026 (Tate): "Use the grading" for a student staff have checked. EFC higher than the grading: set EFC down to the grading belt.
 *  A kids' BJJ belt while the student is on adult BJJ: move them from adult BJJ to BJJ Kids (the belt follows on the next check). */
export async function useGrading(by: string, mid: string, programme: string) {
  const r = (await sql`select mid, school, belt, grading_date, status from ama_os.belt_sync where mid = ${mid} and programme = ${programme}`)[0];
  if (!r) return { ok: false, error: "Not found." };
  const school = SCHOOLS[s(r.school).toLowerCase()] ?? s(r.school), loc = await locOf(school);
  const en = await efcGetFull(school, "/version/1/locations/" + loc + "/members/" + mid + "/enrolment"), b = (en.body ?? {}) as Row, cur = list(b.programmes ?? []);
  if (en.code !== 200) return { ok: false, error: "EFC " + en.code };
  const pid = await pidFor(school, programme, cur.map((x) => s(x.programmeId)), s(r.belt));
  const want = pid ? (await ladderOf(school, pid)).find((g) => beltKey(g.name) === beltKey(r.belt)) : undefined;
  let did = "";
  if (want && cur.some((x) => s(x.programmeId) === pid)) {
    const w = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + mid + "/enrolment/programmes/" + pid + "/grade", { gradeId: want.id, promotedOn: String(r.grading_date).slice(0, 10) });
    if (!(w.code >= 200 && w.code < 300)) return { ok: false, error: "EFC " + w.code };
    await sql`update ama_os.belt_sync set status = 'done', efc_belt = ${want.name}, grade_id = ${want.id}, programme_id = ${pid}, applied_at = now(), applied_by = ${by}, checked_at = now() where mid = ${mid} and programme = ${programme}`;
    did = "set to " + want.name;
  } else if (progKey(programme) === "bjj") {
    const P = await progsOf(school), adult = P["bjj"] ?? "", kids = P["bjj kids"] ?? "";
    if (!kids || !(await ladderOf(school, kids)).some((g) => beltKey(g.name) === beltKey(r.belt))) return { ok: false, error: "That belt isn't on BJJ Kids either." };
    if (s(b.status) !== "enrolled") return { ok: false, error: "Not a current member in EFC." };
    const programmes = cur.filter((x) => s(x.programmeId) !== adult && s(x.programmeId) !== kids).map((x) => ({ programmeId: s(x.programmeId), sessionsPerWeek: x.sessionsPerWeek == null ? null : Number(x.sessionsPerWeek) }));
    programmes.push({ programmeId: kids, sessionsPerWeek: null });
    const w = await efcWrite(school, "PUT", "/version/1/locations/" + loc + "/members/" + mid + "/enrolment/enrol", { enrolledOn: null, expiredOn: b.expiredOn ?? null, programmes });
    if (!(w.code >= 200 && w.code < 300)) return { ok: false, error: "EFC " + w.code };
    await sql`update ama_os.belt_sync set status = '', checked_at = null where mid = ${mid} and programme = ${programme}`;
    did = "moved from adult BJJ to BJJ Kids; the belt follows within 5 minutes";
  } else return { ok: false, error: "That belt isn't on EFC's list for this programme." };
  await sql`insert into ama_os.audit (actor, action, detail) values (${by}, 'efc use grading', ${sql.json({ mid, programme, did, before: cur.map((x) => s(x.name) + " " + s((x.grade as Row)?.name)) } as never)})`.catch(() => {});
  return { ok: true, did };
}
