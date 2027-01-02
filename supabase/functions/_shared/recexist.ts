// 2 Jan 2027 (Tate): adding someone to a family that already trains. The recommendation covers the whole family at one new price, and their old EFC
// payment is cancelled first (by staff, in EFC: EFC's API can't) so the family's new link replaces it. Nothing goes to the family until EFC itself
// says the old payment is cancelled: staff see it on the recommendation, and recsend.ts asks EFC again as it sends.
import { sql } from "./amaos.ts";
import { efcGetFull, efcLoc, SCHOOLS } from "./efc.ts";
import { listOf } from "./efcpkg.ts";
import { aWeek } from "./famplus.ts";
import { type Split, splitsFor } from "./efcnotes.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), r2 = (n: number) => Math.round(n * 100) / 100;
const syd = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const shift = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const EXIST_FOR = ["mark", "tate"]; // whose recommendations work this way (the page's scripts/rec_exist.js has the same list)
export const existOn = (name: string) => EXIST_FOR.includes(s(name).split(/\s+/)[0].toLowerCase());

/** EFC's web page for a member, {loc} and {id} filled in (Tate, 2 Jan 2027). */
export const EFC_PROFILE = "https://app.efcaquila.net/location/{loc}/members/{id}";
export const profileUrl = (loc: string, id: string, t = EFC_PROFILE) => t ? t.replace("{loc}", loc).replace("{id}", id) : "";
export type Pay = { url?: string; mid: string; who: string; label: string; amount: number; freq: string; week: number; next: string; end: string; on: boolean };
/** One member's repeating payments: still on, or cancelled or ending in the last or next 45 days (the one being replaced). Pure. */
export function paysOf(subs: Row[], mid: string, who: string, today: string): Pay[] {
  return subs.flatMap((x) => { const amount = Number(x.followingPaymentAmount) || 0, freq = s(x.frequency), week = aWeek({ amt: amount, freq }); if (week === null || amount <= 0) return [];
    const end = s(x.endDate).slice(0, 10) || s(x.cancelledOn).slice(0, 10), off = x.cancelled === true || !!s(x.cancelledOn) || (!!end && end <= shift(today, 45));
    return off && (!end || end < shift(today, -45)) ? [] : [{ mid, who, label: s(x.description), amount, freq, week: r2(week), next: s(x.nextInvoiceDate).slice(0, 10), end, on: !off }]; });
}
/** The payment the new one replaces: what's still on, or if nothing is, what ended last. Pure. */
export function replacing(pays: Pay[]) { const on = pays.filter((p) => p.on); if (on.length) return on; const last = pays.map((p) => p.end).sort().pop() ?? ""; return pays.filter((p) => p.end === last); }

const TIER: [string, RegExp][] = [["U", /unlimited|prestige/i], ["G", /gold/i], ["K", /kick ?starter|(^|[^a-z])ks([^a-z]|$)/i], ["W", /once (a|per)|1 ?(x|per|\/)? ?(week|wk|pw)|one class/i]];
export const tierOf = (t: string) => TIER.find(([, re]) => re.test(t))?.[0] ?? "";
export type Kid = { id: string; name: string; dob: string; tier: string; week: number; what: string; guess: boolean; since?: string }; // since: the day EFC says they started
const norm = (x: string) => x.toLowerCase().replace(/\s+/g, " ").trim();
/** What each member pays a week now, always adding up to EFC's total: the saved breakdown, else each member's own payment, else an even split to check. Pure. */
export function ratesNow(kids: { id: string; name: string; dob: string; since?: string }[], pays: Pay[], splits: Split[]): Kid[] {
  const total = r2(pays.reduce((a, p) => a + p.week, 0)), near = (n: number) => Math.abs(n - total) < 0.05, sp = splits.filter((x) => !x.changed).flatMap((x) => x.kids);
  const hit = kids.map((k) => sp.find((x) => norm(x.name) === norm(k.name)) ?? sp.find((x) => norm(x.name).split(" ")[0] === norm(k.name).split(" ")[0]));
  if (kids.length && hit.every(Boolean) && near(hit.reduce((a, x) => a + x!.week, 0))) return kids.map((k, i) => ({ ...k, tier: tierOf(hit[i]!.items.map((x) => x.name).join(" ")), week: hit[i]!.week, what: hit[i]!.items.map((x) => x.name + " $" + x.amt).join(" + "), guess: false }));
  const own = kids.map((k) => pays.filter((p) => p.mid === k.id));
  if (kids.length && own.every((x) => x.length) && near(own.flat().reduce((a, p) => a + p.week, 0)) && new Set(pays.map((p) => p.mid)).size === kids.length) return kids.map((k, i) => ({ ...k, tier: tierOf(own[i].map((p) => p.label).join(" ")), week: r2(own[i].reduce((a, p) => a + p.week, 0)), what: own[i].map((p) => p.label).join(" + "), guess: false }));
  const n = kids.length, each = n ? Math.floor(total * 100 / n) / 100 : 0, all = tierOf(pays.map((p) => p.label).join(" "));
  return kids.map((k, i) => ({ ...k, tier: all, week: i ? each : r2(total - each * (n - 1)), what: "", guess: n > 1 }));
}

