// 30 Dec 2026 (Tate: "build me a trial booking page, like what ADA has"): the checks behind the public Book a free trial page.
// Nothing here reads or writes anything, so it can be tested on its own (tests/back/webtrial.test.mjs).
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const MAX_STUDENTS = 4;

/** Who the class is for, from its GHL name. ages: what the page offers ([] = adults only, so no age is asked). */
export function agesFor(cls: string): { ages: string[]; adult: boolean } {
  const yrs = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i)), up = "18 or over";
  const m = /\((\d+)\s*(?:-\s*(\d+)|(\+))\s*(years?|months?)?\)/i.exec(cls);
  if (m && /month/i.test(m[4] ?? "")) return { ages: ["18 to 23 months", "2", "3"], adult: false };
  if (m) { const lo = Number(m[1]); if (m[3]) return lo >= 18 ? { ages: [], adult: true } : { ages: [...yrs(lo, 17), up], adult: false }; return { ages: yrs(lo, Number(m[2])), adult: false }; }
  if (/women|\badults?\b/i.test(cls)) return { ages: [], adult: true };
  if (/\bkids\b/i.test(cls)) return { ages: yrs(6, 12), adult: false };
  if (/\bteens?\b/i.test(cls)) return { ages: yrs(13, 17), adult: false };
  return { ages: [...yrs(/bjj/i.test(cls) ? 6 : 5, 17), up], adult: false }; // BJJ from 6, Kung Fu from 5 (the website)
}
/** A real date of birth as YYYY-MM-DD, or "". */
export function dobOk(x: unknown): string {
  const d = s(x), t = /^(19[2-9]\d|20\d\d)-\d\d-\d\d$/.test(d) ? new Date(d + "T00:00:00Z") : null; return t && !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d && t.getTime() < Date.now() + 12 * 36e5 ? d : "";
}
/** How old they are on the day of the class (Sydney), in the words agesFor uses. The page has the same rule (site/trial/book.js). */
export function ageOn(dob: string, slot: string): string {
  const [Y, M, D] = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(slot)).split("-").map(Number), [y, m, d] = dob.split("-").map(Number), mo = (Y - y) * 12 + M - m - (D < d ? 1 : 0);
  return mo < 18 ? "under 18 months" : mo < 24 ? "18 to 23 months" : mo >= 216 ? "18 or over" : String(Math.floor(mo / 12));
}
/** A name that can go in a text message: letters, spaces, hyphens and apostrophes only. Anyone can type a name and someone else's
 *  mobile on a public page, so a link, a number or a sentence must never get through into AMA's booked text. */
export function nameOk(x: unknown, max = 40): boolean {
  const n = s(x); return n.length > 0 && n.length <= max && /^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u.test(n) && n.split(/\s+/).length <= 5;
}
/** An Australian mobile as 04xxxxxxxx, or "". */
export function mobile(x: unknown): string {
  const d = s(x).replace(/[^\d]/g, "").replace(/^0{0,2}61(?=0?4\d{8}$)/, "").replace(/^4(?=\d{8}$)/, "04"); return /^04\d{8}$/.test(d) ? d : "";
}
export const emailOk = (x: unknown) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(s(x)) && s(x).length <= 120;
const line = (x: unknown, n: number) => s(x).replace(/\s+/g, " ").slice(0, n);

