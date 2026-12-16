// 16 Dec 2026 (Hakan, via Mark: "an AMA incident protocol and an incident form"). Any signed-in staff member logs an incident from
// their phone (photos too). Mark, Hakan and Sarah get an AMA OS alert straight away (push, not a text or email); a serious one or a
// child safety concern says so in the alert. Management review each one, add follow-up notes and close it. Nothing goes to families
// from here: the protocol has staff tell the parent themselves, the same day, and record that they did.
// Records are never deleted: a wrong one is marked "void" with the reason. Every change goes in the incident's log.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export type Me = { name: string; first: string; email: string; mgmt: boolean };
const ALERT = ["mark", "hakan", "sarah"]; // Mark, 16 Dec 2026
export const KINDS: [string, string][] = [["injury", "Injury"], ["illness", "Illness"], ["behaviour", "Behaviour"], ["child_safety", "Child safety concern"], ["property", "Damage or property"], ["near_miss", "Near miss"], ["complaint", "Complaint"], ["other", "Other"]];
export const SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania", "Off site"];
const FIELDS = ["school", "class_name", "kind", "severity", "person_name", "person_type", "person_age", "what", "injury", "body_part", "first_aid", "first_aid_by", "witnesses", "parent_told_how", "parent_told_by", "parent_said", "safework_ref", "actions"];
const BOOLS = ["ambulance", "hospital", "parent_told", "child_safety", "notifiable"];
const LABEL: Record<string, string> = { school: "School", class_name: "Class", kind: "Type", severity: "How serious", person_name: "Name", person_type: "Who", person_age: "Age", what: "What happened",
  injury: "Injury", body_part: "Part of the body", first_aid: "First aid", first_aid_by: "First aid by", witnesses: "Witnesses", parent_told_how: "Parent told how", parent_told_by: "Parent told by",
  parent_said: "Parent said", safework_ref: "SafeWork NSW reference", actions: "To stop it happening again", ambulance: "Ambulance called", hospital: "Went to hospital", parent_told: "Parent told",
  child_safety: "Child safety concern", notifiable: "Notifiable to SafeWork NSW", happened_at: "When", parent_told_at: "Parent told at" };

const view = (r: Row, mgmt: boolean, me: Me) => ({ ...r, id: Number(r.id), canEdit: mgmt || (s(r.reported_email) === me.email && Date.now() - new Date(s(r.created_at)).getTime() < 48 * 3600e3) });
function clean(f: Row) {
  const o: Row = {};
  for (const k of FIELDS) if (k in f) o[k] = s(f[k]).slice(0, k === "what" || k === "actions" ? 8000 : 2000);
  for (const k of BOOLS) if (k in f) o[k] = !!f[k];
  for (const k of ["happened_at", "parent_told_at"]) if (k in f) { const d = new Date(s(f[k])); o[k] = s(f[k]) && !isNaN(d.getTime()) ? d.toISOString() : null; }
  if ("kind" in o && !KINDS.some(([k]) => k === o.kind)) o.kind = "other";
  if ("severity" in o && !["minor", "moderate", "serious"].includes(s(o.severity))) o.severity = "minor";
  if ("person_type" in o && !["student", "parent", "staff", "visitor"].includes(s(o.person_type))) o.person_type = "student";
  return o;
}
async function log(id: number, by: string, what: string) { await sql`insert into ama_os.incident_log (incident_id, by_name, what) values (${id}, ${by}, ${what.slice(0, 4000)})`; }
async function addFiles(id: number, me: Me, files: unknown) {
  let n = 0;
  for (const f of (Array.isArray(files) ? files.slice(0, 8) : []) as Row[]) {
    const b64 = s(f.data).replace(/^data:[^,]*,/, ""); if (!b64) continue;
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); if (bytes.length > 8 * 1024 * 1024) throw new Error("A photo is over 8 MB.");
    await sql`insert into ama_os.incident_files (incident_id, name, mime, size, data, by_name) values (${id}, ${s(f.name).slice(0, 160) || "photo"}, ${s(f.mime).slice(0, 100) || "image/jpeg"}, ${bytes.length}, ${bytes}, ${me.name})`; n++;
  }
  return n;
}

