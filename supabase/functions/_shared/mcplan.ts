// 2 Jan 2027 (Tate): a membership change for the whole family: what each member pays now, who changes to what and at which price (their old sheet's),
// and nothing goes to the family until EFC says the old payment is cancelled. Pure; mcflow.ts sends it. Mark's and Tate's logins first.
import type { Look } from "./recexist.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim(), r2 = (n: number) => Math.round(n * 100) / 100, usd = (n: number) => "$" + n.toFixed(2);
export type Who = { id: string; name: string; cur: string; now: number; next: string; to: number; moves: boolean };
const num = (v: unknown) => /^\d+(\.\d{1,2})?$/.test(s(v)) ? Number(s(v)) : NaN;
const and = (a: string[]) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

export function planOf(raw: unknown, bill: string): { ok: false; error: string } | { ok: true; who: Who[]; was: number; week: number; students: string; current: string; next: string; price: string; billing: string } {
  const who = (Array.isArray(raw) ? raw as Row[] : []).slice(0, 12).map((x) => { const next = s(x.next).slice(0, 160), moves = !!next; return { id: s(x.id), name: s(x.name).slice(0, 80), cur: s(x.cur).slice(0, 160), now: num(x.now), next, to: moves ? num(x.to) : num(x.now), moves }; });
  if (!who.length) return { ok: false, error: "Find the family in EFC first." };
  const noNow = who.find((x) => !(x.now >= 0)); if (noNow) return { ok: false, error: "Put in what " + noNow.name + " pays now." };
  const mv = who.filter((x) => x.moves); if (!mv.length) return { ok: false, error: "Pick who is changing and their new membership." };
  const noCur = mv.find((x) => !x.cur); if (noCur) return { ok: false, error: "Pick the membership " + noCur.name + " is on now." };
  const noTo = mv.find((x) => !(x.to > 0)); if (noTo) return { ok: false, error: "Put in the new price for " + noTo.name + "." };
  const per = bill === "a fortnight" ? 2 : 1, was = r2(who.reduce((a, x) => a + x.now, 0)), week = r2(who.reduce((a, x) => a + x.to, 0)), m = (n: number) => usd(r2(n * per));
  const say = (k: "cur" | "next") => new Set(mv.map((x) => x[k])).size === 1 ? mv[0][k] : and(mv.map((x) => x[k] + " (" + x.name.split(" ")[0] + ")"));
  return { ok: true, who, was, week, students: and(mv.map((x) => x.name)), current: say("cur"), next: say("next"), price: who.length > 1 ? who.map((x) => x.name + " " + m(x.to)).join(" + ") + " = " + m(week) : m(week), billing: per === 2 ? "a fortnight" : "a week" };
}
/** As it's sent: "" when it may go, else why not. L: EFC, asked again just now. Pure. */
export function changeStop(who: Who[], was: number, L: Look, start: string): string {
  if (!L.ok) return L.error;
  if (!L.pays.length) return "EFC shows no payment for this family, on or just cancelled, so nothing was sent. Find who pays in EFC first.";
  if (!L.clear) return "EFC says " + L.pays.filter((p) => p.on).map((p) => p.label + " $" + p.amount + " (" + p.who + ")").join(", ") + " is still on. Cancel it in EFC first.";
  const gone = L.kids.filter((k) => !who.some((x) => x.id === k.id)); if (gone.length) return and(gone.map((k) => k.name)) + " trains now but isn't on this change. Find the family again.";
  const extra = who.filter((x) => !L.kids.some((k) => k.id === x.id)); if (extra.length) return and(extra.map((x) => x.name)) + " isn't a current member in EFC. Find the family again.";
  if (Math.abs(was - L.week) >= 0.05) return "What each member pays now adds up to " + usd(was) + ", but EFC took " + usd(L.week) + " a week. Correct it first.";
  if (L.until && start < L.until) return "The old payment runs to " + L.until.split("-").reverse().join("/") + ". Start the change on or after that day.";
  return "";
}
