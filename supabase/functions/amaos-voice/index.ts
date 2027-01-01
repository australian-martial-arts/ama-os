// amaos-voice (16 Dec 2026, Tate: "look at how we book a GHL trial in AMA OS and create an AI thing"). The AI receptionist's tools.
// The GHL Voice AI agent (or any GHL AI agent with custom actions) calls this to find a class, read the free trial times and book
// the trial, the same way staff book one in AMA OS (trials.ts trialBook: GHL contact, GHL calendar booking, note, Hub trial bookings).
// Public (deployed with --no-verify-jwt), but every call must carry the agent's key (x-ama-key header, or ?key=). The key is made
// from AMAOS_TOKEN_KEY and shown to Mark and Tate in AMA OS (amaos-dash hub kind "voicekey"); it is never stored anywhere.
// Booking is in test mode until ama_os.settings 'voice_booking' = 'on' (Mark's OK on the agent's script first): in test mode
// "book" checks everything and says what it would book, and books nothing. Every call is logged in ama_os.voice_calls.
// This function sends nothing itself. A real booking gets AMA OS's usual trial texts (trialmsg), as a staff booking does.
import { connectOffer, isMissed, MISSED, PHONES_AT, phonesBusy, staffOn, wantsPerson, missedClose, missedSave, missedStage } from "../_shared/voicemissedcall.ts";
import { sql } from "../_shared/amaos.ts";
import { AU } from "../_shared/au.ts";
import { receptionistCalendars, slotsFor, trialBook, whyOptions, trialMove } from "../_shared/trials.ts";
import { cancelTrial, comingTrials, named } from "../_shared/voicetrial.ts";
import { tab } from "../_shared/wave1.ts";
import { closedMap } from "../_shared/deputy.ts";
import { BREAK, BREAK_EARLY, BREAK_EXTRA, BREAK_OPEN, breakOn } from "../_shared/voicebreak.ts";
import { voiceKey } from "../_shared/voicekey.ts";
import { offersFor } from "../_shared/voiceoffers.ts";
import { missedRows } from "../_shared/voicemissed.ts";
import { eventsFor, sendLink } from "../_shared/voiceevents.ts";
import { kidsNamed, nextClasses } from "../_shared/voicemember.ts";
import { callTopic, d9, fits, goodPhone, mainClass, months, noClass, pick, wholeDays } from "../_shared/voicepick.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", WHO = "AI receptionist", SCHOOLS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

function same(a: string, b: string) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

// ---- finding the school and class -------------------------------------------------------------------------------------------
type Cal = Awaited<ReturnType<typeof receptionistCalendars>>[0];
const norm = (x: string) => x.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
function school(x: unknown) { const n = norm(s(x)); if (!n) return ""; return SCHOOLS.find((k) => n.includes(k.toLowerCase()) || k.toLowerCase().startsWith(n)) ?? ""; }
function sayList(xs: string[]) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " or " + xs[xs.length - 1]; }

// ---- times -------------------------------------------------------------------------------------------------------------------
const tlabel = (iso: string) => AU({ timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(",", "") + " at " + AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).replace(/\s/g, " ").toLowerCase();
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function dayWanted(x: unknown): { ymd?: string; dow?: number; weekend?: boolean } {
  const t = s(x).toLowerCase(); if (!t) return {};
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return { ymd: t.slice(0, 10) };
  if (/today/.test(t)) return { ymd: ymd(new Date()) }; if (/tomorrow/.test(t)) return { ymd: ymd(new Date(Date.now() + 864e5)) };
  if (/weekend/.test(t)) return { weekend: true };
  const md = /\d/.test(t) && /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(t); // "Sunday 20 December" is that date, not the next Sunday
  const i = DOW.findIndex((d) => new RegExp("\\b" + d).test(t)); if (i >= 0 && !md) return { dow: i };
  if (!md) return {};
  const d = new Date(t.replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/\b(the|of|at.*)\b/g, " ").replace(/\b20\d\d\b/, "") + " " + new Date().getFullYear()); if (!isNaN(d.getTime())) { if (d.getTime() < Date.now() - 864e5) d.setFullYear(d.getFullYear() + 1); return { ymd: ymd(new Date(d.getTime() + 12 * 3600e3)) }; }
  return i >= 0 ? { dow: i } : {};
}
/** 17 Dec 2026 (Tate: "if we are shut it should say we are shut"): the days every school is closed, from the hub's Closed dates list
 *  (Mark's). Never offered or booked, even if GHL has them open. If the list can't be read, GHL's own blocks still apply. */
async function closed(sc?: string | null): Promise<Record<string, string>> { const own = Object.fromEntries((BREAK_EXTRA[sc ?? ""] ?? []).map((d) => [d, "Christmas break"]));
  try { return { ...own, ...await closedMap(tab, (v) => ymd(new Date(s(v)))) }; } catch (e) { console.log("closed dates: " + String((e as Error)?.message ?? e)); return own; } }
const sydHour = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date(iso))) % 24;
const dlabel = (y: string) => AU({ timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(y + "T12:00:00Z")).replace(",", "");
/** The date asked for, if we are closed then: "We're closed on Thursday 24 December (Christmas Eve)." */
function shut(map: Record<string, string>, day: unknown) { const named = () => { const n = " " + norm(s(day)).replace(/\bnew years?$/, "new years day").replace(/\b(christmas|xmas)$/, "christmas day") + " ", now = ymd(new Date()); // "Boxing Day", "Christmas"
    return Object.keys(map).sort().find((d) => d >= now && /[a-z]{4}/.test(norm(map[d])) && n.includes(" " + norm(map[d].replace(/\([^)]*\)/g, "")) + " ")); };
  const y = dayWanted(day).ymd ?? named(); return y && map[y] ? { ymd: y, say: "We're closed on " + dlabel(y) + (/^closed$/i.test(map[y]) ? "" : " for " + map[y].replace(/\s*\([^)]*\)/g, "")) + "." } : null; }
/** 20 Dec 2026 (Tate: "make the back end ai receptionist better"): each lookup went back to GHL for six weeks of free times (2 to 8 seconds of
 *  silence on the call), and a caller asking about several days got one lookup per day. A class's free times are now kept for 60 seconds,
 *  so the next question in the same call answers at once. A booking, a move and a rebook always read GHL fresh. An incomplete answer is never kept. */
