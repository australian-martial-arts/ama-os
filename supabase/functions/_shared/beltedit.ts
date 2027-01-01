// 2 Jan 2027 (Tate: "what about for other programs"): change a student's belt in any EFC programme (Taekwondo, BJJ, Kick Boxing, Kung Fu,
// Tricking) from the family page. EFC holds these belts, so the change is made in EFC, one student at a time, when a person presses Save, and
// kept in ama_os.belt_edits. Little Dragons belts stay in ldbelts.ts. AMA OS sends nothing; EFC runs its own promotion automations.
// A hand change beats every grading pass entered before it; a pass entered later beats the hand change.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, efcWrite, SCHOOLS } from "./efc.ts";
import { forgetBelts } from "./newbelts.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v)).trim(), list = (v: unknown): Row[] => Array.isArray(v) ? v as Row[] : Array.isArray((v as Row)?.records) ? (v as Row).records as Row[] : [];
const isLd = (p: unknown) => /little dragon/i.test(s(p));
const MID = /^[0-9a-f-]{36}$/i, today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
export type Prog = { id: string; name: string; belt: string; gradeId: string; since: string };
/** The programmes EFC has the student on, without Little Dragons. */
export const progsOf = (body: unknown): Prog[] => list((body as Row)?.programmes).filter((p) => s(p.programmeId) && !isLd(p.name))
  .map((p) => { const g = (p.grade ?? {}) as Row; return { id: s(p.programmeId), name: s(p.name), belt: s(g.name), gradeId: s(g.id ?? g.gradeId), since: s(g.promoted ?? g.promotedOn).slice(0, 10) }; });
/** "" when the date can be used, else why not. */
export const dateBad = (d: string, now: string) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d + "T12:00:00Z")) || new Date(d + "T12:00:00Z").toISOString().slice(0, 10) !== d ? "Pick the date they got this belt." : d > now ? "The date can't be in the future." : d < "1990-01-01" ? "Check the date." : "";

async function where(b: Row) {
  const mid = s(b.member), school = SCHOOLS.find((x) => x === s(b.school)); if (!MID.test(mid) || !school) return null;
  return { mid, school, base: "/version/1/locations/" + await efcLoc(school) };
}
async function read(w: { mid: string; school: string; base: string }) {
  const r = await efcGetFull(w.school, w.base + "/members/" + w.mid + "/enrolment"); if (r.code !== 200) throw new Error("EFC " + r.code); return progsOf(r.body);
}
async function ladder(w: { school: string; base: string }, pid: string) {
  const r = await efcGetFull(w.school, w.base + "/programmes/" + pid + "/grades"); if (r.code !== 200) throw new Error("EFC " + r.code);
  const b = r.body as Row, L = list(b?.grades ?? b?.items ?? b?.data ?? b); return L.map((g) => ({ id: s(g.id), name: s(g.name), rank: Number(g.rank) || 0 })).filter((g) => g.id && g.name).sort((x, y) => x.rank - y.rank);
}
/** The editor: each programme with the belt EFC holds right now, its belts in order, and the changes made here. */
export async function beltGet(b: Row) {
  const w = await where(b); if (!w) return { ok: false, error: "Which student?" };
  try {
    const P = await read(w), progs = await Promise.all(P.map(async (p) => ({ ...p, belts: (await ladder(w, p.id)).map((g) => ({ id: g.id, name: g.name })) })));
    const log = await sql`select at, by_name, programme, from_belt, belt from ama_os.belt_edits where mid = ${w.mid} order by at desc limit 10`;
    return { ok: true, today: today(), progs, log: log.map((x) => ({ at: x.at, by: s(x.by_name), prog: s(x.programme), from: s(x.from_belt), to: s(x.belt) })) };
  } catch (e) { console.log("beltedit get " + String(e).slice(0, 160)); return { ok: false, error: "Couldn't get their belts from EFC just now. Try again." }; }
}
/** Set one belt in EFC. was = the belt the person was looking at: if EFC has moved on since, nothing is changed. */
export async function beltSet(by: string, b: Row) {
  const w = await where(b); if (!w) return { ok: false, error: "Which student?" };
  const on = s(b.since), bad = dateBad(on, today()); if (bad) return { ok: false, error: bad };
  let p: Prog | undefined, g: { id: string; name: string } | undefined;
  try { p = (await read(w)).find((x) => x.id === s(b.prog)); if (!p) return { ok: false, error: "They're not on that program in EFC." }; g = (await ladder(w, p.id)).find((x) => x.id === s(b.grade)); }
  catch { return { ok: false, error: "Couldn't reach EFC, so nothing was changed. Try again." }; }
  if (!g) return { ok: false, error: "That belt isn't on EFC's list for " + p.name + "." };
  if (p.belt !== s(b.was)) return { ok: false, error: "Their belt changed in EFC while this was open (now " + (p.belt || "no belt") + "). Close this and open it again." };
  if (p.belt === g.name && p.since === on) return { ok: false, error: "EFC already has that belt and date." };
  const r = await efcWrite(w.school, "PUT", w.base + "/members/" + w.mid + "/enrolment/programmes/" + p.id + "/grade", { gradeId: g.id, promotedOn: on });
  if (r.code < 200 || r.code >= 300) { console.log("beltedit set " + r.code + " " + s(r.text).slice(0, 160));
    return { ok: false, error: r.code < 0 || r.code >= 500 ? "EFC didn't answer properly, so it may or may not have changed. Close this and open it again to see." : "EFC didn't accept that (" + r.code + "). Nothing was changed." }; }
  try { await saved(sql, { mid: w.mid, name: s(b.name).slice(0, 120), school: w.school, programme: p.name, pid: p.id, from: p.belt, belt: g.name, on, by }); }
  catch (e) { console.log("beltedit record " + String(e).slice(0, 160)); return { ok: false, error: "EFC has the new belt, but AMA OS couldn't keep a record of it. Tell Tate." }; }
  forgetBelts(); return { ok: true, prog: p.name, belt: g.name, since: on };
}
type Edit = { mid: string; name: string; school: string; programme: string; pid: string; from: string; belt: string; on: string; by: string };
/** Record it, stop the gradings-into-EFC timer putting the older grading back (a new grading starts it again), and let the Member Hub read EFC again. */
// deno-lint-ignore no-explicit-any
export async function saved(db: any, e: Edit) {
  await db`insert into ama_os.belt_edits (mid, name, school, programme, from_belt, belt, promoted_on, by_name) values (${e.mid}, ${e.name}, ${e.school}, ${e.programme}, ${e.from}, ${e.belt}, ${e.on}, ${e.by})`;
  const fam = e.programme.toLowerCase().replace(/^bjj kids$/, "bjj");
  await db`update ama_os.belt_sync set status = 'done', efc_belt = ${e.belt}, error = '', checked_at = now() where mid = ${e.mid} and (programme_id = ${e.pid} or lower(programme) = ${fam})`;
  await db`delete from ama_os.cache where key = ${"mh_enrol_" + e.mid}`;
  await db`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${e.by}, '', 'staff', 'belt changed in EFC', ${db.json({ member: e.mid, programme: e.programme, from: e.from, to: e.belt, since: e.on })})`;
}
