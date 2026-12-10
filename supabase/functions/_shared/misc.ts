// 8 Dec 2026 (Mark): small staff actions done by AMA OS: training access requests (ask, see mine, Mark's decision) and family notes.
// Training requests are saved on the hub's "Training requests" tab through the outbox; family notes go straight onto the GHL contact.
import { sql } from "./amaos.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? "");
const PROGRAMS: Record<string, string> = { academy: "Instructor Academy", saleslab: "Sales Lab", ldcurr: "Little Dragons Curriculum", ldres: "Little Dragons Instructor Resources", onboard: "Staff Onboarding 2026" };

/** The Training requests tab plus requests made in AMA OS not yet copied across. */
async function trainRows(tab: Tab) {
  const rows: Row[] = await tab("Training requests", "Request ID");
  const have = new Set(rows.map((r) => s(r["Request ID"])));
  for (const p of await sql`select record_id, fields from ama_os.hub_outbox where tab = 'Training requests' and op = 'add' and done_at is null order by id`) if (!have.has(s(p.record_id))) rows.push(p.fields as Row);
  return rows;
}
export async function trainMine(who: { name: string }, tab: Tab) {
  const out: Record<string, string> = {}; (await trainRows(tab)).forEach((r) => { if (s(r["Name"]) === s(who.name)) out[s(r["Program"])] = s(r["Status"]); });
  return { ok: true, status: out };
}
export async function trainReq(who: { name: string; role?: string }, b: Row, tab: Tab) {
  const prog = PROGRAMS[s(b.program)]; if (!prog) return { ok: false, error: "Choose a program." };
  const mine = (await trainRows(tab)).find((r) => s(r["Name"]) === s(who.name) && r["Program"] === prog && r["Status"] !== "not now");
  if (mine) return { ok: true, already: true, status: mine["Status"] };
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const id = "TR" + p.year + p.month + p.day + p.hour + p.minute + p.second;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Training requests', ${id}, 'Request ID', 'add',
    ${sql.json({ "Requested at": { $date: new Date().toISOString() }, "Request ID": id, Name: who.name, Role: s(who.role), Program: prog, Status: "requested", "Decided by": "", "Decided at": "" } as never)}, ${who.name})`;
  return { ok: true, id, status: "requested" };
}
export async function trainDecide(who: { name: string }, b: Row, tab: Tab) {
  if (s(who.name).trim().split(" ")[0].toLowerCase() !== "mark") return { ok: false, error: "Only Mark gives training access." };
  const r = (await trainRows(tab)).find((x) => s(x["Request ID"]) === s(b.id)); if (!r) return { ok: false, error: "Request not found." };
  const pendingAdd = !(r as Row)._row;
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Training requests', ${s(b.id)}, 'Request ID', 'set',
    ${sql.json({ Status: b.yes === false || b.yes === "no" ? "not now" : "given", "Decided by": who.name, "Decided at": { $date: new Date().toISOString() } } as never)}, ${who.name})`;
  if (pendingAdd) { /* the request itself is still queued: the decision is queued after it, so the hub applies both in order */ }
  return { ok: true };
}
/** A note on the family's GHL contact (hub famNote_). */
export async function famNote(who: { name: string }, b: Row) {
  const cid = s(b.cid).replace(/[^A-Za-z0-9]/g, ""), text = s(b.text).trim().slice(0, 2000);
  if (!cid) return { ok: false, error: "This family is not linked to a GHL contact yet." };
  if (!text) return { ok: false, error: "Write a note first." };
  const r = await fetch("https://services.leadconnectorhq.com/contacts/" + cid + "/notes", { method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ body: text + "\n\n(" + who.name + ", AMA OS)" }) });
  return r.ok ? { ok: true } : { ok: false, error: "GHL did not save the note." };
}

/* 8 Dec 2026 (Mark): personal to-do lists owned by AMA OS (hub todo_). The first time someone opens theirs, their hub list is brought
   across once; from then on AMA OS keeps it (ama_os.cache "todo_<name>"). Ticked items drop off after 2 days; up to 60 kept. */
