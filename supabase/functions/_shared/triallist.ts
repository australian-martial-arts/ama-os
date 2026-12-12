// 12 Dec 2026 (Mark: "keep going"): the daily trial list text to staff (hub sendDueTick -> sdDue_ / runSends_ / buildBody_ / lineFor_),
// worked out by AMA OS. Same send times, same window (this send's time until the next send), same words line for line.
// One change, on Mark's direction (12 Dec: "heads and front desk only", swaps accounted for live): it goes to the school's head instructor and
// the front desk as the LIVE roster has them during the trials (Matside, else Deputy), not the hub's roster spreadsheet.
// SHADOW until Mark switches "Daily trial list to rostered staff" (trial_staff_list) in Automations: until then nothing is sent and
// each send is noted (cache 'triallist_shadow') to compare with the hub. Once owned: an AMA OS alert, a text for anyone without alerts.
import { canSend, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { cached, ghl, sydMidnight, trialEventsRecent } from "./ghl.ts";

const TZ = "Australia/Sydney";
const LOCS = ["Auburn", "Concord", "Marrickville", "Sydenham", "Sylvania"];
const DEFAULT_TIMES: Record<string, string[]> = { Mon: ["15:00"], Tue: ["15:00"], Wed: ["15:00"], Thu: ["15:00"], Fri: ["15:00"], Sat: ["07:30"], Sun: ["07:30"] }; // hub CONFIG.defaultTimes
const OVERRIDES: Record<string, Record<string, string[]>> = { Marrickville: { Mon: ["09:00", "15:00"], Thu: ["09:00", "15:00"], Fri: ["09:00", "15:00"] }, Sydenham: { Sun: ["13:00"] } }; // hub CONFIG.overrides
const CONFIG_PROMOS: Record<string, string> = { promo_1: "member gets free uniform on joining" }; // hub CONFIG.promos
const CF = { trial_why: "WaejRkwZASyrAi1IViBR", trial_why_category: "x4bQocwMrMioke58tvOj", student_1: "8QGGhG1QgsH3ru76Xbfk", student_2: "BiDFU9Nl0hcpAvCxDjAV", student_count: "Pqc0EEkq5i0G973sSVdB" }; // hub cfPick_
const s = (v: unknown) => String(v ?? "");
const DESK = /front|desk|recep|admin|office|sales/i; // roster areas that count as the front desk
const SHOW_PROGRESS = false; // promotion progress ("Week 1 of 4") on trial lines: off, as the hub sends today
const ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const dow = (ms: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short" }).format(new Date(ms)).slice(0, 3);
const mins = (hm: string) => { const m = /(\d{1,2}):(\d{2})/.exec(hm); return m ? +m[1] * 60 + +m[2] : 0; };
const hmOf = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
const fmtTime = (ms: number) => { const [h, m] = hmOf(ms).split(":").map(Number); return ((h % 12) || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); }; // hub fmtTime_ ('h:mma', ':00' dropped)
export function timesFor(loc: string, day: string) { return ((OVERRIDES[loc]?.[day]) ?? DEFAULT_TIMES[day] ?? []).slice().sort(); }

type Contact = { name: string; tags: string[]; cf: Record<string, string>; id: string };
async function contact(cid: string): Promise<Contact | null> {
  if (!cid) return null;
  return await cached("ghl_tl_" + cid, 900, async () => {
    try { const d = await ghl("/contacts/" + cid), c = d.contact ?? d, by: Record<string, string> = {}; (c.customFields ?? []).forEach((f: { id: string; value: unknown }) => { by[f.id] = s(f.value); });
      const cf: Record<string, string> = {}; for (const [k, id] of Object.entries(CF)) if (by[id]) cf[k] = by[id];
      return { id: cid, name: [c.firstName, c.lastName].filter(Boolean).join(" ") || c.name || "Unknown", tags: (c.tags ?? []).map((t: string) => s(t).trim().toLowerCase()), cf };
    } catch { return null; }
  });
}
function dobOf(v: string, nowMs: number) { // hub chaseDob_ + ageFromDob_
  if (!v) return "";
  let d = ""; if (/^\d{4}-\d\d-\d\d/.test(v)) d = v.slice(0, 10); else { const t = /^\d{9,}$/.test(v) ? Number(v) : new Date(v).getTime(); if (!isNaN(t)) d = ymd(t); }
  if (!d) return ""; const [y, m, dd] = d.split("-").map(Number), [ny, nm, nd] = ymd(nowMs).split("-").map(Number);
  let a = ny - y; if (nm < m || (nm === m && nd < dd)) a--; return a >= 0 && a < 100 ? String(a) : "";
}
const titleKids = (t: string) => { const m = /^(.+?) - .+ trial$/i.exec(s(t).trim()); return m ? m[1].split(" & ").map((x) => x.trim()).filter(Boolean) : []; };

type Promo = { name: string; tags: string[]; collect: string; hand: { item: string; when: string }[]; len: { n: number; unit: string } | null };
async function promoLabel(c: Contact | null, today: string, nowMs: number) { // hub trialTagLabel_ / promoLabelFor_
  const t = c?.tags ?? [];
  try {
    const cut = ymd(nowMs - 60 * 864e5);
    const list: Promo[] = (await tab("Promotions", "Id")).filter((r) => s(r["Id"]).trim()).map((r) => {
      let hand: { item: string; when: string }[] = []; try { hand = JSON.parse(s(r["Hand-outs"]) || "[]") || []; } catch { hand = s(r["Hand-outs"]).split(/[,;]/).map((x) => ({ item: x.trim(), when: "first" })).filter((x) => x.item); }
      const lm = /(\d+)\s*(session|class|lesson|week)/i.exec(s(r["Length"]));
      return { name: s(r["Name"]).trim(), tags: s(r["Tags"]).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean), start: s(r["Start"]).slice(0, 10), end: s(r["End"]).slice(0, 10), status: s(r["Status"]) || "Draft", collect: s(r["Collect"]), hand, len: lm ? { n: +lm[1], unit: /week/i.test(lm[2]) ? "weeks" : "sessions" } : null } as Promo & { start: string; end: string; status: string };
    }).filter((p) => { const q = p as Promo & { start: string; end: string; status: string }; return (q.status === "Live" || (q.status === "Ended" && (!q.end || q.end >= cut))) && (!q.start || q.start <= today || q.status === "Live"); });
    const p = list.find((x) => x.tags.some((g) => t.includes(g)));
    if (p) {
      const paid = /nothing/i.test(p.collect) ? "already paid, no money to take" : (p.collect ? "collect: " + p.collect.replace(/\$\s?\d[\d,.]*/g, "see front desk") : "");
      const first = p.hand.filter((h) => h.when === "first").map((h) => h.item.toLowerCase());
      let give = first.length ? "Hand them: " + first.join(" + ") : "", extra = "";
      if (c?.id && p.len) {
        const att = (await tab("Promo attendance", "Contact id").catch(() => [])).filter((r) => s(r["Contact id"]) === c.id).map((r) => s(r["Date"]).slice(0, 10)).filter(Boolean);
        const dates = [...new Set(att)].sort(), before = dates.filter((d) => d < today), firstD = dates[0] ?? "";
        let no = before.length + 1, label = "";
        if (p.len.unit === "weeks") { const wk = firstD ? Math.floor((sydMidnight(today) - sydMidnight(firstD)) / (7 * 864e5)) + 1 : 1; no = Math.max(1, wk); label = "Week " + Math.min(no, p.len.n) + " of " + p.len.n; }
        else { label = "Session " + Math.min(no, p.len.n) + " of " + p.len.n; if (dates.length >= p.len.n) label = "All " + p.len.n + " sessions done"; }
        const dueAt = (h: { when: string }) => h.when === "first" || !h.when ? 1 : h.when === "last" ? p.len!.n : (+(s(h.when).match(/\d+/) ?? [0])[0] || 1);
        const now = p.hand.filter((h) => h.when !== "first" && dueAt(h) === no).map((h) => h.item.toLowerCase());
        if (no > 1) give = ""; extra = ". " + label + (now.length ? ". Today: " + now.join(" + ") : "");
        if (!SHOW_PROGRESS) extra = ""; // 12 Dec 2026: the hub's text has never shown this part (its progress lookup fails quietly), so it stays off to match
      }
      return " [" + p.name.toUpperCase() + (paid ? ": " + paid : "") + (give ? ". " + give : "") + extra + "]";
    }
  } catch { /* as the hub: fall through */ }
  if (t.includes("bf2026-gift")) return " [BLACK FRIDAY gift: no money to take. Hand them: uniform + belt]";
  if (t.includes("bf2026-paid")) return " [BLACK FRIDAY: already paid, no money to take. Hand them: uniform + belt]";
  if (t.some((x) => /school.?readiness/.test(x))) return " [SCHOOL READINESS: already paid, no money to take]";
  return "";
}

type Ev = { id: string; contactId?: string; startTime: string; title?: string; cls?: string };
async function lineFor(e: Ev, c: Contact | null, tb: Record<string, unknown>[], nowMs: number, today: string) { // hub lineFor_
  const cf = c?.cf ?? {}, tk = titleKids(s(e.title));
  const kids = tk.length ? tk : [cf.student_1, cf.student_2].filter(Boolean);
  const want = tk.length ? tk.length : (parseInt(s(cf.student_count).replace(/[^0-9]/g, ""), 10) || kids.length);
  const row = [...tb].reverse().find((r) => s(r["Contact ID"]) === s(e.contactId)); // hub tbNotesFor_: the latest booking row for the contact
  const dobs = row ? s(row["Dates of birth"]).split(", ") : [], know = row ? s(row["Good to know"]) : "";
  const cls = s(e.cls) || "Trial", fam = /family/i.test(cls);
  const named = kids.map((k, i) => { const a = dobOf(dobs[i] ?? "", nowMs); return k + (a !== "" ? " (" + a + ")" : (fam ? " (age not given)" : "")); });
  if (want > kids.length) named.push("+" + (want - kids.length) + " more");
  const parent = c ? c.name : "Name unavailable", who = named.length ? named.join(" & ") : parent;
  let line = fmtTime(new Date(e.startTime).getTime()) + " " + who + " - " + cls + await promoLabel(c, today, nowMs);
  const extra: string[] = [];
  if (kids.length) extra.push("Parent: " + parent);
  const why = [cf.trial_why_category, cf.trial_why].filter(Boolean).join(" - ");
  if (why) extra.push("Why: " + (why.length > 110 ? why.slice(0, 110) + "..." : why));
  if (know) extra.push("Good to know: " + know.slice(0, 100));
  if (extra.length) line += "\n   " + extra.join(" | ");
  return line;
}
function promoFooter(events: Ev[], cs: Record<string, Contact | null>) { // hub promoFooter_
  const by: Record<string, string[]> = {};
  for (const e of events) { const c = cs[s(e.contactId)]; if (!c) continue; for (const t of c.tags) { if (!CONFIG_PROMOS[t]) continue; (by[t] ??= []); if (!by[t].includes(c.name)) by[t].push(c.name); } }
  return Object.keys(by).map((t) => "\nPromo" + (by[t].length === events.length ? "" : " (" + by[t].join(", ") + ")") + ": " + CONFIG_PROMOS[t] + ".").join("");
}

/** One school's send: the trials from this send time until the next, the text, and who the live roster has on for them. */
export async function buildSend(loc: string, slot: string, nowMs = Date.now()) {
  const today = ymd(nowMs), day = dow(nowMs), sod = sydMidnight(today), times = timesFor(loc, day), i = times.indexOf(slot);
  const start = sod + mins(slot) * 60000, end = i >= 0 && i + 1 < times.length ? sod + mins(times[i + 1]) * 60000 : sod + (23 * 60 + 59) * 60000 + 59000;
  const events = (await trialEventsRecent()).filter((x) => x.loc === loc).map((x) => x.e as Ev).filter((e) => { const t = new Date(e.startTime).getTime(); return t >= start && t < end; })
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  if (!events.length) return { loc, slot, n: 0, to: [] as string[], text: "", heads: [] as string[], desk: [] as string[], units: [] as string[] };
  const cs: Record<string, Contact | null> = {}; for (const e of events) if (e.contactId && !(e.contactId in cs)) cs[e.contactId] = await contact(e.contactId);
  const tb = await tab("Hub trial bookings", "Event ID").catch(() => [] as Record<string, unknown>[]);
  const lines: string[] = []; for (const e of events) lines.push(await lineFor(e, cs[s(e.contactId)] ?? null, tb, nowMs, today));
  const text = loc + " trials " + (mins(slot) < 12 * 60 ? "today" : "tonight") + " (" + events.length + "):\n" + lines.join("\n") + promoFooter(events, cs);
  // Mark (12 Dec 2026): to the school's head instructor and the front desk, as the live roster has them during the trials (swaps included).
  // Heads: any of the school's head instructors on then; if none of them is on, that day's head(s) from Mark's list.
  const { rosteredUnitsAt } = await import("./clockin.ts"), { headsFor } = await import("./refreward.ts"), on: { first: string; unit: string }[] = [];
  for (const hm of [...new Set(events.map((e) => hmOf(new Date(e.startTime).getTime())))]) on.push(...await rosteredUnitsAt(loc, today, hm, "matside").catch(() => rosteredUnitsAt(loc, today, hm).catch(() => []))); // Matside (Tate's roster), else Deputy
  const hd = await headsFor(loc, today).catch(() => ({ day: [] as string[], any: [] as string[] })), lc = (x: string) => x.toLowerCase();
  const headsOn = [...new Set(on.map((p) => p.first))].filter((n) => hd.any.map(lc).includes(lc(n)));
  // Front desk: the roster has no front desk area, so it is anyone on whose Hub staff position is Admin (Mady, Bianca, Dilek, Claire)
  const adm = new Set((await tab("Hub staff", "Mobile").catch(() => [])).filter((r) => !/false|no/i.test(s(r["Active"])) && DESK.test(s(r["Position"]))).map((r) => lc(s(r["Name"]).trim().split(/\s+/)[0])));
  // Mark (12 Dec): Tate is adding a Front desk area to Matside. Once anyone is rostered in it, that area alone decides (people have more than
  // one role); until then, anyone on whose Hub staff position is Admin.
  const inArea = on.filter((p) => DESK.test(p.unit)).map((p) => p.first);
  const desk = [...new Set(inArea.length ? inArea : on.filter((p) => adm.has(lc(p.first))).map((p) => p.first))];
  const to = [...new Set([...(headsOn.length ? headsOn : hd.day), ...desk])];
  return { loc, slot, n: events.length, to, text, heads: headsOn.length ? headsOn : hd.day, desk, units: [...new Set(on.map((p) => p.first + ": " + p.unit))] };
}

/** Today's sends as AMA OS works them out (for the check against the hub). */
export async function tlPlan(nowMs = Date.now()) {
  const day = dow(nowMs), out: Record<string, unknown>[] = [];
  for (const loc of LOCS) for (const slot of timesFor(loc, day)) out.push(await buildSend(loc, slot, nowMs));
  return { date: ymd(nowMs), plan: out };
}

/** Every run: each send time once, within 60 minutes after it is due (hub sdDue_). Shadow until AMA OS owns trial_staff_list. */
export async function tlTick(nowMs = Date.now()) {
  const today = ymd(nowMs), day = dow(nowMs), now = mins(hmOf(nowMs)), done: string[] = [];
  const prev = await sql`select data from ama_os.cache where key = 'triallist_shadow'`;
  const log = ((prev[0]?.data ?? []) as Record<string, unknown>[]).filter((x) => s(x.date) >= ymd(nowMs - 7 * 864e5));
  for (const loc of LOCS) for (const slot of timesFor(loc, day)) {
    const tm = mins(slot); if (tm > now || now - tm > 60) continue;
    if (log.some((x) => x.date === today && x.loc === loc && x.slot === slot)) continue;
    const b = await buildSend(loc, slot, nowMs), entry: Record<string, unknown> = { date: today, at: nowMs, ...b };
    log.push(entry); done.push(loc + "@" + slot);
    if (b.n && b.to.length && await canSend("trial_staff_list")) {
      const { notify } = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts"), to = b.to.map((x) => x.toLowerCase());
      const r = await notify(to, { title: loc + " trials " + (tm < 720 ? "today" : "tonight"), body: b.text, url: "/", tag: "staff-triallist-" + loc }).catch(() => ({ sent: [] as string[] }));
      const got = new Set(((r as { sent?: string[] }).sent ?? []).map((x) => x.toLowerCase()));
      for (const q of to) if (!got.has(q)) { const m = await staffMobile(q); if (m) await sendSms(m, b.text).catch(() => ""); }
      entry.sent = true;
    }
  }
  if (done.length) await sql`insert into ama_os.cache (key, data, at) values ('triallist_shadow', ${sql.json(log as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return done;
}
