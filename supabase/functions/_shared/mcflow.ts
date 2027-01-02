// 11 Dec 2026 (Mark: everything native): membership changes (upgrade, downgrade, new class) in AMA OS. Staff fill in the change on the
// family page, see the exact text, and AMA OS texts the family a link to sign on AMA OS's own signing page (hub mcStart_ / mcSign_,
// same wording). Records stay on the hub's "Membership changes" tab (through the outbox). The text only goes once AMA OS owns
// 'change_texts' (Automations); before then, starting a change says so and nothing is saved.
// New: an optional staff alert when the family signs ("update EFC"), to the people ticked in Automations (nobody until Mark ticks).
import { existOn, lookUp } from "./recexist.ts";
import { changeStop, planOf } from "./mcplan.ts";
import { sql } from "./amaos.ts";
import { termsText, warmTerms } from "./terms.ts";
import { day } from "./flows.ts";
import { stamp, unstamp } from "./holds.ts";
import { dLong, dShort, dWhen, signUrl } from "./holdflow.ts";
import { deliver, e164, owns, routeTo, sendSms, staffTell } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TAB = "Membership changes", TZ = "Australia/Sydney";
export const MC_TERMS = "The new membership and price start on the date shown. Payments come out in advance for your sessions. All other AMA membership terms stay the same. (Membership terms v2026.2)";
const ms = (v: unknown) => { const t = s(v); if (!t) return 0; const n = Date.parse(t); return isNaN(n) ? 0 : n; };

/** The tab's rows with AMA OS's not-yet-copied changes (new rows too) laid on top. */
export async function mcRows(): Promise<Row[]> {
  const base = await sql`select data from ama_os.mirror where source = ${TAB}`;
  const by = new Map<string, Row>(base.map((r) => [s((r.data as Row)["Request ID"]), { ...(r.data as Row) }]));
  for (const p of await sql`select record_id, op, fields from ama_os.hub_outbox where tab = ${TAB} and done_at is null order by id`) {
    const id = s(p.record_id), f = unstamp(p.fields as Row);
    if (p.op === "add") by.set(id, { ...(by.get(id) ?? {}), ...f, "Request ID": id }); else { const r = by.get(id); if (r) Object.assign(r, f); }
  }
  return [...by.values()];
}
const queue = (id: string, fields: Row, actor: string, op: "add" | "set" = "set") =>
  sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${TAB}, ${id}, 'Request ID', ${op}, ${sql.json(fields as never)}, ${actor})`;

/** hub mcText_ */
export const mcText = (x: { first: string; link: string; students: string; next: string; starts: string }) =>
  "Hi " + x.first + ", here's your AMA membership change to sign: " + x.link + ". It confirms " + x.students + "'s move to " + x.next + " from " + x.starts + ". Any questions, just reply here. AMA";
const yShort = (d: string) => d ? new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T00:00:00Z")).replace(",", "") : "";

export function mcDetails(v: Row) {
  return { kind: "change", id: s(v["Request ID"]), holder: s(v["Account holder"]), first: s(v["First name"]), students: s(v["Students"]), location: s(v["Trains at"]),
    current: s(v["Current membership"]), next: s(v["New membership"]), starts: dLong(v["Starts"]), price: s(v["New price"]), billing: s(v["Billing"]), staff: s(v["Taken by"]),
    terms: termsText("changes", MC_TERMS), closed: /withdrawn/i.test(s(v["Status"])), signedAt: s(v["Signed at"]) ? dWhen(v["Signed at"]) : "",
    signedName: s(v["Signed name"]) };
}

/** hub mcStart_: preview the text (send: false), or save the change and text the family the link to sign. */
export async function mcStart(me: { name: string }, b: Row) {
  const t = (x: unknown, n = 120) => s(x).replace(/\s+/g, " ").slice(0, n);
  const first = t(b.first, 40), holder = t(b.holder || b.first, 80), mob = e164(b.mobile), asked = t(b.students, 160);
  const fam = existOn(me.name), P = fam ? planOf(b.who, s(b.billing)) : null; if (P && !P.ok) return P; // 2 Jan 2027: Mark and Tate, the whole family from EFC (mcplan.ts)
  const starts = day(b.starts), cur = P ? P.current : t(b.current), next = P ? P.next : t(b.next), price = P ? P.price : t(b.price, 60), billing = P ? P.billing : t(b.billing, 30);
  if (!first || !mob) return { ok: false, error: "Add the parent's first name and mobile." };
  const students = P ? P.students : asked;
  if (!students || !cur || !next || !price || !starts) return { ok: false, error: "Fill in the students, current and new membership, start date and new price." };
  const now = new Date(), stampId = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "2-digit", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).replace(/\D/g, "");
  const id = s(b.id) && /^M\d{7}$/.test(s(b.id)) ? s(b.id) : "M" + stampId.slice(-6) + Math.floor(Math.random() * 10);
  const live = await owns("changes");
  const link = await signUrl("changes", id), text = mcText({ first, link, students, next, starts: yShort(starts) });
  if (!b.send) return { ok: true, preview: text, id, live, price: price + " " + billing };
  if (!live) return { ok: false, error: "Membership change texts aren't switched to AMA OS yet (Settings > Automations), so nothing was sent." };
  if ((await mcRows()).some((r) => s(r["Request ID"]) === id)) return { ok: false, error: "This change was already sent." };
  if (P) { let no = ""; try { no = changeStop(P.who, P.was, await lookUp(mob, t(b.school, 40), P.who[0].name), starts); } catch { no = "EFC didn't answer, so nothing was sent. Try again in a minute."; } if (no) return { ok: false, error: no }; }
  await queue(id, { "Request ID": id, "Logged at": stamp(), Status: "sent to sign", "Account holder": holder, "First name": first, Mobile: mob, Email: t(b.email).toLowerCase(), Students: students,
    "Trains at": t(b.school, 40), "Current membership": cur, "New membership": next, Starts: { $day: starts }, "New price": price, Billing: billing, Reason: (t(b.reason, 300) + (P ? " (replaces $" + P.was.toFixed(2) + " a week, old payment cancelled in EFC)" : "")).trim(), "Taken by": me.name }, me.name, "add");
  const r = await deliver("mc:" + id + ":link", { flow: "changes", record: id, kind: "link", channel: "sms", to: holder, body: text }, () => sendSms(mob, text));
  if (/^sent/.test(r)) await queue(id, { "Sign link sent": stamp() }, me.name);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', '', 'membership change sent', ${sql.json({ id, result: r } as never)})`;
  return { ok: true, id, sent: /^sent/.test(r), result: r, native: true };
}

