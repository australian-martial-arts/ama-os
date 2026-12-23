// AMA OS reads GHL directly (its own key from ama_os.connections), the same way the hub does.
import { AU } from "./au.ts";
import { key as secretKey } from "./keys.ts";
import { sql } from "./amaos.ts";

const BASE = "https://services.leadconnectorhq.com", VERSION = "2021-04-15", LOCATION = "mJHWOMMUzCTf7U6UVESA", TZ = "Australia/Sydney";
// Same as the hub's CONFIG.locations: which GHL calendar groups are trials for each school.
export const TRIAL_GROUPS: Record<string, string[]> = {
  Auburn: ["Trials - Auburn"], Concord: ["Trials - Concord"], Marrickville: ["Trials - Marrickville", "Open Days Marrickville"],
  Sydenham: ["Trials - Sydenham"], Sylvania: ["Trials - Sylvania"],
};
// Promotion families are not trials (hub PROMO.tags).
const PROMO_TAGS = ["bf2026-paid", "bf2026-gift", "school-readiness-paid", "xmas2026-paid", "ny2027-paid"];
const REC_TAGS = ["in joining chase", "efc link sent automatically", "awaiting efc payment", "online trial booking - pending enrolment"];
const CF = { student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV" };

let TOKEN = "";
async function token() { if (TOKEN) return TOKEN; TOKEN = await secretKey("GHL_TOKEN"); return TOKEN; } // 8 Dec 2026: saved key, else the Supabase secret
/** 7 Dec 2026: a contact's mobile for AMA OS's own trial records (cached 15 minutes). */
export async function contactPhone(cid: string) { return await cached("ghl_ph_" + cid, 900, async () => { try { const d = await ghl("/contacts/" + cid); return String((d.contact ?? d).phone ?? ""); } catch { return ""; } }); }
export async function ghlConnected() { return !!(await token()); }
/** 17 Dec 2026: a GHL answer as it comes (for call recordings, which are audio, and answers that may be missing). Never throws on a status. */
export async function ghlRaw(path: string, accept = "application/json") {
  return await fetch(BASE + path, { headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: accept }, signal: AbortSignal.timeout(20000) });
}
export async function ghl(path: string, q: Record<string, string | number> = {}) {
  const u = new URL(BASE + path); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  // 8 Dec 2026: never wait more than 12 seconds for GHL (one slow answer was holding Close the sale for over a minute)
  const r = await fetch(u, { headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("GHL " + path + " " + r.status);
  return await r.json();
}
/** 20 Dec 2026: a POST to GHL (an email reply from AMA OS's Team inbox). Never throws on a status. */
export async function ghlPost(path: string, body: unknown) {
  const r = await fetch(BASE + path, { method: "POST", headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const text = await r.text(); let j: unknown = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
  return { code: r.status, body: j, text };
}
/** 21 Dec 2026: a PUT to GHL (marking a conversation read). Never throws on a status. */
export async function ghlPut(path: string, body: unknown) {
  const r = await fetch(BASE + path, { method: "PUT", headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const text = await r.text(); return { code: r.status, text };
}
export const GHL_LOCATION = LOCATION;
/** 18 Dec 2026: for someone waiting on the phone. A copy past its time is still used (up to a day old) and renewed in the background for the next one. */
export async function cachedNow<T>(key: string, secs: number, fn: () => Promise<T>): Promise<T> {
  const hit = (await sql`select data, at from ama_os.cache where key = ${key}`)[0], age = hit ? Date.now() - new Date(hit.at as string).getTime() : Infinity;
  if (age < secs * 1000) return hit.data as T;
  const renew = async () => { const data = await fn(); await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; return data; };
  if (age > 864e5) return await renew();
  const p = renew().catch((e) => console.log("renew " + key + ": " + e)), rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime; rt?.waitUntil(p);
  return hit.data as T;
}
export async function cached<T>(key: string, secs: number, fn: () => Promise<T>): Promise<T> {
  const hit = await sql`select data, at from ama_os.cache where key = ${key}`;
  if (hit.length && Date.now() - new Date(hit[0].at as string).getTime() < secs * 1000) return hit[0].data as T;
  const data = await fn();
  await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return data;
}
async function pool<A, B>(items: A[], n: number, fn: (a: A) => Promise<B>) { const out: B[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }

/** Epoch ms of midnight in Sydney on a YYYY-MM-DD day (handles daylight saving). */
const OFFSET_FMT = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" }), MIDNIGHTS = new Map<string, number>(); // 12 Dec 2026: made once (it was being made for every date)
export function sydMidnight(day: string) {
  const hit = MIDNIGHTS.get(day); if (hit !== undefined) return hit;
  const guess = new Date(day + "T00:00:00Z").getTime();
  const off = (ms: number) => { const p = OFFSET_FMT.formatToParts(new Date(ms)).find((x) => x.type === "timeZoneName")?.value ?? "GMT+10";
    const m = /GMT([+-])(\d+)(?::(\d+))?/.exec(p); return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +(m[3] ?? 0)) : 600; };
  const v = guess - off(guess - 12 * 36e5) * 60000; MIDNIGHTS.set(day, v); return v;
}
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => AU({ timeZone: TZ, ...o }).format(new Date(ms));
const ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const dayText = (ms: number) => fmt(ms, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
const timeText = (ms: number) => fmt(ms, { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase().replace(/\s/g, " ");
const short = (full: string) => { const p = String(full || "").trim().split(/\s+/).filter(Boolean); return !p.length ? "" : p.length === 1 ? p[0] : p[0] + " " + p[p.length - 1].charAt(0).toUpperCase() + "."; };
const className = (name: string) => { if (!name) return "Trial"; const p = String(name).split("|").map((x) => x.trim()); return p.length >= 3 ? p.slice(2).join(" ") : p.length === 2 ? p[1] : "Trial"; };
const titleKids = (t: string) => { const m = /^(.+?) - .+ trial$/i.exec(String(t || "").trim()); return m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : []; };
const progMid = (t: string) => { const m = /\(([^()]+) (\d+) of (\d+)\) trial$/i.exec(String(t || "").trim()); if (!m) return ""; const n = +m[2], N = +m[3]; return n < N ? `Program ${n} of ${N}` : ""; };

type Ev = { id: string; contactId?: string; calendarId: string; startTime: string; endTime?: string; title?: string; appointmentStatus?: string; dateAdded?: string };
type Contact = { name: string; tags: string[]; kids: string[] };

/** GHL trial events from 60 days back to 15 ahead (cached 3 minutes), shared by the trial list and trial numbers. */
export async function trialEvents(from: number, to: number, key = "ghl_trial_events", secs = 0) {
  return await cached(key, secs || (key === "ghl_trial_events_reply" ? 600 : 180), async () => { // 8 Dec 2026: the enquiry check's wide window is kept 10 minutes (it is slow to fetch)
    const groups = ((await ghl("/calendars/groups", { locationId: LOCATION })).groups ?? []) as { id: string; name: string }[];
    const cals = ((await ghl("/calendars/", { locationId: LOCATION })).calendars ?? []) as { id: string; name: string }[];
    const calName: Record<string, string> = Object.fromEntries(cals.map((c) => [c.id, c.name]));
    const out: { loc: string; e: Ev }[] = [];
    for (const [loc, names] of Object.entries(TRIAL_GROUPS)) {
      const byId: Record<string, Ev> = {};
      for (const n of names) {
        const g = groups.find((x) => x.name === n); if (!g) continue;
        const evs = ((await ghl("/calendars/events", { locationId: LOCATION, groupId: g.id, startTime: from, endTime: to })).events ?? []) as Ev[];
        const seen = new Set<string>();
        evs.filter((e) => !/^(cancelled|canceled|noshow|no-show)$/i.test(String(e.appointmentStatus ?? "")))
          .sort((a, b) => String(a.dateAdded ?? "").localeCompare(String(b.dateAdded ?? "")))
          .forEach((e) => { const k = e.contactId ? e.contactId + "|" + e.calendarId + "|" + e.startTime : ""; if (k && seen.has(k)) return; if (k) seen.add(k); byId[e.id] = e; });
      }
      Object.values(byId).forEach((e) => out.push({ loc, e: { ...e, title: e.title ?? "", calendarId: e.calendarId, cls: className(calName[e.calendarId] ?? "") } as Ev & { cls: string } }));
    }
    return out;
  });
}
/** "1st trial", "Trial 2 of 2"... same rules as the hub's tcTrialLabel_. */
function trialNumFn(raw: { loc: string; e: Ev }[], fu: Record<string, Record<string, unknown>>, from: number) {
  const absent = new Set(Object.keys(fu).filter((id) => fu[id]["Attended"] === "Absent"));
  const byC: Record<string, Record<string, string[]>> = {};
  raw.forEach(({ e }) => { if (!e.contactId) return; const d = ymd(new Date(e.startTime).getTime()); ((byC[e.contactId] ??= {})[d] ??= []).push(e.id); });
  // Walk-ins count as visits too (hub tcTrialNums_): event IDs starting with W, by trial date.
  Object.values(fu).forEach((r) => { const id = String(r["Event ID"]), cid = String(r["Contact ID"] ?? ""); if (id.charAt(0) !== "W" || !cid) return;
    const d0 = String(r["Trial date"] ?? ""), m = /^(\d{4}-\d{2}-\d{2})/.exec(d0); const d = m ? m[1] : (d0 ? ymd(new Date(d0).getTime()) : ""); if (!d || sydMidnight(d) < from) return;
    ((byC[cid] ??= {})[d] ??= []).push(id); });
  const num = (cid: string, d: string) => { const days = Object.keys(byC[cid] ?? {}).sort(); if (!days.includes(d)) return "";
    const counted = days.filter((x) => !byC[cid][x].every((id) => absent.has(id))); const k = counted.filter((x) => x < d).length + 1, n = counted.length;
    return n === 2 ? "Trial " + Math.min(k, 2) + " of 2" : (k === 1 ? "1st" : k === 2 ? "2nd" : k === 3 ? "3rd" : k + "th") + " trial"; };
  return num;
}
/** 8 Dec 2026: trial numbers for any trial in the last 60 days (trial follow-up list). */
export async function trialNumbers(followup: Record<string, unknown>[]) {
  const sod = sydMidnight(ymd(Date.now())), from = sod - 60 * 864e5, to = sod + 15 * 864e5;
  const fu: Record<string, Record<string, unknown>> = {}; followup.forEach((r) => { if (r["Event ID"]) fu[String(r["Event ID"])] = r; });
  const promo = new Set(await promoCids().catch(() => [] as string[])); // hub eventsForLocation_ leaves promotion families out of trial numbers
  return trialNumFn((await trialEvents(from, to)).filter((x) => !x.e.contactId || !promo.has(x.e.contactId)), fu, from);
}
/** Contacts carrying a promotion tag (hub promoCids_), cached 10 minutes. */
export async function promoCids() {
  return await cached("ghl_promo_cids", 600, async () => {
    const ids: string[] = [];
    for (const tag of PROMO_TAGS) for (let page = 1; page <= 20; page++) {
      const r = await fetch(BASE + "/contacts/search", { signal: AbortSignal.timeout(12000), method: "POST", headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ locationId: LOCATION, pageLimit: 100, page, filters: [{ field: "tags", operator: "contains", value: tag }] }) });
      if (!r.ok) throw new Error("GHL search " + r.status);
      const cs = ((await r.json()).contacts ?? []) as { id: string }[]; cs.forEach((c) => { if (!ids.includes(c.id)) ids.push(c.id); }); if (cs.length < 100) break;
    }
    return ids;
  });
}
/** 11 Dec 2026: contact ids carrying one tag (hub campTagMap_'s search), cached 30 minutes. */
export async function tagCids(tag: string) {
  return await cached("ghl_tag_" + tag, 1800, async () => {
    const ids: string[] = [];
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(BASE + "/contacts/search", { signal: AbortSignal.timeout(12000), method: "POST", headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({ locationId: LOCATION, pageLimit: 100, page, filters: [{ field: "tags", operator: "contains", value: tag }] }) });
      if (!r.ok) throw new Error("GHL search " + r.status);
      const cs = ((await r.json()).contacts ?? []) as { id: string }[]; cs.forEach((c) => { if (!ids.includes(c.id)) ids.push(c.id); }); if (cs.length < 100) break;
    }
    return ids;
  });
}
/** Trials with no after-trial report, for the "missing" note (hub tcFollowUps_). */
export async function trialEventsRecent() { const sod = sydMidnight(ymd(Date.now())); return await trialEvents(sod - 60 * 864e5, sod + 15 * 864e5); }

/** The hub's trial list (Trials card), built straight from GHL. Records (after-trial check, enrolments, hub bookings) come from AMA OS's copy for now. */
export async function trialsFromGhl(rec: { followup: Record<string, unknown>[]; bookings: Record<string, unknown>[]; enrolledCids: Set<string>; joinedAt?: Record<string, number>; joinedWho?: Record<string, { nm: string; name: string; d: number }[]> }) {
  const now = Date.now(), today = ymd(now);
  const sod = sydMidnight(today);
  const from = sod - 60 * 864e5, to = sod + 15 * 864e5, showFrom = sod - 6 * 864e5, showTo = sod + 8 * 864e5;
  const raw = await trialEvents(from, to);
  // Contacts for the trials on screen (names, tags), cached 15 minutes each.
  const shown = raw.filter((x) => { const t = new Date(x.e.startTime).getTime(); return t >= showFrom && t < showTo; });
  const cids = [...new Set(shown.map((x) => x.e.contactId).filter(Boolean))] as string[];
  const contacts: Record<string, Contact | null> = {};
  await pool(cids, 6, async (cid) => {
    contacts[cid] = await cached("ghl_c_" + cid, 900, async () => {
      try { const d = await ghl("/contacts/" + cid); const c = d.contact ?? d; const f: Record<string, string> = {}; (c.customFields ?? []).forEach((x: { id: string; value: string }) => { f[x.id] = x.value; });
        return { name: [c.firstName, c.lastName].filter(Boolean).join(" ") || c.name || "Unknown", tags: (c.tags ?? []).map((t: string) => String(t).trim().toLowerCase()), kids: [f[CF.student_1], f[CF.student_2]].filter(Boolean).map(String), phone: String(c.phone ?? "") };
      } catch { return null; }
    });
  });
  // After-trial check rows by event, absent events, and trial numbers (same rules as the hub).
  const fu: Record<string, Record<string, unknown>> = {}; rec.followup.forEach((r) => { if (r["Event ID"]) fu[String(r["Event ID"])] = r; });
  const num = trialNumFn(raw, fu, from);
  const src: Record<string, string> = {}; rec.bookings.forEach((r) => { const k = String(r["Event ID"] ?? ""); if (!k) return; if (/\(confirmed/i.test(String(r["Booked by"] ?? ""))) { src[k] ??= "confirmed"; } else src[k] = "hub"; });
  // 12 Dec 2026 (Tate): which promotion, not just that there is one (still empty when none, so every "if promo" check is unchanged)
  const PROMO_NAME: Record<string, string> = { "bf2026-paid": "Black Friday", "bf2026-gift": "Black Friday gift", "school-readiness-paid": "School readiness", "xmas2026-paid": "Christmas", "ny2027-paid": "New Year" };
  const promo = (c: Contact | null) => { const t = c ? c.tags.find((x) => PROMO_TAGS.includes(x)) : undefined; return t ? PROMO_NAME[t] ?? "Promotion" : ""; };
  // 26 Nov 2026 (Mark): promotion families count as trials too (they are all families to convert); marked so staff can see it.
  const trials = shown.map(({ loc, e }) => {
    const t = new Date(e.startTime).getTime(), c = e.contactId ? contacts[e.contactId] : null, past = t + 45 * 60000 < now;
    const full = titleKids(e.title ?? "").length ? titleKids(e.title ?? "") : (c?.kids ?? []), kids = full.map(short);
    const row = fu[e.id], att = row ? String(row["Attended"] ?? "") : "", tags = c?.tags ?? [];
    // 12 Dec 2026 (Mark, Joseph R.): enrolled means THIS trial's student joined, not someone else on the same family contact
    const fam = e.contactId ? (rec.joinedWho ?? {})[e.contactId] ?? [] : [], mine = fam.filter((x) => full.some((k) => String(k).toLowerCase().split(/\s+/)[0] === x.nm));
    const famEnrolled = tags.includes("enrolled") || (!!e.contactId && rec.enrolledCids.has(e.contactId));
    const enrolled = fam.length ? mine.length > 0 : famEnrolled;
    const famNote = fam.length && !mine.length ? fam.map((x) => x.name.split(/\s+/)[0] + " enrolled " + new Date(x.d).toLocaleDateString("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short" })).join(", ") : "";
    const recd = (row && String(row["Recommendation sent"]) === "Yes") || REC_TAGS.some((x) => tags.includes(x));
    const status = enrolled ? "Enrolled" : recd ? "Rec sent" : progMid(e.title ?? "") || (att === "Absent" ? "Absent" : att === "Attended" ? "Attended" : att === "Rebooked" ? "Rebooked" : past ? "No update" : "");
    const ja = enrolled && e.contactId ? (mine.length ? Math.min(...mine.map((x) => x.d)) : (rec.joinedAt ?? {})[e.contactId] ?? 0) : 0; // 12 Dec 2026 (Mark): "Enrolled 3 Dec" so an earlier join isn't mistaken for today's
    // 13 Dec 2026 (Mark): "if the trial enrolls then they should be marked as arrived": joined on or after the trial day = they came
    const attAuto = !!ja && ja >= t - 12 * 3600000 && att !== "Attended", attEff = attAuto ? "Attended" : att;
    return { t, id: e.id, cid: e.contactId ?? "", src: src[e.id] ?? "online", day: dayText(t), time: timeText(t), loc, joinedAt: ja, famNote,
      who: kids.length ? kids.join(" & ") : short(c?.name ?? "") + " (parent)", cls: (e as Ev & { cls: string }).cls, num: e.contactId ? num(e.contactId, ymd(t)) : "", past: t < now, status, promo: promo(c ?? null),
      mob: String((c as { phone?: string } | null)?.phone ?? (row ? row["Mobile"] ?? "" : "")).replace(/\D/g, "").slice(-9), // 10 Dec 2026: tap a name to open the family
      att: attEff, attAuto, rec: row ? String(row["Recommendation sent"] ?? "") : "", kidsFull: full.join(" & "), parent: c?.name ?? "", end: e.endTime ? new Date(e.endTime).getTime() : 0, cal: e.calendarId }; // 7 Dec 2026: full names for AMA OS's own trial records
  });
  // Walk-ins: recommendations logged with no trial booked (event IDs start with W), as on the hub.
  Object.values(fu).forEach((r) => { const id = String(r["Event ID"]); if (id.charAt(0) !== "W") return;
    const at = new Date(String(r["Reported at"] || r["Trial date"] || "")).getTime(); if (!at || at < showFrom || at >= showTo) return;
    const wcid = String(r["Contact ID"] ?? "");
    trials.push({ t: at, id, cid: wcid, src: "", day: dayText(at), time: timeText(at), loc: String(r["Location"] ?? ""), who: String(r["Child"] || r["Parent"] || ""), mob: String(r["Mobile"] ?? "").replace(/\D/g, "").slice(-9), cls: (() => { const ch = String(r["Child"] ?? "").toLowerCase().split(" — ")[0].trim(); // 10 Dec 2026: a recommendation after an earlier trial (logged under other parent details) says so
      const tr = ch ? Object.values(fu).find((x) => String(x["Event ID"] ?? "").charAt(0) !== "W" && String(x["Child"] ?? "").toLowerCase().trim() === ch) : undefined;
      return tr ? "Recommendation after their trial on " + String(tr["Trial date"] ?? "").slice(0, 10) + (String(tr["Mobile"] ?? "").replace(/\D/g, "").slice(-9) !== String(r["Mobile"] ?? "").replace(/\D/g, "").slice(-9) ? " (sent under different parent details)" : "") : ""; })() || "Recommendation only, no trial booked" + (String(r["Reported by"] ?? "").trim() ? " (sent by " + String(r["Reported by"]).trim().split(" ")[0] + ")" : ""), num: wcid ? num(wcid, ymd(at)) : "", past: true,
      status: rec.enrolledCids.has(String(r["Contact ID"] ?? "")) ? "Enrolled" : "Rec sent", joinedAt: (rec.joinedAt ?? {})[wcid] ?? 0, walkin: true } as never); });
  return trials.sort((a, b) => a.t - b.t);
}

/** Last message in each family's GHL conversation (for absentee replies), the same calls as the hub's absReplies_.
 *  Contact ids cached 7 days, "not in GHL" 6 hours, last message 10 minutes, grading check 6 hours. */
/** 7 Dec 2026: the replies AMA OS already looked up (its 5-minute timer keeps them fresh), without asking GHL again. Up to maxMin old. */
/** 7 Dec 2026: Close the sale. Open cards on the Enrolment 2026 pipeline (hub chaseOpps_), cached 2 minutes. */
export async function chaseOpps() {
  const pl = await cached("ghl_chase_pl", 21600, async () => {
    const p = await ghl("/opportunities/pipelines", { locationId: LOCATION }); const x = ((p.pipelines ?? []) as { id: string; name: string; stages: { id: string; name: string }[] }[]).find((y) => /enrolment 2026/i.test(y.name));
    if (!x) throw new Error("Pipeline Enrolment 2026 not found"); return { id: x.id, stages: x.stages.map((st) => ({ id: st.id, name: st.name })) };
  });
  const st: Record<string, string> = {}; pl.stages.forEach((x) => { st[x.id] = x.name; });
  return await cached("ghl_chase_opps", 120, async () => {
    let page = 1, all: Record<string, unknown>[] = [];
    while (page <= 10) { const r = await ghl("/opportunities/search", { location_id: LOCATION, pipeline_id: pl.id, limit: 100, page, status: "open" }); const o = (r.opportunities ?? []) as Record<string, unknown>[]; all = all.concat(o); if (o.length < 100) break; page++; }
    return all.map((o) => { const c = (o.contact ?? {}) as Record<string, unknown>;
      return { id: String(o.id), cid: String(o.contactId ?? c.id ?? ""), stage: st[String(o.pipelineStageId)] ?? "", name: String(c.name ?? o.name ?? ""), phone: String(c.phone ?? ""), since: String(o.lastStageChangeAt ?? o.createdAt ?? ""), created: String(o.createdAt ?? "") }; });
  });
}
/** 7 Dec 2026: last message in each contact's conversation (hub chaseReplies_), cached 10 minutes, shared with the absent check. */
export async function lastByCid(cids: string[], deadline = Date.now() + 10000) {
  const out: Record<string, { dir: string; t: string; ms: number } | null> = {};
  await pool(cids, 5, async (cid) => {
    if (Date.now() > deadline) return;
    try {
      const h = await cached("ghl_last_" + cid, 600, async () => {
        const r = await ghl("/conversations/search", { locationId: LOCATION, contactId: cid }); const cv = (r.conversations ?? [])[0] ?? {};
        const raw = cv.lastMessageDate, ms = raw ? (isNaN(Number(raw)) ? new Date(raw).getTime() : Number(raw)) : 0;
        return { conv: String(cv.id ?? ""), dir: String(cv.lastMessageDirection ?? ""), t: String(cv.lastMessageBody ?? "").replace(/\s+/g, " ").replace(/\s*(On (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b.*|-+\s*Original Message.*|From: .*)$/i, "").trim().slice(0, 300), ms: ms || 0, raw: String(cv.lastMessageBody ?? "") };
      });
      out[cid] = h as never;
    } catch { out[cid] = null; }
  });
  return out;
}
export async function lastMessagesSaved(e164s: string[], maxMin = 30) {
  const out: Record<string, { dir: string; t: string; ms: number; grading: boolean } | null> = {};
  if (!e164s.length) return out;
  const GRADE = /\bgrad(e|es|ed|ing)\b|\bbelt\b|invitation to grade|book (their|your) spot/i, since = new Date(Date.now() - maxMin * 60000).toISOString();
  const cid = await sql`select key, data from ama_os.cache where key = any(${e164s.map((e) => "ghl_cid_" + e)})`;
  const idOf: Record<string, string> = {}; for (const r of cid) idOf[String(r.key).slice(8)] = String((r.data as { id?: string }).id ?? "");
  const ids = Object.values(idOf).filter(Boolean);
  const last = ids.length ? await sql`select key, data, at from ama_os.cache where key = any(${ids.map((i) => "ghl_last_" + i)}) and at > ${since}` : [];
  const lastOf: Record<string, { conv: string; dir: string; t: string; ms: number }> = {}; for (const r of last) lastOf[String(r.key).slice(9)] = r.data as never;
  const gk = Object.values(lastOf).filter((h) => h.dir === "inbound" && h.conv && h.ms).map((h) => "ghl_grade_" + h.conv + "_" + h.ms);
  const gr = gk.length ? await sql`select key, data from ama_os.cache where key = any(${gk})` : [];
  const gOf: Record<string, boolean> = {}; for (const r of gr) gOf[String(r.key)] = !!(r.data as { g?: boolean }).g;
  for (const e of e164s) {
    if (!(e in idOf)) continue; // never looked up: caller asks GHL
    const id = idOf[e]; if (!id) { out[e] = null; continue; }
    const h = lastOf[id]; if (!h) continue; // too old: caller asks GHL
    let grading = false;
    if (h.dir === "inbound" && h.t && h.ms) { if (GRADE.test(h.t)) grading = true; else { const k = "ghl_grade_" + h.conv + "_" + h.ms; if (!(k in gOf)) continue; grading = gOf[k]; } }
    out[e] = { dir: h.dir, t: h.t, ms: h.ms, grading };
  }
  return out;
}
export async function lastMessages(e164s: string[], deadline = Date.now() + 90000) {
  const out: Record<string, { dir: string; t: string; ms: number; grading: boolean } | null> = {};
  const GRADE = /\bgrad(e|es|ed|ing)\b|\bbelt\b|invitation to grade|book (their|your) spot/i;
  const norm = (p: string) => { const d = String(p || "").replace(/\D/g, ""); return d.length >= 9 ? "+61" + d.slice(-9) : ""; };
  await pool(e164s, 5, async (e) => {
    if (Date.now() > deadline) return; // not finished: the next run carries on from the saved lookups
    try {
      const c = await cached("ghl_cid_" + e, 7 * 86400, async () => {
        const r = await ghl("/contacts/", { locationId: LOCATION, query: e }); const k = ((r.contacts ?? []) as { id: string; phone?: string }[]).find((x) => norm(x.phone ?? "") === e);
        return { id: k?.id ?? "" };
      });
      if (!c.id) { out[e] = null; return; }
      const h = await cached("ghl_last_" + c.id, 600, async () => {
        const r = await ghl("/conversations/search", { locationId: LOCATION, contactId: c.id }); const cv = (r.conversations ?? [])[0] ?? {};
        const raw = cv.lastMessageDate, ms = raw ? (isNaN(Number(raw)) ? new Date(raw).getTime() : Number(raw)) : 0;
        return { conv: String(cv.id ?? ""), dir: String(cv.lastMessageDirection ?? ""), t: String(cv.lastMessageBody ?? "").replace(/\s+/g, " ").replace(/\s*(On (Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b.*|-+\s*Original Message.*|From: .*)$/i, "").trim().slice(0, 300), ms: ms || 0 };
      });
      let grading = false;
      if (h.dir === "inbound" && h.t && h.ms) {
        if (GRADE.test(h.t)) grading = true;
        else if (h.conv) grading = (await cached("ghl_grade_" + h.conv + "_" + h.ms, 6 * 3600, async () => {
          const r = await ghl("/conversations/" + h.conv + "/messages", { limit: 15 }); const box = r.messages; const list = (box?.messages ?? (Array.isArray(box) ? box : [])) as { direction?: string; messageType?: string; type?: string; body?: string; dateAdded?: string; dateUpdated?: string }[];
          let prev: { t: number; body: string } | null = null;
          for (const m of list) { const t = new Date(m.dateAdded || m.dateUpdated || 0).getTime();
            if (String(m.direction) === "outbound" && !/EMAIL/i.test(String(m.messageType || m.type || "")) && t && t < h.ms && (!prev || t > prev.t)) prev = { t, body: String(m.body || "") }; }
          return { g: !!(prev && GRADE.test(prev.body)) };
        })).g;
      }
      out[e] = { dir: h.dir, t: h.t, ms: h.ms, grading };
    } catch { out[e] = null; }
  });
  return out;
}

/** 8 Dec 2026: families with a trial booked from 10 days ago to 60 ahead (hub replyTrialCids_), promotion families left out as the hub does. */
export async function replyTrialCids() {
  const sod = sydMidnight(ymd(Date.now())), promo = new Set(await promoCids().catch(() => [] as string[]));
  const ev = await trialEvents(sod - 10 * 864e5, sod + 60 * 864e5, "ghl_trial_events_reply");
  return new Set(ev.map((x) => x.e.contactId ?? "").filter((c) => c && !promo.has(c)));
}
/** A contact's name and phone (null if deleted in GHL), cached 15 minutes. */
export async function contactBasic(cid: string) {
  return await cached("ghl_cb_" + cid, 900, async () => {
    const r = await fetch(BASE + "/contacts/" + cid, { signal: AbortSignal.timeout(12000), headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json" } });
    if (r.status === 404 || r.status === 400) return { gone: true } as Record<string, unknown>;
    if (!r.ok) throw new Error("GHL contact " + r.status);
    const c = ((await r.json()).contact ?? {}) as Record<string, unknown>;
    return { firstName: c.firstName ?? "", lastName: c.lastName ?? "", contactName: c.contactName ?? "", name: c.name ?? "", email: c.email ?? "", phone: c.phone ?? "" } as Record<string, unknown>;
  });
}

/** 9 Dec 2026: today's promotion bookings at one school (e.g. Black Friday first classes), for the check-in tablet.
 *  Each child named on the booking (Student 1 / Student 2 fields, else the contact) with the class and start time (Sydney "HH:MM"). */
export async function promoToday(school: string) { return (await trialsToday(school)).filter((x) => x.promo); }
/** 23 Dec 2026 (Tate): every trial booked at a school today (one entry per child), for trial check-in on the tablets. promo = a promotion family. */
export async function trialsToday(school: string) {
  const day = ymd(Date.now()), sod = sydMidnight(day), promo = new Set(await promoCids());
  const ev = (await trialEvents(sod, sod + 864e5, "ghl_trial_events_d_" + day)).filter((x) => x.loc === school && x.e.contactId);
  const out: { ev: string; cid: string; i: number; name: string; tags: string[]; cls: string; start: string; promo: boolean; parent: string; t: number }[] = [];
  for (const { e } of ev) {
    const c = await cached("ghl_c_" + e.contactId, 900, async () => {
      try { const d = await ghl("/contacts/" + e.contactId); const c = d.contact ?? d; const f: Record<string, string> = {}; (c.customFields ?? []).forEach((x: { id: string; value: string }) => { f[x.id] = x.value; });
        return { name: [c.firstName, c.lastName].filter(Boolean).join(" ") || c.name || "Unknown", tags: (c.tags ?? []).map((t: string) => String(t).trim().toLowerCase()), kids: [f[CF.student_1], f[CF.student_2]].filter(Boolean).map(String) } as Contact;
      } catch { return null; } });
    if (!c) continue;
    const start = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(e.startTime));
    (c.kids.length ? c.kids : [c.name]).forEach((name, i) => out.push({ ev: e.id, cid: String(e.contactId), i, name: String(name).trim(), tags: c.tags, cls: String((e as Ev & { cls?: string }).cls || "Class"), start,
      promo: promo.has(String(e.contactId)), parent: c.name, t: new Date(e.startTime).getTime() }));
  }
  return out;
}

/** 9 Dec 2026 (Mark): which GHL course and membership endpoints AMA's connection can read (status, keys and names only). Read only. */
export async function ghlProbe() {
  const paths = ["/medias/files?type=file&limit=100&sortBy=createdAt&sortOrder=desc", "/medias/files?type=folder&limit=100", "/courses/"];
  const out: Record<string, unknown>[] = [];
  for (const p of paths) {
    const u = new URL(BASE + p); u.searchParams.set("locationId", LOCATION); u.searchParams.set("altId", LOCATION); u.searchParams.set("altType", "location");
    try {
      const r = await fetch(u, { headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
      const txt = await r.text(); let j: Record<string, unknown> = {}; try { j = JSON.parse(txt); } catch { /* */ }
      const arr = Object.values(j).find((v) => Array.isArray(v)) as Record<string, unknown>[] | undefined;
      out.push({ path: p, status: r.status, keys: Object.keys(j).slice(0, 10), n: arr?.length ?? null, names: (arr ?? []).slice(0, 40).map((x) => String(x.title ?? x.name ?? "")), msg: r.ok ? "" : String(j.message ?? txt).slice(0, 160) });
    } catch (e) { out.push({ path: p, error: String((e as Error).message).slice(0, 120) }); }
  }
  return out;
}

/** 9 Dec 2026 (Mark): AMA's GHL media library (files and folders), listed into ama_os.cache 'ghl_media' so the curriculum pages
 *  can be found and copied. Names, folders, types and links only. */
export async function ghlMediaList() {
  const all: Record<string, unknown>[] = [];
  const page = async (type: string, parent: string) => {
    const got: Record<string, unknown>[] = [];
    for (let off = 0; off < 5000; off += 100) {
      const u = new URL(BASE + "/medias/files"), q: Record<string, string> = { altId: LOCATION, altType: "location", type, limit: "100", offset: String(off), sortBy: "createdAt", sortOrder: "desc" };
      if (parent) q.parentId = parent;
      for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
      const r = await fetch(u, { headers: { Authorization: "Bearer " + (await token()), Version: VERSION, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error("GHL media " + r.status);
      const f = ((await r.json()).files ?? []) as Record<string, unknown>[];
      for (const x of f) got.push({ id: x._id ?? x.id, name: x.name, type: x.type, parent: x.parentId ?? parent ?? "", url: x.url ?? "", size: x.size ?? x.contentLength ?? 0, mime: x.contentType ?? x.mimeType ?? "", at: x.createdAt ?? "" });
      if (f.length < 100) break;
    }
    return got;
  };
  const queue = [""], seenF = new Set<string>();
  while (queue.length && seenF.size < 200) {
    const p = queue.shift() as string;
    const [fo, fi] = await Promise.all([page("folder", p), page("file", p)]);
    for (const x of fo) if (!seenF.has(String(x.id))) { seenF.add(String(x.id)); all.push(x); queue.push(String(x.id)); }
    for (const x of fi) all.push(x);
  }
  await sql`insert into ama_os.cache (key, data, at) values ('ghl_media', ${sql.json({ files: all } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  const folders: Record<string, string> = {}; all.filter((x) => x.type === "folder").forEach((x) => { folders[String(x.id)] = String(x.name); });
  const byFolder: Record<string, number> = {}; all.filter((x) => x.type !== "folder").forEach((x) => { const k = folders[String(x.parent)] ?? (x.parent ? "?" : "(top)"); byFolder[k] = (byFolder[k] ?? 0) + 1; });
  return { n: all.length, folders: Object.values(folders), byFolder };
}