type Slots = { ok: boolean; failed?: number; days?: { ymd: string; slots: { iso: string; cal: string }[] }[] };
async function slotsQuick(ids: string[], fresh: boolean): Promise<Slots> {
  const k = "voice_slots_" + [...ids].sort().join(",").slice(0, 180);
  if (!fresh) { const hit = (await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '60 seconds'`)[0]; if (hit) return hit.data as Slots; }
  const r = await slotsFor(ids) as Slots;
  if (r.ok && !r.failed) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(r as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  return r;
}
async function freeTimes(cal: Cal, day: unknown, fresh = false) {
  const [r, off] = await Promise.all([slotsQuick(cal.ids, fresh), closed(cal.loc)]) as [Slots, Record<string, string>];
  const want = dayWanted(day), wd = (y: string) => new Date(y + "T12:00:00Z").getUTCDay();
  const days = (r.days ?? []).filter((d) => !off[d.ymd]).filter((d) => want.weekend ? [0, 6].includes(wd(d.ymd)) : want.ymd ? d.ymd === want.ymd : want.dow != null ? new Date(d.ymd + "T12:00:00Z").getUTCDay() === want.dow : true);
  const soonest = Date.now() + 60 * 60000; // 21 Dec 2026 (Tate): at least an hour's notice, so the instructor knows and the text lands in time
  const seen = new Set<number>(); // a class with two GHL calendars can list the same time twice
  const list = days.flatMap((d) => d.slots.filter((x) => breakOn(cal.loc, d.ymd, sydHour(x.iso))).map((x) => ({ iso: x.iso, cal: x.cal, when: tlabel(x.iso) }))).filter((x) => { const k = new Date(x.iso).getTime(); if (k < soonest || seen.has(k)) return false; seen.add(k); return true; });
  return Object.assign(list, { failed: !!r.failed });
}
/** GHL would not give the whole calendar: never say "no times" or "that time isn't free" from half a list. */
const BUSY = { ok: false, cannot_check: true, say: "I can't see the calendar just now. Try once more in a moment; if it still doesn't work, offer a callback. Don't say there are no times." };
/** The time the caller chose: the slot value we gave, or a date and a time ("2026-12-22", "4:30pm"), or "Tuesday 4:30". */
function matchTime(list: { iso: string; cal: string; when: string }[], b: Row) {
  const slot = s(b.slot); if (slot) { const t = new Date(slot).getTime(); const hit = list.find((x) => new Date(x.iso).getTime() === t); if (hit) return hit; if (/^\d{4}-\d{2}-\d{2}T/.test(slot)) return null; } // a slot that is not free is never swapped for another time
  const tm = s(b.time || slot).toLowerCase().match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/); if (!tm) return null;
  let h = Number(tm[1]); const mi = Number(tm[2] ?? 0); if (tm[3] === "pm" && h < 12) h += 12; if (tm[3] === "am" && h === 12) h = 0; if (!tm[3] && h < 8) h += 12; // classes run 8am to 8:30pm
  const want = dayWanted(b.date || b.day || slot);
  return list.find((x) => { const d = new Date(x.iso), p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((q) => [q.type, q.value]));
    if (Number(p.hour) % 24 !== h || Number(p.minute) !== mi) return false;
    return want.ymd ? ymd(d) === want.ymd : want.dow != null ? DOW[new Date(ymd(d) + "T12:00:00Z").getUTCDay()] === DOW[want.dow] : true; }) ?? null;
}

// ---- the actions -------------------------------------------------------------------------------------------------------------
async function classes(b: Row) {
  const all = await receptionistCalendars(), sc = school(b.school || b.location), ageM = months(b.age || b.child_age);
  if (!sc) return { ok: false, say: "Which of our schools suits you best: " + sayList(SCHOOLS) + "?" };
  const here = all.filter((c) => c.loc === sc), ok = fits(here, b.age || b.child_age);
  if (!ok.length || (ageM != null && !mainClass(here, b.age || b.child_age))) return { ...noClass(all, sc, "", b.age || b.child_age), school: sc, classes: ok.map((c) => c.cls) };
  const names = ok.map((c) => c.cls);
  return { ok: true, school: sc, classes: names, say: (ageM == null ? "Classes at " + sc + ": " : "At " + sc + " the best class is " + names[0] + (names.length > 1 ? "; they could also try " + sayList(names.slice(1)) : "") + ".") + (ageM == null ? sayList(names) + "." : "") };
}
/** 20 Dec 2026: a stretch of days in "day": "between Christmas and New Year", "29 December to 4 January", "next week", "next two weeks",
 *  "the school holidays". Null for one day (the usual lookup). */
const NAMED: [RegExp, string][] = [[/christmas eve|xmas eve/g, "24 december"], [/boxing day/g, "26 december"], [/christmas( day)?|xmas( day)?/g, "25 december"],
  [/new year'?s eve/g, "31 december"], [/new year'?s( day)?|new year/g, "1 january"]];
function dayRange(x: unknown): { from: string; to: string } | null {
  let t = s(x).toLowerCase().replace(/[’']/g, "'"); if (!t) return null;
  const today = ymd(new Date()), plus = (n: number) => ymd(new Date(Date.now() + n * 864e5));
  if (/school holiday|holidays|summer break|over the break|next (few|couple of) weeks|next month/.test(t)) return { from: today, to: plus(41) };
  if (/next (two|2) weeks|fortnight/.test(t)) return { from: today, to: plus(13) };
  if (/next week/.test(t)) { const dow = new Date(today + "T12:00:00Z").getUTCDay(), mon = (8 - dow) % 7 || 7; return { from: plus(mon), to: plus(mon + 6) }; }
  if (/this week/.test(t)) { const dow = new Date(today + "T12:00:00Z").getUTCDay(); return { from: today, to: plus(dow === 0 ? 0 : 7 - dow) }; }
  for (const [re, v] of NAMED) t = t.replace(re, v);
  const m = /(?:between|from)?\s*(.+?)\s+(?:and|to|until|till|through|-|–)\s+(.+)/.exec(t); if (!m) return null;
  let a = m[1].trim(); const z = m[2].trim(), mon = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/.exec(z);
  if (/^\d{1,2}(st|nd|rd|th)?$/.test(a) && mon) a += " " + mon[0]; // "29 to 31 December"
  const A = dayWanted(a).ymd, Z = dayWanted(z).ymd; if (!A || !Z) return null;
  return { from: A, to: Z >= A ? Z : String(Number(Z.slice(0, 4)) + 1) + Z.slice(4) };
}
const ALL = /\b(all|any|every|each|anywhere|whichever|either|other|nearest|closest)\b/i;
/** 20 Dec 2026: which days have free trial times over a stretch of days, at one school or every school, in one lookup (it took one call
 *  per school per day: 100 calls for one caller on 17 Dec). Closed days in the stretch are named. */
async function timesSpan(b: Row, scs: string[], r: { from: string; to: string }, off: Record<string, string>) {
  const age = b.age || b.child_age, cls = b.class || b.program;
  if (!s(age) && !s(cls)) return { ok: false, say: "How old is the student, or which class are they after?" };
  const all = await receptionistCalendars(), last = ymd(new Date(Date.now() + 41 * 864e5)), to = r.to > last ? last : r.to;
  const hm = (iso: string) => AU({ timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).replace(/\s/g, " ").toLowerCase();
  const per = await Promise.all(scs.map(async (sc) => {
    const cal = pick(all.filter((c) => c.loc === sc), cls, age); if (!cal) return { sc, cls: "", days: [] as { y: string; first: string; last: string; n: number }[], none: true, failed: false, slots: [] as { iso: string; when: string }[] };
    const list = (await freeTimes(cal, "")), inside = list.filter((x) => { const y = ymd(new Date(x.iso)); return y >= r.from && y <= to; });
    const byDay = new Map<string, typeof inside>(); inside.forEach((x) => { const y = ymd(new Date(x.iso)); byDay.set(y, [...(byDay.get(y) ?? []), x]); });
    return { sc, cls: cal.cls, none: false, failed: list.failed, slots: inside, days: [...byDay].map(([y, xs]) => ({ y, first: hm(xs[0].iso), last: hm(xs[xs.length - 1].iso), n: xs.length })) };
  }));
  if (per.every((p) => p.failed && !p.days.length)) return BUSY;
  const shutDays = Object.keys(off).filter((d) => d >= r.from && d <= r.to).sort(), shutSay = shutDays.length ? "We're closed on " + sayList(shutDays.map((d) => dlabel(d) + (/^closed$/i.test(off[d]) ? "" : " (" + off[d].replace(/\s*\([^)]*\)/g, "") + ")"))).replace(/ or ([^,]*)$/, " and $1") + ". " : "";
  const line = (p: typeof per[0]) => p.none ? p.sc + " doesn't run that class" : p.failed && !p.days.length ? p.sc + ": couldn't check just now" : !p.days.length ? p.sc + ": no free times then" :
    p.sc + (scs.length > 1 ? "" : " " + p.cls) + ": " + sayList(p.days.map((d) => dlabel(d.y) + (d.n > 1 ? " (" + d.first + " to " + d.last + ")" : " at " + d.first))).replace(/ or ([^,]*)$/, " and $1");
  const cname = per.find((p) => p.cls)?.cls ?? "";
  const say = shutSay + (scs.length > 1 && cname ? "Free " + cname.replace(/\s*\([^)]*\)/g, "") + " trial times: " : "Free trial times: ") + per.map(line).join(". ") + "." +
    (r.to > last ? " Trial times only open six weeks ahead, so nothing after " + dlabel(last) + " can be booked yet." : "") + " Which day and time suits?";
  return { ok: true, span: { from: r.from, to }, closed_days: shutDays.map((d) => dlabel(d) + " (" + off[d] + ")"),
    schools: per.map((p) => ({ school: p.sc, class: p.cls, days: p.days.map((d) => ({ day: dlabel(d.y), first: d.first, last: d.last, times: d.n })) })),
    times: per.flatMap((p) => p.slots.slice(0, 40).map((x) => ({ school: p.sc, class: p.cls, when: x.when, slot: x.iso }))).slice(0, 120),
    say, note: "times has every free time in the stretch with its school; book with that school and slot." };
}
async function times(b: Row) {
  const off = await closed(school(b.school || b.location)), span = dayRange(b.day || b.date), anyWhere = ALL.test(s(b.school || b.location)) || (!s(b.school || b.location) && !!span);
  if (span || anyWhere) { const one = school(b.school || b.location); // a stretch of days, or every school: one answer
    if (span || !one) return await timesSpan(b, one && !anyWhere ? [one] : SCHOOLS, span ?? (dayWanted(b.day || b.date).ymd ? { from: dayWanted(b.day || b.date).ymd!, to: dayWanted(b.day || b.date).ymd! } : { from: ymd(new Date()), to: ymd(new Date(Date.now() + 6 * 864e5)) }), off); }
  const no = shut(off, b.day || b.date); // closed that day: say so first, whatever else is missing
  const soon = Object.keys(off).filter((d) => d >= ymd(new Date()) && d <= ymd(new Date(Date.now() + 42 * 864e5))).sort().map((d) => dlabel(d) + " (" + off[d] + ")");
  const sc = school(b.school || b.location); if (no && (!sc || !(s(b.age || b.child_age) || s(b.class || b.program)))) return { ok: true, closed: true, closed_days: soon, say: no.say + " All of our schools are closed that day." };
  if (!sc) return { ok: false, say: "Which school: " + sayList(SCHOOLS) + "?" };
  const all = await receptionistCalendars(), cal = pick(all.filter((c) => c.loc === sc), b.class || b.program, b.age || b.child_age);
  if (!cal) return { ...noClass(all, sc, b.class || b.program, b.age || b.child_age), school: sc };
  if (no) { const next = (await freeTimes(cal, "")).filter((x) => ymd(new Date(x.iso)) > no.ymd).slice(0, 3);
    return { ok: true, closed: true, school: sc, class: cal.cls, times: next.map((x) => ({ when: x.when, slot: x.iso })), closed_days: soon, say: no.say + (next.length ? " The next times after that for " + cal.cls + " at " + sc + " are " + sayList(next.map((x) => x.when)) + "." : "") }; }
  const list = await freeTimes(cal, b.day || b.date);
  if (list.failed && (!list.length || !dayWanted(b.day || b.date).ymd)) return { ...BUSY, school: sc, class: cal.cls };
  if (!list.length) return { ok: true, school: sc, class: cal.cls, times: [], closed_days: soon, say: "There are no free trial times for " + cal.cls + " at " + sc + (s(b.day || b.date) ? " on that day" : " in the next six weeks") + ". Offer another day, or a team member will call." };
  // A day they asked for: every time on the first such day. No day: every time over the next seven days.
  // 17 Dec 2026 (Mark's test call): it used to give only the next four times, which cut Saturday off after 8:40, so the agent said there
  // was nothing later. Days are now always whole; "say" offers a few and the full list is in "times".
  const want = dayWanted(b.day || b.date), asked = !!(want.ymd || want.dow != null || want.weekend), { top, few, until } = wholeDays(list, asked, !!want.weekend, ymd);
  const all7 = top.map((x) => ({ when: x.when, slot: x.iso }));
  // "Thursday", and the next one or two are closed days: say so, or the date jumps weeks without a reason
  const gone = want.dow != null ? Object.keys(off).sort().filter((d) => d >= ymd(new Date()) && d < ymd(new Date(top[0].iso)) && new Date(d + "T12:00:00Z").getUTCDay() === want.dow) : [];
  if (asked) return { ok: true, school: sc, class: cal.cls, times: all7, closed_days: soon, say: (gone.length ? "We're closed on " + sayList(gone.map(dlabel)).replace(/ or ([^,]*)$/, " and $1") + ". " : "") + cal.cls + " at " + sc + ": the free times are " + sayList(top.map((x) => x.when)) + "." };
  const dow = (iso: string) => AU({ timeZone: TZ, weekday: "long" }).format(new Date(iso)), days = [...new Set(top.map((x) => dow(x.iso)))];
  return { ok: true, school: sc, class: cal.cls, times: all7, say: cal.cls + " at " + sc + " has free times on " + sayList(days).replace(/ or ([^,]*)$/, " and $1") + ". The first few are " + sayList(few.map((x) => x.when)) + ", and there are more. Which day and time of day suits?",
    closed_days: soon, note: "times is every free time up to " + until + ". If they ask for earlier, later or another day, look through times before you answer, and never say there is nothing else unless times shows that. For dates after that, call this action again with the day." };
}
function whyCat(text: string, opts: string[]) {
  const t = text.toLowerCase(), m: [RegExp, string][] = [[/confiden|shy/, "Confidence"], [/focus|discipline|listen|behav|adhd/, "Discipline and focus"], [/fit|energy|active|exercise|weight/, "Fitness and energy"],
    [/bull|safe/, "Bullying or feeling safe"], [/self.?def|protect/, "Self-defence"], [/friend|social/, "Social skills and friends"], [/asked|wants to try|interested|keen/, "They asked to try it"]];
  const hit = m.find(([re]) => re.test(t))?.[1] ?? (t ? "Something else" : ""); return opts.includes(hit) ? hit : "";
}
async function book(b: Row) {
  const sc = school(b.school || b.location); if (!sc) return { ok: false, say: "Which school: " + sayList(SCHOOLS) + "?" };
  const ageM = months(b.child_age || b.age), all = await receptionistCalendars(), cal = pick(all.filter((c) => c.loc === sc), b.class || b.program, b.child_age || b.age);
  if (!cal) return { ...noClass(all, sc, b.class || b.program, b.child_age || b.age), school: sc };
  const first = s(b.parent_first_name || b.first_name || b.first), last = s(b.parent_last_name || b.last_name || b.last), phone = s(b.mobile || b.phone);
  const kid = s(b.child_name || b.student_name) || (ageM != null && ageM >= 18 * 12 ? (first + " " + last).trim() : ""), kid2 = s(b.child2_name);
  // 21 Dec 2026 (Tate): "The trial booked as Parent: Tate Tate". Kate knew the first name from the caller ID and copied it into the surname. A surname is now needed, and never the first name again.
  if (first && (!last || last.toLowerCase() === first.toLowerCase() || /^(not given|unknown|n\/?a|none)$/i.test(last))) return { ok: false, need_last_name: true, say: "Before I can book, ask for the parent's surname" + (last ? " (" + last + " is their first name, so don't use it)" : "") + ". Ask: \"And what's your surname?\" Use exactly what they say, then book again." };
  const miss = [!first && "the parent's first name", !goodPhone(phone, true) && (phone ? "the full mobile number, all ten digits, as the one I have doesn't look right" : "a mobile number"), !kid && "the student's name"].filter(Boolean) as string[];
  if (miss.length) return { ok: false, say: "Before I can book, I need " + sayList(miss) + "." };
  const list = await freeTimes(cal, "", true), hit = matchTime(list, b), no = hit ? null : shut(await closed(sc), s(b.slot) || b.date || b.day);
  if (!hit && !no && list.failed) return { ...BUSY, school: sc, class: cal.cls };
  if (no) return { ok: false, closed: true, say: no.say + " The next free times are " + sayList(list.filter((x) => ymd(new Date(x.iso)) > no.ymd).slice(0, 3).map((x) => x.when)) + "." };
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
  if (isMissed(b)) await missedClose(phone, "the AI booked a trial").catch((e) => console.log("missed close: " + e));
  return { ok: true, booked: true, ...plan, say: "Booked: " + plan.kids + ", " + cal.cls + " at " + sc + " on " + hit.when + ". A text with the details is on its way." };
}

/** 16 Dec 2026 (Tate): every callback the receptionist promises goes on My Day ("Calls to return") until someone calls or texts them back.
 *  Always on (test mode or not): it only tells the team; nothing is sent to the family. */
/** 21 Dec 2026 (Tate): the callback text, not waited for (Kate is mid-sentence). */
function bgText(name: string, mobile: string) {
  const p = import("../_shared/voicecbtext.ts").then((T) => T.cbText(name, mobile)).then((r) => { if (r && !/^already/.test(r)) console.log("callback text: " + r.slice(0, 80)); }).catch((e) => console.log("callback text: " + String(e).slice(0, 120)));
  (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(p);
}
async function callback(b: Row) {
  const name = s(b.name || b.caller_name || [b.parent_first_name || b.first_name, b.parent_last_name || b.last_name].filter(Boolean).join(" ")).slice(0, 80).replace(/^(name )?(not given|unknown|not provided)$/i, "");
  const mobile = s(b.mobile || b.phone).slice(0, 30), d = mobile.replace(/\D/g, "");
  const okNum = goodPhone(mobile), miss = isMissed(b), stage = miss ? missedStage(b.topic) : "final";
  if (miss && stage !== "final") { // 18 Dec 2026 (Tate): the missed call agent saves the call before it tries to help, and clears it once it has
    if (!okNum) return stage === "first" ? { ok: false, say: "Their number didn't come through. Ask for the best number to reach them on, then save it again." } : { ok: true, say: "Finish the call." };
    if (stage === "solved") { await missedClose(mobile, "the AI sorted it"); return { ok: true, saved: true, callback: false, say: "Saved. Nobody needs to call back, so don't promise a call. Check if there is anything else, then finish." }; }
    await missedSave({ name, mobile, school: school(b.school || b.location), topic: s(b.details || b.notes), students: s(b.students || b.child_name).slice(0, 120), details: s(b.details || b.notes).slice(0, 600) }, true);
    return { ok: true, saved: true, say: "Saved. Don't mention this to them. Now try to help." };
  }
  const person = miss && wantsPerson(b.topic) && !/link/i.test(s(b.topic)); // a person wanted: the number is enough
  if ((!name && !person) || !okNum) return { ok: false, say: "Before I finish, I need " + [!name && "your name", !okNum && (d ? "the full number to call you on, as the one I have doesn't look right" : "the best mobile number to call you on")].filter(Boolean).join(" and ") + "." };
  const k = callTopic(b.topic || b.reason_type), topic = k.topic;
  const sc = school(b.school || b.location), details = s(b.details || b.notes || b.reason || b.message).slice(0, 600), students = s(b.students || b.child_name).slice(0, 120);
  if (/link/i.test(s(b.topic))) { // 17 Dec 2026 (Tate): text them the booking page; staff only hear about it if that didn't work
    if (!goodPhone(mobile, true)) return { ok: false, say: "I need a mobile number to text the link to." };
    const l = await sendLink(name, mobile, s(b.topic) + " " + s(b.details || b.notes), s(b.days) || s(b.details || b.notes));
    if (l.which) return { ok: false, say: "Ask which one they want the link for: " + sayList(l.which) + "." };
    if (l.sent && miss) await missedClose(mobile, "the AI texted the booking link");
    if (l.sent) return { ok: true, saved: true, callback: false, link: l.event, say: "Texted. The link for the " + l.event + " is on its way to " + mobile + ". " + (l.days?.length ? "The page opens with " + sayList(l.days).replace(/ or ([^,]*)$/, " and $1") + " already picked. " : /camp/i.test(l.event ?? "") ? "They pick their days on the page. " : "") + (l.left?.length ? "Not available, so left out: " + l.left.join(", ") + ". " : "") + "Their place is confirmed once they've paid online. Nobody needs to call back." };
    console.log("booking link not sent: " + l.why);
    if (l.had) { if (miss) await missedClose(mobile, "already has the booking link");
      return { ok: true, saved: true, callback: false, say: "Not sent again: they have already been texted booking links today. Say the link is in the texts from us today, and they can add or change days on that page. Don't promise another text or a call, unless they can't find it: then use this again with the topic event." }; }
  }
  if (k.status === "note") { // an absence: nobody needs to ring back
    if (miss) await missedClose(mobile, "absence noted by the AI");
    await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details, status) values (${name}, ${mobile}, ${sc}, ${topic}, ${students}, ${details}, 'note')`;
    return { ok: true, saved: true, callback: false, say: "Done. It's noted" + (students ? " for " + students : "") + ". Nobody needs to call back, so don't promise a call." };
  }
  // 2 Jan 2027 (Tate, after the 8:33 call): this agent only answers because the desk just rang out, so trying the same phones again a minute later
  // rarely works and the caller hears "we are unable to answer" twice. Offer it only when it matters now: urgent (injury, complaint, upset, unsafe,
  // refund, legal) or they asked for a person. Everything else is a callback.
  const retry = person || topic === "urgent";
  if (miss) { const on = s(b.connect) === "1" && retry ? staffOn(async () => { const C = await import("../_shared/clockin.ts"), [a, b2] = await Promise.all([C.adminOn(PHONES_AT), C.adminOn("Sydenham").catch(() => ({ people: [], errors: [] }))]); return { ...a, people: [...a.people, ...b2.people] }; }) /* 27 Dec 2026: the Sydenham phone counts too */ : null, busy = on ? phonesBusy(mobile, async () => (await import("../_shared/texts.ts")).callProbe()) : null; // looked up while the call is being saved
    await missedSave({ name, mobile, school: sc, topic: person ? details : s(b.topic || b.reason_type), students, details: details || (person ? "Wants to talk to a person. Didn't say what about." : "") }, false); // a person wanted: the card is sorted by what they said it's about
    // Only the script that has the transfer asks for it (connect=1 on its URL)
    const first = name.split(" ")[0] || "them", go = on ? await connectOffer(mobile, await on, await busy ?? 0).catch(() => "nobody" as const) : "";
    if (go !== "offer") bgText(name, mobile); // 21 Dec 2026 (Tate): a call is promised, so one text saying the message got through (voicecbtext.ts)
    if (go === "offer") return { ok: true, saved: true, urgent: true, connect: true, say: "Saved as urgent, so nothing is lost. Now ask: \"Would you like me to see if a staff member is available now?\" If they say yes, use Connect to staff. If they say no, tell them a team member will call " + first + " back on " + mobile + " as soon as they can. Don't promise a time, and don't say anyone is available." };
    if (go && person) return { ok: true, saved: true, urgent: true, connect: false, say: (go === "tried" ? "Saved. The phones were tried just now, so don't try them again. Tell them sorry, nobody is able to answer at this time" : go === "busy" ? "Saved. The team are on other calls right now, so don't offer to connect them. Tell them so" : "Saved. No staff are on the phones right now. Tell them so, kindly") + ", and that someone will call them back as soon as they can. If they haven't given their name or said what it's about, ask once, so the team is ready, then use this again with the real topic and those details. If they'd rather not say, that's fine: finish the call." };
    if (go) return { ok: true, saved: true, urgent: true, connect: false, say: "Done. It's marked urgent with everything they told you. " + (go === "tried" ? "The phones were tried just now, so don't try them again. " : go === "busy" ? "The team are on other calls right now, so don't offer to connect them. " : "No staff are on the phones right now, so don't offer to connect them. ") + "Tell them a team member will call " + first + " back on " + mobile + " as soon as they can. Don't promise a time." };
    return { ok: true, saved: true, urgent: true, say: "Done. It's marked urgent with everything they told you. A team member will call " + name.split(" ")[0] + " back on " + mobile + " as soon as they can. Don't promise a time." }; }
  const dup = await sql`select id from ama_os.callbacks where status = 'open' and source <> ${MISSED} and right(regexp_replace(mobile, '\\D', '', 'g'), 9) = ${d.slice(-9)} and at > now() - interval '2 hours'`;
  if (dup.length) await sql`update ama_os.callbacks set details = trim(both ' ' from coalesce(details, '') || ' | ' || ${details}), topic = case when topic = 'other' or ${topic}::text = 'urgent' then ${topic}::text else topic end where id = ${dup[0].id}`;
  else await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details) values (${name}, ${mobile}, ${sc}, ${topic}, ${students}, ${details})`;
  bgText(name, mobile);
  return { ok: true, saved: true, say: "Done. A team member will call " + name.split(" ")[0] + " back on " + mobile + "." };
}

/** 17 Dec 2026 (Tate): find, move or cancel the caller's own trial. No text is sent for a move or a cancellation, so the agent must not promise one. */
/** 21 Dec 2026 (Tate): the current members with this mobile: "Leo (Dragons, Marrickville)". */
async function memberKids(mobile: string): Promise<string[]> {
  const d = mobile.replace(/\D/g, "").slice(-9); if (d.length !== 9) return [];
  try { const r = await sql`select data->>'Student' as st, data->>'Groups' as g, data->>'School' as sc from ama_os.mirror where source = 'EFC live' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${d} limit 6`;
    return r.map((x) => s(x.st).split(/\s+/)[0] + " (" + [s(x.g).split(",")[0].trim(), s(x.sc)].filter(Boolean).join(", ") + ")").filter((x) => !/^\s*\(/.test(x)); } catch (e) { console.log("member check: " + e); return []; }
}
/** 2 Jan 2027 (Tate, after Ralph's 8:33 call: "how many classes does Luna have left, we cancelled"): a cancellation on this mobile (hub Cancellations),
 *  with the last class date, so Kate can answer instead of taking a callback. Only for the caller's own number. Nothing about fees, payments or refunds. */
async function cancelNote(mobile: string): Promise<string> {
  const d = mobile.replace(/\D/g, "").slice(-9); if (d.length !== 9) return "";
  try {
    const r = await sql`select data->>'Students' as st, data->>'Trains at' as sc, data->>'Status' as stt, data->>'Last class' as lc from ama_os.mirror where source = 'Cancellations'
      and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${d} order by coalesce(data->>'Logged at', '') desc limit 3`;
    const x = r.find((y) => !/withdrawn|saved|stayed|declined|closed|cancelled by/i.test(s(y.stt)) && Date.parse(s(y.lc)));
    if (!x) return "";
    const t = Date.parse(s(x.lc)), open = t + 864e5 > Date.now(); // the last class day isn't over yet
    const day = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "long", day: "numeric", month: "long" }).format(new Date(t));
    const who = s(x.st).split(/\s*,\s*/).map((n) => n.split(/\s+/)[0]).filter(Boolean), names = who.length > 1 ? who.slice(0, -1).join(", ") + " and " + who.at(-1) : who[0] || "the student";
    return open
      ? "This number has a membership cancellation" + (s(x.sc) ? " at " + s(x.sc) : "") + " for " + names + ". The last class is " + day + ": they can keep coming to their usual classes until then, and that day is the last one. If they ask how many classes are left, give that date and say any of their usual classes before it count. Don't talk about fees, payments or refunds: for those, or to change the date, offer a callback. "
      : "This number had a membership cancellation for " + names + "; the last class was " + day + ". For anything about it, offer a callback. ";
  } catch (e) { console.log("cancel note: " + e); return ""; }
}
/** 21 Dec 2026 (Tate): a member family asks when their child can do a class next. Only once the caller has said the child's name. */
const hm12 = (t: string) => { const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
async function kidClasses(mobile: string, name: string, day: unknown): Promise<Row | null> {
  const kids = await kidsNamed(mobile, name).catch(() => []); if (!kids.length) return null;
  const k = kids[0], off = await closed(k.school), grp = k.groups[0] ?? "";
  if (!k.school || !k.groups.length) return { ok: false, member: true, say: "I can't see which class " + k.first + " is in. Offer a callback so the team can check." };
  const list = await nextClasses(k, (d, t) => !off[d] && breakOn(k.school, d, Number(t.slice(0, 2))));
  if (list === null) return { ok: false, member: true, cannot_check: true, say: "I can't see the class timetable just now. Offer a callback so the team can tell them." };
  const w = dayWanted(day), pickDay = (d: string) => w.ymd ? d === w.ymd : w.dow != null ? new Date(d + "T12:00:00Z").getUTCDay() === w.dow : w.weekend ? [0, 6].includes(new Date(d + "T12:00:00Z").getUTCDay()) : true;
  const hit = list.filter((x) => pickDay(x.day)), use = hit.length ? hit : list;
  if (!use.length) return { ok: true, member: true, student: k.first, school: k.school, group: grp, say: "I can't see any " + grp + " classes for " + k.first + " at " + k.school + " in the next three weeks. Offer a callback so the team can check." };
  const days: string[] = []; for (const x of use) if (!days.includes(x.day)) days.push(x.day);
  const say = days.slice(0, 3).map((d) => dlabel(d) + ": " + use.filter((x) => x.day === d).map((x) => x.name + " at " + hm12(x.start)).join(", ")).join("; ");
  const why = (s(day) && !hit.length) ? "There are no " + grp + " classes for " + k.first + " at " + k.school + " then. " : "";
  return { ok: true, member: true, student: k.first, school: k.school, group: grp, classes: use.slice(0, 12).map((x) => ({ day: dlabel(x.day), time: hm12(x.start), class: x.name })),
    say: why + "The next " + grp + " classes for " + k.first + " at " + k.school + " are " + say + ". Read out the first one or two, and more only if they ask." };
}
/** 22 Dec 2026 (security review H6): the number the caller SAYS can be anyone's. Family details (children's names, their classes) and changes
 *  to a trial need the number the call really came from: the GHL action passes it as caller_phone (from {{contact.phone}}), and it must
 *  match. Without it Kate still finds a trial and books new ones, and offers a callback for the rest. */
const callerOk = (b: Row, mobile: string) => { const c = s(b.caller_phone || b.from_number || b.contact_phone).replace(/\D/g, "").slice(-9);
  return c.length === 9 && c === mobile.replace(/\D/g, "").slice(-9); };
const NEED_ID = { ok: false, need_callback: true, say: "For privacy I can only do that when you're calling from the mobile on the booking. I'll ask the team to call you back on that number." };
async function mytrial(b: Row) {
  const mobile = s(b.mobile || b.phone), what = s(b.change || b.op).toLowerCase(), name = s(b.name), sure = callerOk(b, mobile);
  if (!goodPhone(mobile)) return { ok: false, say: "What's the mobile number the trial is booked under?" };
  // 21 Dec 2026 (Tate): with just the number (start of a call), also whether it belongs to a current member family (EFC, the "EFC live" list)
  const [all, kids] = await Promise.all([comingTrials(mobile), !name && !what && sure ? memberKids(mobile) : Promise.resolve([] as string[])]);
  const fam = kids.length ? "This number belongs to a current member family (" + sayList(kids).replace(/ or ([^,]*)$/, " and $1") + "). Treat them as a member: don't ask trial questions unless they want a trial for someone new. Ask how you can help with their classes or membership. If they ask when a child can come to class next, use \"My trial\" again with the child\u2019s first name. Don't read out a student's name, class or school until they have said it themselves. " : "";
  // 21 Dec 2026 (Tate): a member parent asking when their child can do a class: the child's name, no trial under it.
  if (name && !/move|change|resched|cancel/.test(what) && !named(all, name).length) { if (!sure) return NEED_ID; const kc = await kidClasses(mobile, name, b.day || b.time); if (kc) return kc; }
  const cn = !all.length && !what && sure ? await cancelNote(mobile) : "";
  if (!all.length) return kids.length ? { ok: true, found: false, member: true, say: fam + cn + "There is no trial booked under this number." } : cn ? { ok: true, found: false, member: false, cancelling: true, say: cn + "There is no trial booked under this number. Don't ask trial questions." } : { ok: true, found: false, member: false, say: "I can't see a trial coming up under that number. It may be under a different number, or a team member can call to check." };
  if (!name) return { ok: true, found: true, need_name: true, member: kids.length > 0, say: fam + "I can see a trial booking under that number. If they ask about it, ask for the student's first name." };
  const mine = named(all, name);
  if (!mine.length) return { ok: false, need_name: true, say: "That name doesn't match the booking under that number. Could you spell the student's first name? Otherwise a team member will call." };
  const tell = (t: typeof mine[0]) => (t.student || "the") + (t.student ? "'s " : " ") + t.cls.replace(/\s*\([^)]*\)/g, "") + " trial at " + t.loc + " on " + tlabel(t.iso);
  const list = mine.map((t) => ({ trial: t.id, student: t.student, class: t.cls, school: t.loc, when: tlabel(t.iso) }));
  if (!/move|change|resched|cancel/.test(what)) return { ok: true, found: true, parent_first_name: mine[0].parent, trials: list, say: "I can see " + sayList(mine.slice(0, 3).map(tell)).replace(/ or ([^,]*)$/, " and $1") + "." };
  if (!sure) return NEED_ID; // H6: moving or cancelling needs the real caller ID
  const t = s(b.trial) ? mine.find((x) => x.id === s(b.trial)) : mine.length === 1 ? mine[0] : undefined;
  if (!t) return { ok: false, trials: list, say: "Which one: " + sayList(mine.slice(0, 4).map(tell)) + "?" };
  if (t.multi) return { ok: false, say: "That one is part of a trial program, so a team member will call to change it." };
  const on = (await sql`select value from ama_os.settings where key = 'voice_change'`)[0]?.value === "on", was = tlabel(t.iso);
  const plan = { kids: t.student, parent: t.parent, school: t.loc, class: t.cls, when: was };
  const clear = () => sql`delete from ama_os.cache where key like 'ghl_trial_events%'`.catch(() => {});
  if (/cancel/.test(what)) {
    if (!on) return { ok: true, test: true, ...plan, say: "Test mode, nothing was changed. It would cancel " + tell(t) + "." };
    const r = await cancelTrial(t, was, s(b.reason).slice(0, 300)); if (!r.ok) return { ok: false, error: s((r as Row).error), say: "I couldn't cancel it just now. A team member will call to sort it out." };
    await clear(); return { ok: true, cancelled: true, ...plan, say: "Done. " + tell(t).replace(/^the /, "The ") + " is cancelled." };
  }
  const sc = school(b.school) || t.loc, cals = await receptionistCalendars(), here = cals.filter((c) => c.loc === sc);
  const cal = here.find((c) => norm(c.cls) === norm(s(b.class) || t.cls)) ?? pick(here, s(b.class) || t.cls, "");
  if (!cal) return { ...noClass(cals, sc, s(b.class) || t.cls, ""), school: sc };
  const got = await freeTimes(cal, "", true), free = got.filter((x) => !(sc === t.loc && new Date(x.iso).getTime() === new Date(t.iso).getTime()));
  if (!s(b.slot) && !s(b.time)) return { ok: false, need_time: true, school: sc, class: cal.cls, say: "Which day would suit instead? Use Find trial times for " + cal.cls + " at " + sc + ", then move it to the time they pick." };
  const hit = matchTime(free, b); if (!hit && got.failed) return BUSY; if (!hit) return { ok: false, say: "That time isn't free for " + cal.cls + " at " + sc + ". The next free times are " + sayList(free.slice(0, 3).map((x) => x.when)) + "." };
  const to = { ...plan, school: sc, class: cal.cls, when: hit.when, was };
  if (!on) return { ok: true, test: true, ...to, say: "Test mode, nothing was changed. It would move " + tell(t) + " to " + hit.when + " at " + sc + "." };
  const r = await trialMove({ name: WHO }, { eventId: t.id, calendarId: hit.cal, slot: hit.iso, was }, async (tab, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${tab}, ${id}, ${kc}, 'set', ${sql.json(f as never)}, ${WHO})`; }) as Row;
  if (!r.ok) return { ok: false, error: s(r.error), say: "I couldn't move it just now. A team member will call to sort it out." };
  await clear(); return { ok: true, moved: true, ...to, say: "Done. " + (t.student || "The trial") + " is now in " + cal.cls.replace(/\s*\([^)]*\)/g, "") + " at " + sc + " on " + hit.when + "." };
}

