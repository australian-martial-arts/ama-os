// 23 Dec 2026 (Mark: "let's get it done"): the "Later start this week" staff alert (hub laterDaily): up to 7 days before a family's later
// start date, Bianca and Mady plus whoever is rostered at that school that day (from the live roster) get one alert (or a text) to check
// the EFC first payment is set and to welcome them in. Sent by AMA OS once "Later start reminders" is switched to AMA OS in Automations
// (the hub stops at the same moment: AMAOS_OWNS later). Noted on the hub's "Later starts" tab as the hub did.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { owns, staffTell } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney";
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const dayOf = (v: unknown) => { const t = s(v); return /^\d{4}-\d{2}-\d{2}T/.test(t) ? ymd(new Date(t)) : t.slice(0, 10); };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const eee = (y: string) => { const [a, b, c] = y.split("-").map(Number); return DOW[new Date(Date.UTC(a, b - 1, c)).getUTCDay()] + " " + c + " " + MON[b - 1]; };
export const LATER = { team: ["bianca", "mady"], remindDays: 7 };
export const laterText = (family: string, students: string, loc: string, when: string) => "AMA: " + family + (students ? " (" + students + ")" : "") + " starts at " + loc + " on " + when + ". Please check their EFC first payment is set for " + when + " and welcome them in.";

export async function laterTick() {
  if (!(await owns("later"))) return { ok: true, skipped: "the hub sends these" };
  const h = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date())); if (h < 8 || h >= 18) return { ok: true, skipped: "8am to 6pm" };
  const t = ymd(new Date()), out: string[] = [], { rosteredAt } = await import("./clockin.ts");
  for (const r of await tab("Later starts", "Mobile")) {
    const sd = dayOf(r["Start date"]); if (!sd || s(r["Week-before reminder"])) continue;
    const days = Math.round((Date.UTC(+sd.slice(0, 4), +sd.slice(5, 7) - 1, +sd.slice(8, 10)) - Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10))) / 864e5);
    if (days > LATER.remindDays || days < 0) continue;
    const loc = s(r["School"]), when = eee(sd), txt = laterText(s(r["Family"]), s(r["Students"]), loc, when);
    const people = [...LATER.team]; try { for (const n of await rosteredAt(loc, sd)) if (!people.includes(n.toLowerCase())) people.push(n.toLowerCase()); } catch (_) { /* team only */ }
    const sent: string[] = [], rec = "later:" + r._row + ":" + sd;
    for (const p of people) if (await staffTell(rec + ":" + p, "later", rec, "later", p, txt, "", { title: "Later start this week", tag: "staff-later" })) sent.push(p.charAt(0).toUpperCase() + p.slice(1));
    const d = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date()).replace("Sept", "Sep");
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Later starts', ${String(r._row)}, '_row', 'set', ${sql.json({ "Week-before reminder": d + ": " + (sent.join(", ") || "not sent") } as never)}, 'AMA OS')`;
    out.push(sent.length + " told");
  }
  return { ok: true, n: out.length, out };
}
