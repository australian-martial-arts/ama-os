// 7 Dec 2026 (Mark): holds run natively in AMA OS. Records live in ama_os.holds (kept fresh by the hub's 5-minute push);
// every change made here is written to ama_os.holds at once and queued in ama_os.hub_outbox, which the hub copies into
// its Holds sheet every minute, so hub timers, the signing page and reports see the same record. One writer per change.
// 21 Dec 2026: approve, decline, resend, extend, signing, the signed PDF and every hold text and email run in AMA OS (holdflow.ts,
// AMA OS owns 'hold_care'). The hub still reads approvers' YES/NO text replies and keeps its Holds sheet as a copy.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { day, holdStages } from "./flows.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const diff = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 864e5);
const nice = (d: string) => d ? AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";
const pretty = (m: unknown) => { const d = String(m ?? "").replace(/\D/g, "").slice(-9); return d.length === 9 ? "0" + d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : s(m); };
export const stamp = () => ({ $date: new Date().toISOString() }); // the hub turns {$date} into a real sheet date

/** Hold rows with any not-yet-copied AMA OS changes laid on top. */
export async function rows(table: "holds" | "cancellations" | "new_members" | "trial_followups" = "holds", tab = "Holds"): Promise<Row[]> {
  const base = await sql`select id, data from ama_os.${sql(table)}`;
  const pend = await sql`select record_id, fields from ama_os.hub_outbox where tab = ${tab} and done_at is null and op <> 'append' order by id`; // appends are already in AMA OS's own copy
  const by = new Map<string, Row>(base.map((r) => [String(r.id), { ...(r.data as Row) }]));
  for (const p of pend) { const r = by.get(String(p.record_id)); if (r) Object.assign(r, unstamp(p.fields as Row)); }
  return [...by.values()];
}
export const unstamp = (f: Row) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v && typeof v === "object" ? ((v as Row).$date ?? (v as Row).$day) : v])); // {$date}: a moment, {$day}: a calendar day

/** Same answer as the hub's holdlist. */
export async function holdList() {
  const t = today();
  const items = holdStages(await rows()).map((v) => {
    const fs = day(v["Freeze starts"]), fe = day(v["Freeze ends"]);
    return {
      id: s(v["Request ID"]), stage: v.stage, holder: v["Account holder"], mobile: v["Mobile"] ? pretty(v["Mobile"]) : "",
      students: v["Students"], loc: v["Trains at"], reason: v["Reason"], detail: v["Detail"], words: v["In their words"], staffNotes: s(v["Staff notes"]),
      start: nice(fs), end: nice(fe), weeks: v["Weeks"], debit: nice(day(v["Next payment"])), by: v["Taken by"],
      signed: v["Signed at"] ? nice(day(v["Signed at"])) : "", pdf: s(v["Agreement PDF"]), linkSent: s(v["Sign link sent"]), email: s(v["Email"]),
      approvedBy: v["Approved by"], outside: s(v["Meets terms"]) === "no", ext: s(v["Extends"]), endYmd: fe,
      efc: v["EFC actioned at"] ? nice(day(v["EFC actioned at"])) + " by " + s(v["EFC actioned by"]) : "",
      s0: fs, e0: fe, startsIn: fs ? diff(fs, t) : null, endsIn: fe ? diff(fe, t) : null,
    };
  });
  try { const HF = await import("./holdflow.ts"), cl = await HF.certList(items.filter((x) => s(x.reason) === "medical").map((x) => x.id)); // 15 Dec 2026: certificates the family uploaded
    items.forEach((x) => { const c = cl[x.id]; if (c && c.length) (x as Row).certs = c.map((y) => "amaos:" + y.path); }); } catch (e) { console.log("certList " + e); }
  famDups(items as Row[], (x) => s(x.ext) || ""); // 16 Dec 2026 (Mark): flag a family with two open holds
  return { ok: true, items, native: true };
}
/** 16 Dec 2026 (Mark: "how will we stop this from happening again"): mark each open request whose family (mobile, or account holder) has another
 *  open one, as dupOf [the other ids]. A hold that extends the other is not a duplicate. */
export function famDups(items: Row[], linked: (x: Row) => string) {
  const key = (x: Row) => { const d = s(x.mobile).replace(/\D/g, "").slice(-9); return d.length === 9 ? "m" + d : "n" + s(x.holder).toLowerCase(); };
  const by = new Map<string, Row[]>(); for (const x of items) { const k = key(x); if (k.length > 2) (by.get(k) ?? by.set(k, []).get(k)!).push(x); }
  for (const g of by.values()) if (g.length > 1) for (const x of g) { const o = g.filter((y) => y !== x && linked(y) !== s(x.id) && linked(x) !== s(y.id)).map((y) => s(y.id)); if (o.length) x.dupOf = o; }
}

/** 12 Dec 2026: add to the end of one column (e.g. "Care texts") instead of rewriting it from AMA OS's copy, which may be minutes old,
 *  so a mark the hub wrote meanwhile is never lost. The hub's outbox tick appends ('append'). */
