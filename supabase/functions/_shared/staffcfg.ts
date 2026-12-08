// 8 Dec 2026 (Mark): Staff settings owned by AMA OS (was the hub's staffcfg_): the lists (extra roles, record types, pathways, class
// audit lines, skills programmes) and each staff member's levels (roles and schools). Saved in AMA OS, then copied to the hub: the
// lists into the hub's own settings (outbox op "prop"), a person's levels onto the "Staff levels" and "Staff extra roles" tabs.
import { sql } from "./amaos.ts";
import { hubSetting, staffLevels } from "./deputy.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const FULL = ["mark", "sarah", "hakan", "ridvan"];
const CORE = ["Head Instructor", "Senior Instructor", "Instructor", "Administrator", "Reception"], SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
const LOCK = ["One-on-one", "PIP", "PIP check-in", "Recognition", "Review"];
// The hub's defaults (STAFFM, CAUDIT, SKILLS), used where the saved settings leave a list empty.
const D = {
  types: ["One-on-one", "Feedback", "Verbal warning (VCE)", "PIP", "PIP check-in", "Recognition", "Review", "Note"],
  selfTypes: ["One-on-one", "Recognition", "Review"],
  pathway: ["Volunteer / leadership team", "Entry instructor", "Instructor", "Senior instructor", "Head instructor", "Front desk", "Admin", "Management"],
  audit: ["On the floor early, plan written, uniform right", "Energy and voice from the first minute", "Clear structure: warm-up, skill, drill, game", "Safe: spacing, control, equipment", "Students called by name", "Corrections that build (praise, then one fix)", "Mat chat linked to the value of the month", "A parent chat after class"],
  programs: ["Mini Dragons", "Little Dragons", "Dragons", "Ninjas", "Teens", "Adults", "Kids BJJ", "BJJ"],
};

/** The saved settings: a change made in AMA OS not yet copied to the hub wins over the hub's copy. */
export async function staffCfg(tab: Tab): Promise<Row> {
  const p = await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = 'STAFFCFG' and done_at is null order by id desc limit 1`;
  return p.length ? p[0].fields as Row : await hubSetting(tab, "STAFFCFG");
}

export async function staffSettings(who: { name: string }, b: Row, tab: Tab, people: { id: number; name: string }[]): Promise<Row> {
  if (!FULL.includes(s(who.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Only Mark, Sarah, Hakan and Ridvan can change staff settings." };
  const act = s(b.act || "get"), c = await staffCfg(tab), custom = ((c.roles as string[]) || []);
  const types = (c.types as string[])?.length ? c.types as string[] : D.types;
  if (act === "get") {
    const lv = await staffLevels(tab);
    const selfTypes = (c.selfTypes as string[])?.length ? (c.selfTypes as string[]).filter((t) => types.includes(t)) : D.selfTypes;
    return { ok: true, core: CORE, schools: SCHOOLS, custom, types, selfTypes, lockTypes: LOCK, pathway: (c.pathway as string[])?.length ? c.pathway : D.pathway,
      audit: (c.audit as string[])?.length ? c.audit : D.audit, programs: (c.programs as string[])?.length ? c.programs : D.programs,
      people: people.slice().sort((a, x) => a.name < x.name ? -1 : 1).map((p) => { const l = lv[String(p.id)] || { roles: [], schools: [], notes: "" }; return { id: p.id, name: p.name, roles: l.roles, schools: l.schools, notes: l.notes || "", listed: !!lv[String(p.id)] }; }) };
  }
  const clean = (a: unknown, max = 30) => { const seen: Record<string, 1> = {}; return (Array.isArray(a) ? a : s(a).split("\n")).map((x) => s(x).trim().slice(0, 80)).filter((x) => { if (!x || seen[x.toLowerCase()]) return false; seen[x.toLowerCase()] = 1; return true; }).slice(0, max); };
  if (act === "savelists") {
    const roles = clean(b.roles).filter((r) => !CORE.includes(r)), nt = clean(b.types), pathway = clean(b.pathway), audit = clean(b.audit, 20), programs = clean(b.programs, 20);
    const miss = LOCK.filter((t) => !nt.includes(t)); if (miss.length) return { ok: false, error: "These record types are used by the hub and must stay: " + miss.join(", ") + "." };
    if (audit.length < 3) return { ok: false, error: "Keep at least 3 class audit lines." };
    if (!pathway.length) return { ok: false, error: "Add at least one pathway." };
    const selfTypes = clean(b.selfTypes).filter((t) => nt.includes(t));
    const cfg = { roles, types: nt, selfTypes: selfTypes.length ? selfTypes : D.selfTypes, pathway, audit, programs: programs.length ? programs : D.programs, by: who.name, at: new Date().toISOString() };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'STAFFCFG', '', 'prop', ${sql.json(cfg as never)}, ${who.name})`;
    return { ok: true };
  }
  if (act === "saveperson") {
    const id = Number(b.id), p = people.find((x) => x.id === id); if (!p) return { ok: false, error: "Staff member not found in Deputy." };
    const roles = ((b.roles as unknown[]) || []).map(String), schools = ((b.schools as unknown[]) || []).map(String), notes = s(b.notes).slice(0, 500);
    const f: Row = { Name: p.name, "Deputy ID": id };
    CORE.forEach((r) => { f["Can do: " + r] = roles.includes(r); }); SCHOOLS.forEach((x) => { f["Works at: " + x] = schools.includes(x); }); f.Notes = notes;
    const have = (await tab("Staff levels", "Deputy ID")).some((r) => Number(r["Deputy ID"]) === id) || (await pendingAdd("Staff levels", String(id)));
    const xs = roles.filter((r) => custom.includes(r)).join(", ");
    const xhave = (await tab("Staff extra roles", "Deputy id")).some((r) => Number(r["Deputy id"]) === id) || (await pendingAdd("Staff extra roles", String(id)));
    await sql.begin(async (tx) => {
      await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Staff levels', ${String(id)}, 'Deputy ID', ${have ? "set" : "add"}, ${tx.json(f as never)}, ${who.name})`;
      if (xhave || xs) await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Staff extra roles', ${String(id)}, 'Deputy id', ${xhave ? "set" : "add"},
        ${tx.json({ "Deputy id": id, Name: p.name, Roles: xs, "Updated by": who.name, "Updated at": { $date: new Date().toISOString() } } as never)}, ${who.name})`;
    });
    return { ok: true };
  }
  return { ok: false, error: "Unknown staff settings action." };
}
async function pendingAdd(tab: string, id: string) { return (await sql`select 1 from ama_os.hub_outbox where tab = ${tab} and record_id = ${id} and op = 'add' and done_at is null limit 1`).length > 0; }
