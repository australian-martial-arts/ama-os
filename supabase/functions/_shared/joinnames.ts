// 2 Jan 2027 (Tate): the students on a joining form are the ones on the recommendation. GHL can still hold names from an older form or trial, so
// those are only used for the same child (a fuller name, their date of birth). Pure.
const s = (v: unknown) => String(v ?? "").trim(), one = (n: string) => s(n).toLowerCase().split(/\s+/)[0] ?? "", full = (n: string) => s(n).toLowerCase().replace(/\s+/g, " ");
export function fillStudents(rec: string[], old: { name: string; dob: string }[]) {
  const R = rec.map((n) => s(n).replace(/^Member \d+$/, "")), used = new Set<number>();
  const out = Array.from({ length: 4 }, (_, i) => { const n = R[i] ?? ""; if (!n) return null; const j = old.findIndex((o, k) => !used.has(k) && one(o.name) === one(n)); if (j < 0) return { name: n, dob: "" }; used.add(j); return { name: old[j].name.length > n.length ? old[j].name : n, dob: old[j].dob }; });
  return out.map((x, i) => x ?? (used.has(i) || (rec.length && i >= rec.length) ? { name: "", dob: "" } : { name: s(old[i]?.name), dob: s(old[i]?.dob) }));
}
/** What's wrong with the names on a form for a family adding someone: a current member missing, or the same name twice. "" when fine. */
export function namesWrong(names: string[], current: string[]) {
  const gone = current.filter((c) => !names.some((n) => one(n) === one(c))); if (gone.length) return gone.join(" and ") + " already trains with us and needs to be on this form. Check each student's name";
  return new Set(names.map(full)).size < names.length ? "two students have the same name. Check each student's name" : "";
}
