// 22 Dec 2026 (Mark: "full audit of the trial section, look for all gaps, this is revenue costing"). Read only, counts only (no names,
// numbers or ids leave this function). Every GHL trial over the last 60 days, whatever its GHL status, against the after-trial check
// (Trial follow-up tab), the follow-up outcomes, enrolments, the sales pipeline and later trials for the same contact.
import { sql } from "./amaos.ts";
import { chaseOpps, ghl, GHL_LOCATION, sydMidnight, TRIAL_GROUPS } from "./ghl.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const inc = (o: Record<string, number>, k: string, n = 1) => { o[k] = (o[k] || 0) + n; };

export async function trialAudit(days = 60) {
  const today = ymd(Date.now()), sod = sydMidnight(today), from = sod - days * 864e5, to = sod + 15 * 864e5;
  const groups = ((await ghl("/calendars/groups", { locationId: GHL_LOCATION })).groups ?? []) as { id: string; name: string }[];
  type Ev = { id: string; contactId?: string; startTime: string; appointmentStatus?: string; dateAdded?: string; loc: string };
  const evs: Ev[] = [];
  for (const [loc, names] of Object.entries(TRIAL_GROUPS)) for (const n of names) {
    const g = groups.find((x) => x.name === n); if (!g) continue;
    const e = ((await ghl("/calendars/events", { locationId: GHL_LOCATION, groupId: g.id, startTime: from, endTime: to })).events ?? []) as Ev[];
    e.forEach((x) => evs.push({ ...x, loc }));
  }
  const promo = new Set<string>(); try { const { promoCids } = await import("./ghl.ts"); (await promoCids()).forEach((c) => promo.add(c)); } catch { /* */ }
  const fu = await sql`select data from ama_os.mirror where source = 'Trial follow-up'`, F: Record<string, Row> = {}; fu.forEach((r) => { const d = r.data as Row; if (s(d["Event ID"])) F[s(d["Event ID"])] = d; });
  const enr = await sql`select data from ama_os.mirror where source = 'Enrolments'`, E = new Set(enr.map((r) => s((r.data as Row)["Contact ID"])).filter(Boolean));
  const stage: Record<string, string> = {}; try { (await chaseOpps()).forEach((o) => { stage[o.cid] = o.stage; }); } catch { /* */ }
  const byCid: Record<string, Ev[]> = {}; evs.forEach((e) => { if (e.contactId) (byCid[e.contactId] ??= []).push(e); });
  const later = (e: Ev) => (byCid[e.contactId ?? ""] ?? []).some((x) => x.id !== e.id && x.startTime > e.startTime && !/cancel|noshow|no-show/i.test(s(x.appointmentStatus)));
  const joined = (e: Ev) => !!e.contactId && (E.has(e.contactId) || (!!stage[e.contactId] && !/dnd|stop|contact list|nrn|recommend/i.test(stage[e.contactId])));
  const out: Record<string, Record<string, number>> = { past: {}, ghlStatus: {}, unreported: {}, unreportedAge: {}, absent: {}, attended: {}, outcomes: {}, cancelled: {}, noshowGhl: {}, followDue: {}, byLoc: {}, perWeek: {} };
  const seenDup = new Set<string>();
  for (const e of evs) {
    const t = new Date(e.startTime).getTime(), d = ymd(t); if (d >= today) continue; // past trials only
    const k = (e.contactId ?? "") + "|" + e.startTime; if (seenDup.has(k)) { inc(out.past, "duplicate events (same contact, same time)"); continue; } seenDup.add(k);
    const st = s(e.appointmentStatus).toLowerCase() || "none", age = Math.round((sod - sydMidnight(d)) / 864e5), isPromo = !!e.contactId && promo.has(e.contactId);
    inc(out.past, "all"); inc(out.ghlStatus, st); if (isPromo) inc(out.past, "promotion families");
    const r = F[e.id];
    if (/cancel/.test(st)) { inc(out.cancelled, "total"); inc(out.cancelled, later(e) ? "rebooked later" : joined(e) ? "joined anyway" : r ? "has a report" : "nothing since (no rebook, no join)"); continue; }
    if (/noshow|no-show/.test(st)) { inc(out.noshowGhl, "total"); inc(out.noshowGhl, r ? "also reported" : "NOT reported: invisible to every list"); inc(out.noshowGhl, later(e) ? "rebooked later" : joined(e) ? "joined" : "not rebooked, not joined"); continue; }
    if (!r) { inc(out.unreported, "total"); inc(out.unreported, isPromo ? "promotion (left out on purpose)" : "normal");
      if (!isPromo) { inc(out.unreportedAge, age <= 3 ? "1-3 days (shows as 'reports not in')" : "over 3 days (on no list)"); inc(out.unreported, joined(e) ? "normal: joined anyway" : later(e) ? "normal: rebooked later" : "normal: not joined, no later trial"); inc(out.byLoc, e.loc + " unreported"); }
      continue; }
    inc(out.byLoc, e.loc + " reported");
    const att = s(r["Attended"]), fo = s(r["Follow-up"]), next = s(r["Next follow-up"]).slice(0, 10), notes = s(r["Notes"]);
    const lateMark = s(r["Reported at"]) ? ymd(new Date(s(r["Reported at"])).getTime()) > d : false;
    inc(out.outcomes, (att || "?") + " -> " + (fo || "no outcome yet"));
    if (att === "Absent") { inc(out.absent, "total"); inc(out.absent, lateMark ? "marked absent on a later day (no automatic text)" : "marked absent same day (automatic text)");
      inc(out.absent, /Absent text sent/.test(notes) ? "manual absent text sent" : "no manual absent text");
      inc(out.absent, later(e) ? "rebooked (later trial in GHL)" : joined(e) ? "joined" : fo ? "outcome '" + fo + "', not rebooked" : age > 21 ? "NO outcome, over 21 days: dropped off My Day" : "NO outcome yet (on My Day)"); }
    if (att === "Attended") { inc(out.attended, "total"); inc(out.attended, joined(e) ? "joined or in pipeline" : /^recommendation sent/i.test(stage[e.contactId ?? ""] ?? "") ? "recommendation sent, not joined" : fo ? "outcome '" + fo + "'" : age > 21 ? "NO outcome, over 21 days: dropped off My Day" : "NO outcome yet");
      inc(out.attended, "rec " + (s(r["Recommendation sent"]) || "blank")); }
    if (/call again|no answer/i.test(fo)) inc(out.followDue, next && next < today ? (Math.round((sod - sydMidnight(next)) / 864e5) > 14 ? "retry date passed over 14 days ago" : "retry date passed") : "retry date to come");
    inc(out.perWeek, "w" + Math.floor(age / 7));
  }
  const autos = await sql`select key, owner from ama_os.automations`.catch(() => [] as Row[]);
  const sets = await sql`select key, value from ama_os.settings where key ~ '^(voice_|trial|missed|sending)'`.catch(() => [] as Row[]);
  return { ok: true, days, events: evs.length, ...out, automations: Object.fromEntries(autos.map((a) => [s(a.key), s(a.owner)])), settings: Object.fromEntries(sets.map((a) => [s(a.key), s(a.value).slice(0, 20)])) };
}
