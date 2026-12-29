// 29 Dec 2026 (Tate: "rebuild it for the new hub"): Staff management run by AMA OS instead of the hub's staff_() (Code.gs, 26 Nov 2026).
// Same answers as the hub so the same screen works. The data stays where it is: the hub's own spreadsheet tabs "Staff profiles" and
// "Staff records" (read and written here through the Google Sheets API, so the hub and AMA OS always see the same rows), "Class audits"
// for the audit score, Staff levels for roles and schools, and Deputy for people, contacts and reliability.
// Who sees what (as the hub): management (FULL) sees everyone; a manager sees the people assigned to them; everyone sees their own profile
// without warnings, PIPs or private notes. The lateness heads-up text and its automatic switch stay in the hub (they text staff).
import { sql } from "./amaos.ts";
import { dep, depAll, meta } from "./deputy.ts";
import { gapi, HUB_SHEET } from "./google.ts";
import { tab } from "./wave1.ts";
import { lateText } from "./clock.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const FULL = ["mark", "sarah", "hakan", "ridvan", "tate"];
export const TYPES = ["One-on-one", "Feedback", "Verbal warning (VCE)", "PIP", "PIP check-in", "Recognition", "Review", "Note"];
export const SELF_TYPES = ["One-on-one", "Recognition", "Review"];
export const PATHWAY = ["", "Volunteer / leadership team", "Entry instructor", "Instructor", "Senior instructor", "Head instructor", "Front desk", "Admin", "Management"];
const PROF_COLS = ["Deputy id", "Name", "Manager id", "Manager", "Pathway", "Start date", "WWCC expiry", "First aid expiry", "Child safe signed", "Notes", "Updated by", "Updated at"];
const REC_COLS = ["Id", "At", "Staff id", "Staff", "Type", "Title", "Detail", "Actions", "Due", "By", "Status"];
const ROLES = ["Head Instructor", "Senior Instructor", "Instructor", "Administrator", "Reception"], SCHOOLS = ["Marrickville", "Sydenham", "Concord", "Auburn", "Sylvania"];
const SKIP = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie"]; // as the hub's CLOCKREM.skip: not counted for lateness
const LATE_MIN = 3, TZ = "Australia/Sydney";
const API = "https://sheets.googleapis.com/v4/spreadsheets/" + HUB_SHEET, enc = encodeURIComponent, q = (t: string) => "'" + t.replace(/'/g, "''") + "'";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** A sheet date cell (FORMATTED_VALUE: "2026-12-29", "29/12/2026", "29/12/2026 14:03:00") as yyyy-mm-dd. */
export function dateOf(v: unknown): string {
  const t = s(v); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0];
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return t.slice(0, 10);
}
async function rows(name: string): Promise<string[][]> {
  const j = await gapi(API + "/values/" + enc(q(name)) + "?valueRenderOption=FORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING") as { values?: string[][] };
  return j.values ?? [];
}
export type Prof = { row: number; id: number; name: string; mgr: number; mgrName: string; path: string; start: string; wwcc: string; fa: string; cs: string; notes: string };
export type Rec = { row: number; id: string; at: string; sid: number; staff: string; type: string; title: string; detail: string; actions: string; due: string; by: string; status: string };
export function profilesFrom(v: string[][]): Record<number, Prof> {
  const out: Record<number, Prof> = {};
  v.slice(1).forEach((r, i) => { if (!s(r[0])) return; const id = Number(r[0]) || 0; if (!id) return;
    out[id] = { row: i + 2, id, name: s(r[1]), mgr: Number(r[2]) || 0, mgrName: s(r[3]), path: s(r[4]), start: dateOf(r[5]), wwcc: dateOf(r[6]), fa: dateOf(r[7]), cs: dateOf(r[8]), notes: s(r[9]) }; });
  return out;
}
export function recordsFrom(v: string[][]): Rec[] {
  return v.slice(1).map((r, i) => ({ row: i + 2, id: s(r[0]), at: dateOf(r[1]), sid: Number(r[2]) || 0, staff: s(r[3]), type: s(r[4]), title: s(r[5]), detail: s(r[6]), actions: s(r[7]), due: dateOf(r[8]), by: s(r[9]), status: s(r[10]) || "Open" })).filter((x) => x.id);
}
const profiles = async () => profilesFrom(await rows("Staff profiles"));
const records = async (sid = 0) => recordsFrom(await rows("Staff records")).filter((x) => !sid || x.sid === sid);

