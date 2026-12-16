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
