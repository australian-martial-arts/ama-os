// 17 Dec 2026 (Tate): holiday camps and Parents' Night Out for the AI receptionist (not birthday parties), read from the hub's Events calendar and
// PNO events. Drafts and anything finished are left out. She can't see how full they are, and bookings are paid online, so staff finish those.
import { tab } from "./wave1.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), J = (v: unknown): Row => { try { return JSON.parse(s(v) || "{}") as Row; } catch { return {}; } };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
const day = (v: unknown) => { const t = s(v); return /^\d{4}-\d\d-\d\dT/.test(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)) : t.slice(0, 10); };
const long = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z")).replace(",", "");
const t12 = (v: unknown) => { const m = s(v).match(/^(\d\d?):(\d\d)$/); return m ? ((+m[1] % 12) || 12) + ":" + m[2] + (+m[1] < 12 ? "am" : "pm") : s(v); };
export async function eventsFor(): Promise<Row> {
  try {
    const t = today(), far = new Date(Date.parse(t + "T12:00:00Z") + 120 * 864e5).toISOString().slice(0, 10), [cal, pno] = await Promise.all([tab("Events calendar", "Id"), tab("PNO events", "Id")]);
    const nights = (pno as Row[]).map((r) => ({ d: day(r["Date"]), r, x: J(r["Data"]) })).filter((e) => e.d >= t && e.d <= far)
      .map((e) => ({ name: s(e.r["Title"]), start: e.d, school: s(e.r["School"]), words: s(e.r["Title"]) + " at " + s(e.r["School"]) + ": " + long(e.d) + ", " + t12(e.x.start) + " to " + t12(e.x.end) + (e.x.ages ? ", ages " + s(e.x.ages) : "") + (e.x.price ? ", $" + s(e.x.price) + " a child" : "") + "." }));
    const camps = (cal as Row[]).filter((r) => /^y/i.test(s(r["On"])) && !J(r["Data"]).draft && /camp|parents.{0,3}night/i.test(s(r["Kind"]) + " " + s(r["Title"])) && !/party/i.test(s(r["Kind"])))
      .map((r) => ({ a: day(r["Start"]), b: day(r["End"]) || day(r["Start"]), r })).filter((e) => e.b >= t && e.a <= far && !(/night/i.test(s(e.r["Title"])) && nights.some((n) => n.start === e.a)))
      .map((e) => ({ name: s(e.r["Title"]), start: e.a, school: s(e.r["Schools"]), words: s(e.r["Title"]) + " at " + s(e.r["Schools"]) + ": " + (e.a === e.b ? long(e.a) : long(e.a) + " to " + long(e.b)) + (s(e.r["Times"]) ? ", " + s(e.r["Times"]) : "") + (s(e.r["Ages"]) ? ", ages " + s(e.r["Ages"]) : "") + (s(e.r["Price"]) ? ", " + s(e.r["Price"]).replace(/(\d)\+/g, "$1 or more") : "") + ". " + s(e.r["Blurb"]).replace(/https?:\S+/g, "").trim() }));
    const list = [...nights, ...camps].sort((a, b) => a.start < b.start ? -1 : 1).slice(0, 4);
    return { events: list, events_say: list.length ? list.map((e) => e.words).join(" ") : "There are no holiday camps or Parents' Night Out coming up that I can see. Offer a callback." };
  } catch (e) { console.log("voice events: " + e); return { events: [], events_say: "I can't check the events just now. Offer a callback." }; }
}