/** The signed-in person in Deputy (hub osMe_): the exact name, else the only person with that first name. */
export function meOf(name: string, people: { id: number; name: string }[]) {
  const nm = name.trim().toLowerCase(), first = nm.split(/\s+/)[0];
  const p = people.find((x) => x.name.toLowerCase() === nm); if (p) return p;
  const f = people.filter((x) => x.name.toLowerCase().split(/\s+/)[0] === first); return f.length === 1 ? f[0] : null;
}

async function levels(): Promise<Record<string, { roles: string[]; schools: string[] }>> {
  const out: Record<string, { roles: string[]; schools: string[] }> = {};
  for (const r of await tab("Staff levels", "Deputy ID").catch(() => [] as Row[])) {
    const id = s(r["Deputy ID"]); if (!id) continue; const on = (v: unknown) => v === true || /^true$/i.test(s(v));
    out[id] = { roles: ROLES.filter((x) => on(r["Can do: " + x])), schools: SCHOOLS.filter((x) => on(r["Works at: " + x])) };
  }
  return out;
}

export type Rel = { shifts: number; s30: number; late: number; late30: number; lateMin: number; none: number; none30: number; last: string; leave: number; leave30: number; lateTs?: number[] };
/** Late clock-ons, no clock-ons and leave over the last 90 days, from Deputy (hub staffRel_). Kept an hour. */
export function relFrom(ro: Row[], ts: Row[], lv: Row[], names: Record<string, string>, now: number): Record<string, Rel> {
  const out: Record<string, Rel> = {}, d30 = now - 30 * 86400, d30s = ymd(new Date(d30 * 1000));
  const get = (id: string) => out[id] = out[id] ?? { shifts: 0, s30: 0, late: 0, late30: 0, lateMin: 0, none: 0, none30: 0, last: "", leave: 0, leave30: 0 };
  const byEmp: Record<string, number[]> = {}, byId: Record<string, Row> = {};
  ts.forEach((t) => { byId[s(t.Id)] = t; (byEmp[s(t.Employee)] = byEmp[s(t.Employee)] ?? []).push(Number(t.StartTime)); });
  ro.forEach((r) => {
    if (SKIP.includes(s(names[s(r.Employee)]).toLowerCase().split(" ")[0])) return;
    const st = Number(r.StartTime), o = get(s(r.Employee)), recent = st >= d30; o.shifts++; if (recent) o.s30++;
    const linked = r.MatchedByTimesheet ? byId[s(r.MatchedByTimesheet)] : undefined;
    const near = linked ? Number(linked.StartTime) : (byEmp[s(r.Employee)] ?? []).filter((x) => Math.abs(x - st) < 4 * 3600).sort((a, b) => a - b)[0];
    if (!near) { o.none++; if (recent) o.none30++; return; }
    const by = near - st;
    if (by > 300) { o.late++; if (recent) { o.late30++; (o.lateTs = o.lateTs ?? []).push(st); } o.lateMin += Math.round(by / 60); const dd = ymd(new Date(st * 1000)); if (dd > o.last) o.last = dd; }
  });
  lv.forEach((l) => { if (!l.Employee || Number(l.Status) === 2) return; const o = get(s(l.Employee)); o.leave++; if (s(l.DateStart).slice(0, 10) >= d30s) o.leave30++; });
  return out;
}
async function rel(): Promise<Record<string, Rel>> {
  const hit = await sql`select data from ama_os.cache where key = 'staffm_rel' and (data->>'at')::bigint > ${Date.now() - 3600_000}`.catch(() => []);
  if (hit.length) return (hit[0].data as Row).rel as Record<string, Rel>;
  const now = Math.floor(Date.now() / 1000), from = ymd(new Date((now - 90 * 86400) * 1000)), to = ymd(new Date(now * 1000));
  const range = { s1: { field: "Date", type: "ge", data: from }, s2: { field: "Date", type: "le", data: to } };
  const [m, ro, ts, lv] = await Promise.all([meta(), depAll("Roster", range, 8000), depAll("Timesheet", range, 8000), depAll("Leave", { s1: { field: "DateStart", type: "ge", data: from } }, 3000).catch(() => [])]);
  const out = relFrom(ro.filter((r) => r.Employee && r.Published && Number(r.EndTime) < now), ts.filter((t) => !t.Discarded && t.Employee), lv, m.names, now);
  await sql`insert into ama_os.cache (key, data) values ('staffm_rel', ${sql.json({ at: Date.now(), rel: out } as never)}) on conflict (key) do update set data = excluded.data`.catch(() => {});
  return out;
}
async function contact(id: number) {
  const o = { mobile: "", email: "", start: "" };
  try { const e = await dep("resource/Employee/" + id) as Row; o.start = s(e.StartDate).slice(0, 10);
    if (e.Contact) { const c = await dep("resource/Contact/" + e.Contact) as Row; o.mobile = s(c.Mobile || c.Phone1); o.email = s(c.Email1 || c.Email); } } catch (_) { /* Deputy busy */ }
  return o;
}
/** Class audit score over 90 days (hub staffScore_). */
async function score(id: number, r: Partial<Rel>) {
  const out: { k: string; t: string; v: string; p: number; max: number }[] = [];
  if (r.shifts) {
    out.push({ k: "On time to every shift", t: "100%", v: Math.round((1 - (r.late ?? 0) / r.shifts) * 100) + "%", p: 1 - (r.late ?? 0) / r.shifts, max: 10 });
    out.push({ k: "Clocked on for every shift", t: "100%", v: Math.round((1 - (r.none ?? 0) / r.shifts) * 100) + "%", p: 1 - (r.none ?? 0) / r.shifts, max: 10 });
  }
  let au: Row[] = [];
  try { const since = ymd(new Date(Date.now() - 90 * 864e5));
    au = (await rows("Class audits")).slice(1).map((x) => ({ id: s(x[0]), at: dateOf(x[1]), iid: Number(x[2]) || 0, instr: s(x[3]), school: s(x[4]), cls: s(x[5]), scores: s(x[6]), pct: Number(x[7]) || 0, notes: s(x[8]), by: s(x[9]) }))
      .filter((x) => x.id && x.iid === id && x.at >= since); } catch (_) { /* no audits tab */ }
  if (au.length) { const avg = au.reduce((a, x) => a + Number(x.pct), 0) / au.length; out.push({ k: "Class audit score (" + au.length + " in 90 days)", t: "85%+", v: Math.round(avg) + "%", p: Math.min(1, avg / 85), max: 15 }); }
  const got = out.reduce((a, x) => a + x.max * Math.min(1, Math.max(0, x.p)), 0), of = out.reduce((a, x) => a + x.max, 0);
  return { lines: out, pct: of ? Math.round(got / of * 100) : null, audits: au.slice(-5).reverse() };
}