export async function appendRecord(tab: string, table: "holds" | "cancellations", id: string, col: string, add: string, actor: string, keyCol = "Request ID") {
  await sql.begin(async (tx) => {
    await tx`update ama_os.${tx(table)} set data = jsonb_set(data, ${[col]}::text[], to_jsonb(coalesce(data->>${col}, '') || ${add})), updated_at = now() where id = ${id}`;
    await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${keyCol}, 'append', ${tx.json({ [col]: add } as never)}, ${actor})`;
  });
}
export async function writeRecord(tab: string, table: "holds" | "cancellations" | "new_members" | "trial_followups", id: string, fields: Row, actor: string, op: "set" | "add" = "set", keyCol = "Request ID") {
  await sql.begin(async (tx) => {
    if (op === "add") await tx`insert into ama_os.${tx(table)} (id, data) values (${id}, ${tx.json(unstamp(fields) as never)}) on conflict (id) do nothing`;
    else await tx`update ama_os.${tx(table)} set data = data || ${tx.json(unstamp(fields) as never)}, updated_at = now() where id = ${id}`;
    await tx`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${keyCol}, ${op}, ${tx.json(fields as never)}, ${actor})`;
  });
}
const write = (id: string, fields: Row, actor: string) => writeRecord("Holds", "holds", id, fields, actor);

/** Native hold actions. Returns null for actions that still go through the hub. */
export async function holdAction(b: Row, me: { name: string }) {
  const act = s(b.act), id = s(b.id);
  if (!["cert", "efc", "resume", "cancelling", "note", "edit"].includes(act)) return null; // approve, decline, resend: hub
  const all = await rows(), v = all.find((r) => s(r["Request ID"]) === id);
  if (!v) return { ok: false, error: "Not found" };
  if (act === "cert") await write(id, { Certificate: "received" }, me.name);
  else if (act === "efc") await write(id, { "EFC actioned at": stamp(), "EFC actioned by": me.name }, me.name);
  else if (act === "cancelling") {
    const d = AU({ timeZone: TZ, day: "numeric", month: "short" }).format(new Date());
    await write(id, { Status: `declined - family cancelling instead (${me.name}, ${d})` }, me.name);
  } else if (act === "resume") {
    await write(id, { "Resumed at": stamp(), "Resumed by": me.name }, me.name);
    // an extension resumes the holds it extends too (hub: holdExtResumeChain_)
    let cur = v, guard = 0;
    while (s(cur["Extends"]) && guard++ < 10) {
      const prev = all.find((r) => s(r["Request ID"]) === s(cur["Extends"])); if (!prev) break;
      if (!s(prev["Resumed at"])) await write(s(prev["Request ID"]), { "Resumed at": stamp(), "Resumed by": me.name }, me.name);
      cur = prev;
    }
    } else if (act === "edit") { // 16 Dec 2026 (Tate): fix a hold's details (before approval, before the link goes out, or after); every change is noted on the record
    const s0 = day(b.start), e0 = day(b.end); if (!s0 || !e0 || e0 <= s0) return { ok: false, error: "Check the dates: the hold must end after it starts." };
    if (/declined|cancel|withdrawn/i.test(s(v["Status"]))) return { ok: false, error: "This hold is closed, so it can't be changed." };
    const reason = ["medical", "travel", "other"].includes(s(b.reason)) ? s(b.reason) : s(v["Reason"]);
    const f: Row = {}, said: string[] = [], was0 = day(v["Freeze starts"]), was1 = day(v["Freeze ends"]);
    if (s0 !== was0 || e0 !== was1) { f["Freeze starts"] = s0; f["Freeze ends"] = e0; f["Weeks"] = Math.round(diff(e0, s0) / 7 * 10) / 10; said.push(`dates ${nice(was0)} to ${nice(was1)} -> ${nice(s0)} to ${nice(e0)}`); }
    if (reason !== s(v["Reason"])) { f["Reason"] = reason; said.push(`reason ${s(v["Reason"]) || "-"} -> ${reason}`); }
    const det = s(b.detail).slice(0, 500); if (b.detail !== undefined && det !== s(v["Detail"])) { f["Detail"] = det; said.push("detail"); }
    const wd = s(b.words).slice(0, 2000); if (b.words !== undefined && wd !== s(v["In their words"])) { f["In their words"] = wd; said.push("family's words"); }
    const n = s(b.note).slice(0, 1000);
    if (!said.length && !n) return { ok: true, native: true, same: true };
    f["Staff notes"] = (s(v["Staff notes"]) ? s(v["Staff notes"]) + "\n" : "") + `${me.name} (${nice(today())}): ` + (said.length ? "edited " + said.join("; ") : "") + (n ? (said.length ? ". " : "") + n : "");
    await write(id, f, me.name);
  } else if (act === "note") {
    const n = s(b.note).slice(0, 1000); if (!n) return { ok: false, error: "Type a note first." };
    await write(id, { "Staff notes": (s(v["Staff notes"]) ? s(v["Staff notes"]) + "\n" : "") + `${me.name} (${nice(today())}): ${n}` }, me.name);
  }
  return { ok: true, native: true };
}
