// 8 Dec 2026: Australian dates written the way the hub (Apps Script) writes them. Intl's en-AU spells June, July and Sept in full
// ("Wed 16 June"); the hub writes Jun, Jul and Sep. Use AU(...) wherever new Intl.DateTimeFormat("en-AU", ...) would be used.
const fix = (t: string) => t.replace(/\bJune\b/g, "Jun").replace(/\bJuly\b/g, "Jul").replace(/\bSept\b/g, "Sep");
export function AU(o: Intl.DateTimeFormatOptions) {
  const f = new Intl.DateTimeFormat("en-AU", o);
  return { format: (d?: Date | number) => fix(f.format(d)), formatToParts: (d?: Date | number) => f.formatToParts(d).map((p) => p.type === "month" ? { ...p, value: fix(p.value) } : p) };
}
