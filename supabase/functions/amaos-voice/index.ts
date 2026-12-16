// amaos-voice (16 Dec 2026, Tate: "look at how we book a GHL trial in AMA OS and create an AI thing"). The AI receptionist's tools.
// The GHL Voice AI agent (or any GHL AI agent with custom actions) calls this to find a class, read the free trial times and book
// the trial, the same way staff book one in AMA OS (trials.ts trialBook: GHL contact, GHL calendar booking, note, Hub trial bookings).
// Public (deployed with --no-verify-jwt), but every call must carry the agent's key (x-ama-key header, or ?key=). The key is made
// from AMAOS_TOKEN_KEY and shown to Mark and Tate in AMA OS (amaos-dash hub kind "voicekey"); it is never stored anywhere.
// Booking is in test mode until ama_os.settings 'voice_booking' = 'on' (Mark's OK on the agent's script first): in test mode
// "book" checks everything and says what it would book, and books nothing. Every call is logged in ama_os.voice_calls.
// This function sends nothing itself. A real booking gets AMA OS's usual trial texts (trialmsg), as a staff booking does.
import { sql } from "../_shared/amaos.ts";
import { AU } from "../_shared/au.ts";
import { calendars, trialBook, trialSlots, whyOptions } from "../_shared/trials.ts";
import { voiceKey } from "../_shared/voicekey.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", WHO = "AI receptionist", SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

