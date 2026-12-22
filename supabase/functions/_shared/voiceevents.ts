// 17 Dec 2026 (Tate): holiday camps and Parents' Night Out for the AI receptionist (not birthday parties), read from the hub's Events calendar and
// PNO events. Drafts and anything finished are left out. She can't see how full they are, and bookings are paid online, so staff finish those.
import { sql } from "./amaos.ts";
import { deliver, owns, sendSms } from "./send.ts";
import { tab } from "./wave1.ts";
import { d9, pickDays, pickEvent } from "./voicepick.ts";
import { campForCallers, campOpen } from "./wave3.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), J = (v: unknown): Row => { try { return JSON.parse(s(v) || "{}") as Row; } catch { return {}; } };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
const day = (v: unknown) => { const t = s(v); return /^\d{4}-\d\d-\d\dT/.test(t) ? new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(t)) : t.slice(0, 10); };
const hm = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
const long = (d: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z")).replace(",", "");
const t12 = (v: unknown) => { const m = s(v).match(/^(\d\d?):(\d\d)$/); return m ? ((+m[1] % 12) || 12) + ":" + m[2] + (+m[1] < 12 ? "am" : "pm") : s(v); };
// The booking page for a night that has no link in the Events calendar (the hub's PNOPUB; the link typed in the event itself doesn't open)
const NIGHT_LINK: Record<string, string> = { "2026-12-19": "https://train.australianmartialarts.com.au/parents-night-out-christmas-2026" };
const okLink = (v: unknown) => /^https:\/\/train\.australianmartialarts\.com\.au\/[\w\-/]+$/.test(s(v)) ? s(v) : "";
type Ev = { name: string; start: string; school: string; when: string; link: string; words: string };
async function list(): Promise<Ev[]> {
    const t = today(), far = new Date(Date.parse(t + "T12:00:00Z") + 120 * 864e5).toISOString().slice(0, 10), [cal, pno] = await Promise.all([tab("Events calendar", "Id"), tab("PNO events", "Id")]);
    const nights = (pno as Row[]).map((r) => ({ d: day(r["Date"]), r, x: J(r["Data"]) })).filter((e) => e.d >= t && e.d <= far && !(e.d === t && s(e.x.start) && hm() >= s(e.x.start)))
      .map((e) => ({ name: s(e.r["Title"]), start: e.d, school: s(e.r["School"]), when: long(e.d) + ", " + t12(e.x.start) + " to " + t12(e.x.end), link: okLink((cal as Row[]).find((r) => day(r["Start"]) === e.d && /night/i.test(s(r["Title"])))?.["Link"]) || NIGHT_LINK[e.d] || "", words: s(e.r["Title"]) + " at " + s(e.r["School"]) + ": " + long(e.d) + ", " + t12(e.x.start) + " to " + t12(e.x.end) + (e.x.ages ? ", ages " + s(e.x.ages) : "") + (e.x.price ? ", $" + s(e.x.price) + " a child" : "") + "." }));
    const camps = (cal as Row[]).filter((r) => /^y/i.test(s(r["On"])) && !J(r["Data"]).draft && /camp|parents.{0,3}night/i.test(s(r["Kind"]) + " " + s(r["Title"])) && !/party/i.test(s(r["Kind"])))
      .map((r) => ({ a: day(r["Start"]), b: day(r["End"]) || day(r["Start"]), r })).filter((e) => e.b >= t && e.a <= far && !(/night/i.test(s(e.r["Title"])) && nights.some((n) => n.start === e.a)))
      .map((e) => ({ name: s(e.r["Title"]), start: e.a, school: s(e.r["Schools"]), when: (e.a === e.b ? long(e.a) : long(e.a) + " to " + long(e.b)) + (s(e.r["Times"]) ? ", " + s(e.r["Times"]) : ""), link: okLink(e.r["Link"]), words: s(e.r["Title"]) + " at " + s(e.r["Schools"]) + ": " + (e.a === e.b ? long(e.a) : long(e.a) + " to " + long(e.b)) + (s(e.r["Times"]) ? ", " + s(e.r["Times"]) : "") + (s(e.r["Ages"]) ? ", ages " + s(e.r["Ages"]) : "") + (s(e.r["Price"]) ? ", " + s(e.r["Price"]).replace(/(\d)\+/g, "$1 or more") : "") + ". " + s(e.r["Blurb"]).replace(/https?:\S+/g, "").trim() }));
    return [...nights, ...camps].sort((a, b) => a.start < b.start ? -1 : 1).slice(0, 4);
}
/** The text a caller gets. Mark sees this exact wording on Testing > AI receptionist before it is switched on. */
export const linkText = (first: string, e: Ev, days: string[] = []) => "Hi " + (first || "there") + ", it's AMA. Here's the link to book the " + e.name + " at " + e.school + " (" + e.when + "): " + e.link + (days.length ? "?days=" + days.join(",") : "") + " Your place is confirmed once you've paid online. Any questions, call 02 9569 1943.";
/** Text the booking page to the caller. Anything but { sent: true } means staff should call instead. */
export async function sendLink(name: string, mobile: string, about: string, wanted = ""): Promise<{ sent: boolean; days?: string[]; left?: string[]; event?: string; which?: string[]; why?: string; had?: boolean }> {
  try {
    const evs = (await list()).filter((e) => e.link), p = pickEvent(about, evs.map((e) => e.name)); if (p === "which") return { sent: false, which: evs.map((e) => e.name) }; if (p === null) return { sent: false, why: "no booking page" };
    const e = evs[p]; if (!(await owns("voicelink"))) return { sent: false, event: e.name, why: "switched off" };
    const pg = await fetch(e.link, { signal: AbortSignal.timeout(6000) }).catch(() => null); if (!pg?.ok) return { sent: false, event: e.name, why: "the booking page did not open" };
    // Camp: the days they chose, already picked on the page (once Mark has OK'd links with the days on the end)
    let days: string[] = [], left: string[] = [];
    if (wanted && /camp/i.test(e.name) && await daysOn()) { const open = campOpen(await (await import("./camp.ts")).bookingRows() as Row[], today()), p = pickDays(wanted, today()); days = p.filter((d) => open.includes(d)); left = p.filter((d) => !open.includes(d)).map(long); }
    const n = (await sql`select count(*)::int as n from ama_os.flow_sends where flow = 'voicelink' and status = 'sent' and right(regexp_replace(to_who, '\\D', '', 'g'), 9) = ${d9(mobile)} and at > now() - interval '1 day'`)[0]?.n ?? 0;
    const key = ["voicelink", e.start, d9(mobile), today(), ...days].join("|"), again = (await sql`select 1 from ama_os.flow_sends where key = ${key} and status = 'sent'`).length > 0;
    // 18 Dec 2026 (Tate's test calls used up the 4): staff testing get 40. A family that has had 4 today is pointed to their texts, not to staff.
    if (Number(n) >= 4 && !again) { const staff = (await sql`select 1 from ama_os.staff where active and length(regexp_replace(coalesce(phone, ''), '\\D', '', 'g')) >= 9 and right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${d9(mobile)} limit 1`).length > 0;
      if (Number(n) >= (staff ? 40 : 4)) return { sent: false, event: e.name, had: true, why: "already had " + n + " links today" }; }
    const body = linkText(name.split(/\s+/)[0], e, days), r = await deliver(key, { flow: "voicelink", record: e.name + " " + e.start, kind: "link", channel: "sms", to: mobile, body }, () => sendSms(mobile, body));
    return /^(already: )?sent/.test(r) ? { sent: true, event: e.name, days: days.map(long), left } : { sent: false, event: e.name, why: r };
  } catch (e) { return { sent: false, why: String((e as Error)?.message ?? e).slice(0, 120) }; }
}
const daysOn = async () => (await sql`select value from ama_os.settings where key = 'voice_link_days'`)[0]?.value === "on";
/** For the screen: is it on, and exactly what would be sent. */
export async function linkCfg(who: string, on?: unknown, withDays?: unknown) {
  if (typeof withDays === "boolean") await sql`insert into ama_os.settings (key, value, set_by) values ('voice_link_days', ${withDays ? "on" : "off"}, ${who}) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
  if (typeof on === "boolean") await sql`update ama_os.automations set owner = ${on ? "amaos" : "hub"}, moved_at = now(), moved_by = ${who} where key = 'voice_links'`;
  const evs = await list(), camp = evs.find((e) => e.link && /camp/i.test(e.name)), eg = camp ? campOpen(await (await import("./camp.ts")).bookingRows() as Row[], today()).slice(0, 2) : [];
  return { ok: true, on: await owns("voicelink"), days: await daysOn(), daysText: camp && eg.length ? linkText("Sarah", camp, eg) : "", texts: evs.map((e) => ({ name: e.name, text: e.link ? linkText("Sarah", e) : "" })) };
}
export async function eventsFor(): Promise<Row> {
  try {
    const evs = await list(), hasCamp = evs.some((e) => /camp/i.test(e.name));
    // From tomorrow once today's camp has started (9am)
    const from = hm() >= "09:00" ? new Date(Date.parse(today() + "T12:00:00Z") + 864e5).toISOString().slice(0, 10) : today();
    const camp = hasCamp ? await (await import("./camp.ts")).bookingRows().then((r) => campForCallers(r as Row[], from)).catch((e) => { console.log("camp days: " + e); return null; }) : null;
    return { ...(camp && camp.open_days.length + camp.full_days.length ? { camp } : {}), events: evs.map((e) => ({ name: e.name, school: e.school, words: e.words, has_link: !!e.link })), events_say: evs.length ? evs.map((e) => e.words + (e.link ? "" : " (Online booking for this one isn't open yet, so there is no link to text: say so, and offer a callback when it opens only if they want one.)")).join(" ") : "There are no holiday camps or Parents' Night Out coming up that I can see. Offer a callback." };
  } catch (e) { console.log("voice events: " + e); return { events: [], events_say: "I can't check the events just now. Offer a callback." }; }
}
