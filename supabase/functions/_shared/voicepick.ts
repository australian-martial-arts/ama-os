// The AI receptionist's choice of class (amaos-voice). 16 Dec 2026 (Mark): the main class is chosen by age, whatever class name is
// passed: Mini Dragons 18-36 months, Little Dragons 3-5, Dragons 6-8, Ninjas 9-12, Teens 13-17, Adults 18+. Any other class
// (Family, Kickboxing, BJJ, Kung Fu...) is only chosen when the caller asks for it by name, and only if the age fits it.
export type C = { cls: string };
const str = (v: unknown) => String(v ?? "").trim();
const norm = (x: string) => x.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
const SPECIAL = /family|tricking|women|recovery|bjj|jiu|kick|sparring|kung fu|neuro/i;
const MAIN: { re: RegExp; lo: number; hi: number }[] = [ // ages in months
  { re: /^mini dragons/i, lo: 18, hi: 35 }, { re: /^little dragons/i, lo: 36, hi: 71 }, { re: /^dragons/i, lo: 72, hi: 107 },
  { re: /^ninjas/i, lo: 108, hi: 155 }, { re: /^teens/i, lo: 156, hi: 215 }, { re: /^adults/i, lo: 216, hi: 1200 }];

/** Age range from the class name, in months: "(6-8 years)", "(18+ years)", "(18-36 months)". */
export function range(cls: string): [number, number] | null {
  const m = /\((\d+)\s*(?:-\s*(\d+)|(\+))\s*(years?|months?)?\)/i.exec(cls); if (!m) return null;
  const mult = /month/i.test(m[4] ?? "") ? 1 : 12; return [Number(m[1]) * mult, m[3] ? 1200 : (Number(m[2]) + 1) * mult - 1];
}
/** Age said by the caller ("7", "7 years", "2 and a half", "30 months", "adult") in months. */
export function months(x: unknown): number | null {
  const t = str(x).toLowerCase(); if (!t) return null;
  if (/adult|grown|parent|myself|\bme\b/.test(t)) return 30 * 12;
  const n = parseFloat(t.replace(/\s*(and a half|½)/, ".5").replace(/[^\d.]/g, " ").trim().split(/\s+/)[0] ?? ""); if (!isFinite(n)) return null;
  return /month/.test(t) ? Math.round(n) : Math.round(n * 12);
}
/** The main class for this age at this school, or null if the school has none. */
export function mainClass<T extends C>(cals: T[], age: unknown): T | null {
  const m = months(age); if (m == null) return null;
  const at = m === 36 && /month/i.test(str(age)) ? 35 : m; // "36 months" is still Mini Dragons; "3" is Little Dragons
  const find = (a: number) => { const k = MAIN.find((x) => a >= x.lo && a <= x.hi); return k ? cals.find((c) => k.re.test(c.cls)) ?? null : null; };
  return find(at) ?? (at !== m ? find(m) : null);
}
const ageOk = (cls: string, m: number | null) => {
  if (m == null) return true; const r = range(cls); if (r) return m >= r[0] && m <= r[1];
  if (/\bkids\b/i.test(cls)) return m >= 48 && m < 156; if (/\bteens\b/i.test(cls)) return m >= 156 && m < 216;
  if (/\badults\b|women/i.test(cls)) return m >= 192; return true;
};
/** Classes to mention for an age: the main class first, then the others whose age range fits. No age: every class. */
export function fits<T extends C>(cals: T[], age: unknown): T[] {
  const m = months(age); if (m == null) return cals;
  const main = mainClass(cals, age);
  return [...(main ? [main] : []), ...cals.filter((c) => c !== main && SPECIAL.test(c.cls) && range(c.cls) && ageOk(c.cls, m))];
}
/** The class to book: a special class if asked for by name, else the main class for the age; with no age, the main class named. */
export function pick<T extends C>(cals: T[], cls: unknown, age: unknown): T | null {
  const m = months(age), want = norm(str(cls).replace(/class(es)?|trial/gi, "").replace(/jiu[\s-]*jitsu|brazilian/gi, "bjj"));
  const words = [...new Set(want.split(" "))].filter((w) => w.length > 1 && !/^(\d.*|years?|yrs?|months?|old|for|the|and|martial|arts?)$/.test(w));
  const score = (c: T) => { const n = norm(c.cls); return words.filter((w) => new RegExp("\\b" + w.replace(/\+/g, "\\+")).test(n)).length; };
  if (SPECIAL.test(want)) {
    const kind = want.match(SPECIAL)![0];
    return cals.filter((c) => SPECIAL.test(c.cls) && norm(c.cls).replace(/\s/g, "").includes(kind.replace(/\s/g, "")) && ageOk(c.cls, m))
      .sort((a, b) => score(b) - score(a))[0] ?? null;
  }
  if (m != null) return mainClass(cals, age);
  const k = MAIN.find((x) => x.re.test(want)); return k ? cals.find((c) => k.re.test(c.cls)) ?? null : null;
}
/** 17 Dec 2026: is this a whole phone number? A caller's number was saved a digit short. Australian mobiles (04.., 4.., 614..);
 *  Australian landlines too unless `mobileOnly` (a trial's details go by text); an overseas number if it starts with +. */
