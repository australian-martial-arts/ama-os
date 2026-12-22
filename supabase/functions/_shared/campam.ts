// 18 Dec 2026 (Mark: "yes good" to the wording): each camp morning at 7:30am, every staff member approved on the Camp roster for
// that day gets one text: numbers booked, staff on, and how many have medical or allergy notes. Once a day (cache camp_am_<day>).
// AMA OS owns this text (the hub never sent it). Hakan's 7am camp helpers text from the Toolkit is separate and unchanged.
import { sql } from "./amaos.ts";
import { sendSms } from "./send.ts";

const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
export function campAmText(first: string, kids: number, staff: number, med: number) {
  return "Hi " + first + ", camp today at AMA Marrickville, 9am to 3pm: " + kids + " kids booked, " + staff + " staff on. " +
    (med ? med + (med === 1 ? " has" : " have") + " medical or allergy notes: check Event check-in in AMA OS before they arrive. AMA" : "No medical or allergy notes today. Event check-in in AMA OS has everyone's details. AMA");
}
export async function campAmTick(force = false, preview = false) {
  const now = new Date(), ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now), hm = +new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(now).replace(":", "");
  if (!force && !preview && (hm < 730 || hm >= 830)) return { ok: true, skipped: "not 7:30am" };
  if (!preview && !(await (await import("./msgcat.ts")).msgOn("campam:staff"))) return { ok: true, skipped: "switched off in Messages" };
  const key = "camp_am_" + ymd; if (!preview && (await sql`select 1 from ama_os.cache where key = ${key}`).length) return { ok: true, skipped: "already sent today" };
  const W = await import("./wave3.ts");
  const C = await import("./camp.ts"), v = (await C.campOn() ? await C.campHub({ name: "Mark Loughran", first: "mark", hubRole: "owner" }, {}) : await W.campHub({ name: "Mark Loughran", first: "Mark", hubRole: "owner" } as never, {})) as Record<string, unknown>; // 22 Dec 2026: AMA OS's own tables once it runs the camp
  const day = ((v.days ?? []) as Record<string, unknown>[]).find((d) => s(d.date) === ymd); if (!day) return { ok: true, skipped: "no camp today" };
  const g = v.staffGrid as { days: { date: string }[]; staff: { id: number; name: string; days: number[] }[] }, di = g.days.findIndex((d) => d.date === ymd);
  const on = di < 0 ? [] : g.staff.filter((x) => x.days[di] === 2);
  const staff = await sql`select name, coalesce(phone, '') as phone from ama_os.staff where active`;
  const phoneOf = (n: string) => { const full = staff.find((x) => s(x.name).toLowerCase() === n.toLowerCase()); if (full) return s(full.phone);
    const f = n.split(/\s+/)[0].toLowerCase(), m = staff.filter((x) => s(x.name).split(/\s+/)[0].toLowerCase() === f); return m.length === 1 ? s(m[0].phone) : ""; };
  const kids = Number(day.count) || 0, none = (x: unknown) => !s(x) || /^(none|no|nil|n\/?a|-|na|nothing|no allergies|none known|not applicable)\.?$/i.test(s(x)), med = ((day.kids ?? []) as Record<string, unknown>[]).filter((k) => !none(k.medical) || !none(k.allergies) || !none(k.medication)).length, out: Record<string, unknown>[] = [];
  for (const p of on) { const ph = phoneOf(p.name), txt = campAmText(p.name.split(/\s+/)[0], kids, on.length, med);
    out.push({ name: p.name, phone: ph ? "yes" : "no", text: txt, result: preview ? "preview" : ph ? await sendSms(ph, txt).catch((e) => "failed - " + String(e).slice(0, 60)) : "not sent - no mobile" }); }
  if (!preview) await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true, day: ymd, kids, staff: on.length, med, sent: out.filter((x) => /^sent/.test(s(x.result))).length, people: out.map((x) => ({ phone: x.phone, result: x.result })) };
}
