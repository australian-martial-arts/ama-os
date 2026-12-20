// 20 Dec 2026 (Tate, from Mark: "a report a problem button ... ideally with evidence ... not telling on someone, but legitimate
// training and room for improvement ... we are always looking to improve as a team ... a culture of continual development not attacks").
// Any signed-in staff member reports something that went wrong or could be better, with photos, screenshots or a link as evidence.
// Mark and Tate get an AMA OS alert (push only), set what's happening (looking into it, training, fixed) and reply; the person who
// reported it sees the reply on their own reports. Nobody else sees a report. Nothing goes to families. Never deleted: closed instead.
import { sql } from "./amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export type Me = { name: string; first: string; email: string; role?: string };
export const IMP_TEAM = ["mark", "hakan", "sarah", "tate", "ridvan", "busra", "bianca"]; // 20 Dec 2026 (Tate): managers, Tate and Bianca use it, read every report and get the alert (also IMP_WHO in index.html)
export const AREAS: [string, string][] = [["classes", "Classes and the mat"], ["desk", "Front desk and phones"], ["bookings", "Bookings, trials and admin"], ["families", "Looking after families"],
  ["systems", "AMA OS, the hub and other systems"], ["place", "Cleaning, equipment and the building"], ["other", "Something else"]];
export const SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania", "All schools"];
export const STATUS: Record<string, string> = { new: "New", looking: "Looking into it", training: "Training planned", fixed: "Fixed", closed: "Closed" };

export const IMP_ALERT = ["mark", "hakan", "sarah", "ridvan", "busra"]; // 20 Dec 2026 (Tate: "only managers get alert"): Tate and Bianca see reports on My Day but get no alert
export const canImprove = (first: string, role: string) => IMP_TEAM.includes(first.toLowerCase()) || /^(owner|full)$/i.test(role);
const lead = (me: Me) => canImprove(me.first, me.role ?? "");
async function own(id: number, me: Me) { const r = (await sql`select * from ama_os.improve where id = ${id}`)[0]; return r && (lead(me) || s(r.by_email) === me.email) ? r as Row : null; }

export async function improveApi(me: Me, b: Row): Promise<Row> {
  const op = s(b.op), L = lead(me);
  if (op === "list") {
    const rows = L ? await sql`select i.id, i.school, i.area, i.happened_on, i.what, i.better, i.link, i.by_name, i.status, i.reply, i.reply_by, i.reply_at, i.created_at, (select count(*)::int from ama_os.improve_files f where f.improve_id = i.id) as files from ama_os.improve i order by i.created_at desc limit 300`
      : await sql`select i.id, i.school, i.area, i.happened_on, i.what, i.better, i.link, i.by_name, i.status, i.reply, i.reply_by, i.reply_at, i.created_at, (select count(*)::int from ama_os.improve_files f where f.improve_id = i.id) as files from ama_os.improve i where i.by_email = ${me.email} order by i.created_at desc limit 100`;
    return { ok: true, lead: L, list: rows, areas: AREAS, schools: SCHOOLS, status: STATUS };
  }
  if (op === "files") { const r = await own(Number(b.id), me); if (!r) return { ok: false, error: "Not found." };
    return { ok: true, files: await sql`select id, name, mime, size from ama_os.improve_files where improve_id = ${Number(b.id)} order by at` }; }
  if (op === "file") {
    const f = (await sql`select f.*, i.by_email from ama_os.improve_files f join ama_os.improve i on i.id = f.improve_id where f.id = ${s(b.id)}`)[0];
    if (!f || (!L && f.by_email !== me.email)) return { ok: false, error: "Not found." };
    const d = f.data as Uint8Array; let bin = ""; for (let i = 0; i < d.length; i += 0x8000) bin += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return { ok: true, name: f.name, mime: f.mime, data: btoa(bin) };
  }
  if (op === "add") {
    const what = s(b.what).slice(0, 6000); if (!what) return { ok: false, error: "Say what happened." };
    const area = AREAS.some(([k]) => k === s(b.area)) ? s(b.area) : "other", school = SCHOOLS.includes(s(b.school)) ? s(b.school) : "";
    const day = /^\d{4}-\d{2}-\d{2}$/.test(s(b.day)) ? s(b.day) : null, link = /^https?:\/\//i.test(s(b.link)) ? s(b.link).slice(0, 1000) : "";
    const files = (Array.isArray(b.files) ? b.files.slice(0, 8) : []) as Row[];
    const r = (await sql`insert into ama_os.improve (school, area, happened_on, what, better, link, by_name, by_email) values (${school}, ${area}, ${day}, ${what}, ${s(b.better).slice(0, 4000)}, ${link}, ${me.name}, ${me.email}) returning id`)[0];
    for (const f of files) {
      const b64 = s(f.data).replace(/^data:[^,]*,/, ""); if (!b64) continue;
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); if (bytes.length > 8 * 1024 * 1024) continue;
      await sql`insert into ama_os.improve_files (improve_id, name, mime, size, data) values (${Number(r.id)}, ${s(f.name).slice(0, 160) || "file"}, ${s(f.mime).slice(0, 100) || "image/jpeg"}, ${bytes.length}, ${bytes})`;
    }
    try { const { notify } = await import("./push.ts");
      await notify(IMP_ALERT.filter((x) => x !== me.first.toLowerCase()), { title: "Room to improve: " + (AREAS.find(([k]) => k === area)?.[1] ?? "Something else") + (school ? " (" + school + ")" : ""), body: what.slice(0, 180) + " (from " + me.name.split(" ")[0] + ")", url: "/#/improve?i=" + r.id, tag: "improve-" + r.id }); }
    catch (e) { console.log("improve alert: " + String((e as Error).message ?? e).slice(0, 120)); }
    await sql`insert into ama_os.audit (actor, role, action, detail) values (${me.name}, 'staff', 'improve report', ${sql.json({ id: Number(r.id), area } as never)})`.catch(() => {});
    return { ok: true, id: Number(r.id) };
  }
  if (op === "set") {
    if (!L) return { ok: false, error: "Only the people who handle reports change one." };
    const r = await own(Number(b.id), me); if (!r) return { ok: false, error: "Not found." };
    const st = STATUS[s(b.status)] ? s(b.status) : s(r.status), reply = b.reply != null ? s(b.reply).slice(0, 4000) : s(r.reply), changed = reply !== s(r.reply);
    await sql`update ama_os.improve set status = ${st}, reply = ${reply}, reply_by = ${changed ? me.name : s(r.reply_by)}, reply_at = ${changed ? new Date() : (r.reply_at as Date | null) ?? null}, updated_at = now() where id = ${Number(r.id)}`;
    if (changed && reply) try { const { notify } = await import("./push.ts"); const who = s(r.by_name).split(" ")[0].toLowerCase();
      if (who && who !== me.first.toLowerCase()) await notify([who], { title: "Reply to what you reported", body: reply.slice(0, 180), url: "/#/improve?i=" + r.id, tag: "improve-" + r.id }); } catch { /* the reply still shows */ }
    return { ok: true };
  }
  return { ok: false, error: "Unknown request." };
}
