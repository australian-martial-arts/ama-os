// 9 Dec 2026 (Mark): Instructor onboarding done by AMA OS (hub ionb_): each person's checklist, ticking steps, the team view for
// managers, "paid since" dates and the list of steps. Saved on the hub's "Instructor onboarding" tab (and the step list in the hub's
// own settings, IONB_LIST) through the outbox.
import { sql } from "./amaos.ts";
import { day } from "./wave1.ts";
import { hubSetting } from "./deputy.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
type Step = { k: string; t: string; b: string; draft?: boolean };
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney", TAB = "Instructor onboarding";
const MANAGERS = ["mark", "sarah", "hakan", "ridvan", "busra", "tate"]; // hub HUBROLE.managers
const DEF: Step[] = [
  { k: "welcome", t: "Welcome to the AMA team", b: "Meet your manager, tour your school and learn who to call for what.", draft: true },
  { k: "wwcc", t: "Working With Children Check", b: "Give the office your WWCC number so it is on file before your first class.", draft: true },
  { k: "deputy", t: "Deputy: shifts, clock in and clock out", b: "Install Deputy, check your shifts and clock in and out at every shift. This is how you get paid.", draft: true },
  { k: "uniform", t: "Uniform and presentation", b: "Instructor uniform, belt, name badge. On the floor 10 minutes before class.", draft: true },
  { k: "class", t: "How an AMA class runs", b: "Watch the class structure in the Playbook and shadow at least two classes.", draft: true },
  { k: "curr", t: "The curriculum", b: "Learn the moves for the belts you teach. They are under Curriculum in this hub.", draft: true },
  { k: "safety", t: "Child safety and first aid", b: "Read the child safe policy and know where the first aid kit and incident forms are.", draft: true },
  { k: "ppf", t: "Your development (PPF)", b: "Set your first goals with your manager under My development.", draft: true },
  { k: "grow", t: "Extra income", b: "See Grow and earn for private lessons, parties, camps and events, and how to unlock them.", draft: true },
];
const ymdSyd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

async function steps(tab: Tab): Promise<Step[]> {
  const p = await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = 'IONB_LIST' and done_at is null order by id desc limit 1`;
  const v = p.length ? p[0].fields : await hubSetting(tab, "IONB_LIST").catch(() => null);
  return Array.isArray(v) && v.length ? v as Step[] : DEF;
}
async function people(tab: Tab) {
  const t: Row[] = [...await tab(TAB, "Name")];
  for (const p of await sql`select record_id, op, fields from ama_os.hub_outbox where tab = ${TAB} and done_at is null and op in ('add', 'set') order by id`) {
    const f = p.fields as Row, r = t.find((x) => s(x["Name"]).toLowerCase() === s(p.op === "add" ? f["Name"] : p.record_id).toLowerCase());
    if (r) Object.assign(r, f); else if (p.op === "add") t.push({ ...f });
  }
  return t.filter((r) => s(r["Name"])).map((r) => { let done: Record<string, string> = {}; try { done = JSON.parse(s(r["Done"]) || "{}"); } catch { /* */ }
    return { name: s(r["Name"]), paid: day(r["Paid since"]), done }; });
}
function anniv(paid: string) { // hub ionbAnniv_ (Sydney dates, midday)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paid)) return null;
  const [y, m, d] = paid.split("-").map(Number), now = new Date(), nowY = Number(ymdSyd(now).slice(0, 4));
  const at = (yy: number) => new Date(Date.UTC(yy, m - 1, d, 1)); // 12pm Sydney (summer); close enough for a day count
  let next = at(nowY); if (next.getTime() < now.getTime() - 3 * 864e5) next = at(nowY + 1);
  return { daysTo: Math.round((next.getTime() - now.getTime()) / 864e5), years: next.getUTCFullYear() - y, date: next.toISOString().slice(0, 10) };
}
const isMgr = async (who: { name: string }, tab: Tab) => {
  if (MANAGERS.includes(s(who.name).toLowerCase().split(" ")[0])) return true;
  const r = (await tab("Hub staff", "Name")).find((x) => s(x["Name"]).trim().toLowerCase() === s(who.name).trim().toLowerCase());
  return ["owner", "full"].includes(s(r?.["Role"]).trim().toLowerCase());
};

export async function ionb(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  const act = s(b.act || "mine"), myName = s(who.name).trim();
  const [list, rows, mgr] = await Promise.all([steps(tab), people(tab), isMgr(who, tab)]);
  const find = (nm: string) => rows.find((x) => x.name.toLowerCase() === nm.toLowerCase());
  const shown = () => list.filter((x) => !x.draft || mgr);
  const put = async (name: string, f: Row) => { const ex = find(name), at = { $date: new Date().toISOString() };
    if (ex) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${ex.name}, 'Name', 'set', ${sql.json({ ...f, "Updated by": myName, "Updated at": at } as never)}, ${myName})`;
    else await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${name}, 'Name', 'add', ${sql.json({ "Name": name, "Paid since": "", "Done": "{}", ...f, "Updated by": myName, "Updated at": at } as never)}, ${myName})`; };
  if (act === "mine") { const r = find(myName) || { done: {}, paid: "" }; return { ok: true, list: shown(), done: r.done, paid: r.paid, anniv: anniv(r.paid), mgr }; }
  if (act === "tick") {
    const k = s(b.k); if (!list.some((x) => x.k === k)) return { ok: false, error: "Unknown step." };
    const done = { ...(find(myName)?.done || {}) }; if (b.on) done[k] = ymdSyd(new Date()); else delete done[k];
    await put(myName, { "Done": JSON.stringify(done) }); return { ok: true, done };
  }
  if (!mgr) return { ok: false, error: "Managers only." };
  if (act === "team") {
    const items = shown();
    const staff = (await tab("Hub staff", "Name")).filter((x) => s(x["Name"]) && (x["Active"] === undefined || x["Active"] === true || s(x["Active"]).toUpperCase() === "TRUE"));
    return { ok: true, list, team: staff.map((x) => { const nm = s(x["Name"]).trim(), r = find(nm) || { done: {} as Record<string, string>, paid: "" };
      return { name: nm, role: s(x["Role"]), paid: r.paid, anniv: anniv(r.paid), done: items.filter((i) => r.done[i.k]).length, total: items.length }; }) };
  }
  if (act === "paid") {
    const nm = s(b.name).trim(), dt = s(b.paid); if (!nm) return { ok: false, error: "Pick a person." }; if (dt && !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return { ok: false, error: "Pick a date." };
    await put(nm, { "Paid since": dt ? { $day: dt } : "" }); return { ok: true };
  }
  if (act === "savelist") {
    const L = ((b.list || []) as Row[]).map((x, i) => ({ k: s(x.k || ("s" + Date.now().toString(36) + i)).slice(0, 30), t: s(x.t).trim().slice(0, 120), b: s(x.b).trim().slice(0, 1500), draft: !!x.draft })).filter((x) => x.t).slice(0, 40);
    if (!L.length) return { ok: false, error: "Keep at least one step." };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'IONB_LIST', '', 'prop', ${sql.json(L as never)}, ${myName})`;
    return { ok: true };
  }
  return { ok: false, error: "Unknown action." };
}
export async function ionbReady() { return (await sql`select 1 from ama_os.mirror_runs where source = ${TAB} limit 1`).length > 0; }
