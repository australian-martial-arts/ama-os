// 8 Dec 2026 (Mark): class audits done by AMA OS (hub caudit_): the audit lines, who you can audit (Mark, Sarah, Hakan and Ridvan:
// everyone; a manager: the instructors assigned to them on Staff profiles), your own audits, and saving an audit (hub "Class audits" tab).
import { sql } from "./amaos.ts";
import { meta } from "./deputy.ts";
import { staffCfg } from "./staffcfg.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const FULL = ["mark", "sarah", "hakan", "ridvan"];
const ITEMS = ["On the floor early, plan written, uniform right", "Energy and voice from the first minute", "Clear structure: warm-up, skill, drill, game", "Safe: spacing, control, equipment", "Students called by name", "Corrections that build (praise, then one fix)", "Mat chat linked to the value of the month", "A parent chat after class"];
const ymd = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)); return t.slice(0, 10); };

async function access(who: { name: string }, tab: Tab) {
  const m = await meta(), nm = s(who.name).trim().toLowerCase(), first = nm.split(/\s+/)[0];
  let me = m.people.find((x) => x.name.toLowerCase() === nm) ?? null;
  if (!me) { const f = m.people.filter((x) => x.name.toLowerCase().split(/\s+/)[0] === first); if (f.length === 1) me = f[0]; }
  const full = FULL.includes(first), prof = await tab("Staff profiles", "Deputy id");
  const mine = me ? prof.filter((r) => Number(r["Manager id"]) === me!.id && Number(r["Deputy id"])).map((r) => Number(r["Deputy id"])) : [];
  return { m, me, full, mine, can: (id: number) => full || mine.includes(id) };
}
export async function classAudit(who: { name: string }, b: Row, tab: Tab): Promise<Row | null> {
  const seen = await sql`select count(distinct source)::int as n from ama_os.mirror_runs where source in ('Staff profiles', 'Class audits')`;
  if (Number(seen[0]?.n) < 2) return null; // both tabs must have reached AMA OS first; until then the hub does it
  const act = s(b.act || "items"), A = await access(who, tab);
  const c = await staffCfg(tab), items = (c.audit as string[])?.length ? c.audit as string[] : ITEMS;
  if (act === "items") return { ok: true, items, can: A.full || A.mine.length > 0, people: (A.full ? A.m.people : A.m.people.filter((p) => A.mine.includes(p.id))).map((p) => ({ id: p.id, name: p.name })) };
  if (act === "mine") {
    if (!A.me) return { ok: true, list: [] };
    const rows: Row[] = await tab("Class audits", "Id");
    for (const p of await sql`select fields from ama_os.hub_outbox where tab = 'Class audits' and op = 'add' and done_at is null order by id`) rows.push(p.fields as Row);
    const list = rows.map((r) => ({ id: s(r["Id"]), at: ymd((r["At"] as Row)?.$date ?? r["At"]), iid: Number(r["Instructor id"]) || 0, instr: s(r["Instructor"]), school: s(r["School"]), cls: s(r["Class"]), scores: s(r["Scores"]), pct: Number(r["Percent"]) || 0, notes: s(r["Notes"]), by: s(r["By"]) }))
      .filter((x) => x.id && x.iid === A.me!.id);
    return { ok: true, list: list.reverse().slice(0, 20) };
  }
  if (act === "add") {
    const id = Number(b.id); if (!id || !A.can(id)) return { ok: false, error: "You can audit the instructors assigned to you." };
    const p = A.m.people.find((x) => x.id === id); if (!p) return { ok: false, error: "Pick an instructor." };
    const sc = ((b.scores as unknown[]) || []).slice(0, items.length).map((x) => Math.max(1, Math.min(5, Number(x) || 0)));
    if (sc.length !== items.length) return { ok: false, error: "Score every line from 1 to 5." };
    const pct = Math.round(sc.reduce((a, x) => a + x, 0) / (5 * sc.length) * 100), aid = "CA" + Date.now().toString(36).toUpperCase();
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Class audits', ${aid}, 'Id', 'add',
      ${sql.json({ Id: aid, At: { $date: new Date().toISOString() }, "Instructor id": id, Instructor: p.name, School: s(b.school).slice(0, 60), Class: s(b.cls).slice(0, 120), Scores: sc.join(","), Percent: pct, Notes: s(b.notes).slice(0, 2000), By: s(who.name) } as never)}, ${who.name})`;
    return { ok: true, pct };
  }
  return { ok: false, error: "Unknown audit action." };
}