async function append(name: string, vals: unknown[]) {
  await gapi(API + "/values/" + enc(q(name) + "!A1") + ":append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS", { method: "POST", body: JSON.stringify({ values: [vals] }) });
}
async function setRange(name: string, a1: string, vals: unknown[][]) {
  await gapi(API + "/values/" + enc(q(name) + "!" + a1) + "?valueInputOption=USER_ENTERED", { method: "PUT", body: JSON.stringify({ values: vals }) });
}
const nowCell = () => new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date()); // "2026-12-29 14:03:00": Sheets reads it as a date in any locale

// ---------- 29 Dec 2026 (Tate: "add file upload for staff, make it so I can edit"): files on a staff file, in a private bucket ----------
const BUCKET = "amaos-staff", MAX_FILE = 8 * 1024 * 1024;
const OK_MIME = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain"];
async function store(path: string, init: RequestInit) {
  const url = Deno.env.get("SUPABASE_URL") ?? "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return await fetch(url + "/storage/v1" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, ...(init.headers ?? {}) } });
}
let bucketOk = false;
async function filesOf(sid: number) {
  const r = await sql`select id, rid, name, mime, size, by, at::text as at from ama_os.staff_files where sid = ${sid} and archived_at is null order by at desc`;
  return r.map((x) => ({ id: Number(x.id), rid: s(x.rid), name: s(x.name), mime: s(x.mime), size: Number(x.size), by: s(x.by), at: s(x.at).slice(0, 10) }));
}
export function fileName(v: unknown) { return s(v).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "file"; }

