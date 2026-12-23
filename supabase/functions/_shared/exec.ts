// 9 Dec 2026 (Mark): the executive meeting page done by AMA OS (hub execGet_, execNote_, execAction_): this week's notes by section,
// the actions list, adding and changing actions. Saved on the hub's "Exec notes" and "Exec actions" tabs through the outbox.
// The Monday 9am text and the follow-up email stay with the hub.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const PEOPLE = [
  { k: "mark", name: "Mark", topic: "Admin Hub: last 7 days and what is coming. Projects and decisions for the team to review and agree." },
  { k: "hakan", name: "Hakan", topic: "Operations: update for the last week." },
  { k: "sarah", name: "Sarah", topic: "Deputy rollout: where it is up to and what needs to be done." },
  { k: "busra", name: "Busra", topic: "Updates." },
  { k: "phu", name: "Phu", topic: "Curriculum update." },
  { k: "ridvan", name: "Ridvan", title: "Grand Master", topic: "Outstanding questions." },
  { k: "laurie", name: "Laurie", topic: "Marketing for the week: what we spent, by channel, and what we got for it." },
];
const MGMT = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"];
const NOTES = "Exec notes", ACTS = "Exec actions", STATUS = ["open", "in progress", "waiting", "done", "dropped"];
const first = (n: unknown) => s(n).toLowerCase().split(" ")[0];
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const isAt = (v: unknown) => (v && typeof v === "object" && (v as Row).$date) ? s((v as Row).$date) : /^\d{4}-\d{2}-\d{2}T/.test(s(v)) ? s(v) : "";
const fmt = (v: unknown) => { const t = isAt(v); if (!t) return s(v);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.hour}:${p.minute}${s(p.dayPeriod).toUpperCase()}`; };
function meetingKey(d = new Date()) { const dow = ((new Date(ymd(d) + "T12:00:00Z").getUTCDay() + 6) % 7) + 1, add = dow === 1 ? 0 : 8 - dow; return ymd(new Date(d.getTime() + add * 864e5)); }
const can = (who: { name: string }) => PEOPLE.some((p) => p.k === first(who.name)) || MGMT.includes(first(who.name));

async function rows(tab: Tab, source: string, keyCol: string) {
  const t: Row[] = [...await tab(source, keyCol)];
  for (const p of await sql`select record_id, op, fields from ama_os.hub_outbox where tab = ${source} and done_at is null and op in ('add', 'delete') order by id`) {
    if (p.op === "add") t.push({ ...(p.fields as Row) }); else { const i = t.findIndex((r) => s(r[keyCol]) === s(p.record_id)); if (i > -1) t.splice(i, 1); }
  }
  return t.map((r) => { const o: Row = {}; for (const [k, v] of Object.entries(r)) o[k] = typeof v === "string" ? v.replace(/^'/, "") : v; return o; });
}
const noteKey = (m: string, sec: string) => m + "|" + sec;
async function notes(tab: Tab) { // a note is keyed by meeting + section; pending changes are laid on the matching row
  const t = await rows(tab, NOTES, "_none");
  for (const p of await sql`select record_id, fields from ama_os.hub_outbox where tab = ${NOTES} and op = 'set' and done_at is null order by id`) {
    const r = t.find((x) => x._row === Number(p.record_id)); if (r) Object.assign(r, p.fields as Row);
  }
  return t;
}

export async function execGet(who: { name: string }, b: Row, tab: Tab, hubStaff: Row[]): Promise<Row> {
  if (!can(who)) return { ok: false, error: "The executive meeting page is for the head instructor team." };
  const cur = meetingKey(), key = /^\d{4}-\d{2}-\d{2}$/.test(s(b.meeting)) ? s(b.meeting) : cur;
  const [n, a] = await Promise.all([notes(tab), rows(tab, ACTS, "ID")]);
  const meetings: Record<string, 1> = {}; n.forEach((x) => { meetings[s(x["Meeting"])] = 1; }); a.forEach((x) => { meetings[s(x["Meeting"])] = 1; }); meetings[cur] = 1;
  const noMobile = PEOPLE.filter((p) => !hubStaff.some((x) => (x["Active"] === true || s(x["Active"]).toUpperCase() === "TRUE") && s(x["Mobile"]).replace(/\D/g, "").slice(-9).length === 9 && first(s(x["Name"]).trim()) === p.k)).map((p) => p.name);
  const weekAgo = ymd(new Date(new Date(key).getTime() - 7 * 864e5));
  return {
    ok: true, noMobile, meeting: key, current: cur, meetings: Object.keys(meetings).sort().reverse().slice(0, 26), me: s(who.name), people: PEOPLE,
    notes: n.filter((x) => s(x["Meeting"]) === key).map((x) => ({ section: s(x["Section"]), text: s(x["Text"]), by: s(x["Updated by"]), at: fmt(x["Updated at"]) })),
    actions: a.filter((x) => (s(x["Status"]) !== "done" && s(x["Status"]) !== "dropped") || s(x["Meeting"]) === key || (isAt(x["Done at"]) && ymd(new Date(isAt(x["Done at"]))) >= weekAgo))
      .map((x) => ({ id: s(x["ID"]), meeting: s(x["Meeting"]), action: s(x["Action"]), owner: s(x["Owner"]), due: isAt(x["Due"]) ? ymd(new Date(isAt(x["Due"]))) : s(x["Due"]), status: s(x["Status"]) || "open",
        by: s(x["Created by"]), doneAt: fmt(x["Done at"]), doneBy: s(x["Done by"]), notes: s(x["Notes"]) })),
  };
}

export async function execNote(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  if (!can(who)) return { ok: false, error: "Not allowed." };
  const key = s(b.meeting || meetingKey()), sec = s(b.section).slice(0, 60), text = s(b.text).slice(0, 20000);
  if (!sec) return { ok: false, error: "No section." };
  const f: Row = { "Meeting": "'" + key, "Section": sec, "Text": text, "Updated by": s(who.name), "Updated at": { $date: new Date().toISOString() } };
  const ex = (await notes(tab)).find((n) => s(n["Meeting"]) === key && s(n["Section"]) === sec);
  if (ex && ex._row) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${NOTES}, ${s(ex._row)}, '_row', 'set', ${sql.json(f as never)}, ${who.name})`;
  else if (ex) { // added in AMA OS, not copied yet: change the waiting add
    await sql`update ama_os.hub_outbox set fields = ${sql.json(f as never)} where tab = ${NOTES} and op = 'add' and done_at is null and fields->>'Meeting' = ${"'" + key} and fields->>'Section' = ${sec}`;
  } else await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${NOTES}, ${noteKey(key, sec)}, '-', 'add', ${sql.json(f as never)}, ${who.name})`;
  return { ok: true };
}

export async function execAction(who: { name: string }, b: Row, tab: Tab): Promise<Row> {
  if (!can(who)) return { ok: false, error: "Not allowed." };
  const q = (op: string, id: string, f: Row) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${ACTS}, ${id}, 'ID', ${op}, ${sql.json(f as never)}, ${who.name})`;
  const now = { $date: new Date().toISOString() };
  if (b.op === "add") {
    const text = s(b.action).trim(); if (!text) return { ok: false, error: "Write the action." };
    const st = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
    const g = (t: string) => s(st.find((x) => x.type === t)?.value).replace(/^24$/, "00");
    const id = "EA" + g("year") + g("month") + g("day") + g("hour") + g("minute") + g("second") + crypto.randomUUID().replace(/-/g, "").slice(0, 6); // unique even when several are added in the same second
    await q("add", id, { "ID": id, "Meeting": "'" + s(b.meeting || meetingKey()), "Action": text, "Owner": s(b.owner), "Due": b.due ? "'" + s(b.due) : "", "Status": "open", "Created by": s(who.name), "Created at": now, "Done at": "", "Done by": "", "Notes": "" });
    return { ok: true, id };
  }
  const r = (await rows(tab, ACTS, "ID")).find((a) => s(a["ID"]) === s(b.id)); if (!r) return { ok: false, error: "Action not found." };
  if (b.op === "done" || b.op === "reopen") { const dn = b.op === "done"; await q("set", s(b.id), { "Status": dn ? "done" : "open", "Done at": dn ? now : "", "Done by": dn ? s(who.name) : "" }); return { ok: true }; }
  if (b.op === "status") { const st = s(b.status).toLowerCase(); if (!STATUS.includes(st)) return { ok: false, error: "Unknown status." }; const fin = st === "done" || st === "dropped";
    await q("set", s(b.id), { "Status": st, "Done at": fin ? now : "", "Done by": fin ? s(who.name) : "" }); return { ok: true }; }
  if (b.op === "note") { await q("set", s(b.id), { "Notes": s(b.notes) }); return { ok: true }; }
  if (b.op === "delete") { await q("delete", s(b.id), {}); return { ok: true }; }
  return { ok: false, error: "Unknown." };
}
export async function execReady() { return (await sql`select count(distinct source)::int as n from ama_os.mirror_runs where source in (${NOTES}, ${ACTS})`)[0].n === 2; }

