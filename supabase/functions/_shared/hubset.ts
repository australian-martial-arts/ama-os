// 16 Dec 2026 (Mark: "keep going in getting everything moved across"): three more hub screens done by AMA OS itself.
// - The belt curriculum (hub curr_): list, save a belt, save the Member Hub welcome sections.
// - Staff updates (hub upd_): the live list, "handled by", and the "seen" mark the hub's short text goes by.
// - "Training, not signing in" pauses list (hub absNsiList_).
// The hub sends its settings as one "Hub settings" copy (CURR_BELTS, MHUB_ONBOARD, ABS_NSI, UPD_SEEN) every 15 minutes, and AMA OS
// saves changes back into the hub's own settings through the outbox (op "prop"), so the hub's texts go by the same marks.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const SET = "Hub settings", CURR = "Belt curriculum", UPD = "Staff updates";
const MANAGERS = ["mark", "sarah", "hakan", "ridvan", "busra", "tate"]; // hub HUBROLE.managers
export type Me = { name: string; first: string; hubRole: string };
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hm = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\s/g, "").toLowerCase();
const asDate = (v: unknown) => { const x = v && typeof v === "object" && (v as Row).$date ? s((v as Row).$date) : s(v); const d = new Date(x); return isNaN(d.getTime()) ? null : d; };

/** A hub setting: the hub's copy, with any change AMA OS has queued and the hub hasn't copied yet laid on top. */
export async function hubSetting(key: string): Promise<unknown> {
  const p = await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = ${key} and done_at is null order by id desc limit 1`;
  if (p.length) return p[0].fields;
  const r = await sql`select data from ama_os.mirror where source = ${SET} and key = ${key} limit 1`;
  return r.length ? (r[0].data as Row).v ?? r[0].data : null;
}
async function putSetting(key: string, v: unknown, actor: string) {
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', ${key}, '', 'prop', ${sql.json(v as never)}, ${actor})`;
}
/** Has the hub sent its settings (it needs the 16 Dec hub change)? */
export async function hubSetReady(need: string) { const r = await sql`select 1 from ama_os.mirror where source = ${SET} and key = ${need} and synced_at > now() - interval '25 minutes' limit 1`; return r.length > 0; }

// ---------- the belt curriculum
const isMgr = (me: Me) => /^(owner|full)$/i.test(me.hubRole) || MANAGERS.includes(me.first.toLowerCase());
async function currRows() {
  const rows: Row[] = [...await tab(CURR, "_row")];
  for (const p of await sql`select record_id, fields from ama_os.hub_outbox where tab = ${CURR} and op = 'add' and done_at is null order by id`) rows.push({ ...(p.fields as Row), Programme: s(p.record_id) });
  return rows.map((r) => ({ row: Number(r._row) || 0, p: s(r.Programme), g: s(r.Belt), o: Number(r.Order) || 0, content: s(r.Content), video: s(r["Video links"]),
    pub: r.Published === true || /^(true|yes)$/i.test(s(r.Published)), by: s(r["Updated by"]), at: (() => { const d = asDate(r["Updated at"]); return d ? ymd(d) : ""; })() })).filter((x) => x.p && x.g);
}
export async function curr(me: Me, b: Row): Promise<Row> {
  const act = s(b.act || "list");
  if (!isMgr(me)) return { ok: false, error: "Managers only." };
  if (act === "list") {
    const rows = await currRows(), M = new Map<string, typeof rows[number]>(); for (const r of rows) M.set(r.p + "|" + r.g, r);
    const belts = ((await hubSetting("CURR_BELTS")) as Row[] | null ?? []).map((x) => ({ p: s(x.p), g: s(x.g), n: Number(x.n) || 0 })) as { p: string; g: string; n: number; _i?: number }[];
    for (const r of rows) if (!belts.some((x) => x.p === r.p && x.g === r.g)) belts.push({ p: r.p, g: r.g, n: 0 });
    const pI: Record<string, number> = {}; belts.forEach((x, i) => { if (!(x.p in pI)) pI[x.p] = i; x._i = i; });
    belts.sort((x, y) => { const ox = M.get(x.p + "|" + x.g)?.o || 0, oy = M.get(y.p + "|" + y.g)?.o || 0; return (pI[x.p] - pI[y.p]) || ((ox || 9999) - (oy || 9999)) || ((x._i ?? 0) - (y._i ?? 0)); });
    const onb = await hubSetting("MHUB_ONBOARD") as Row[] | null;
    return { ok: true, belts: belts.map((x) => { const r = M.get(x.p + "|" + x.g); return { p: x.p, g: x.g, n: x.n, content: r ? r.content : "", video: r ? r.video : "", pub: r ? r.pub : false, by: r ? r.by : "", at: r ? r.at : "" }; }), onb: Array.isArray(onb) && onb.length ? onb : null };
  }
  if (act === "save") {
    const p = s(b.p).trim().slice(0, 80), g = s(b.g).trim().slice(0, 120); if (!p || !g) return { ok: false, error: "Pick the program and belt." };
    const ex = (await currRows()).find((r) => r.p === p && r.g === g);
    const f: Row = { Belt: g, Order: ex ? ex.o : 0, Content: s(b.content).slice(0, 20000), "Video links": s(b.video).slice(0, 2000), Published: !!b.pub, "Updated by": me.name, "Updated at": { $date: new Date().toISOString() } };
    if (ex && ex.row) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${CURR}, ${String(ex.row)}, '_row', 'set', ${sql.json({ Programme: p, ...f } as never)}, ${me.name})`;
    else if (ex) return { ok: false, error: "That belt is still being saved. Try again in a minute." };
    else await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${CURR}, ${p}, 'Programme', 'add', ${sql.json(f as never)}, ${me.name})`;
    return { ok: true };
  }
  if (act === "saveonb") {
    const list = ((b.list ?? []) as Row[]).map((x) => ({ t: s(x.t).trim().slice(0, 120), b: s(x.b).trim().slice(0, 4000), draft: !!x.draft })).filter((x) => x.t).slice(0, 30);
    if (!list.length) return { ok: false, error: "Keep at least one section." };
    await putSetting("MHUB_ONBOARD", list, me.name); return { ok: true };
  }
  return { ok: false, error: "Unknown curriculum action." };
}