export type Student = { first: string; last: string; dob: string; age: string; /* worked out from dob, never asked */ gender: string; medical: string; calendarId: string; slot: string };
export type Ask = { friend?: string; first: string; last: string; mobile: string; email: string; why: string; heard: string; utm: string; key: string; students: Student[] };
/** What the page sent, checked and tidied, or what to tell the parent. */
export function readAsk(b: Row): { ask: Ask } | { error: string } {
  const first = line(b.first, 60), last = line(b.last, 60), m = mobile(b.mobile), email = line(b.email, 121).toLowerCase();
  if (!nameOk(first) || !nameOk(last)) return { error: "Please add your first and last name, letters only." };
  if (!m) return { error: "Please check your mobile number. It should start with 04 and have 10 digits." };
  if (!emailOk(email)) return { error: "Please check your email address." };
  if (b.consent !== true) return { error: "Please tick the box to agree before you book." };
  const list = Array.isArray(b.students) ? b.students as Row[] : [];
  if (!list.length || list.length > MAX_STUDENTS) return { error: "Please book one to " + MAX_STUDENTS + " students at a time." };
  const students: Student[] = [];
  for (const x of list) {
    const st = { first: line(x?.first, 60), last: line(x?.last, 60), dob: dobOk(x?.dob), age: "", gender: ["Female", "Male", "Another gender"].includes(line(x?.gender, 20)) ? line(x?.gender, 20) : "", medical: line(x?.medical, 100), calendarId: line(x?.calendarId, 60), slot: line(x?.slot, 40) };
    if (!nameOk(st.first) || !nameOk(st.last)) return { error: "Please add each student's first and last name, letters only." };
    if (!st.calendarId || isNaN(new Date(st.slot).getTime())) return { error: "Please choose a class and time for " + st.first + "." };
    if (s(x?.dob) && !st.dob) return { error: "Please check " + st.first + "'s date of birth." };
    if (st.dob) st.age = ageOn(st.dob, st.slot);
    students.push(st);
  }
  const names = students.map((x) => (x.first + " " + x.last).toLowerCase());
  if (new Set(names).size !== names.length) return { error: "The same student is on here twice. Please check the names." };
  return { ask: { first, last, mobile: m, email, why: line(b.why, 60), heard: line(b.heard, 60), utm: line(b.utm, 120), key: s(b.key).replace(/[^a-z0-9-]/gi, "").slice(0, 60), students } };
}
/** The "good to know" line staff read on the GHL note. */
export function knowLine(a: Ask, typedAs = ""): string {
  return ["Booked online by the family.", ...a.students.map((x) => x.first + (x.age ? ": age " + x.age : ": adult") + (x.gender ? ", " + x.gender.toLowerCase() : "") + (x.medical ? ". " + x.medical.replace(/\.$/, "") : "") + "."),
    a.friend ? "Used " + a.friend + "'s bring-a-friend link: $50 off sign up each if they both join." : "", typedAs, "Agreed to the privacy policy.", a.utm ? "Came from: " + a.utm : ""].filter(Boolean).join(" ").slice(0, 600);
}

// ---- The class pass page (site/class-pass/): 2 classes and an AMA t-shirt ----
export const PASS_CENTS = 2995, PASS_LABEL = "2 classes + shirt"; // the label shows on the GHL booking, so the desk knows to hand over a shirt
export const SIZES = ["Kids 2-4", "Kids 4-6", "Kids 6-8", "Kids 8-10", "Kids 10-12", "Kids 12-14", "Adult XS", "Adult S", "Adult M", "Adult L", "Adult XL", "Adult 2XL", "Adult 3XL"]; // the t-shirt sizes on the Stock list
/** The sizes for a class (Tate, 30 Dec 2026): Little Dragons and Mini Dragons wear the purple shirt, up to 6-8; everyone else starts at 4-6. */
export const isPurple = (cls: string) => /^(little|mini) dragons/i.test(cls.trim()), sizesFor = (cls: string) => isPurple(cls) ? SIZES.slice(0, 3) : SIZES.slice(1);
export type PassStudent = Student & { slot2: string; size: string };
export type PassAsk = Omit<Ask, "students"> & { students: PassStudent[] };
export function readPass(b: Row): { ask: PassAsk } | { error: string } {
  const r = readAsk(b); if ("error" in r) return r;
  const students: PassStudent[] = [];
  for (const [i, st] of r.ask.students.entries()) {
    const x = (b.students as Row[])[i], size = line(x.size, 20), slot2 = line(x.slot2, 40);
    if (!SIZES.includes(size)) return { error: "Please choose " + st.first + "'s t-shirt size." };
    if (slot2 && isNaN(new Date(slot2).getTime())) return { error: "Please choose " + st.first + "'s second class again." };
    if (slot2 && new Date(slot2).getTime() === new Date(st.slot).getTime()) return { error: "Please choose two different times for " + st.first + "." };
    const two = [st.slot, slot2].filter(Boolean).sort((a, c) => new Date(a).getTime() - new Date(c).getTime());
    students.push({ ...st, slot: two[0], slot2: two[1] ?? "", size });
  }
  return { ask: { ...r.ask, students } };
}
/** Whose bookings didn't all save: each student should have one booking for each class they chose. */
export function passMissed(st: PassStudent[], booked: string[]): string[] {
  const n = (x: PassStudent) => booked.filter((k) => k.toLowerCase() === (x.first + " " + x.last).toLowerCase()).length; return st.filter((x) => n(x) < (x.slot2 ? 2 : 1)).map((x) => x.first);
}