export function goodPhone(x: unknown, mobileOnly = false): boolean {
  const raw = str(x).replace(/[^\d+]/g, ""), d = raw.replace(/\D/g, "");
  const au = d.replace(/^61/, "0").replace(/^4(?=\d{8}$)/, "04");
  if (/^04\d{8}$/.test(au) || (!mobileOnly && /^0[2378]\d{8}$/.test(au))) return true;
  return raw.startsWith("+") && !d.startsWith("61") && d.length >= 8 && d.length <= 15;
}
const NEAR: Record<string, string[]> = { // the other schools, nearest first
  Auburn: ["Concord", "Marrickville", "Sydenham", "Sylvania"], Concord: ["Auburn", "Marrickville", "Sydenham", "Sylvania"],
  Marrickville: ["Sydenham", "Concord", "Auburn", "Sylvania"], Sydenham: ["Marrickville", "Concord", "Auburn", "Sylvania"],
  Sylvania: ["Sydenham", "Marrickville", "Auburn", "Concord"] };
const list = (xs: string[], w: string) => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + w + " " + xs[xs.length - 1];
const spoken = (cls: string) => cls.replace(/\s*\([^)]*\)/g, "").trim();
/** 17 Dec 2026 (Tate's test call): the school has no class for this age (Concord has no Adults or Teens), so say which schools do
 *  instead of "couldn't find that class". Family Class is mentioned only for training together (Mark, 16 Dec). */
export function noClass<T extends C & { loc: string }>(all: T[], sc: string, cls: unknown, age: unknown) {
  const m = months(age), here = all.filter((c) => c.loc === sc), named = SPECIAL.test(norm(str(cls).replace(/jiu[\s-]*jitsu|brazilian/gi, "bjj")));
  if (m == null && !str(cls)) return { ok: false, say: "How old is the person the trial is for?" };
  const other = (NEAR[sc] ?? []).map((l) => ({ l, c: pick(all.filter((c) => c.loc === l), cls, age) })).filter((x) => x.c);
  if (!other.length) {
    const main = named ? mainClass(here, age) : null;
    return { ok: false, no_class: true, say: (named ? "We don't have that class for that age." : "We don't have a trial class for that age at any of our schools.") + (main ? " For that age " + sc + " has " + spoken(main.cls) + ". Would you like to try that?" : " A team member can call to help.") };
  }
  const names = other.map((x) => spoken(x.c!.cls)), nm = names.every((x) => x === names[0]) ? names[0] : names[0].split(" ")[0]; // "BJJ" when one school has BJJ Kids and another BJJ Family
  const what = (/^[aeiou]/i.test(nm) ? "an " : "a ") + nm + (/class$/i.test(nm) ? "" : " class"), fam = !named && m != null && m >= 156 ? here.find((c) => /^family class/i.test(c.cls)) : undefined;
  return { ok: false, no_class: true, other_schools: other.map((x) => x.l), say: sc + " doesn't have " + what + ", but " + list(other.map((x) => x.l), "and") + (other.length > 1 ? " do." : " does.")
    + (fam ? " " + (m! >= 216 ? "Or, to train together with a child aged 6 or over, " : "Or, to train together with a parent, ") + sc + " has a Family Class." : "") + (other.length > 1 || fam ? " Which would suit?" : " Would that suit?") };
}
/** Does the name a caller gave match one on the booking? A letter or two misheard is allowed on longer names. */
export function nameMatch(said: unknown, names: string[]): boolean {
  const w = (x: unknown) => norm(str(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "")).split(" ").filter((y) => y.length > 1);
  const dist = (a: string, b: string) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
  const have = names.flatMap(w); return w(said).some((a) => have.some((b) => a === b || (Math.min(a.length, b.length) >= 4 && dist(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1))));
}
/** The times to give the agent, always whole days. Asked for a day: that day (or both days of the weekend). Not asked: seven days from
 *  the first free one. `few` is what to offer first: up to two from each of the first two days. `until` is the last date covered. */