// ---------- Staff updates
const UPD_TO = ["mark", "hakan", "sarah"], UPD_BY = ["Mark", "Sarah", "Hakan", "Busra"];
const updCan = (me: Me) => UPD_TO.includes(me.first.toLowerCase()) || ["ridvan", "busra"].includes(me.first.toLowerCase());
async function updRows(days: number) {
  const since = Date.now() - days * 864e5;
  return (await tab(UPD, "Id")).map((r) => { const at = asDate(r.At) ?? new Date(0), h = asDate(r["Handled at"]);
    return { row: r._row, id: s(r.Id), t: at.getTime(), day: ymd(at), time: hm(at), type: s(r.Type), school: s(r.School), person: s(r.Person), text: s(r.Text), urgent: s(r.Urgent) === "Yes", texted: s(r.Texted), handledBy: s(r["Handled by"]), handledAt: h ? hm(h) : "" }; })
    .filter((x) => x.id && x.t >= since);
}
export async function upd(me: Me, b: Row): Promise<Row> {
  if (!updCan(me)) return { ok: false, error: "Staff updates are for Mark, Hakan and Sarah." };
  const k = me.first.toLowerCase(), act = s(b.act || "list");
  if (act === "handled") {
    const r = (await updRows(14)).find((x) => x.id === s(b.id)); if (!r) return { ok: false, error: "Not found." };
    const by = UPD_BY.includes(s(b.by)) ? s(b.by) : me.name.split(" ")[0];
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${UPD}, ${r.id}, 'Id', 'set', ${sql.json((b.undo ? { "Handled by": "", "Handled at": "" } : { "Handled by": by, "Handled at": { $date: new Date().toISOString() } }) as never)}, ${me.name})`;
    return { ok: true };
  }
  const days = Math.max(1, Math.min(14, Number(b.days) || 1)), list = (await updRows(days)).reverse();
  const hubSeen = Number(((await hubSetting("UPD_SEEN")) as Row | null)?.[k]) || 0;
  const last = await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = ${"UPD_SEEN_" + k} and created_at > now() - interval '2 days' order by id desc limit 1`; // the hub's copy can be 15 minutes behind
  const mine = last.length ? Number(last[0].fields) || 0 : 0, seen = Math.max(hubSeen, mine), now = Date.now();
  if (!b._dev) await putSetting("UPD_SEEN_" + k, now, me.name); // opening it counts as seen, so the hub's text leaves out what was already read
  return { ok: true, on: true, list: list.map(({ row: _r, ...x }) => ({ ...x, isNew: x.t > seen })), seenBefore: seen, now };
}

// ---------- "training, not signing in" pauses (hub absNsiList_)
export async function absNsiList(): Promise<Row> {
  const N = ((await hubSetting("ABS_NSI")) ?? {}) as Record<string, Row>, t = ymd(new Date()), out: Row[] = [];
  for (const n of Object.values(N)) if (s(n.until) >= t) for (const nm of (n.names ?? []) as unknown[]) out.push({ name: s(nm), school: s(n.school), until: s(n.until), by: s(n.by) });
  out.sort((a, b) => (s(a.school) + s(a.name)).localeCompare(s(b.school) + s(b.name)));
  return { ok: true, items: out };
}
