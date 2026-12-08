// 8 Dec 2026 (Mark): the contact log on every call screen, done by AMA OS (hub clog_): each card's recent contacts, fact-finding done,
// who is on which call right now (claims, 15 minutes), who else is working (last 3 minutes) and today's call tally. Log lines go onto
// the hub's "Contact log" tab through the outbox; claims and who's here are kept by AMA OS.
import { sql } from "./amaos.ts";
import { AU } from "./au.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const CLOG = { claimMins: 15, hereMins: 3, callTypes: ["Called - spoke to them", "Called - left a voicemail", "Called - no answer"],
  otherTypes: ["Sent a text", "Sent a video message", "Sent an email", "Note only", "Fact-finding completed", "Fact-finding undone"] };
const key = (k: unknown) => s(k).replace(/[^\w:.\-]/g, "").slice(0, 90);
const hm = () => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date()).replace(/\s?(am|pm)$/i, (x) => " " + x.trim().toUpperCase());
const when = (d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return p.weekday + " " + p.day + "/" + p.month + " " + p.hour + ":" + p.minute + " " + s(p.dayPeriod).toUpperCase(); };

async function rows(tab: Tab) {
  const t: Row[] = (await tab("Contact log", "_none")).sort((a, b) => Number(a._row) - Number(b._row)).slice(-3000);
  for (const p of await sql`select fields from ama_os.hub_outbox where tab = 'Contact log' and op = 'add' and done_at is null order by id`) t.push(p.fields as Row);
  const cut = Date.now() - 90 * 864e5, out: { t: number; k: string; by: string; ty: string; n: string; w: string }[] = [];
  t.forEach((r) => { const at = (r["At"] as Row)?.$date ?? r["At"], d = new Date(s(at)); if (!r["Key"] || isNaN(d.getTime()) || d.getTime() < cut) return;
    out.push({ t: d.getTime(), k: s(r["Key"]), by: s(r["By"]), ty: s(r["Type"]), n: s(r["Note"]).slice(0, 300), w: when(d) }); });
  return out;
}
async function getC(k: string) { const r = await sql`select data, at from ama_os.cache where key = ${k}`; return r.length ? r[0].data as Row : null; }
async function putC(k: string, v: unknown) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }

export async function contactLog(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  const op = s(b.op || "list"), me = s(who.name) || "Staff";
  if (op === "add") {
    const k = key(b.key); if (!k) return { ok: false, error: "Nothing to log this against." };
    const type = s(b.type); if (!CLOG.callTypes.concat(CLOG.otherTypes).includes(type)) return { ok: false, error: "Choose what you did." };
    const note = s(b.note).trim().slice(0, 500); if (type === "Note only" && !note) return { ok: false, error: "Write the note first." };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Contact log', ${k}, 'Key', 'add',
      ${sql.json({ At: { $date: new Date().toISOString() }, Key: k, Family: s(b.name).slice(0, 80), By: me, Type: type, Note: note } as never)}, ${me})`;
    await sql`delete from ama_os.cache where key = ${"clogclaim:" + k}`;
    return { ok: true };
  }
  if (op === "claim") {
    const k = key(b.key); if (!k) return { ok: false, error: "Nothing to claim." };
    const cur = await getC("clogclaim:" + k), live = cur && Number(cur.until) > Date.now();
    if (live && cur!.by !== me && !b.force) return { ok: false, taken: true, by: cur!.by, at: cur!.at, error: s(cur!.by) + " is already on this one (since " + s(cur!.at) + ")." };
    await putC("clogclaim:" + k, { by: me, at: hm(), until: Date.now() + CLOG.claimMins * 60000 });
    return { ok: true };
  }
  if (op === "release") {
    const k = key(b.key), cur = await getC("clogclaim:" + k);
    if (cur && cur.by === me) await sql`delete from ama_os.cache where key = ${"clogclaim:" + k}`;
    return { ok: true };
  }
  const keys = (Array.isArray(b.keys) ? b.keys : []).slice(0, 300).map(key).filter(Boolean), want = new Set(keys);
  const all = await rows(tab), log: Record<string, Row[]> = {}, ff: Record<string, Row> = {}, by: Record<string, number> = {};
  const { sydMidnight } = await import("./ghl.ts"), t0 = sydMidnight(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date()));
  all.forEach((r) => {
    if (want.has(r.k)) (log[r.k] = log[r.k] || []).push({ w: r.w, by: r.by, ty: r.ty, n: r.n });
    if (want.has(r.k) && r.ty === "Fact-finding completed") ff[r.k] = { by: r.by, w: r.w, n: r.n };
    if (want.has(r.k) && r.ty === "Fact-finding undone") delete ff[r.k];
    if (r.t >= t0 && CLOG.callTypes.includes(r.ty)) by[r.by] = (by[r.by] || 0) + 1;
  });
  Object.keys(log).forEach((k) => { log[k] = log[k].slice(-6).reverse(); });
  const claims: Record<string, Row> = {};
  if (keys.length) for (const r of await sql`select key, data from ama_os.cache where key = any(${keys.map((k) => "clogclaim:" + k)})`) { const d = r.data as Row; if (Number(d.until) > Date.now()) claims[s(r.key).slice(10)] = { by: d.by, at: d.at }; }
  const here = ((await getC("cloghere")) || {}) as Record<string, number>, now = Date.now(); here[me] = now;
  Object.keys(here).forEach((n) => { if (now - here[n] > CLOG.hereMins * 60000) delete here[n]; }); await putC("cloghere", here);
  const team = Object.values(by).reduce((a, n) => a + n, 0);
  return { ok: true, me, log, ff, claims, here: Object.keys(here).filter((n) => n !== me), tally: { me: by[me] || 0, team, by }, types: CLOG.callTypes.concat(CLOG.otherTypes) };
}