function same(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

// ---- finding the school and class -------------------------------------------------------------------------------------------
type Cal = Awaited<ReturnType<typeof calendars>>[0];
const norm = (x: string) => x.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
function school(x: unknown) { const n = norm(s(x)); if (!n) return ""; return SCHOOLS.find((k) => n.includes(k.toLowerCase()) || k.toLowerCase().startsWith(n)) ?? ""; }
/** Age range from the class name, in months: "(6-8 years)", "(18+ years)", "(18-36 months)". */
function range(cls: string): [number, number] | null {
  const m = /\((\d+)\s*(?:-\s*(\d+)|(\+))\s*(years?|months?)?\)/i.exec(cls); if (!m) return null;
  const mult = /month/i.test(m[4] ?? "") ? 1 : 12, lo = Number(m[1]) * mult, hi = m[3] ? 1200 : (Number(m[2]) + 1) * mult - 1;
  return [lo, hi];
}
/** Age said by the caller ("7", "7 years", "2 and a half", "30 months", "adult") in months. */
function months(x: unknown): number | null {
  const t = s(x).toLowerCase(); if (!t) return null;
  if (/adult|grown|parent|myself|\bme\b/.test(t)) return 30 * 12;
  const n = parseFloat(t.replace(/\s*(and a half|½)/, ".5").replace(/[^\d.]/g, " ").trim().split(/\s+/)[0] ?? ""); if (!isFinite(n)) return null;
  return /month/.test(t) ? Math.round(n) : Math.round(n * 12);
}
const SPECIAL = /family|tricking|women|recovery|bjj|kick|sparring|open|kung fu|neuro/i; // only when asked for by name
function fits(cals: Cal[], ageM: number | null) {
  if (ageM == null) return cals;
  const ok = cals.filter((c) => { const r = range(c.cls); return r && ageM >= r[0] && ageM <= r[1]; });
  return ok.sort((a, b) => Number(SPECIAL.test(a.cls)) - Number(SPECIAL.test(b.cls)) || ((range(a.cls)![1] - range(a.cls)![0]) - (range(b.cls)![1] - range(b.cls)![0])));
}
/** The class the caller wants: by name ("Dragons", "BJJ kids", "kickboxing"), else the main class for the age. */
function pick(cals: Cal[], cls: unknown, ageM: number | null): Cal | null {
  const want = norm(s(cls).replace(/class(es)?|trial/gi, ""));
  if (want) {
    const words = want.split(" ").filter((w) => w.length > 1 && !/^(years?|yrs?|old|for|the|a)$/.test(w));
    const scored = cals.map((c) => { const n = norm(c.cls), name = n.replace(/\(.*$/, "").trim(); let sc = 0;
      if (name === want) sc += 10; for (const w of words) if (new RegExp("\\b" + w).test(n)) sc += 2;
      if (/little/.test(want) !== /little/.test(n)) sc -= 3; if (/mini/.test(want) !== /mini/.test(n)) sc -= 3;
      if (ageM != null) { const r = range(c.cls); if (r && ageM >= r[0] && ageM <= r[1]) sc += 1; }
      return { c, sc }; }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
    if (scored.length) return scored[0].c;
  }
  return fits(cals, ageM)[0] ?? null;
}
function sayList(xs: string[]) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " or " + xs[xs.length - 1]; }

// ---- times -------------------------------------------------------------------------------------------------------------------
const tlabel = (iso: string) => AU({ timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(",", "") + " at " + AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).replace(/\s/g, " ").toLowerCase();
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function dayWanted(x: unknown): { ymd?: string; dow?: number } {
  const t = s(x).toLowerCase(); if (!t) return {};
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return { ymd: t.slice(0, 10) };
  if (/today/.test(t)) return { ymd: ymd(new Date()) }; if (/tomorrow/.test(t)) return { ymd: ymd(new Date(Date.now() + 864e5)) };
  const i = DOW.findIndex((d) => t.includes(d)); if (i >= 0) return { dow: i };
  const d = new Date(t + " " + new Date().getFullYear()); if (!isNaN(d.getTime())) { if (d.getTime() < Date.now() - 864e5) d.setFullYear(d.getFullYear() + 1); return { ymd: ymd(new Date(d.getTime() + 12 * 3600e3)) }; }
  return {};
}
async function freeTimes(cal: Cal, day: unknown) {
  const r = await trialSlots({ calendarId: cal.id }) as { ok: boolean; days?: { ymd: string; slots: { iso: string; cal: string }[] }[] };
  const want = dayWanted(day);
  const days = (r.days ?? []).filter((d) => want.ymd ? d.ymd === want.ymd : want.dow != null ? new Date(d.ymd + "T12:00:00Z").getUTCDay() === want.dow : true);
  const seen = new Set<number>(); // a class with two GHL calendars can list the same time twice
  return days.flatMap((d) => d.slots.map((x) => ({ iso: x.iso, cal: x.cal, when: tlabel(x.iso) }))).filter((x) => { const k = new Date(x.iso).getTime(); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** The time the caller chose: the slot value we gave, or a date and a time ("2026-12-22", "4:30pm"), or "Tuesday 4:30". */
function matchTime(list: { iso: string; cal: string; when: string }[], b: Row) {
  const slot = s(b.slot); if (slot) { const t = new Date(slot).getTime(); const hit = list.find((x) => new Date(x.iso).getTime() === t); if (hit) return hit; }
  const tm = s(b.time || slot).toLowerCase().match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/); if (!tm) return null;
  let h = Number(tm[1]); const mi = Number(tm[2] ?? 0); if (tm[3] === "pm" && h < 12) h += 12; if (tm[3] === "am" && h === 12) h = 0; if (!tm[3] && h < 9) h += 12; // classes run 9am to 9pm
  const want = dayWanted(b.date || b.day || slot);
  return list.find((x) => { const d = new Date(x.iso), p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((q) => [q.type, q.value]));
    if (Number(p.hour) % 24 !== h || Number(p.minute) !== mi) return false;
    return want.ymd ? ymd(d) === want.ymd : want.dow != null ? DOW[new Date(ymd(d) + "T12:00:00Z").getUTCDay()] === DOW[want.dow] : true; }) ?? null;
}

// ---- the actions -------------------------------------------------------------------------------------------------------------
async function classes(b: Row) {
  const all = await calendars(), sc = school(b.school || b.location), ageM = months(b.age || b.child_age);
  if (!sc) return { ok: false, say: "Which of our schools suits you best: " + sayList(SCHOOLS) + "?" };
  const here = all.filter((c) => c.loc === sc), ok = fits(here, ageM);
  if (!ok.length) return { ok: true, school: sc, classes: [], say: "We don't have a class at " + sc + " for that age. A team member will call to help find the right class." };
  const names = ok.map((c) => c.cls);
  return { ok: true, school: sc, classes: names, say: (ageM == null ? "Classes at " + sc + ": " : "At " + sc + " the best class is " + names[0] + (names.length > 1 ? "; they could also try " + sayList(names.slice(1)) : "") + ".") + (ageM == null ? sayList(names) + "." : "") };
}
async function times(b: Row) {
  const sc = school(b.school || b.location); if (!sc) return { ok: false, say: "Which school: " + sayList(SCHOOLS) + "?" };
  const cal = pick((await calendars()).filter((c) => c.loc === sc), b.class || b.program, months(b.age || b.child_age));
  if (!cal) return { ok: false, say: "I couldn't find that class at " + sc + ". Ask the caller's child's age, or a team member will call to help." };
  const list = await freeTimes(cal, b.day || b.date);
  if (!list.length) return { ok: true, school: sc, class: cal.cls, times: [], say: "There are no free trial times for " + cal.cls + " at " + sc + (s(b.day || b.date) ? " on that day" : " in the next six weeks") + ". Offer another day, or a team member will call." };
  const top = list.slice(0, 6);
  return { ok: true, school: sc, class: cal.cls, times: top.map((x) => ({ when: x.when, slot: x.iso })), say: cal.cls + " at " + sc + ": the next free times are " + sayList(top.slice(0, 4).map((x) => x.when)) + "." };
}
function whyCat(text: string, opts: string[]) {
  const t = text.toLowerCase(), m: [RegExp, string][] = [[/confiden|shy/, "Confidence"], [/focus|discipline|listen|behav|adhd/, "Discipline and focus"], [/fit|energy|active|exercise|weight/, "Fitness and energy"],
    [/bull|safe/, "Bullying or feeling safe"], [/self.?def|protect/, "Self-defence"], [/friend|social/, "Social skills and friends"], [/asked|wants to try|interested|keen/, "They asked to try it"]];
  const hit = m.find(([re]) => re.test(t))?.[1] ?? (t ? "Something else" : ""); return opts.includes(hit) ? hit : "";
}
async function book(b: Row) {
  const sc = school(b.school || b.location); if (!sc) return { ok: false, say: "Which school: " + sayList(SCHOOLS) + "?" };
  const ageM = months(b.child_age || b.age), cal = pick((await calendars()).filter((c) => c.loc === sc), b.class || b.program, ageM);
  if (!cal) return { ok: false, say: "I couldn't find that class at " + sc + "." };
  const first = s(b.parent_first_name || b.first_name || b.first), last = s(b.parent_last_name || b.last_name || b.last), phone = s(b.mobile || b.phone);
  const kid = s(b.child_name || b.student_name) || (ageM != null && ageM >= 18 * 12 ? (first + " " + last).trim() : ""), kid2 = s(b.child2_name);
  const miss = [!first && "the parent's first name", phone.replace(/\D/g, "").length < 9 && "a mobile number", !kid && "the student's name"].filter(Boolean) as string[];
  if (miss.length) return { ok: false, say: "Before I can book, I need " + sayList(miss) + "." };
  const list = await freeTimes(cal, ""), hit = matchTime(list, b);
  if (!hit) return { ok: false, say: "That time isn't free for " + cal.cls + " at " + sc + ". The next free times are " + sayList(list.slice(0, 3).map((x) => x.when)) + "." };
  const why = s(b.reason || b.why).slice(0, 600), age = s(b.child_age || b.age);
  const plan = { school: sc, class: cal.cls, when: hit.when, kids: [kid, kid2].filter(Boolean).join(" and "), parent: (first + " " + last).trim() };
  const on = (await sql`select value from ama_os.settings where key = 'voice_booking'`)[0]?.value === "on";
  if (!on) return { ok: true, test: true, ...plan, say: "Test mode, nothing was booked. It would book " + plan.kids + " into " + cal.cls + " at " + sc + " on " + hit.when + "." };
  const r = await trialBook({ name: WHO }, {
    first, last, email: s(b.email), phone, source: "AI receptionist (phone)", why, whyCat: whyCat(why, await whyOptions()),
    students: [kid, kid2].filter(Boolean).map((n) => ({ name: n, dob: "", calendarId: hit.cal, slot: hit.iso })),
    ff: { know: ["Booked by the AI receptionist on a phone call.", age ? "Age given: " + age + "." : "", s(b.notes).slice(0, 300)].filter(Boolean).join(" "), heard: s(b.heard).slice(0, 120) },
  }, async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${WHO})`; }) as Row;
  if (!r.ok) return { ok: false, dup: !!r.dup, say: r.dup ? "This family already has a trial booked. A team member will call to confirm or change it." : "I couldn't finish the booking. A team member will call to book it." , error: s(r.error) };
  return { ok: true, booked: true, ...plan, say: "Booked: " + plan.kids + ", " + cal.cls + " at " + sc + " on " + hit.when + ". A text with the details is on its way." };
}

Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET") return json({ ok: false }, 405);
  const url = new URL(req.url);
  let b: Row = {}; if (req.method === "POST") { try { b = await req.json() as Row; } catch { b = {}; } }
  for (const [k, v] of url.searchParams) if (k !== "key" && b[k] == null) b[k] = v;
  if ((b.args && typeof b.args === "object")) b = { ...(b.args as Row), ...b }; // some agents wrap the parameters
  const given = req.headers.get("x-ama-key") ?? url.searchParams.get("key") ?? s(b.key);
  if (!given || !same(given, await voiceKey())) return json({ ok: false, error: "Not allowed" }, 401);
  const act = s(url.searchParams.get("act") ?? b.act).toLowerCase();
  let out: Row;
  try {
    out = act === "classes" ? await classes(b) : act === "times" ? await times(b) : act === "book" ? await book(b)
      : { ok: false, say: "Unknown action (classes, times or book)." };
  } catch (e) { console.log("amaos-voice " + act + ": " + String((e as Error)?.message ?? e)); out = { ok: false, say: "Something went wrong on our side. A team member will call back." }; }
  const keep = { ...b }; delete keep.key;
  try { await sql`insert into ama_os.voice_calls (act, input, result, booked) values (${act}, ${sql.json(keep as never)}, ${sql.json(out as never)}, ${!!out.booked})`; } catch (e) { console.log("voice_calls: " + e); }
  return json(out);
});
