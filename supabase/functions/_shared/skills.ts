// 23 Dec 2026 (Mark: "keep moving across"): Staff skills training (hub skills_ 'mine' and 'queue'), read by AMA OS from its copies of
// the hub's "Staff skills", "Staff levels", "Staff extra roles" and "Private instructors" tabs and Deputy's staff list. Asking, ticking steps
// and managers' decisions still go through the hub. Replaces the hub's answer only once wave 3's side-by-side check finds it identical.
import { tab } from "./wave1.ts";
import { meta, staffLevels } from "./deputy.ts";
import { staffCfg } from "./staffcfg.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const TZ = "Australia/Sydney";
// The hub's SKILLS, word for word
const SKILLS = { tab: 'Staff skills', cols: ['Id', 'Deputy id', 'Name', 'Kind', 'Skill', 'Status', 'Steps', 'Requested at', 'Updated at', 'Decided by', 'Decided at', 'Notes'],
  extra: [
    { k: 'privates', t: 'Private lessons', d: 'Teach one-on-one lessons: extra paid hours at times that suit you.', steps: ['Go through the private lesson rules with your manager: Marrickville and Sydenham only, at least 24 hours notice, prices set by your level, cash paid to you on the day with $10 to the AMA till, and your availability added a month ahead', 'Shadow 2 private lessons', 'Teach 1 private lesson with a manager watching'] },
    { k: 'parties', t: 'Birthday party host', d: 'Host AMA birthday parties: extra paid weekend work.', steps: ['Read the party run sheet in the Playbook', 'Assist at 2 parties', 'Host 1 party with a senior host'] },
    { k: 'camps', t: 'Holiday camp leader', d: 'Lead a group at holiday camps: extra paid days in the school holidays.', steps: ['Read the camp run sheet and safety rules', 'Work 2 camp days as an assistant', 'Lead a group for 1 day with a manager watching'] },
    { k: 'events', t: "Parents' Night Out and Growth Day team", d: 'Work evening and community events: extra paid shifts.', steps: ["Read the Parents' Night Out run sheet and safety rules", 'Work 1 event on the floor team'] }],
  programs: ['Mini Dragons', 'Little Dragons', 'Dragons', 'Ninjas', 'Teens', 'Adults', 'Kids BJJ', 'BJJ'],
  progSteps: ['Do the program course in the AMA portal (or the training your manager sets)', 'Shadow 4 classes in this program', 'Teach 2 parts of a class with feedback', 'Run a full class with a class audit of 85% or more'] } as unknown as { extra: { k: string; t: string; d: string; steps: string[] }[]; programs: string[]; progSteps: string[] };
const MANAGERS = ["mark", "sarah", "hakan", "ridvan", "busra", "tate"];
const PARTY_SCHOOLS = ["Marrickville", "Sydenham"], HOST = ["Head Instructor", "Senior Instructor", "Instructor"];
const ymd = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) { const d = new Date(t); return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); } return t.slice(0, 10); };
type Me = { name: string; first: string; hubRole: string };

async function programs() { const c = await staffCfg(tab); return (Array.isArray(c.programs) && c.programs.length ? c.programs : SKILLS.programs) as string[]; }
async function rows() {
  return (await tab("Staff skills", "Id")).sort((a, b) => a._row - b._row).map((r) => { let st: Row[] = []; try { st = JSON.parse(s(r["Steps"]) || "[]"); } catch { /* */ }
    return { row: r._row, id: s(r["Id"]), sid: Number(r["Deputy id"]) || 0, name: s(r["Name"]), kind: s(r["Kind"]), skill: s(r["Skill"]), status: s(r["Status"]), steps: st, at: ymd(r["Requested at"]), upd: ymd(r["Updated at"]), by: s(r["Decided by"]), byAt: ymd(r["Decided at"]), notes: s(r["Notes"]) }; }).filter((x) => x.id);
}
function osMe(name: string, people: { id: number; name: string }[]) {
  const nm = name.trim().toLowerCase(), first = nm.split(/\s+/)[0];
  let p = people.find((x) => x.name.toLowerCase() === nm); if (!p) { const f = people.filter((x) => x.name.toLowerCase().split(/\s+/)[0] === first); if (f.length === 1) p = f[0]; }
  return p ?? null;
}
async function def(kind: string, skill: string) { if (kind === "extra") { const e = SKILLS.extra.find((x) => x.k === skill); return e ? { t: e.t, steps: e.steps } : null; } return (await programs()).includes(skill) ? { t: skill, steps: SKILLS.progSteps } : null; }

export async function skillsRead(me: Me, b: Row) {
  const act = s(b.act || "mine"), mgr = ["owner", "full"].includes(s(me.hubRole).trim().toLowerCase()) || MANAGERS.includes(s(me.name).trim().split(" ")[0].toLowerCase());
  const M = await meta();
  if (act === "mine") {
    const p = osMe(s(me.name), M.people); if (!p) return { ok: false, error: "Your hub name does not match a Deputy staff name. Ask Busra to check it." };
    const R = (await rows()).filter((x) => x.sid === p.id), ex = { privates: false, parties: false, camps: false, events: true };
    try { ex.privates = (await tab("Private instructors", "Name")).filter((r) => s(r["Name"]).trim()).some((r) => !/^(no|n|false|0)$/i.test(s(r["Active"] || "yes")) && s(r["Name"]).trim().split(" ")[0].toLowerCase() === p.name.trim().split(" ")[0].toLowerCase()); } catch { /* */ }
    try { const lv = await staffLevels(tab), l = lv[String(p.id)]; const ps = !!l && (l.schools || []).some((x) => PARTY_SCHOOLS.includes(x)) && (l.roles || []).some((r) => /Instructor/.test(r)); ex.parties = ps; ex.camps = ps; void HOST; } catch { /* */ }
    const pick = (kind: string, k: string) => R.filter((x) => x.kind === kind && x.skill === k && x.status !== "Declined").pop() || null;
    return { ok: true, mgr, extra: SKILLS.extra.map((e) => ({ k: e.k, t: e.t, d: e.d, steps: e.steps, existing: (ex as Record<string, boolean>)[e.k], rec: pick("extra", e.k) })),
      programs: (await programs()).map((pr) => ({ k: pr, t: pr, steps: SKILLS.progSteps, rec: pick("program", pr) })) };
  }
  if (act === "queue") {
    if (!mgr) return { ok: false, error: "Managers only." };
    const cut = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(Date.now() - 30 * 864e5)), list: Row[] = [];
    for (const x of await rows()) { if (!(x.status === "Requested" || x.status === "Training" || (x.status === "Signed off" && x.byAt >= cut))) continue;
      const d = (await def(x.kind, x.skill)) || { t: x.skill, steps: [] as string[] };
      list.push({ id: x.id, name: x.name, kind: x.kind, skill: x.skill, t: d.t, status: x.status, steps: d.steps.map((t, i) => ({ t, done: !!(x.steps[i] || {}).done, at: s((x.steps[i] || {}).at), note: s((x.steps[i] || {}).note) })), at: x.at, by: x.by, notes: x.notes }); }
    return { ok: true, list: list.reverse(), people: M.people.map((p) => ({ id: p.id, name: p.name })).sort((a, c) => a.name < c.name ? -1 : 1), extra: SKILLS.extra.map((e) => ({ k: e.k, t: e.t })), programs: await programs() };
  }
  return { ok: false, error: "Unknown skills action." };
}