export function wholeDays<T extends { iso: string }>(list: T[], asked: boolean, weekend: boolean, ymd: (d: Date) => string) {
  const day = (x: T) => ymd(new Date(x.iso)), first = day(list[0]), span = asked ? (weekend ? 1 : 0) : 6;
  const until = new Date(Date.parse(first + "T12:00:00Z") + span * 864e5).toISOString().slice(0, 10), top = list.filter((x) => day(x) <= until);
  return { top, until, few: [...new Set(top.map(day))].slice(0, 2).flatMap((d) => top.filter((x) => day(x) === d).slice(0, 2)) };
}
export const d9 = (x: unknown) => str(x).replace(/\D/g, "").slice(-9);
/** 17 Dec 2026: when the AI may ring a family. ACMA's telemarketing hours: weekdays 9am to 8pm, Saturday 9am to 5pm, never on a Sunday or
 *  a public holiday. Our closed days count as holidays. The last call starts 15 minutes before the end. */
export function callTime(now: Date, closed: Record<string, string>): { ok: boolean; why: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now).map((x) => [x.type, x.value]));
  const d = p.year + "-" + p.month + "-" + p.day, m = (Number(p.hour) % 24) * 60 + Number(p.minute), end = p.weekday === "Sat" ? 17 * 60 : 20 * 60;
  if (closed[d]) return { ok: false, why: "No calls today: " + closed[d] + "." }; if (p.weekday === "Sun") return { ok: false, why: "No calls on a Sunday." };
  return m >= 9 * 60 && m <= end - 15 ? { ok: true, why: "" } : { ok: false, why: "Calls are weekdays 9am to 7:45pm and Saturday 9am to 4:45pm." };
}
/** May the AI ring about this missed trial? The first reason that stops it, in plain words. */
export function missedState(x: { date: string; today: string; mobile: string; followed: boolean; rung: boolean; result: string; stop: boolean; enrolled: boolean; coming: boolean; dnd: boolean; unsure: boolean }): { ok: boolean; why: string } {
  const no = (why: string) => ({ ok: false, why });
  if (x.stop) return no("Asked us not to ring"); if (x.result) return no("AI call: " + x.result); if (x.rung) return no("Already rung"); if (x.enrolled) return no("Enrolled");
  if (x.followed) return no("Staff have followed up"); if (!goodPhone(x.mobile, true)) return no("No mobile"); if (x.date >= x.today) return no("Missed today: they get the text first");
  if (x.unsure) return no("Couldn't check GHL just now"); if (x.dnd) return no("Do not disturb is on"); if (x.coming) return no("Has another trial booked"); return { ok: true, why: "" };
}
/** 17 Dec 2026 (Tate: "check if there is an active promotion"): an offer the AI receptionist may tell callers about, in these exact words.
 *  Not the Promotions list: "Live" there can mean families who already paid are still being looked after (Black Friday in December). */
