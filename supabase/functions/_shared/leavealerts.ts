// 27 Dec 2026 (Tate, "Retiring the hub" item 11): new leave requests, shifts that need cover, and the head instructors' leave asked of
// Grand Master by text (hub payLeaveTick_, payCoverTick_, headLeave_, headLeaveTick_). Same times, people and words as the hub.
// Nothing at all until the automation leave_alerts is AMA OS's, which stops the hub's side at the same moment.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { addUpdate, inbound, MGR } from "./clock.ts";
import { coverList, dep, depAll, meta } from "./deputy.ts";
import { deliver, owns, sendSms, staffMobile, staffTell } from "./send.ts";
import { tab } from "./wave1.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim(), TZ = "Australia/Sydney", HUB = "https://train.australianmartialarts.com.au/admin", err = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 120);
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const hour = (d: Date) => Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d));
const nice = (d: string) => AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d.slice(0, 10) + "T12:00:00Z")).replace(",", "");
const cap = (n: unknown) => { const f = s(n).split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };
const at = (v: unknown) => Date.parse(s((v as Row)?.$date ?? v)) || 0, dayOf = (v: unknown) => { const x = s((v as Row)?.$date ?? v); return /T/.test(x) ? ymd(new Date(x)) : x.slice(0, 10); };
const NOTIFY = ["busra", "sarah", "mark", "hakan"], COVER = { warn: 72, urgent: 24, from: 8, until: 20 };
export const HEAD = { who: ["mark", "sarah", "hakan", "busra"], approver: "ridvan", rules: [[1, "Annual leave"], [2, "Unpaid leave"], [8, "Long service leave"], [9, "Time off in lieu"], [10, "Other paid leave"]] as [number, string][] };

export function leaveText(l: Row, name: string, type: string) {
  const a = s(l.DateStart).slice(0, 10), b = s(l.DateEnd).slice(0, 10);
  return "New leave request: " + cap(name || l.EmployeeName) + ", " + nice(a) + (a === b ? "" : " to " + nice(b)) + " (" + (type || "leave") + ")" + (s(l.Comment) ? ': "' + s(l.Comment).slice(0, 80) + '"' : "") + ". Approve or decline in the hub: Payroll & Rostering, Leave. " + HUB;
}
export type Need = { id: number; when: string; school: string; role: string; reason: string; hoursAway: number; cands: { name: string; hrs: number }[] };
export type Alert = { need: Need; kind: "Cover alert (24h)" | "Cover alert (3 days)"; to: string[]; text: string; opts: string };
/** Who to tell about which shift now. `done` is what has gone out already: "<kind>|<roster id>". */
export function coverAlerts(needs: Need[], done: Set<string>, dowOf: (n: Need) => number): Alert[] {
  const out: Alert[] = [];
  for (const n of needs) {
    const c = n.cands.slice(0, 3), opts = c.length ? "Options: " + c.map((x) => cap(x.name) + " (" + x.hrs + "h this wk)").join(", ") + "." : "No one ticked for this role and school is free.";
    const what = n.when + " at " + n.school + " (" + n.role + "), " + n.reason.charAt(0).toLowerCase() + n.reason.slice(1), b = done.has("Cover alert (24h)|" + n.id), a = b || done.has("Cover alert (3 days)|" + n.id);
    if (n.hoursAway <= COVER.urgent && !b) out.push({ need: n, kind: "Cover alert (24h)", opts, to: [...new Set([MGR[n.school]?.[dowOf(n)], "busra"].filter(Boolean) as string[])], text: "Still no cover for " + what + ". " + opts + " Please sort cover or let Busra know. Assign in the hub: Payroll & Rostering, Leave. " + HUB });
    else if (n.hoursAway <= COVER.warn && !a) out.push({ need: n, kind: "Cover alert (3 days)", opts, to: ["busra"], text: "Shift needs cover: " + what + ". " + opts + " Assign in the hub: Payroll & Rostering, Leave. " + HUB });
  }
  return out;
}
export const forPerson = (who: string, x: string) => who === "busra" ? x.replace(" Please sort cover or let Busra know.", " Please sort cover.") : x;
const span = (a: string, b: string, on = true) => a === b ? (on ? "on " : "") + nice(a) : (on ? "from " : "") + nice(a) + " to " + nice(b);
export const headText = (first: string, a: string, b: string, type: string, why: string) => "Hi Grand Master, " + first + " would like to request leave " + span(a, b) + " (" + type + ")" + (why ? ": '" + why + "'" : "") + ". Reply YES to approve or NO to decline. Thank you.";
/** "yes", "no", or "" when the reply is neither (left for a person to read). */
export const answer = (x: string) => /^\s*(yes|y|yep|yeah|approve|approved|ok|okay|sure|fine)\b/i.test(x) ? "yes" : /^\s*(no|n|nope|decline|declined|not)\b/i.test(x) ? "no" : "";