/** hub mcDone_: done in EFC, or withdrawn. */
export async function mcDone(me: { name: string }, b: Row) {
  const id = s(b.id), v = (await mcRows()).find((r) => s(r["Request ID"]) === id); if (!v) return { ok: false, error: "Not found." };
  if (b.withdraw) await queue(id, { Status: "withdrawn" }, me.name);
  else await queue(id, { Status: "done in EFC", "EFC actioned at": stamp(), "EFC actioned by": me.name }, me.name);
  return { ok: true, native: true, mobile: s(v["Mobile"]) };
}

/** The family signed (signing page): save it, and the optional staff alert. */
export async function mcSigned(id: string, name: string) {
  await queue(id, { "Signed at": stamp(), "Signed name": name, Status: "signed: update EFC" }, name + " (family, signing page)");
}
export async function mcTick(id = "") {
  await warmTerms();
  const live = await owns("changes"), out: string[] = [];
  const from = Date.parse(s((await sql`select value from ama_os.settings where key = 'flow_from_holds'`)[0]?.value)) || Date.now();
  for (const v of (await mcRows()).filter((r) => !id || s(r["Request ID"]) === id)) {
    const rid = s(v["Request ID"]); if (!rid || ms(v["Signed at"]) <= from || !/^signed/i.test(s(v["Status"]))) continue;
    const t = "AMA: " + s(v["Account holder"]) + " signed their membership change (" + rid + "): " + s(v["Current membership"]) + " to " + s(v["New membership"]) + ", " + s(v["New price"]) + " " + s(v["Billing"]) + " from " + dShort(v["Starts"]) + ". Please update EFC, then tap Done in EFC on their family page.";
    for (const p of await routeTo("mc_signed", s(v["Taken by"]))) out.push(rid + " " + p + ": " + (await staffTell("mc:" + rid + ":signed-" + p, "changes", rid, "signed", p, t, "", { title: "Membership change signed: " + s(v["Account holder"]), url: "/" }) ? "ok" : "no"));
  }
  void live;
  return out;
}