export type Offer = { id: string; name: string; words: string; start: string; end: string; schools: string[]; by: string; off?: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function offerProblem(o: { name: string; words: string; start: string; end: string; schools: string[] }, today: string, all: string[]): string {
  if (o.name.length < 3) return "Give the offer a name."; if (o.words.length < 15 || o.words.length > 300) return "Write what she should say, 15 to 300 letters.";
  if (/\p{Extended_Pictographic}|https?:|www\./u.test(o.words)) return "No emoji or links: she reads this out.";
  if (!DAY.test(o.start) || !DAY.test(o.end)) return "Add a first and last day."; if (o.end < o.start) return "The last day is before the first day."; if (o.end < today) return "The last day has passed.";
  if (Date.parse(o.end) - Date.parse(o.start) > 92 * 864e5) return "An offer can run for 3 months at most. Add it again if it is extended.";
  return !o.schools.length || o.schools.some((x) => !all.includes(x)) ? "Choose the schools." : "";
}
/** Running today, at this school (or any school when none is given). */
export const offersOn = (list: Offer[], today: string, sc: string) => list.filter((o) => !o.off && o.start <= today && today <= o.end && (!sc || o.schools.includes(sc)));
/** 17 Dec 2026 (Tate: "have Kate only call us if it needs us"): what a message from the AI receptionist needs. Judged by the topic she gives,
 *  not the details ("away, hurt his knee" is an absence). note = nothing to do; open = call them back; urgent goes to the top of My Day. */
export function callTopic(topic: unknown): { topic: string; status: "open" | "note" } {
  const t = str(topic).toLowerCase(), open = (x: string) => ({ topic: x, status: "open" as const });
  if (/absen|away from class|missing class|not coming/.test(t)) return { topic: "absence", status: "note" };
  if (/urgent|complain|injur|upset|angry|unsafe|safety|emergency|refund|legal/.test(t)) return open("urgent");
  if (/cancel/.test(t)) return open("cancel"); if (/hold|pause|freeze/.test(t)) return open("hold"); if (/camp|night|event/.test(t)) return open("event");
  if (/trial|book/.test(t)) return open("trial"); if (/bill|pay|fee|price|cost/.test(t)) return open("billing"); if (/class|time/.test(t)) return open("class"); return open("other");
}
/** Which coming event does the caller want the link for? Its place in the list, "which" when it isn't clear, null when there is nothing to send. */
export function pickEvent(about: unknown, names: string[]): number | "which" | null {
  const t = str(about).toLowerCase(), hit = (re: RegExp) => names.map((n, i) => re.test(n) ? i : -1).filter((i) => i >= 0), night = /night/.test(t), camp = /camp/.test(t);
  if (!names.length) return null; if (night !== camp) { const h = hit(night ? /night/i : /camp/i); return h.length === 1 ? h[0] : h.length ? "which" : null; }
  return names.length === 1 && !night ? 0 : "which";
}
/** The dates in what a parent said ("21 and 22 December, Tuesday the 5th of January", "29 to 30 December", or 2027-01-05), each as the next one from today. */
export function pickDays(said: unknown, today: string): string[] {
  const out: string[] = [], M = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], t = str(said).toLowerCase();
  for (const m of t.matchAll(/\b(\d{4}-\d\d-\d\d)\b/g)) out.push(m[1]);
  const toks = t.replace(/\b\d{4}-\d\d-\d\d\b/g, " ").match(/\d+(?:st|nd|rd|th)?|[a-z]+|-|–/g) ?? []; let nums: number[] = [], range = false;
  const add = (d: number, mo: number) => { for (const y of [+today.slice(0, 4), +today.slice(0, 4) + 1]) { const x = y + "-" + String(mo + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0"), ok = new Date(x + "T12:00:00Z"); if (!isNaN(ok.getTime()) && ok.getUTCDate() === d && x >= today) { out.push(x); return; } } };
  for (const k of toks) {
    const n = /^\d/.test(k) ? parseInt(k, 10) : NaN, mo = M.findIndex((x) => k.startsWith(x) && k.length >= 3 && /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/.test(k));
    if (!isNaN(n)) { if (n < 1 || n > 31) continue; if (range && nums.length && n > nums[nums.length - 1] && n - nums[nums.length - 1] < 14) for (let i = nums[nums.length - 1] + 1; i < n; i++) nums.push(i); nums.push(n); range = false; }
    else if (mo >= 0) { nums.forEach((d) => add(d, mo)); nums = []; range = false; }
    else if (k === "to" || k === "-" || k === "–") range = nums.length > 0;
    else if (!/^(and|the|of|also|plus|on|(mon|tue|wed|thu|fri|sat|sun)[a-z]*)$/.test(k)) { nums = []; range = false; } // "8 year old" is not a date
  }
  const far = new Date(Date.parse(today + "T12:00:00Z") + 120 * 864e5).toISOString().slice(0, 10);
  return [...new Set(out)].filter((x) => x >= today && x <= far).sort();
}