// 24 Dec 2026 (Mark: "do everything you can"): the exec email (hub execEmail_): Mark writes a subject and text, AMA OS emails it to
// each exec person through GHL, from their contact found by their hub mobile (or the email on file for Hakan and Busra), as the hub did.
// "dry" checks who it would reach without sending.
const EXEC_EMAILS: Record<string, string> = { hakan: "hakan.manav@australianmartialarts.com.au", busra: "busra-m@live.com.au" };
export async function execEmail(who: { name: string }, b: Row) {
  if (s(who.name).toLowerCase().split(" ")[0] !== "mark") return { ok: false, error: "Mark only." };
  const subject = s(b.subject).slice(0, 200), text = String(b.text ?? "");
  if (!subject || !text) return { ok: false, error: "Subject and text needed." };
  const S = await import("./send.ts"), G = await import("./ghl.ts"), out: Row[] = [];
  const staff = await sql`select name, coalesce(phone, '') as phone, active from ama_os.staff`;
  for (const p of PEOPLE) {
    const k = s((p as Row).k || (p as Row).name).toLowerCase().split(" ")[0], st = staff.find((x) => x.active !== false && s(x.name).toLowerCase().split(" ")[0] === k && s(x.phone).replace(/\D/g, "").length >= 9);
    if (!st) { out.push({ name: (p as Row).name, result: "no hub mobile" }); continue; }
    let cid = await S.contactByPhone(st.phone).catch(() => ""), c: Row = {};
    if (cid) c = ((((await G.ghl("/contacts/" + cid).catch(() => null)) as Row | null)?.contact ?? {}) as Row);
    if (!s(c.email) && EXEC_EMAILS[k]) { const d = await G.ghl("/contacts/search/duplicate", { locationId: "mJHWOMMUzCTf7U6UVESA", email: EXEC_EMAILS[k] }).catch(() => null) as Row | null;
      const dc = (d && d.contact) as Row | undefined; if (dc && dc.id) { cid = s(dc.id); c = { ...dc, email: s(dc.email) || EXEC_EMAILS[k] }; } }
    if (!s(c.email)) { out.push({ name: (p as Row).name, result: cid ? "no email on GHL contact" : "no GHL contact" }); continue; }
    if (b.dry) { out.push({ name: (p as Row).name, result: "ready: " + s(c.email) }); continue; }
    const html = text.split("\n").map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")).join("<br>");
    const r = await S.sendEmailHtml(cid, s(c.email), subject, html, text);
    out.push({ name: (p as Row).name, result: /^sent/.test(r) ? "sent" : "failed " + r.slice(0, 60) });
  }
  return { ok: true, results: out };
}