export async function incidentsApi(me: Me, b: Row): Promise<Row> {
  const op = s(b.op);
  if (op === "list") { // management see every incident; everyone else sees the ones they reported
    const rows = me.mgmt ? await sql`select id, ref, school, class_name, happened_at, kind, severity, person_name, person_type, status, child_safety, notifiable, parent_told, reported_by, created_at, reported_email from ama_os.incidents order by happened_at desc limit 500`
      : await sql`select id, ref, school, class_name, happened_at, kind, severity, person_name, person_type, status, child_safety, notifiable, parent_told, reported_by, created_at, reported_email from ama_os.incidents where reported_email = ${me.email} order by happened_at desc limit 200`;
    return { ok: true, mgmt: me.mgmt, list: rows.map((r) => view(r as Row, me.mgmt, me)), kinds: KINDS, schools: SCHOOLS };
  }
  if (op === "get") {
    const r = (await sql`select * from ama_os.incidents where id = ${Number(b.id)}`)[0]; if (!r || (!me.mgmt && r.reported_email !== me.email)) return { ok: false, error: "Not found." };
    const files = await sql`select id, name, mime, size, by_name, at from ama_os.incident_files where incident_id = ${r.id} order by at`;
    const lg = await sql`select at, by_name, what from ama_os.incident_log where incident_id = ${r.id} order by at`;
    return { ok: true, inc: view(r as Row, me.mgmt, me), files, log: lg, labels: LABEL };
  }
  if (op === "file") {
    const f = (await sql`select f.*, i.reported_email from ama_os.incident_files f join ama_os.incidents i on i.id = f.incident_id where f.id = ${s(b.id)}`)[0];
    if (!f || (!me.mgmt && f.reported_email !== me.email)) return { ok: false, error: "Not found." };
    const d = f.data as Uint8Array; let bin = ""; for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return { ok: true, name: f.name, mime: f.mime, data: btoa(bin) };
  }
  if (op === "add") {
    const f = clean((b.f ?? {}) as Row);
    if (!f.happened_at) return { ok: false, error: "When did it happen?" };
    if (!s(f.school)) return { ok: false, error: "Which school?" };
    if (!s(f.person_name)) return { ok: false, error: "Who was involved?" };
    if (!s(f.what)) return { ok: false, error: "Say what happened." };
    const yr = new Date().getFullYear();
    const n = (await sql`select count(*)::int + 1 as n from ama_os.incidents where ref like ${"INC-" + yr + "-%"}`)[0].n;
    const ref = "INC-" + yr + "-" + String(n).padStart(4, "0");
    const cols = { ...f, ref, reported_by: me.name, reported_email: me.email };
    const r = (await sql`insert into ama_os.incidents ${sql(cols as never)} returning id, ref`)[0];
    await log(Number(r.id), me.name, "Logged the incident.");
    const nf = await addFiles(Number(r.id), me, b.files); if (nf) await log(Number(r.id), me.name, "Added " + nf + " photo" + (nf === 1 ? "" : "s") + ".");
    // the alert (AMA OS push to Mark, Hakan and Sarah)
    try { const { notify } = await import("./push.ts");
      const flag = f.child_safety ? "CHILD SAFETY: " : f.severity === "serious" || f.ambulance || f.hospital ? "SERIOUS: " : "";
      const k = KINDS.find(([x]) => x === f.kind)?.[1] ?? "Incident";
      await notify(ALERT, { title: flag + k + " at " + s(f.school), body: s(f.person_name) + ". " + s(f.what).slice(0, 180) + " (logged by " + me.name.split(" ")[0] + ")", url: "/#/incidents?i=" + r.id, tag: "incident-" + r.id }); }
    catch (e) { console.log("incident alert: " + String((e as Error).message ?? e).slice(0, 120)); }
    return { ok: true, id: Number(r.id), ref: r.ref };
  }
  if (op === "update") {
    const r = (await sql`select * from ama_os.incidents where id = ${Number(b.id)}`)[0]; if (!r) return { ok: false, error: "Not found." };
    if (!view(r as Row, me.mgmt, me).canEdit) return { ok: false, error: "Only management can change it now. Add a note instead." };
    const f = clean((b.f ?? {}) as Row), changed: string[] = [];
    for (const [k, v] of Object.entries(f)) { const old = r[k] instanceof Date ? (r[k] as Date).toISOString() : r[k]; if (String(old ?? "") !== String(v ?? "")) changed.push(LABEL[k] ?? k); }
    if (!changed.length) return { ok: true };
    await sql`update ama_os.incidents set ${sql({ ...f, updated_at: new Date() } as never)} where id = ${r.id}`;
    await log(Number(r.id), me.name, "Changed: " + changed.join(", ") + ".");
    return { ok: true };
  }
  if (op === "photos") {
    const r = (await sql`select reported_email from ama_os.incidents where id = ${Number(b.id)}`)[0]; if (!r || (!me.mgmt && r.reported_email !== me.email)) return { ok: false, error: "Not found." };
    const n = await addFiles(Number(b.id), me, b.files); if (n) await log(Number(b.id), me.name, "Added " + n + " photo" + (n === 1 ? "" : "s") + ".");
    return { ok: true };
  }
  if (op === "note") {
    const r = (await sql`select reported_email from ama_os.incidents where id = ${Number(b.id)}`)[0]; if (!r || (!me.mgmt && r.reported_email !== me.email)) return { ok: false, error: "Not found." };
    const t = s(b.text); if (!t) return { ok: false, error: "Type the note." };
    await log(Number(b.id), me.name, t); return { ok: true };
  }
  if (op === "status") {
    if (!me.mgmt) return { ok: false, error: "Only management review incidents." };
    const st = s(b.status); if (!["open", "reviewed", "closed", "void"].includes(st)) return { ok: false, error: "Pick a status." };
    if (st === "void" && !s(b.reason)) return { ok: false, error: "Say why it's void." };
    await sql`update ama_os.incidents set status = ${st}, reviewed_by = ${st === "open" ? "" : me.name}, reviewed_at = ${st === "open" ? null : new Date()},
      review_notes = case when ${s(b.notes)} <> '' then ${s(b.notes)} else review_notes end, void_reason = ${st === "void" ? s(b.reason) : ""}, updated_at = now() where id = ${Number(b.id)}`;
    await log(Number(b.id), me.name, { open: "Opened it again.", reviewed: "Reviewed it.", closed: "Closed it.", void: "Marked it void: " + s(b.reason) }[st] + (s(b.notes) ? " " + s(b.notes) : ""));
    return { ok: true };
  }
  return { ok: false, error: "Unknown incident request." };
}
export const isIncMgmt = (first: string, role: string) => ["mark", "hakan", "sarah", "tate", "ridvan", "busra"].includes(first.toLowerCase()) || /^(owner|full)$/i.test(role);