export type Look = { ok: true; school: string; kids: Kid[]; pays: Pay[]; week: number; clear: boolean; next: string; until: string } | { ok: false; error: string; paying?: string };
/** Nobody on this mobile trains now: say who was found, and whether an old payment is still being taken. Pure. */
export function nobodyNow(names: string[], pays: Pay[]): Look {
  const on = pays.filter((p) => p.on).map((p) => p.label + " $" + p.amount + " (" + p.who + ")").join(", "), many = names.length > 1, who = names.join(" and ") + (many ? " are" : " is") + " in EFC but " + (many ? "aren't current members" : "isn't a current member") + ", and nobody else on this mobile is. ";
  return on ? { ok: false, error: who + "EFC is still taking " + on + ": sort that out in EFC first", paying: on } : { ok: false, error: who + "Choose No under Existing family, or check the current member's mobile in EFC" };
}
/** This family in EFC right now, at the school picked and any other AMA OS knows them at. Throws when EFC doesn't answer. */
export async function lookUp(phone0: string, school: string, name = ""): Promise<Look> {
  const phone = s(phone0).replace(/[^\d+]/g, ""), m9 = phone.replace(/\D/g, "").slice(-9), today = syd();
  if (m9.length < 9) return { ok: false, error: "Put the parent's mobile in first." }; if (!SCHOOLS.includes(school)) return { ok: false, error: "Pick the location first." };
  const own = await sql`select member_id, school from ama_os.efc_people where m9 = ${m9} and left_on is null`;
  const found = (await Promise.all([...new Set([school, ...own.map((r) => s(r.school))])].filter((x) => SCHOOLS.includes(x)).map(async (sc) => {
    const loc = await efcLoc(sc), base = "/version/1/locations/" + loc + "/members", q = await efcGetFull(sc, base + "/query?telephone=" + encodeURIComponent("0" + m9) + "&pageSize=20"); if (q.code !== 200) throw new Error("EFC member search " + q.code);
    return await Promise.all(listOf(q.body).map(async (m) => { const id = s(m.id ?? m.memberId), r = await efcGetFull(sc, base + "/" + id + "/subscriptions"); if (r.code !== 200) throw new Error("EFC payments " + r.code);
      const o = (r.body ?? {}) as Row, subs = Array.isArray(r.body) || !Array.isArray(o.subscriptions) ? listOf(r.body) : o.subscriptions as Row[], who = (s(m.firstName) + " " + s(m.lastName)).trim();
      // only EFC's own "enrolled" counts as a current member: a mobile also finds people who left or never joined
      const en = await efcGetFull(sc, base + "/" + id + "/enrolment"); if (en.code !== 200 && en.code !== 404) throw new Error("EFC enrolment " + en.code); const now = s((en.body as Row | null)?.status).toLowerCase() === "enrolled";
      let dob = s(m.dob ?? m.dateOfBirth).slice(0, 10); if (!dob && now) dob = s(((await efcGetFull(sc, base + "/" + id)).body as Row | null)?.dob).slice(0, 10);
      return { id, name: who, dob, now, since: s(m.enrolledOn).slice(0, 10), pays: paysOf(subs, id, who, today).map((p) => ({ ...p, url: profileUrl(loc, id) })) }; }));
  }))).flat();
  const people = [...new Map(found.map((m) => [m.id, m])).values()];
  if (!people.length) { const o = name ? (await sql`select mobile from ama_os.efc_people where lower(student) = ${norm(name)} and left_on is null limit 1`)[0] : undefined, e = s(o?.mobile).replace(/\D/g, "").slice(-3);
    return { ok: false, error: e ? name + " is in EFC under a different mobile, ending " + e + ". Use that one, or fix it in EFC first." : "Nobody in EFC has this mobile. Check the number on the family's EFC profile." }; }
  const all = people.flatMap((p) => p.pays), pays = replacing(all), clear = !all.some((p) => p.on), kids = people.filter((p) => p.now).map(({ id, name, dob, since }) => ({ id, name, dob, since }));
  if (!kids.length) return nobodyNow(people.map((p) => p.name), all);
  // EFC can drop the next payment day once it's cancelled, so the day seen before that is kept: it's when the new payment should start
  const k = "rec_next:" + m9, seen = pays.filter((p) => p.on && p.next >= today).map((p) => p.next).sort()[0] ?? "";
  if (seen) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ next: seen })}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  const kept = seen ? "" : s(((await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '45 days'`)[0]?.data as Row | undefined)?.next), next = [seen, kept, ...pays.map((p) => p.next)].filter((d) => d >= today).sort()[0] ?? "";
  return { ok: true, school, kids: ratesNow(kids, pays, await splitsFor(kids.map((x) => x.id)).catch(() => [])), pays, week: r2(pays.reduce((a, p) => a + p.week, 0)), clear, next, until: clear ? pays.map((p) => p.end).filter((d) => d > today).sort().pop() ?? "" : "" };
}
/** Before a recommendation goes: "" when it may, else why not. start = the new payment's first day ("" = today). Pure. */
export function stopFor(existing: boolean, L: Look, start: string, names: string[]) {
  const first = (n: string) => norm(n).split(" ")[0];
  if (!existing && !L.ok && L.paying) return L.error;
  if (!existing) return L.ok && !L.clear ? "they already pay in EFC (" + L.pays.filter((p) => p.on).map((p) => p.label + " $" + p.amount).join(", ") + "). Choose Yes under Existing family" : "";
  if (!L.ok) return L.error.replace(/\.$/, "");
  if (!L.clear) return "EFC says " + L.pays.filter((p) => p.on).map((p) => p.label + " $" + p.amount + " (" + p.who + ")").join(", ") + " is still on. Cancel it in EFC first";
  const gone = L.kids.filter((k) => !names.some((n) => first(n) === first(k.name))); if (gone.length) return gone.map((k) => k.name).join(" and ") + " trains now but isn't on this recommendation, so nobody would be paying for them";
  if (L.until && (start || syd()) < L.until) return "the old payment runs to " + L.until.split("-").reverse().join("/") + ". Start the new one on or after that day";
  return "";
}
/** For the office: who trains now and since when, and who is new. Pure. */
export function whoLine(kids: Kid[], names: string[]) {
  const first = (n: string) => norm(n).split(" ")[0], d = (x?: string) => x ? "since " + x.split("-").reverse().join("/") : "no start date in EFC", fresh = names.filter((n) => n && !kids.some((k) => first(k.name) === first(n)));
  return "Current members: " + kids.map((k) => k.name + " (" + d(k.since) + ")").join(", ") + "\nNew members joining: " + (fresh.join(", ") || "none");
}
/** For the joining form: each member with whether they train now and since when. An ordinary new family is left as it is. Pure. */
export function withSince<T extends { name: string }>(members: T[], kids: { name: string; since?: string }[]): (T & { now?: boolean; since?: string })[] {
  const first = (n: string) => norm(n).split(" ")[0]; if (!kids.length) return members;
  return members.map((m) => { const k = kids.find((x) => first(x.name) === first(m.name)); return k ? { ...m, now: true, since: s(k.since) } : { ...m, now: false }; });
}
export async function sinceFor<T extends { name: string }>(cid: string, params: string, members: T[]) {
  if (new URLSearchParams(params).get("xr") !== "1") return members;
  const d = (await sql`select data from ama_os.cache where key = ${"rec_exist:" + cid}`.catch(() => []))[0]?.data as { kids?: { name: string; since?: string }[] } | undefined; return withSince(members, d?.kids ?? []);
}
/** Families whose old payment was cancelled for a new one that isn't set up yet, so nobody is training unpaid without AMA knowing. */
export async function waiting() {
  return { ok: true, items: (await sql`select c.data->>'name' as name, c.data->>'school' as school, c.at, (select count(*) from ama_os.joins j where j.cid = substr(c.key, 11) and j.at > c.at and j.result like 'ok%')::int as form
    from ama_os.cache c where c.key like 'rec_exist:%' and c.at > now() - interval '90 days' and not exists (select 1 from ama_os.join_enrol e where e.cid = substr(c.key, 11) and e.at > c.at and e.status in ('done', 'partial'))
    and not exists (select 1 from ama_os.joins j where j.cid = substr(c.key, 11) and j.at > c.at and j.result like 'ok; paid in EFC%') order by c.at`).map((r) => ({ name: s(r.name), school: s(r.school), at: r.at, state: r.form ? "form in, not paid yet" : "form not sent back yet" })) };
}