/** The hub's staff_ answer for kind "staff", or null to let the hub answer (lateness heads-up actions). */
export async function staffApi(who: { name: string; first: string }, b: Row): Promise<Row | null> {
  const act = s(b.act) || "list";
  if (act === "latehu" || act === "latehuauto") return null; // these text staff: the hub keeps them
  const m = await meta(), people = m.people, me = meOf(who.name, people), full = FULL.includes(who.first.toLowerCase());
  const [P, L] = await Promise.all([profiles(), levels()]);
  const mine = me ? Object.values(P).filter((p) => p.mgr === me.id).map((p) => p.id) : [];
  const can = (id: number) => full || mine.includes(id);
  const today = ymd(new Date()), soon = ymd(new Date(Date.now() + 30 * 864e5));
  const card = (p: { id: number; name: string }, R: Record<string, Rel>, recs: Rec[]) => {
    const pr = P[p.id], r = R[String(p.id)] ?? {} as Partial<Rel>, lv = L[String(p.id)] ?? { roles: [], schools: [] };
    const one = recs.filter((x) => x.sid === p.id && x.type === "One-on-one").map((x) => x.at).sort().pop() ?? "";
    const pip = recs.some((x) => x.sid === p.id && x.type === "PIP" && x.status !== "Closed");
    const exp = ([["WWCC", pr?.wwcc], ["First aid", pr?.fa]] as [string, string | undefined][]).filter((e) => e[1] && e[1] <= soon).map((e) => e[0] + (e[1]! < today ? " expired " : " expires ") + e[1]);
    return { id: p.id, name: p.name, mgr: pr?.mgr ?? 0, mgrName: pr?.mgrName ?? "", path: pr?.path ?? "", roles: lv.roles, schools: lv.schools, late30: r.late30 ?? 0, none30: r.none30 ?? 0, s30: r.s30 ?? 0, lastOne: one, pip, exp };
  };
  if (act === "me") {
    if (!me) return { ok: true, me: null };
    const pr = P[me.id], lv = L[String(me.id)] ?? { roles: [], schools: [] };
    const recs = (await records(me.id)).filter((x) => SELF_TYPES.includes(x.type)).reverse().slice(0, 30);
    return { ok: true, me: { id: me.id, name: me.name, mgrName: pr?.mgrName ?? "", path: pr?.path ?? "", roles: lv.roles, schools: lv.schools, wwcc: pr?.wwcc ?? "", fa: pr?.fa ?? "" }, recs, team: mine.length, full };
  }
  if (!full && !mine.length) return { ok: false, error: "Staff management is for managers only." };
  if (act === "list") {
    const R = b.rel ? await rel().catch(() => ({})) : {}, recs = await records();
    return { ok: true, full, me: me?.id ?? 0, people: people.filter((p) => can(p.id)).map((p) => card(p, R, recs)), managers: full ? people.map((p) => ({ id: p.id, name: p.name })) : [], types: TYPES, pathway: PATHWAY, rel: !!b.rel };
  }
  const id = Number(b.id); if (!id || !can(id)) return { ok: false, error: "You can only see the team members assigned to you." };
  const person = people.find((p) => p.id === id); if (!person) return { ok: false, error: "Not found in Deputy." };
  if (act === "get") {
    const [R, recs0, ct] = await Promise.all([rel().catch(() => ({} as Record<string, Rel>)), records(id), contact(id)]);
    const recs = recs0.reverse(), pr = P[id], r = R[String(id)] ?? {} as Partial<Rel>, n = r.late30 ?? 0;
    const sentRec = recs.find((x) => /^Lateness heads-up text sent/.test(x.title));
    const late = n < LATE_MIN ? { due: false, n, min: LATE_MIN, on: false, full } : { due: true, n, min: LATE_MIN, text: lateText(person.name.split(" ")[0], { late30: n, ts: r.lateTs ?? [] }, pr?.mgrName ? pr.mgrName.split(" ")[0] : ""), sent: sentRec?.at ?? "", on: false, full, mobile: !!ct.mobile };
    return { ok: true, native: true, me: me?.id ?? 0, myName: who.name, files: await filesOf(id), statuses: ["Open", "Closed"], full, score: await score(id, r), acts: null, late, p: card(person, R, recs), prof: { start: pr?.start || ct.start, wwcc: pr?.wwcc ?? "", fa: pr?.fa ?? "", cs: pr?.cs ?? "", notes: full ? pr?.notes ?? "" : "" }, contact: ct, rel: r, recs };
  }
  if (act === "assign" || act === "save") {
    if (!full) return { ok: false, error: "Only management can change this." };
    let row = P[id]?.row ?? 0;
    if (!row) { await append("Staff profiles", [id, person.name]); row = Object.values(profilesFrom(await rows("Staff profiles"))).find((x) => x.id === id)?.row ?? 0; if (!row) return { ok: false, error: "Couldn't add the profile row. Try again." }; }
    if (act === "assign") {
      const mg = people.find((p) => p.id === Number(b.mgr));
      if (mg && mg.id === id) return { ok: false, error: "Someone cannot manage themselves." };
      await setRange("Staff profiles", "C" + row + ":D" + row, [[mg ? mg.id : "", mg ? mg.name : ""]]);
    } else {
      const d = (x: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(s(x)) ? "'" + s(x) : "";
      await setRange("Staff profiles", "E" + row + ":J" + row, [[PATHWAY.includes(s(b.path)) ? s(b.path) : "", d(b.start), d(b.wwcc), d(b.fa), d(b.cs), s(b.notes).slice(0, 2000)]]);
    }
    await setRange("Staff profiles", "K" + row + ":L" + row, [[who.name, nowCell()]]);
    return { ok: true };
  }
  if (act === "addrec") {
    const type = s(b.type); if (!TYPES.includes(type)) return { ok: false, error: "Pick a type." };
    const title = s(b.title).slice(0, 200), detail = s(b.detail).slice(0, 5000);
    if (!title && !detail) return { ok: false, error: "Add a few words about it." };
    const due = /^\d{4}-\d{2}-\d{2}$/.test(s(b.due)) ? "'" + s(b.due) : "";
    const rid = "SR" + Date.now().toString(36).toUpperCase();
    await append("Staff records", [rid, nowCell(), id, person.name, type, title, detail, s(b.actions).slice(0, 2000), due, who.name, "Open"]);
    return { ok: true, id: rid };
  }
  if (act === "editrec") { // management, or whoever wrote it
    const r = (await records(id)).find((x) => x.id === s(b.rid)); if (!r) return { ok: false, error: "Not found." };
    if (!full && r.by !== who.name) return { ok: false, error: "Only management or the person who wrote it can change this." };
    const type = s(b.type) || r.type; if (!TYPES.includes(type)) return { ok: false, error: "Pick a type." };
    const title = s(b.title).slice(0, 200), detail = s(b.detail).slice(0, 5000); if (!title && !detail) return { ok: false, error: "Add a few words about it." };
    const due = /^\d{4}-\d{2}-\d{2}$/.test(s(b.due)) ? "'" + s(b.due) : "", status = ["Open", "Closed"].includes(s(b.status)) ? s(b.status) : r.status;
    await setRange("Staff records", "E" + r.row + ":I" + r.row, [[type, title, detail, s(b.actions).slice(0, 2000), due]]);
    await setRange("Staff records", "K" + r.row, [[status]]);
    await sql`insert into ama_os.audit (actor, action, detail) values (${who.name}, 'staff record edited', ${sql.json({ sid: id, rid: r.id } as never)})`.catch(() => {});
    return { ok: true };
  }
  if (act === "fileadd") {
    const name = fileName(b.name), mime = s(b.mime).toLowerCase(), b64 = s(b.data).replace(/^data:[^,]*,/, "");
    if (!OK_MIME.includes(mime)) return { ok: false, error: "That kind of file can't be added. Use a PDF, photo, Word document or text file." };
    let bytes: Uint8Array; try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return { ok: false, error: "The file didn't come through. Try again." }; }
    if (!bytes.length || bytes.length > MAX_FILE) return { ok: false, error: "Files can be up to 8 MB." };
    const rid = s(b.rid); if (rid && !(await records(id)).some((x) => x.id === rid)) return { ok: false, error: "That record wasn't found." };
    if (!bucketOk) { await store("/bucket", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_FILE }) }).catch(() => null); bucketOk = true; }
    const path = id + "/" + Date.now() + "-" + crypto.randomUUID().slice(0, 8) + "-" + name.replace(/[^A-Za-z0-9._-]+/g, "_");
    const up = await store("/object/" + BUCKET + "/" + path, { method: "POST", headers: { "content-type": mime }, body: bytes as unknown as BodyInit });
    if (!up.ok) return { ok: false, error: "Couldn't save the file just now. Try again." };
    const ins = await sql`insert into ama_os.staff_files (sid, rid, name, mime, size, path, by) values (${id}, ${rid}, ${name}, ${mime}, ${bytes.length}, ${path}, ${who.name}) returning id`;
    await sql`insert into ama_os.audit (actor, action, detail) values (${who.name}, 'staff file added', ${sql.json({ sid: id, rid, name, size: bytes.length } as never)})`.catch(() => {});
    return { ok: true, id: Number(ins[0].id) };
  }
  if (act === "fileurl" || act === "fileremove") {
    const f = (await sql`select id, path, by, name from ama_os.staff_files where id = ${Number(b.fid) || 0} and sid = ${id} and archived_at is null`)[0];
    if (!f) return { ok: false, error: "That file wasn't found." };
    if (act === "fileremove") { // kept in storage and in the table (archived), never deleted
      if (!full && s(f.by) !== who.name) return { ok: false, error: "Only management or the person who added it can remove it." };
      await sql`update ama_os.staff_files set archived_at = now(), archived_by = ${who.name} where id = ${f.id}`;
      await sql`insert into ama_os.audit (actor, action, detail) values (${who.name}, 'staff file removed', ${sql.json({ sid: id, name: f.name } as never)})`.catch(() => {});
      return { ok: true };
    }
    const r = await store("/object/sign/" + BUCKET + "/" + s(f.path), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 600 }) });
    const j = await r.json().catch(() => ({})) as Row; if (!j.signedURL) return { ok: false, error: "Couldn't open the file just now." };
    await sql`insert into ama_os.audit (actor, action, detail) values (${who.name}, 'staff file opened', ${sql.json({ sid: id, name: f.name } as never)})`.catch(() => {});
    return { ok: true, url: (Deno.env.get("SUPABASE_URL") ?? "") + "/storage/v1" + s(j.signedURL) };
  }
  if (act === "closerec") {
    const r = (await records(id)).find((x) => x.id === s(b.rid)); if (!r) return { ok: false, error: "Not found." };
    await setRange("Staff records", "K" + r.row, [["Closed"]]);
    return { ok: true };
  }
  return { ok: false, error: "Unknown staff action." };
}
export { PROF_COLS, REC_COLS };
