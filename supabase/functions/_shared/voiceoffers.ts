// 17 Dec 2026 (Tate): the offers the AI receptionist may mention, kept in ama_os.settings 'voice_offers' and edited by Mark and Tate on
// Testing > AI receptionist. Each needs a last day, so it stops by itself. Taking one off keeps the record (off = when and by whom).
import { sql } from "./amaos.ts";
import { type Offer, offerProblem, offersOn } from "./voicepick.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
async function all(): Promise<Offer[]> { const r = await sql`select value from ama_os.settings where key = 'voice_offers'`; try { const v = JSON.parse(s(r[0]?.value) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
export async function offersFor(school: string) {
  try { const on = offersOn(await all(), today(), school);
    return { offers: on.map((o) => ({ name: o.name, words: o.words, last_day: o.end, schools: o.schools })), offers_say: on.length ? on.map((o) => o.words).join(" ") : "There is no special offer running right now." };
  } catch (e) { console.log("offers: " + e); return { offers: [], offers_say: "I can't check the offers just now. Don't say there are none: offer a callback." }; }
}
export async function offersEdit(who: string, b: Row) {
  const t = today();
  if (b.op === "add" || b.op === "off") {
    const o: Offer = { id: crypto.randomUUID().slice(0, 8), name: s(b.name).slice(0, 60), words: s(b.words).replace(/\s+/g, " "), start: s(b.start), end: s(b.end), schools: Array.isArray(b.schools) ? b.schools.map(s) : [], by: who };
    if (b.op === "add") { const bad = offerProblem(o, t, SCHOOLS); if (bad) return { ok: false, error: bad }; }
    const done = await sql.begin(async (tx) => { // one change at a time, so two people saving together can't lose an offer
      await tx`insert into ama_os.settings (key, value, set_by) values ('voice_offers', '[]', ${who}) on conflict (key) do nothing`;
      const r = await tx`select value from ama_os.settings where key = 'voice_offers' for update`; const list = JSON.parse(s(r[0]?.value) || "[]") as Offer[];
      if (b.op === "add") list.push(o); else { const x = list.find((y) => y.id === s(b.id)); if (!x) return false; x.off = t + " " + who; }
      await tx`update ama_os.settings set value = ${JSON.stringify(list)}, set_by = ${who}, set_at = now() where key = 'voice_offers'`; return true; });
    if (!done) return { ok: false, error: "That offer is no longer on the list." };
  }
  return { ok: true, today: t, schools: SCHOOLS, offers: (await all()).filter((o) => !o.off && o.end >= t).sort((a, c) => a.start < c.start ? -1 : 1) };
}