const queue = (t: string, col: string, id: string, op: "add" | "set", f: Row) => sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values (${t}, ${id}, ${col}, ${op}, ${sql.json(f as never)}, 'AMA OS')`;
const save = (k: string, v: unknown) => sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;

async function leaves(preview: boolean, since: number) {
  const today = ymd(new Date()), [m, lv] = await Promise.all([meta(), depAll("Leave", { s1: { field: "Status", type: "eq", data: 0 } })]), open = lv.filter((l) => s(l.DateEnd).slice(0, 10) >= today), out: string[] = [];
  const had = (await sql`select data from ama_os.cache where key = 'leave_seen'`)[0]?.data as { ids?: number[] } | undefined, seen = new Set(had?.ids ?? []);
  for (const l of open) {
    const id = Number(l.Id); if (seen.has(id)) continue; const txt = leaveText(l, m.names[s(l.Employee)] ?? "", m.rules[s(l.LeaveRule)] ?? "");
    if (preview) { out.push(txt); continue; }
    seen.add(id); if (!had && !(at(l.Created) > since)) continue; // already told by the hub, before the switch
    for (const n of NOTIFY) await staffTell("leave:" + id + ":" + n, "leavealerts", "leave:" + id, "leave", n, txt, "", { title: "Leave request", now: true, tag: "staff-leave" });
    out.push(txt);
  }
  if (!preview) await save("leave_seen", { ids: [...seen].slice(-300) }); return out;
}
async function cover(preview: boolean) {
  const h = hour(new Date()); if (!preview && (h < COVER.from || h >= COVER.until)) return [];
  const [c, log, ro] = await Promise.all([coverList(tab), tab("Shift changes", "Deputy roster id", true), sql`select record_id, kind from ama_os.flow_sends where flow = 'leavealerts' and kind in ('Cover alert (24h)', 'Cover alert (3 days)') and at > now() - interval '8 days'`]);
  const done = new Set([...log.filter((r) => /^Cover alert/.test(s(r["Action"])) && at(r["At"]) > Date.now() - 8 * 864e5).map((r) => s(r["Action"]) + "|" + s(r["Deputy roster id"])), ...ro.map((r) => r.kind + "|" + s(r.record_id).replace("roster:", ""))]);
  const list = coverAlerts(c.needs as unknown as Need[], done, (n) => new Date(ymd(new Date(Date.now() + n.hoursAway * 36e5)) + "T12:00:00Z").getUTCDay() || 7);
  if (preview) return list.map((a) => a.to.map(cap).join(", ") + ": " + a.text);
  for (const a of list) {
    for (const n of a.to) { const x = forPerson(n, a.text); await staffTell("cover:" + a.need.id + ":" + a.kind + ":" + n, "leavealerts", "roster:" + a.need.id, a.kind, n, x, "", { title: "Shift needs cover", now: true, tag: "staff-cover" }); if (n === "busra") await addUpdate(x, "Busra"); }
    await queue("Shift changes", "Deputy roster id", s(a.need.id), "add", { At: { $date: new Date().toISOString() }, By: "AMA OS", Action: a.kind, Person: a.to.map(cap).join(", "), School: a.need.school, Shift: a.need.when, Change: a.need.reason, Reason: a.opts, Result: "Sent" });
  }
  return list.map((a) => a.text);
}
async function toDeputy(r: Row): Promise<string> {
  const emp = Number(r["Deputy ID"]), rule = Number(r["Leave type ID"]), a = dayOf(r["From"]), b = dayOf(r["To"]); if (!emp) return "Not added: no Deputy ID";
  const { sydney } = await import("./clock.ts"), note = (s(r["Reason"]) ? s(r["Reason"]) + " " : "") + "(approved by Grand Master by text, via AMA OS)"; let e = "";
  try { const x = await dep("resource/Leave", { method: "POST", body: JSON.stringify({ Employee: emp, LeaveRule: rule, Start: sydney(a, 0, 0), End: sydney(b, 23, 59) + 59, DateStart: a, DateEnd: b, AllDay: true, Status: 1, Comment: note, ApprovalComment: "Approved by Grand Master" }) }) as Row; if (x?.Id) return "Added to Deputy (#" + x.Id + ")"; e = JSON.stringify(x).slice(0, 120); } catch (x) { e = err(x); }
  return "Not added: " + e;
}
async function heads() {
  const wait = (await tab("Head leave", "ID", true)).filter((r) => s(r["Status"]) === "Waiting" && s(r["ID"])).sort((a, b) => at(a["Text sent at"]) - at(b["Text sent at"])), r = wait[0]; if (!r) return "";
  const mob = await staffMobile(HEAD.approver); if (!mob) return "no mobile"; const id = s(r["ID"]);
  const last = Number(((await sql`select data from ama_os.cache where key = 'headleave_last'`)[0]?.data as { at?: number })?.at ?? 0), msg = await inbound(mob, Math.max(Math.floor(at(r["Text sent at"]) / 1000), last)); if (!msg) return "";
  await save("headleave_last", { at: msg.at }); const a = answer(msg.body); if (!a) return "";
  if ((await sql`select 1 from ama_os.flow_sends where key = ${"headleave:" + id + ":answer"}`).length) return ""; // answered already
  const res = a === "yes" ? await toDeputy(r) : "", ok = /^Added/.test(res), f = dayOf(r["From"]), t = dayOf(r["To"]), first = s(r["Name"]);
  await queue("Head leave", "ID", id, "set", { Status: a === "yes" ? "Approved" : "Declined", Reply: msg.body.slice(0, 200), "Replied at": { $date: new Date(msg.at * 1000).toISOString() }, Deputy: res });
  if (a === "yes" && !ok) await staffTell("headleave:" + id + ":fix", "leavealerts", id, "headfix", "busra", "Grand Master approved " + first + "'s leave (" + span(f, t, false) + ", " + s(r["Leave type"]) + ") but AMA OS could not add it to Deputy. Please add it in Deputy.", "", { title: "Leave to add in Deputy", now: true });
  await staffTell("headleave:" + id + ":answer", "leavealerts", id, "headanswer", first, "Grand Master " + (a === "yes" ? "approved" : "declined") + " your leave, " + span(f, t, false) + "." + (ok ? " It's now in Deputy." : ""), "", { title: "Your leave", now: true });
  return first + " " + a;
}
/** Every 5 minutes. */
export async function leaveTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (o.preview) return { ok: true, leave: await leaves(true, 0), cover: await cover(true) };
  if (!(await owns("leavealerts"))) return { off: true };
  if (!(await sql`insert into ama_os.cache (key, data, at) values ('leave_run', '{}'::jsonb, now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '4 minutes' returning 1`).length) return { busy: true };
  const mv = (await sql`select moved_at from ama_os.automations where key = 'leave_alerts'`)[0]?.moved_at, since = mv ? new Date(mv as string).getTime() : Date.now(), out: Row = { ok: true };
  for (const [k, f] of [["heads", heads], ["leave", () => leaves(false, since)], ["cover", () => cover(false)]] as [string, () => Promise<unknown>][]) try { out[k] = await f(); } catch (e) { out[k] = err(e); console.log("leave alerts " + k + " " + err(e)); } // one failing never stops the others
  return out;
}
/** A head instructor asks Grand Master for leave from the Leave screen (hub headLeave_). Null while the hub still does it. */
export async function headAsk(me: { name: string }, b: Row): Promise<Row | null> {
  if (!(await owns("leavealerts"))) return null;
  const first = s(me.name).split(/\s+/)[0], k = first.toLowerCase(), from = s(b.from), to = s(b.to || b.from), why = s(b.reason).replace(/\s+/g, " ").slice(0, 120), rule = HEAD.rules.find((r) => r[0] === Number(b.rule)), D = /^\d{4}-\d{2}-\d{2}$/;
  if (!HEAD.who.includes(k)) return { ok: false, error: "Only head instructors can use this." };
  if (!D.test(from) || !D.test(to) || to < from) return { ok: false, error: "Check the dates." }; if (!rule) return { ok: false, error: "Choose the type of leave." };
  const text = headText(first, from, to, rule[1], why); if (b.preview) return { ok: true, preview: true, text };
  const mob = await staffMobile(HEAD.approver); if (!mob) return { ok: false, error: "Could not find Grand Master's mobile." };
  const m = await meta(), p = m.people.find((x) => x.name.toLowerCase().split(" ")[0] === k), sent0 = new Date(), id = "HL" + sent0.toISOString().replace(/\D/g, "").slice(2, 14);
  const r = await deliver("headleave:" + id, { flow: "leavealerts", record: id, kind: "headask", channel: "sms", to: mob, body: text }, () => sendSms(mob, text)); if (!/^sent/.test(r)) return { ok: false, error: "The text to Grand Master did not send. Try again." };
  await queue("Head leave", "ID", id, "add", { ID: id, "Requested at": { $date: sent0.toISOString() }, Name: first, "Deputy ID": p?.id ?? "", From: from, To: to, "Leave type ID": rule[0], "Leave type": rule[1], Reason: why, Status: "Waiting", "Text sent at": { $date: sent0.toISOString() } });
  return { ok: true, text };
}