/** 17 Dec 2026 (Tate): the outbound agent's three actions, for a call about a missed trial. */
const myMissed = async (b: Row) => { const n = d9(b.mobile || b.phone); return n.length === 9 ? (await missedRows()).find((m) => d9(m.mobile) === n) : undefined; };
const plain = (cls: string) => cls.replace(/\s*\([^)]*\)/g, "");
async function missed(b: Row) {
  const m = await myMissed(b); if (!m) return { ok: true, found: false, say: "There is no missed trial to rebook for this number. Apologise for the bother, thank them and end the call." };
  const coming = await comingTrials(m.mobile); if (coming.length) return { ok: true, found: false, already_booked: true, say: "They already have a trial booked on " + tlabel(coming[0].iso) + ". Say we look forward to seeing them, and end the call." };
  return { ok: true, found: true, trial: m.id, student: m.child, school: m.school, class: m.cls, missed_on: dlabel(m.date), say: "Missed trial: " + (m.child || m.parent) + ", " + plain(m.cls) + " at " + m.school + " on " + dlabel(m.date) + ". Use Find trial times with this school and class for new times." };
}
async function rebook(b: Row) {
  const m = await myMissed(b); if (!m) return { ok: false, say: "I can't find the missed trial for this number. Offer a callback." };
  const sc = school(b.school) || m.school, here = (await receptionistCalendars()).filter((c) => c.loc === sc), want = s(b.class) || m.cls;
  const cal = here.find((c) => norm(c.cls) === norm(want)) ?? pick(here, want, ""); if (!cal) return { ok: false, say: sc + " doesn't have " + plain(want) + " trials. Offer " + m.school + ", or a callback." };
  const list = await freeTimes(cal, "", true), hit = matchTime(list, b); if (!hit && list.failed) return BUSY;
  if (!hit) return { ok: false, say: "That time isn't free for " + cal.cls + " at " + sc + ". The next free times are " + sayList(list.slice(0, 3).map((x) => x.when)) + "." };
  const kids = m.child.split(/\s*(?:&|,|\band\b)\s*/i).filter(Boolean), [first, ...rest] = m.parent.split(/\s+/), plan = { trial: m.id, school: sc, class: cal.cls, when: hit.when, kids: kids.join(" and "), parent: m.parent };
  if ((await sql`select value from ama_os.settings where key = 'voice_rebook'`)[0]?.value !== "on") return { ok: true, test: true, ...plan, say: "Test mode, nothing was booked. It would rebook " + (plan.kids || m.parent) + " into " + cal.cls + " at " + sc + " on " + hit.when + "." };
  const r = await trialBook({ name: WHO }, { first, last: rest.join(" "), email: "", phone: m.mobile, source: "AI receptionist (missed trial call)", rebookOf: m.id, why: "", whyCat: "",
    students: (kids.length ? kids : [m.parent]).map((n) => ({ name: n, dob: "", calendarId: hit.cal, slot: hit.iso })), ff: { know: "Rebooked by the AI assistant on a call about a missed trial." } },
    async (t, kc, id, f) => { await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${kc}, 'add', ${sql.json(f as never)}, ${WHO})`; }) as Row;
  if (!r.ok) return { ok: false, dup: !!r.dup, error: s(r.error), say: r.dup ? "They already have a trial booked. A team member will call to confirm it." : "I couldn't finish the booking. Offer a callback." };
  return { ok: true, booked: true, ...plan, say: "Booked: " + (plan.kids || m.parent) + ", " + plain(cal.cls) + " at " + sc + " on " + hit.when + ". A text with the details is on its way." };
}
async function missedresult(b: Row) {
  const m = await myMissed(b), t = s(b.result || b.outcome).toLowerCase();
  const outcome = /stop|don.?t call|do not call|remove|unsub/.test(t) ? "stop" : /wrong/.test(t) ? "wrong number" : /call.?back|later|person/.test(t) ? "wants a callback" : /voicemail|no answer|machine/.test(t) ? "voicemail" : /not interested|^no\b|not now/.test(t) ? "not interested" : /rebook|booked|yes/.test(t) ? "rebooked" : "other";
  return { ok: true, saved: true, outcome, trial: m?.id ?? "", say: outcome === "stop" ? "Done. We won't ring them again about this. Say sorry for the bother and end the call now." : "Done. Thank them and end the call." };
}

/** 17 Dec 2026 (Tate's test call): GHL only hands the agent the fields ticked when the action was last tested, so anything added later (camp,
 *  events_say) never reached her. "say" always does, so the same facts go on the end of it, under the names her script uses. */
/** 20 Dec 2026 (Tate: "add to both AI our closed dates for each location so people can ask that"): the days coming up that this school is closed: the hub's
 *  shared list plus its own Christmas break days, and the days it is open over the break. */
async function closedDays(sc: string | null): Promise<Row> {
  if (!sc) return { closed_say: "Closed days are different at each school. Ask which school, then use this action again with it." };
  const now = ymd(new Date()), end = ymd(new Date(Date.now() + 366 * 864e5)), map = await closed(sc), days = Object.keys(map).filter((d) => d >= now && d <= end).sort();
  if (!Object.values(map).some((v) => v !== "Christmas break")) return { closed_say: "The closed days couldn't be read just now. Don't guess: offer a callback." };
  const year = (d: string) => d.slice(0, 4) !== now.slice(0, 4) ? " " + d.slice(0, 4) : "", open = (BREAK_OPEN[sc] ?? []).filter((d) => d >= now && d < BREAK.back), early = BREAK_EARLY[sc];
  return { closed_say: sc + " is closed on: " + days.map((d) => dlabel(d) + year(d) + (/^closed$/i.test(map[d]) ? "" : " (" + map[d].replace(/\s*\(public holiday\)/i, " public holiday") + ")")).join("; ") + "."
    + (now < BREAK.back ? " Over the Christmas break " + sc + (open.length ? " only has classes on: " + open.map(dlabel).join("; ") + "." : " has no more classes.") + (early && early.days.some((d) => d >= now) ? " " + early.say + "." : "") + " The full timetable is back from " + dlabel(BREAK.back) + "." : "")
    + " On any other date " + sc + " keeps its normal timetable. Other schools have different closed days." };
}
function inSay(o: Row): Row {
  const c = o.camp as { hours: string; open_days: string[]; full_days: string[]; themes: string[] } | undefined;
  return { ...o, say: [s(o.say), "Background, only if they ask. offers_say: " + s(o.offers_say), "events_say: " + s(o.events_say), "closed_say (only the dates they ask about, never the whole list): " + s(o.closed_say), s(o.answers_say),
    c ? "Camp open_days (running, with places): " + c.open_days.join(", ") + ". Camp full_days: " + (c.full_days.join(", ") || "none") + ". Camp themes: " + c.themes.join("; ") + "." : ""].filter(Boolean).join(" ") };
}

/** 18 Dec 2026 (Tate's calls: 5 to 9 seconds of silence on each lookup): GHL rings from America, so this ran there with every query crossing to the
 *  database in Sydney. Started anywhere else, it hands the whole request to a copy in Sydney: one crossing instead of a dozen. */
const HOME = "ap-southeast-2";
async function viaSydney(req: Request, url: URL, body: string) {
  const at = Deno.env.get("SB_REGION") ?? "", base = Deno.env.get("SUPABASE_URL") ?? "";
  if (!at || !base || at === HOME || req.headers.get("x-ama-hop")) return null;
  const h: Record<string, string> = { "content-type": "application/json", "x-region": HOME, "x-ama-hop": "1" }, k = req.headers.get("x-ama-key"); if (k) h["x-ama-key"] = k;
  try { const r = await fetch(base + "/functions/v1/amaos-voice" + url.search, { method: req.method, headers: h, ...(req.method === "POST" ? { body } : {}) }), t = await r.text();
    if (r.status < 500) return new Response(t, { status: r.status, headers: { "content-type": "application/json" } }); console.log("sydney: " + r.status); } catch (e) { console.log("sydney: " + e); }
  return null; // couldn't hand over: do it here, slower (bookings, links and callbacks all check for a double)
}
Deno.serve(async (req) => {
  if (req.method !== "POST" && req.method !== "GET") return json({ ok: false }, 405);
  const url = new URL(req.url);
  const raw = req.method === "POST" ? await req.text() : "", far = await viaSydney(req, url, raw); if (far) return far;
  let b: Row = {}; if (raw) { try { b = JSON.parse(raw) as Row; } catch { b = {}; } }
  for (const [k, v] of url.searchParams) if (k !== "key" && b[k] == null) b[k] = v;
  if ((b.args && typeof b.args === "object")) b = { ...(b.args as Row), ...b }; // some agents wrap the parameters
  const given = req.headers.get("x-ama-key") ?? url.searchParams.get("key") ?? s(b.key);
  if (!given || !same(given, await voiceKey())) return json({ ok: false, error: "Not allowed" }, 401);
  const act = s(url.searchParams.get("act") ?? b.act).toLowerCase(), t0 = Date.now();
  let out: Row;
  try {
    out = act === "classes" ? inSay(Object.assign({}, ...await Promise.all([classes(b), offersFor(school(b.school || b.location)), eventsFor(), closedDays(school(b.school || b.location)), import("../_shared/voiceanswers.ts").then((A) => A.answersFor())])) as Row) : act === "times" ? await times(b) : act === "book" ? await book(b) : act === "callback" ? await callback(b) : act === "mytrial" ? await mytrial(b)
      : act === "missed" ? await missed(b) : act === "rebook" ? await rebook(b) : act === "missedresult" ? await missedresult(b)
      : { ok: false, say: "Unknown action (classes, times, book, mytrial, callback, missed, rebook or missedresult)." };
  } catch (e) { console.log("amaos-voice " + act + ": " + String((e as Error)?.message ?? e)); out = { ok: false, say: "Something went wrong on our side. A team member will call back." }; }
  const keep = { ...b }; delete keep.key;
  try { await sql`insert into ama_os.voice_calls (act, input, result, booked, ms) values (${act}, ${sql.json(keep as never)}, ${sql.json(out as never)}, ${!!out.booked}, ${Date.now() - t0})`; } catch (e) { console.log("voice_calls: " + e); }
  return json(out);
});
