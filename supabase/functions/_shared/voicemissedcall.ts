// 18 Dec 2026 (Tate: "if we miss the call this is the AI we get"): the agent that answers when nobody picks up. It saves the call first, then
// tries to help. Sorted: the card comes off. Not sorted, or they hung up: it stays at the top of Home and My Day until someone calls back.
import { sql } from "./amaos.ts";
import { callTopic, d9 } from "./voicepick.ts";
type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
export const MISSED = "Missed call AI", TALK_MIN = 4;
export const isMissed = (b: Row) => s(b.via).toLowerCase() === "missed";
const same = (mobile: string) => sql`status = 'open' and source = ${MISSED} and right(regexp_replace(mobile, '\\D', '', 'g'), 9) = ${d9(mobile)} and at > now() - interval '2 hours'`;
/** What this save is: "first" = just found out why they rang; "solved" = she sorted it; "final" = staff need to call. */
export function missedStage(topic: unknown): "first" | "solved" | "final" {
  const t = s(topic).toLowerCase(); return /\b(not|un)[ -]?(solved|sorted|resolved)/.test(t) ? "final" : /^first note|^first$/.test(t) ? "first" : /solved|sorted|resolved|not needed|sales call|wrong number/.test(t) ? "solved" : "final";
}
/** 20 Dec 2026 (Tate's test: "I need help from a human" got a question back): they only asked for a person, so the phones are offered before any questions. */
export const wantsPerson = (topic: unknown) => /\b(person|human|someone|staff|team member)\b/i.test(s(topic)) && !/link|solved/i.test(s(topic));
export async function missedClose(mobile: string, how: string) {
  if (d9(mobile).length < 8) return; await sql`update ama_os.callbacks set status = 'done', done_at = now(), done_how = ${how}, live_until = null where ${same(mobile)}`;
}
export async function missedSave(x: { name: string; mobile: string; school: string; topic: string; students: string; details: string }, live: boolean) {
  const topic = callTopic(x.topic).topic, until = live ? sql`now() + ${TALK_MIN + " minutes"}::interval` : sql`null`;
  const old = (await sql`select id, details, (live_until > now() - interval '10 minutes') as note from ama_os.callbacks where ${same(x.mobile)} order by id desc limit 1`)[0];
  if (!old) { await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details, source, live_until) values (${x.name || "Name not given"}, ${x.mobile}, ${x.school}, ${topic}, ${x.students}, ${x.details}, ${MISSED}, ${until})`; return; }
  const had = old.note && x.details ? "" : s(old.details), all = !x.details || had.includes(x.details) ? had : x.details.includes(had) ? x.details : [had, x.details].filter(Boolean).join(" | "); // the full story replaces the first note from the same call
  // Rang again a while later: it counts from the new call, so an earlier call back doesn't clear it
  await sql`update ama_os.callbacks set name = case when ${x.name} <> '' then ${x.name} else name end, school = coalesce(nullif(${x.school}, ''), school), students = coalesce(nullif(${x.students}, ''), students),
    topic = case when ${topic}::text <> 'other' and topic is distinct from 'urgent' then ${topic}::text else topic end, details = ${all.slice(0, 1500)}, live_until = ${until}, at = case when at < now() - interval '10 minutes' then now() else at end where id = ${old.id}`;
}
/** 20 Dec 2026 (Tate: "see if it needs a human and then see if a staff member is available", "depends on if a staff member is on"): after the call is
 *  saved as urgent, may she offer to ring the desk phones (GHL "Connect to staff": the main mobile number, which rings phone voip)? Only while an admin is
 *  clocked in where the phones are (the same check as the GHL webhook, adminOn), and not while both phones are on other calls (Tate: "instead of it waiting, see if the phones are active"). Can't tell within 6 seconds: no offer. */
export const PHONES_AT = "Marrickville";
export async function staffOn(look: () => Promise<{ people: unknown[]; errors?: string[] }>, ms = 6000): Promise<boolean> {
  let t: ReturnType<typeof setTimeout> | undefined; const late = new Promise<null>((ok) => { t = setTimeout(() => ok(null), ms); });
  const r = await Promise.race([look().catch((e) => { console.log("who is on: " + e); return null; }), late]); clearTimeout(t);
  if (!r) console.log("who is on: no answer"); else if (r.errors?.length) console.log("who is on: " + r.errors.join("; "));
  return !!r?.people.length;
}
/** How many desk phones are on a call now: live calls in GHL's log, leaving out this caller and anyone talking to the AI. Can't tell: 0, so she still offers. */
export const DESK_PHONES = 2; // phone voip and phone voip 2
export async function phonesBusy(mobile: string, probe: () => Promise<unknown>, ms = 4000): Promise<number> {
  try {
    let t: ReturnType<typeof setTimeout> | undefined; await Promise.race([probe().catch((e) => console.log("phones: " + e)), new Promise((ok) => { t = setTimeout(ok, ms); })]); clearTimeout(t);
    const r = await sql`select count(distinct c.conv_id)::int as n from ama_os.calls c join ama_os.sms_threads t on t.id = c.conv_id where c.status ~ 'ringing|in-progress|initiated|queued' and coalesce(c.duration, 0) = 0
      and c.at > now() - interval '1 hour' and c.updated_at > now() - interval '3 minutes' and right(regexp_replace(t.phone, '\\D', '', 'g'), 9) <> ${d9(mobile)}
      and not exists (select 1 from ama_os.voice_calls v where v.at > c.at and length(coalesce(v.input->>'mobile', '')) > 7 and right(regexp_replace(v.input->>'mobile', '\\D', '', 'g'), 9) = right(regexp_replace(t.phone, '\\D', '', 'g'), 9))`;
    return Number(r[0]?.n) || 0;
  } catch (e) { console.log("phones: " + e); return 0; }
}
/** tried: she rang them in the last 3 minutes. An unanswered transfer comes back to her through the "Phone call" workflow, so without this it goes round. */
export async function connectOffer(mobile: string, on: boolean, busy = 0): Promise<"offer" | "tried" | "nobody" | "busy"> {
  if (!on) return "nobody"; if (busy >= DESK_PHONES) return "busy";
  const r = await sql`update ama_os.callbacks set connect_at = now(), live_until = now() + interval '90 seconds' where ${same(mobile)} and (connect_at is null or connect_at < now() - interval '3 minutes') returning id`;
  if (r.length) { // 21 Dec 2026 (Tate): Kate's summary onto the caller's GHL contact, for the Phone call workflow's whisper (ghlbrief.ts). Not waited for.
    const p = staffBrief(mobile).then((b) => import("./ghlbrief.ts").then((G) => G.briefSet(mobile, b))).catch((e) => console.log("call brief: " + String(e).slice(0, 160)));
    (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(p); }
  return r.length ? "offer" : "tried";
}
/** 20 Dec 2026 (Tate: "the summary we get if it gets transferred, could you change what it includes?"): what staff hear in the handset before they are
 *  joined to a caller Kate is putting through: who, what it's about, the student and school, then one short sentence. GHL's own summary can't be changed. */
const ABOUT: Record<string, string> = { cancel: "wants to cancel", hold: "is asking about a hold", billing: "has a billing question", trial: "is calling about a trial", event: "is calling about camp or an event", class: "has a question about classes" };
export function briefText(r: Row): string {
  const name = s(r.name).replace(/^(name )?(not given|unknown|not provided)$/i, ""), kids = s(r.students), about = ABOUT[s(r.topic).toLowerCase()] ?? "would like to talk to someone";
  const part = s(r.details).split(" | ").sort((a, b) => b.length - a.length)[0] ?? ""; // the fullest note she took
  let why = (/^.*?[.!?;](?=\s|$)/.exec(part)?.[0] ?? part).replace(/[;.]$/, "").replace(/^(the )?caller\s+/i, "").replace(/\b\d[\d ]{7,}\d\b/g, "their number").trim();
  if (why.length > 90) why = why.slice(0, 90).replace(/\s+\S*$/, ""); // the caller waits in silence while this is read out
  return "Put through by Kate. " + (name || "A caller") + " " + about + (kids && kids.toLowerCase() !== name.toLowerCase() ? ", for " + kids : "") + (s(r.school) ? ", " + s(r.school) : "") + "." + (why ? " " + why[0].toUpperCase() + why.slice(1) + "." : "");
}
/** Empty unless Kate is putting this caller through right now; then an unanswered call gets the "unable to answer" message instead of going back to her. */
export async function staffBrief(phone: string): Promise<string> {
  if (d9(phone).length < 9) return "";
  const r = (await sql`select name, school, topic, students, details from ama_os.callbacks where ${same(phone)} and connect_at > now() - interval '3 minutes' order by connect_at desc limit 1`)[0];
  return r ? briefText(r as Row) : "";
}
/** ...and staff picked up a call from this number, so their open card comes off: they have just spoken to us. */
export async function putThrough(phone: string): Promise<number> {
  if (d9(phone).length < 9) return 0;
  await import("./ghlbrief.ts").then((G) => G.briefClear(phone)).catch((e) => console.log("call brief clear: " + String(e).slice(0, 120)));
  // 21 Dec 2026 (Tate): cancels, holds and billing stay on My Day after the call is answered, until someone presses Done. They get a note that the call was answered.
  const KEEP = "\\m(cancel\\w*|holds?|pause\\w*|freez\\w*|suspend\\w*|bill\\w*|payments?|debit\\w*|charg\\w*|refunds?|fees?|invoices?)\\M";
  const kept = await sql`update ama_os.callbacks set details = trim(both ' ' from coalesce(details, '') || ' | ' || ${"Answered by staff " + new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date()) + ". Press Done once it's sorted."}), live_until = null
    where ${same(phone)} and (coalesce(topic, '') || ' ' || coalesce(details, '')) ~* ${KEEP} and coalesce(details, '') not like '%Answered by staff%' returning id`;
  return kept.length + (await sql`update ama_os.callbacks set status = 'done', done_at = now(), done_how = case when connect_at > now() - interval '70 minutes' then 'put through to staff by the AI' else 'they called again and were answered' end, live_until = null
    where ${same(phone)} and not ((coalesce(topic, '') || ' ' || coalesce(details, '')) ~* ${KEEP}) returning id`).length;
}
/** 21 Dec 2026 (Tate: "fix it"): GHL's "Tell AMA OS staff answered" webhook can hang, so AMA OS also checks its own copy of GHL's call log every minute:
 *  an incoming call from a number with an open missed-call card, answered at a desk phone after the card was made, counts as answered (putThrough). */
export async function answeredSweep(): Promise<number> {
  const r = await sql`select distinct b.mobile from ama_os.callbacks b join ama_os.sms_threads t on right(regexp_replace(t.phone, '\\D', '', 'g'), 9) = right(regexp_replace(b.mobile, '\\D', '', 'g'), 9)
    join ama_os.calls c on c.conv_id = t.id where b.status = 'open' and b.source = ${MISSED} and b.at > now() - interval '2 hours' and coalesce(b.details, '') not like '%Answered by staff%'
      and c.dir = 'in' and c.status = 'completed' and c.duration > 0 and c.by_name ilike 'phone voip%' and c.at > now() - interval '2 hours' and c.at >= coalesce(b.connect_at, b.at) - interval '1 minute'`;
  let n = 0; for (const x of r) n += await putThrough(s(x.mobile)).catch((e) => { console.log("answered: " + String(e).slice(0, 120)); return 0; });
  return n;
}
/** 21 Dec 2026 (Tate, after Tulay's call): Kate offered to put them through, nobody answered, so they heard "We are unable to answer at this time".
 *  They get the same callback text as when Kate promises a call (voicecbtext.ts: at most once a day per number, only while it is switched on).
 *  Waits 3 minutes after the offer so an answered transfer has come off first (answeredSweep). */
export async function unansweredText(): Promise<number> {
  const r = await sql`select id, name, mobile from ama_os.callbacks where source = ${MISSED} and status = 'open' and connect_at is not null
    and connect_at < now() - interval '3 minutes' and connect_at > now() - interval '30 minutes' and coalesce(details, '') not like '%Answered by staff%'
    and not exists (select 1 from ama_os.cache k where k.key = 'cbtext_' || ama_os.callbacks.id)`;
  let n = 0; const { cbText } = await import("./voicecbtext.ts");
  for (const x of r) { await sql`insert into ama_os.cache (key, data, at) values (${"cbtext_" + s(x.id)}, '{}'::jsonb, now()) on conflict (key) do nothing`;
    const res = await cbText(s(x.name), s(x.mobile)).catch((e) => String(e)); if (!/^already/.test(res)) n++; console.log("unanswered text: " + res.slice(0, 80)); }
  return n;
}
/** 21 Dec 2026 (Tate): a voicemail left on the main number (after "We are unable to answer at this time") goes on My Day: added to the caller's open
 *  card, or a card of its own. The words come from the call's transcript (callai.ts). Staff numbers are left out. */
export const VOICEMAIL = "Voicemail";
export async function voicemailSweep(): Promise<number> {
  const rows = await sql`select c.id, c.at, t.phone, t.name, a.transcript, a.summary from ama_os.calls c join ama_os.call_ai a on a.call_id = c.id join ama_os.sms_threads t on t.id = c.conv_id
    where c.dir = 'in' and a.status = 'done' and c.at > now() - interval '3 hours' and a.transcript::text ilike '%unable to answer%'
      and not exists (select 1 from ama_os.cache k where k.key = 'vm_' || c.id)`;
  // 27 Dec 2026 (Tate): staff voicemails (a staff call nobody answered at either school) come to My Day too, as a staff message
  const staff = new Map((await sql`select name, phone from ama_os.staff where coalesce(phone, '') <> ''`).map((x) => [d9(s(x.phone)), s(x.name)] as [string, string]).filter(([k]) => k.length === 9));
  let n = 0;
  for (const r of rows) {
    const lines = (r.transcript as { w?: string; text: string }[] ?? []), i = lines.findIndex((l) => /unable to answer/i.test(l.text));
    const said = lines.slice(i + 1).filter((l) => l.w === "c" || l.w === "x").map((l) => l.text).filter((x) => !/team member will give you a call ?back/i.test(x)).join(" ").replace(/\s+/g, " ").trim();
    await sql`insert into ama_os.cache (key, data, at) values (${"vm_" + s(r.id)}, ${sql.json({ words: said.length } as never)}, now()) on conflict (key) do nothing`;
    if (said.split(" ").length < 4) continue; // hung up at the beep
    const phone = s(r.phone), who = staff.get(d9(phone));
    if (who) { await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details, source) values (${who}, ${phone}, '', 'other', '', ${"Staff message from " + who.split(" ")[0] + ": \"" + said.slice(0, 600) + "\""}, ${VOICEMAIL})`; n++; continue; }
    const note = "Voicemail: \"" + said.slice(0, 600) + "\"";
    const open = (await sql`select id from ama_os.callbacks where status = 'open' and right(regexp_replace(mobile, '\\D', '', 'g'), 9) = ${d9(phone)} and at > now() - interval '1 day' order by at desc limit 1`)[0];
    if (open) await sql`update ama_os.callbacks set details = trim(both ' ' from coalesce(details, '') || ' | ' || ${note}), live_until = null where id = ${open.id}`;
    else await sql`insert into ama_os.callbacks (name, mobile, school, topic, students, details, source) values (${s(r.name) || "Name not given"}, ${phone}, '', 'other', '', ${note}, ${VOICEMAIL})`;
    n++;
  }
  return n;
}
/** Home: the missed calls to return now, and anything urgent from the receptionist, with everything the AI was told. */
export async function callNow(list: Row[], who: string, done?: unknown) {
  if (done != null) { const id = Number(done); if (!Number.isInteger(id)) return { ok: false, error: "Which call?" };
    const r = await sql`update ama_os.callbacks set status = 'done', done_at = now(), done_how = 'ticked off', done_by = ${who} where id = ${id} and status = 'open' returning id`; list = list.filter((x) => Number(x.id) !== id); if (!r.length) return { ok: true, gone: true, items: pack(list) }; }
  return { ok: true, items: pack(list) };
}
const pack = (l: Row[]) => l.filter((x) => x.source === MISSED || x.source === VOICEMAIL || x.topic === "urgent").map((x) => ({ id: Number(x.id), name: s(x.name), mobile: s(x.mobile), school: s(x.school), topic: s(x.topic), students: s(x.students), details: s(x.details), missed: x.source === MISSED || x.source === VOICEMAIL,
  when: s(x.when).replace(/^asked /, ""), waiting: Math.max(0, Math.round((Date.now() - new Date(x.at as string).getTime()) / 60000)) }));
