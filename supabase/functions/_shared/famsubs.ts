// 2 Jan 2027 (Tate: "fix this so it's under the right person"): EFC keeps a whole family's membership on one person's account, e.g.
// "3 X Kickstarter (Michael, Annette, Aaron)" on Annette, so the others looked like they had none. This works out who each active
// membership is for. Display only: nothing is written to EFC, and the money is still counted from EFC's own list, once.
import type { Sub } from "./famplus.ts";

type Kid = { mid: string; name: string; subs: Sub[] };
type Acct = { name: string; enrolled: boolean; from: string[]; subs: Sub[] };
type Split = { kids: { name: string; items: { name: string }[] }[]; changed: boolean };
/** full: EFC's own label. */
export type Mem = Sub & { full?: string };
/** pays: who this person's account pays for, when it isn't them. ask: a membership that may cover this person, but EFC doesn't say. */
export type Who = { subs: Mem[]; pays: string[]; ask: string };

const norm = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, " ").trim(), first = (n: string) => norm(n).split(" ")[0];
const words = (t: string) => norm(t).split(/[^\p{L}\p{N}'-]+/u).map((w) => w.replace(/^[-']+|[-']+$/g, "")).filter(Boolean);
const MAIN = "kick ?star\\w*|ks|kc|gold|unlimited|prestige|once (?:a|per) (?:week|wk)|opw|one class(?: per week)?|1 ?x? ?\\/? ?(?:per )?(?:pw|wk|week|w)|1 per fortnight";
/** How many people's memberships a label holds: "2x Kickstarter + Gold" is 3. Black Belt Club, Masters Club and single styles are extras on top. */
export function mains(label: string) {
  const t = norm(label).replace(/\$ ?[\d.]+/g, " "), re = new RegExp("(?<![a-z\\d])(?:(\\d+) ?(?:x ?)?\\(? ?)?(?:" + MAIN + ")(?![a-z])(?: (?:package|foundations))?(?: ?x ?(\\d+)(?!\\d)| (\\d) ?x$)?", "g"); let n = 0, m: RegExpExecArray | null;
  while ((m = re.exec(t))) { const k = Number(m[1] || m[2] || m[3] || 1); n += k > 0 && k < 9 ? k : 1; }
  return n;
}
const bareOf = (t: string) => t.trim().replace(/^\d+ ?x? ?(?=\p{L}{2})(?!w(ee)?k|pw|per)|^\d+ ?x ?(?=1)/iu, "").replace(/ ?x ?\d+$| \d ?x$/i, "");
const CLEAN = new RegExp("^(?:" + MAIN + "|\\d? ?x? ?(?:bbc|black belt club|mc|masters club|bjj|jxt|tricking|sparring))(?: ?\\$[\\d.]+)?(?: ?[+&] ?\\d? ?x? ?(?:bbc|black belt club|mc|masters club|bjj|jxt|tricking|sparring))*$");
/** "Kickstarter(Adele) + Once Per Week (Giulia)": each person's own part. null unless every part says who it is for. */
function parts(label: string, kids: Kid[]): Map<string, string> | null {
  const out = new Map<string, string>(), L: string[] = []; let d = 0, cur = "";
  for (const c of label) { if (c === "(") d++; if (c === ")") d = Math.max(0, d - 1); if (!d && (c === "+" || c === ",")) { L.push(cur); cur = ""; } else cur += c; } L.push(cur);
  for (const p of L) { const who = kids.filter((k) => words(p).includes(first(k.name))); if (!who.length || mains(p) > who.length) return null;
    const names = new Set(kids.map((k) => first(k.name)));
    const t = p.replace(/[\p{L}\p{M}'\u2019-]+/gu, (w) => names.has(norm(w)) ? "" : w).replace(/\(([^)]*)\)/g, (_, x) => /[\p{L}\d]/u.test(x.replace(/\band\b/gi, "")) ? " " + x.trim() + " " : " ").replace(/^\s*(?:and|&)\s|\s(?:and|&)\s*$/gi, " ").replace(/^[\s\-,&]+|[\s\-,&]+$/g, "").replace(/\s+/g, " "), b = bareOf(t);
    if (!CLEAN.test(norm(b))) return null; for (const k of who) out.set(k.mid, out.has(k.mid) ? out.get(k.mid) + " + " + b : b); }
  return out;
}
const ONE = new RegExp("^(?:\\d+ ?x? ?)?(" + MAIN + ")(?: ?x ?\\d+| \\d ?x)?$");
/** Who each active membership is for, and what to call it under their name. It trusts, in order: the breakdown worked out from EFC's payments,
 *  the names in EFC's label, then a count that matches the family ("Kickstarter X2" and two of them). Otherwise it stays where EFC has it. */
export function whose(kids: Kid[], accts: Acct[], splits: Split[] = []): Map<string, Who> {
  const out = new Map<string, Who>(kids.map((k) => [k.mid, { subs: k.subs.filter((x) => !x.live), pays: [], ask: "" }])), bare = (k: Kid) => !k.subs.some((x) => x.live);
  const all = [...kids.flatMap((k) => k.subs.filter((x) => x.live).map((x) => ({ x, by: k.name, mid: k.mid, acct: null as Acct | null }))), ...accts.flatMap((a) => a.subs.filter((x) => x.live).map((x) => ({ x, by: a.name, mid: "", acct: a as Acct | null })))];
  const sp = splits.filter((x) => !x.changed).flatMap((x) => x.kids), got = new Map<string, string>();
  for (const k of kids) { const same = sp.filter((x) => norm(x.name) === norm(k.name)), near = sp.filter((x) => first(x.name) === first(k.name)), hit = same.length === 1 ? same[0] : !same.length && near.length === 1 && kids.filter((y) => first(y.name) === first(k.name)).length === 1 ? near[0] : null;
    if (hit?.items.length) got.set(k.mid, hit.items.map((i) => i.name === "BBC" ? "Black Belt Club" : i.name).join(" + ")); }
  const clear = all.length === 1 && got.size > 0 && got.size === sp.length; // one payment for everyone, and everyone in the breakdown was found
  for (const { x, by, mid, acct } of all) {
    const own = kids.find((k) => k.mid === mid), pool = kids.filter((k) => k.mid === mid || (bare(k) && (!acct || acct.from.includes(k.mid)))), n = mains(x.name), named = kids.filter((k) => words(x.name).includes(first(k.name)));
    let who: Kid[], what = new Map<string, string>(), ask = false;
    if (clear) { who = kids.filter((k) => got.has(k.mid)); what = got; }
    else {
      if (named.length && named.length >= n) who = named; else if (pool.length > 1 && n === pool.length && !acct?.enrolled) who = [...new Set([...pool, ...named])];
      else if (acct) who = named.length ? named : acct.enrolled ? [] : pool; else { who = [...new Set([...(own ? [own] : []), ...named])]; const c = Math.max(n, ...[...x.name.matchAll(/(?<![\d.])([2-6]) ?x|x ?([2-6])(?![\d.])/gi)].map((m) => Number(m[1] || m[2]))); ask = c > 1 && c > named.length; }
      const p = parts(x.name, kids), one = norm(x.name).match(ONE); // every part names someone, or it is one kind of membership for everyone
      if (p && who.every((k) => p.has(k.mid))) what = p; else if (one && who.length > 1) { const t = bareOf(x.name); who.forEach((k) => what.set(k.mid, t)); }
    }
    for (const k of who) { const t = who.length > 1 || k.mid !== mid ? what.get(k.mid) : ""; out.get(k.mid)!.subs.push({ ...x, ...(t && t !== x.name ? { name: t, full: x.name } : {}), ...(k.mid === mid ? {} : { by }), ...(who.length > 1 || k.mid !== mid ? { n: who.length } : {}) }); }
    if (own && !who.includes(own)) out.get(mid)!.pays.push(...who.map((k) => k.name.split(" ")[0]));
    if (ask) for (const k of pool) if (!who.includes(k)) out.get(k.mid)!.ask = by;
  }
  for (const w of out.values()) { w.subs.sort((a, b) => Number(b.live) - Number(a.live)); if (w.subs.some((x) => x.live)) w.ask = ""; }
  return out;
}
