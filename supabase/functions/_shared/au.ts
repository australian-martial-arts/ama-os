// 8 Dec 2026: Australian dates written the way the hub (Apps Script) writes them. Intl's en-AU spells June, July and Sept in full
// ("Wed 16 June"); the hub writes Jun, Jul and Sep. Use AU(...) wherever new Intl.DateTimeFormat("en-AU", ...) would be used.
const fix = (t: string) => t.replace(/\bJune\b/g, "Jun").replace(/\bJuly\b/g, "Jul").replace(/\bSept\b/g, "Sep");
// 27 Dec 2026 (CPU limit): each different formatter is made once and kept. Making one costs far more than using it, and one per row used up
// the timers' CPU time (the staff scorecard made over 40,000 in one run). Use dtf(...) wherever new Intl.DateTimeFormat(...) would be used.
const MADE = new Map<string, Intl.DateTimeFormat>();
export function dtf(locale: string, o: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const k = locale + JSON.stringify(o); let f = MADE.get(k); if (!f) MADE.set(k, f = new Intl.DateTimeFormat(locale, o)); return f;
}
export function AU(o: Intl.DateTimeFormatOptions) {
  const f = dtf("en-AU", o);
  return { format: (d?: Date | number) => fix(f.format(d)), formatToParts: (d?: Date | number) => f.formatToParts(d).map((p) => p.type === "month" ? { ...p, value: fix(p.value) } : p) };
}