export async function todo(who: { name: string }, b: Row, fromHub: () => Promise<Row>) {
  if (!who?.name) return { ok: false, error: "Sign in again." };
  const key = "todo_" + s(who.name).toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40), now = Date.now();
  return await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${key}))`;
    const have = await tx`select data from ama_os.cache where key = ${key}`;
    let list: { id: string; text: string; at: number; done: number }[];
    if (have.length) list = ((have[0].data as Row).items as typeof list) || [];
    else { const h = await fromHub().catch(() => null); if (!h || !h.ok) return { ok: false, error: "Could not load your list. Try again." }; list = (h.items as typeof list) || []; }
    const act = s(b.act || "list");
    if (act === "add") { const text = s(b.text).replace(/\s+/g, " ").trim().slice(0, 200); if (!text) return { ok: false, error: "Type the to-do first." }; list.push({ id: crypto.randomUUID().slice(0, 8), text, at: now, done: 0 }); }
    else if (act === "done" || act === "undo") list.forEach((t) => { if (t.id === b.id) t.done = act === "done" ? now : 0; });
    else if (act === "del") list = list.filter((t) => t.id !== b.id);
    list = list.filter((t) => !t.done || now - t.done < 2 * 864e5).slice(-60);
    if (act !== "list" || !have.length) await tx`insert into ama_os.cache (key, data, at) values (${key}, ${tx.json({ items: list } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
    return { ok: true, items: list };
  });
}

/** Phones for GHL contacts (hub hubTrialPhones_): up to 60 contact ids, each remembered for 6 hours. Read only. 11 Dec 2026. */
export async function trialPhones(b: Row) {
  const { sql } = await import("./amaos.ts"), { key } = await import("./keys.ts");
  const cids = ((b.cids ?? []) as unknown[]).map((x) => String(x)).filter((x) => /^[A-Za-z0-9]{10,40}$/.test(x)).slice(0, 60);
  const out: Record<string, string> = {};
  if (!cids.length) return { ok: true, phones: out };
  const hit = await sql`select key, data from ama_os.cache where key = any(${cids.map((c) => "cph_" + c)}) and at > now() - interval '6 hours'`;
  hit.forEach((r) => { out[String(r.key).slice(4)] = String((r.data as Row)?.p ?? ""); });
  const need = cids.filter((c) => !(c in out)), tok = await key("GHL_TOKEN"), t0 = Date.now();
  for (let i = 0; i < need.length && Date.now() - t0 < 20000; i += 6) await Promise.all(need.slice(i, i + 6).map(async (c) => {
    let p = ""; try { const r = await fetch("https://services.leadconnectorhq.com/contacts/" + c, { signal: AbortSignal.timeout(10000), headers: { Authorization: "Bearer " + tok, Version: "2021-07-28", Accept: "application/json" } });
      if (r.ok) { const j = await r.json() as Row; p = String(((j.contact ?? j) as Row).phone ?? ""); } } catch (_e) { /* blank, as the hub does */ }
    out[c] = p; await sql`insert into ama_os.cache (key, data, at) values (${"cph_" + c}, ${sql.json({ p } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  }));
  return { ok: true, phones: out };
}

/** What areas of the hub a staff member has (hub hubMyAccess_), for everyone except instructors (whose schools come from the roster:
 *  the hub answers those). 11 Dec 2026. */
const MGMT_VIEWERS = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"];
export async function myAccess(who: { name: string }, hubRole: string, tab: Tab) {
  const role = String(hubRole || "staff").trim().toLowerCase();
  if (role === "instructor") return null;
  const r = (await tab("Hub staff", "Name")).find((x) => String(x["Name"] ?? "").trim().toLowerCase() === String(who.name ?? "").trim().toLowerCase());
  const areas = r && r["Areas"] !== undefined ? String(r["Areas"] ?? "").split(",").map((x) => x.trim()).filter(Boolean) : [];
  if (MGMT_VIEWERS.includes(String(who.name ?? "").toLowerCase().split(" ")[0]) && !areas.includes("Management")) areas.push("Management");
  return { ok: true, all: role === "owner" || role === "full" || role === "head", areas };
}
