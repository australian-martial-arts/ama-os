// 27 Dec 2026 (Tate): the hub's Google jobs, done by AMA OS with info@'s Google access (google.ts).
//  - calTick: the five "AMA <school> - Trials" calendars, kept in step with GHL trials for the next 14 days (hub syncCalendars, hourly).
//  - gnTick: the "Grading Numbers - all schools" sheet: results after a grading, the live tab and the daily booking log (hub gnSync, hourly).
//  - docOpen: opens a signed form kept in Google Drive (hub docOpen_).
// calTick and gnTick write only while AMA OS owns them (automations calendar_sync, grading_sheet). Until then the previews say what they would do.
import { canSend, sql } from "./amaos.ts";
import { gapi, googleAccess } from "./google.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", DAY = 864e5;
const enc = encodeURIComponent;
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const save = (key: string, d: unknown) => sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(d as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;

// ---------------------------------------------------------------- trial calendars
export const CALS: Record<string, string> = { Auburn: "AMA Auburn - Trials", Concord: "AMA Concord - Trials", Marrickville: "AMA Marrickville - Trials", Sydenham: "AMA Sydenham - Trials", Sylvania: "AMA Sylvania - Trials" };
const PROMOS: Record<string, string> = { promo_1: "member gets free uniform on joining" }; // hub CONFIG.promos
export type Want = { id: string; title: string; desc: string; start: string; end: string };
export type Have = { id: string; title: string; desc: string; start: string; end: string; made?: string };
/** The hub's words for one booking (title and description), or the same with no contact found. */
export function calWords(id: string, cls: string, c: { name: string; phone: string; email: string; tags: string[] } | null) {
  const promo = (c?.tags ?? []).filter((t) => PROMOS[t]).map((t) => "Promo: " + PROMOS[t] + ".").join("\n");
  return { title: (c ? c.name : "Trial booking") + " - " + cls, desc: ["Trial booking from GoHighLevel.", c?.phone ? "Phone: " + c.phone : "", c?.email ? "Email: " + c.email : "", promo, "", "[ghl:" + id + "]"].filter(Boolean).join("\n") };
}
/** What to add, change and take away. Only events the sync made itself (they carry [ghl:...]) are ever touched, and only ones still to start. */
export function calDiff(want: Want[], have: Have[], now: number) {
  const W = new Map(want.map((w) => [w.id, w])), add: Want[] = [], change: { id: string; w: Want }[] = [], remove: Have[] = [], seen = new Set<string>(); let same = 0, dup = 0; // dup: a second copy of a booking that stays
  for (const h of have) { const m = /\[ghl:([^\]]+)\]/.exec(h.desc); if (!m) continue;
    const w = W.get(m[1]); if (!w || seen.has(m[1])) { if (new Date(h.start).getTime() > now) { remove.push(h); if (w) dup++; } continue; }
    seen.add(m[1]);
    if (h.title === w.title && s(h.desc) === s(w.desc) && new Date(h.start).getTime() === new Date(w.start).getTime() && new Date(h.end).getTime() === new Date(w.end).getTime()) same++; else change.push({ id: h.id, w }); }
  for (const w of want) if (!seen.has(w.id)) add.push(w);
  return { add, change, remove, same, dup };
}
/** A sudden large clear-out means GHL answered wrongly, not that every family cancelled. Second copies don't count: 2 Jan 2027, the hub had made 56. */
export const calSafe = (have: number, remove: number) => !(remove > 5 && remove > have / 2);

async function calPlan() {
  const G = await import("./ghl.ts"), now = Date.now(), to = now + 14 * DAY;
  const promo = new Set(await G.promoCids()), evs = (await G.trialEvents(now, to, "ghl_cal_sync", 60)).filter((x) => new Date(x.e.startTime).getTime() > now && new Date(x.e.startTime).getTime() < to && !(x.e.contactId && promo.has(String(x.e.contactId))));
  // GHL can answer with the whole last day, Google stops at the minute: one between the two looked new every hour, so the hub added it again each time
  const list = ((await gapi("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250")).items ?? []) as Row[], ids: Record<string, string> = {};
  for (const [loc, name] of Object.entries(CALS)) { const c = list.filter((x) => s(x.summaryOverride) === name || s(x.summary) === name); if (c.length === 1) ids[loc] = s(c[0].id); }
  const who = new Map<string, { name: string; phone: string; email: string; tags: string[] } | null>(), cids = [...new Set(evs.map((x) => String(x.e.contactId ?? "")).filter(Boolean))];
  for (let i = 0; i < cids.length; i += 5) await Promise.all(cids.slice(i, i + 5).map(async (cid) => who.set(cid, await G.cached("ghl_calc_" + cid, 900, async () => { const d = await G.ghl("/contacts/" + cid), c = d.contact ?? d;
    return { name: [c.firstName, c.lastName].filter(Boolean).join(" ") || c.name || "Unknown", phone: s(c.phone), email: s(c.email), tags: (c.tags ?? []).map((t: unknown) => s(t).toLowerCase()) }; }).catch(() => null))));
  const out: Record<string, { cal: string; have: number; d: ReturnType<typeof calDiff> }> = {}, missing = Object.keys(CALS).filter((l) => !ids[l]);
  for (const [loc, cal] of Object.entries(ids)) {
    const mine = evs.filter((x) => x.loc === loc), skip = new Set<string>();
    const want = mine.flatMap((x) => { const e = x.e as unknown as Row, id = s(e.id), cid = s(e.contactId); if (cid && !who.get(cid)) { skip.add(id); return []; } // contact not read this time: leave its event as it is
      const st = new Date(s(e.startTime)), en = e.endTime ? new Date(s(e.endTime)) : new Date(st.getTime() + 36e5); return [{ id, ...calWords(id, s(e.cls) || "Trial", cid ? who.get(cid)! : null), start: st.toISOString(), end: en.toISOString() }]; });
    const have: Have[] = []; let page = "";
    do { const j = await gapi("https://www.googleapis.com/calendar/v3/calendars/" + enc(cal) + "/events?singleEvents=true&maxResults=2500&timeMin=" + enc(new Date(now).toISOString()) + "&timeMax=" + enc(new Date(to).toISOString()) + (page ? "&pageToken=" + enc(page) : ""));
      for (const x of (j.items ?? []) as Row[]) { const st = (x.start ?? {}) as Row, en = (x.end ?? {}) as Row; have.push({ id: s(x.id), title: s(x.summary), desc: s(x.description), start: s(st.dateTime ?? st.date), end: s(en.dateTime ?? en.date), made: s(x.created) }); }
      page = s(j.nextPageToken); } while (page);
    const ours = have.filter((h) => /\[ghl:/.test(h.desc) && ![...skip].some((id) => h.desc.includes("[ghl:" + id + "]")));
    out[loc] = { cal, have: ours.length, d: calDiff(want, ours, now) };
  }
  return { out, missing };
}
/** What the sync would change now: counts only, nothing is written. */
export async function calPreview() {
  const { out, missing } = await calPlan();
  // 2 Jan 2027: why each one would be taken off, so a clear-out can be judged before the switch (reads GHL only)
  const why: Row[] = [], G = await import("./ghl.ts"), promo = new Set(await G.promoCids()), list = Object.entries(out).flatMap(([l, x]) => { const ids = new Map<string, number>(); return x.d.remove.map((h) => { const id = /\[ghl:([^\]]+)\]/.exec(h.desc)?.[1] ?? ""; ids.set(id, (ids.get(id) ?? 0) + 1); return { l, h, id }; }); }).slice(0, 80);
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(async ({ l, h, id }) => {
    const r = await G.ghl("/calendars/events/appointments/" + id).then((d) => (d.appointment ?? d.event ?? d) as Row).catch((e) => ({ err: s((e as Error).message).slice(0, 60) }) as Row);
    why.push({ l, title: h.title, start: h.start, made: h.made, id, status: r.err ?? s(r.appointmentStatus ?? r.appoinmentStatus), now: s(r.startTime), cal: s(r.calendarId), promo: promo.has(s(r.contactId)) }); }));
  return { ok: true, missing, why, schools: Object.fromEntries(Object.entries(out).map(([l, x]) => [l, { have: x.have, same: x.d.same, add: x.d.add.length, change: x.d.change.length, remove: x.d.remove.length, copies: x.d.dup, safe: calSafe(x.have - x.d.dup, x.d.remove.length - x.d.dup) }])) };
}
export async function calTick() {
  if (!(await canSend("calendar_sync"))) return { ok: true, off: true };
  const claim = await sql`insert into ama_os.cache (key, data, at) values ('cal_tick', '{}', now()) on conflict (key) do update set at = now() where ama_os.cache.at < now() - interval '10 minutes' returning key`;
  if (!claim.length) return { ok: true, busy: true };
  const { out, missing } = await calPlan(), res: Record<string, Row> = {}, errs: string[] = [];
  for (const [loc, x] of Object.entries(out)) {
    const base = "https://www.googleapis.com/calendar/v3/calendars/" + enc(x.cal) + "/events", body = (w: Want) => JSON.stringify({ summary: w.title, description: w.desc, start: { dateTime: w.start, timeZone: TZ }, end: { dateTime: w.end, timeZone: TZ } });
    const ok = calSafe(x.have - x.d.dup, x.d.remove.length - x.d.dup), n = { add: 0, change: 0, remove: 0 }, go = async (k: keyof typeof n, f: () => Promise<unknown>) => { try { await f(); n[k]++; } catch (e) { errs.push(loc + " " + k + ": " + s((e as Error).message).slice(0, 120)); } };
    for (const w of x.d.add) await go("add", () => gapi(base + "?sendUpdates=none", { method: "POST", body: body(w) }));
    for (const c of x.d.change) await go("change", () => gapi(base + "/" + enc(c.id) + "?sendUpdates=none", { method: "PATCH", body: body(c.w) }));
    if (ok) for (const h of x.d.remove) await go("remove", () => gapi(base + "/" + enc(h.id) + "?sendUpdates=none", { method: "DELETE" })); else errs.push(loc + ": " + x.d.remove.length + " of " + x.have + " bookings would go, so none were taken off");
    res[loc] = { ...n, same: x.d.same };
  }
  const r = { ok: !errs.length, missing, schools: res, errs: errs.slice(0, 10) }; await save("cal_tick", r); return r;
}

// ---------------------------------------------------------------- grading numbers sheet
export const GN_SHEET = "1iu4ISrgigMReiNO8MTOpiNlXSfYkLb6oHbyW-VEnedM";
const API = "https://sheets.googleapis.com/v4/spreadsheets/" + GN_SHEET, STYLES = ["Little Dragons", "BJJ Kids", "BJJ Adults", "Tricking", "Kung Fu", "Kickboxing"], LIVE_TAB = "Live – this round";
const q = (t: string) => "'" + t.replace(/'/g, "''") + "'";
type Grid = string[][];
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const num = (x: unknown) => { const t = s(x).replace(/[^\d.\-]/g, ""); return t === "" || isNaN(Number(t)) ? null : Number(t); };
const pct = (x: unknown) => { const n = num(x); return n == null ? null : s(x).includes("%") || n > 1 ? n / 100 : n; };
const mon = (m: unknown) => MON.indexOf(s(m).slice(0, 3).toLowerCase()) + 1; // 1 to 12, 0 = not a month
const season = (i: number) => i >= 2 && i <= 4 ? "Mar/Apr" : i >= 5 && i <= 7 ? "Jun" : i >= 8 && i <= 10 ? "Sep" : "Dec", SI: Record<string, number> = { "Mar/Apr": 1, Jun: 2, Sep: 3, Dec: 4 };
export type GnRead = { hist: Row[]; targets: Record<string, Row>; plan: Row[]; styles: Row[]; log: Row[] };

/** The sheet read the way the hub reads it (gnRead_), so the Grading numbers screen no longer needs the hub's copy. */
export function gnParse(T: Record<string, Grid>): GnRead {
  const hist: Record<string, Row> = {}, low = (r?: string[]) => (r ?? []).map((x) => s(x).toLowerCase());
  const add = (school: string, m: unknown, y0: unknown, total: unknown, note: unknown) => { const y = num(y0), i = mon(m); if (!school || !y || !i) return;
    const se = season(i); hist[school + "|" + se + "|" + y] = { school, month: s(m).slice(0, 3), season: se, year: y, total: num(total), note: s(note), ord: y * 10 + SI[se] }; };
  const g = T["Gradings"] ?? [], gn = low(g[0]).indexOf("note"); g.slice(1).forEach((r) => add(s(r[0]), r[1], r[2], r[3], gn > -1 ? r[gn] : ""));
  const b = T["Black Belts"] ?? [], bn = low(b[0]).indexOf("note"); b.slice(1).forEach((r) => add("Black belts", r[0], r[1], r[2], bn > -1 ? r[bn] : ""));
  const targets: Record<string, Row> = {};
  (T["Targets"] ?? []).slice(1).forEach((r) => { const k = s(r[0]).toLowerCase(), base = pct(r[1]), st = pct(r[2]); if (!k || targets[k] || base == null) return; targets[k] = { base, stretch: st == null ? base : st, why: s(r[3]) }; });
  const plan = (T["Plan"] ?? []).slice(1).filter((r) => s(r[0]) && s(r[1])).map((r) => ({ loc: r[0] ?? "", focus: r[1] ?? "", what: r[2] ?? "", target: r[3] ?? "", owner: r[4] ?? "", status: r[5] ?? "", due: r[6] ?? "" }));
  const styles: Row[] = [];
  for (const n of STYLES) { const t = T[n] ?? []; if (t.length < 2) continue; const h = low(t[0]), mi = h.indexOf("month"), yi = h.indexOf("year"), ti = h.indexOf("total graded"), li = h.indexOf("location");
    const rows = t.slice(1).filter((r) => num(r[yi]) && mon(r[mi])).map((r) => ({ label: s(r[mi]).slice(0, 3) + " " + r[yi] + (li > -1 && r[li] ? " (" + r[li] + ")" : ""), total: num(r[ti]), ord: Number(num(r[yi])) * 100 + mon(r[mi]) })).sort((x, y) => y.ord - x.ord);
    if (rows.length) styles.push({ style: n, rows: rows.slice(0, 4) }); }
  const log = (T["Booking log"] ?? []).slice(1).filter((r) => s(r[0])).map((r) => { const p = s(r[1]).split(" "), y = num(p[p.length - 1]); return { date: s(r[0]), round: s(r[1]), key: s(r[2]), daysToGo: num(r[3]), booked: num(r[4]) || 0, ord: (y || 0) * 10 + (SI[p.slice(0, -1).join(" ")] || 0) }; });
  return { hist: Object.values(hist), targets, plan, styles, log };
}
async function gnTabs(): Promise<Record<string, Grid>> {
  const have = (((await gapi(API + "?fields=sheets.properties.title")).sheets ?? []) as { properties: { title: string } }[]).map((x) => x.properties.title);
  const want = ["Gradings", "Not graded", "Black Belts", "Targets", "Plan", "Booking log", LIVE_TAB, ...STYLES].filter((t) => have.includes(t));
  const j = await gapi(API + "/values:batchGet?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE&" + want.map((t) => "ranges=" + enc(q(t))).join("&"));
  return Object.fromEntries(((j.valueRanges ?? []) as { values?: unknown[][] }[]).map((v, i) => [want[i], (v.values ?? []).map((r) => r.map((c) => String(c ?? "")))]));
}
/** The sheet as AMA OS last read it, for the Grading numbers screen; null while the hub still keeps the sheet. */
export async function gnRow(): Promise<Row | null> {
  if (!(await canSend("grading_sheet"))) return null;
  return ((await sql`select data from ama_os.cache where key = 'gn_read' and at > now() - interval '3 days'`)[0]?.data ?? null) as Row | null;
}

export const gnResult = (r: Row): boolean | null => { const k = ["graded", "passed", "result", "attended"].find((f) => r[f] !== undefined && r[f] !== null && r[f] !== ""); if (!k) return null; return r[k] === true || /^(y|yes|true|pass|passed|graded|promoted|attended|1)$/i.test(String(r[k])); };
const BELTS = ["white", "yellow", "orange", "green", "blue", "purple", "brown", "red", "red 2", "red 3"];
const beltCol = (b: unknown) => s(b).toLowerCase().replace(/ belt$/, "").replace(/\btwo\b/, "2").replace(/\bthree\b/, "3").trim();
export type Upsert = { tab: string; done: string; sig: string; keys: [string, string | number][]; vals: Record<string, string | number> };
/** The rows a finished grading puts in the sheet (hub gnWriteResults_). Writes nothing itself. */
export function gnResults(D: Row, T: Record<string, Grid>, now: Date): { rows: Upsert[]; notes: string[] } {
  const notes: string[] = [], rows: Upsert[] = [], today = ymd(now), M = (d: string) => { const m = MON[Number(d.slice(5, 7)) - 1]; return m[0].toUpperCase() + m.slice(1); }, Y = (d: string) => Number(d.slice(0, 4)), over = (d?: string) => !!d && today > d;
  const stamp = "Written by AMA OS from the Toolkit on " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(now), head = (t: string) => T[t]?.[0] ?? [];
  const by: Record<string, { style: string; loc: string; rows: Row[] }> = {};
  for (const r of (D.colour ?? []) as Row[]) { const p = s(r.programme) || "Taekwondo", loc = s(r.location);
    const style = /little dragon/i.test(p) ? "Little Dragons" : /bjj|jiu/i.test(p) ? (/kid/i.test(p) ? "BJJ Kids" : "BJJ Adults") : /kung/i.test(p) ? "Kung Fu" : /kick/i.test(p) ? "Kickboxing" : /trick/i.test(p) ? "Tricking" : "Taekwondo";
    (by[style + "|" + loc] ??= { style, loc, rows: [] }).rows.push(r); }
  for (const [k, G] of Object.entries(by)) {
    const last = G.rows.map((r) => s(r.date).slice(0, 10)).filter(Boolean).sort().pop(); if (!last || !over(last)) continue;
    const label = G.style + " at " + G.loc + " (" + M(last) + " " + Y(last) + ")"; if (!G.rows.some((r) => gnResult(r) !== null)) { notes.push("Waiting for grading results from the Toolkit: " + label + ". Nothing written yet."); continue; }
    const graded = G.rows.filter((r) => gnResult(r) === true), done = k + "|" + last, sig = graded.length + "/" + G.rows.length, when: [string, string | number][] = [["Month", M(last)], ["Year", Y(last)]];
    if (G.style === "Taekwondo") {
      if (!T["Gradings"]) continue;
      const mk = /^marrickville$/i.test(G.loc), sch = /^west$/i.test(G.loc) ? "Auburn" : G.loc;
      const part = (r: Row) => { if (!mk) return sch; const g = s(r.group || r.age_group || r.class_group || r.class), a = Number(r.age); return g ? (/teen|adult/i.test(g) ? "Marrickville Teens & Adults" : "Marrickville Kids") : a ? (a >= 13 ? "Marrickville Teens & Adults" : "Marrickville Kids") : "Marrickville"; };
      const split = (l: Row[]) => { const o: Record<string, Row[]> = {}; l.forEach((r) => (o[part(r)] ??= []).push(r)); return Object.entries(o); };
      for (const [sc, list] of split(graded)) {
        const vals: Record<string, string | number> = { "Total graded": list.length, Note: stamp + (sc === "Marrickville" ? ". Kids and teens & adults combined until the Toolkit sends which group each student is in." : "") };
        BELTS.forEach((b) => { vals[b] = list.filter((r) => beltCol(r.belt_from) === b).length; });
        if (/^marrickville/i.test(sc)) for (const h of head("Gradings")) {
          if (/^white.green/i.test(h)) vals[h] = list.filter((r) => { const i = BELTS.indexOf(beltCol(r.belt_from)); return i > -1 && i <= 3; }).length;
          if (/kids blue belts/i.test(h) && sc !== "Marrickville Teens & Adults") vals[h] = list.filter((r) => beltCol(r.belt_from) === "blue" && new Date(s(r.date).slice(0, 10) + "T12:00:00Z").getUTCDay() === 3).length;
        }
        rows.push({ tab: "Gradings", done, sig, keys: [["School", sc], ...when], vals });
      }
      if (T["Not graded"]) for (const [sc, miss] of split(G.rows.filter((r) => r.invited && gnResult(r) !== true))) {
        const v: Record<string, string | number> = { "Total not graded": miss.length, Note: stamp + ": invited for this grading but did not grade." }; BELTS.forEach((b) => { v[b] = miss.filter((r) => beltCol(r.belt_from) === b).length; });
        rows.push({ tab: "Not graded", done, sig, keys: [["School", sc], ...when], vals: v }); }
    } else {
      if (!T[G.style]) { notes.push('No "' + G.style + '" tab in the sheet for ' + label + "."); continue; }
      const vals: Record<string, string | number> = { "Total graded": graded.length, Note: stamp }, h0 = head(G.style);
      for (const h of h0) { const hl = s(h).toLowerCase(); if (hl && !/^(month|year|total graded|note|location)$/.test(hl)) vals[h] = graded.filter((r) => s(r.belt_to).toLowerCase() === hl).length; }
      rows.push({ tab: G.style, done, sig, keys: h0.some((h) => /^location$/i.test(s(h))) ? [...when, ["Location", /^west$/i.test(G.loc) ? "Auburn" : G.loc]] : when, vals });
    }
  }
  const bl = ((D.black ?? []) as Row[]).filter((r) => r.kind !== "sessions"), gd = s(bl[0]?.grading_date).slice(0, 10);
  if (bl.length && over(gd)) {
    if (!bl.some((r) => gnResult(r) !== null)) notes.push("Waiting for grading results from the Toolkit: black belt grading (" + M(gd) + " " + Y(gd) + "). Nothing written yet.");
    else if (T["Black Belts"]) { const graded = bl.filter((r) => gnResult(r) === true), dan = (r: Row) => { const m = /(\d)(?:st|nd|rd|th) Dan/i.exec(s(r.target_rank)); return m ? Number(m[1]) : /probationary/i.test(s(r.target_rank)) ? 0 : -1; }, n = (f: (d: number) => boolean) => graded.filter((r) => f(dan(r))).length;
      const v: Record<string, string | number> = { "Total graded": graded.length, "Cho Dan Bo": n((d) => d === 0), "1st Dan": n((d) => d === 1), "2nd Dan": n((d) => d === 2), "3rd Dan": n((d) => d === 3), "4th Dan and above": n((d) => d >= 4), Note: stamp + ". Dan columns count the rank graded to; Cho Dan Bo = Cho Dan Bo to Probationary Black Belt." };
      const nb = head("Black Belts").find((h) => /new black belts/i.test(h)); if (nb) v[nb] = v["Cho Dan Bo"];
      rows.push({ tab: "Black Belts", done: "black|" + gd, sig: graded.length + "/" + bl.length, keys: [["Month", M(gd)], ["Year", Y(gd)]], vals: v }); }
  }
  return { rows, notes };
}
/** Which sheet row an upsert lands on (1-based), and whether something is already there (hub gnUpsert_: the lowest match wins). */
export function gnFind(g: Grid, keys: Upsert["keys"]) {
  const h = (g[0] ?? []).map((x) => s(x).toLowerCase());
  for (let i = g.length - 1; i >= 1; i--) if (keys.every(([k, v]) => { const c = h.indexOf(k.toLowerCase()); return c > -1 && s(g[i][c]).toLowerCase() === String(v).toLowerCase(); })) return { row: i + 1, there: true };
  return { row: g.length + 1, there: false };
}
const colL = (i: number) => { let o = ""; for (i++; i > 0; i = Math.floor((i - 1) / 26)) o = String.fromCharCode(65 + (i - 1) % 26) + o; return o; };
export function gnLiveRows(o: Row, notes: string[], now: Date) {
  const rows: unknown[][] = [["Grading", "Grading date", "Days to go", "Expected", "Stretch", "Booked (paid)", "% of target", "Still to book", "Invited / enrolled", "Status", "How expected was worked out"]], t = (o.totals ?? {}) as Record<string, number>;
  for (const x of [...((o.colour ?? []) as Row[]), ...(o.black ? [o.black as Row] : [])]) rows.push([x.label, x.when || "", x.daysToGo ?? "", x.base || "", x.stretch || "", x.booked, x.base ? Number(x.booked) / Number(x.base) : "", x.needed ?? "", x.invited ?? "", s(x.status) + (x.warn ? ". " + x.warn : ""), x.how || ""]);
  rows.push(["Total", "", "", t.base, t.stretch, t.booked, t.base ? t.booked / t.base : "", Math.max(0, t.base - t.booked), "", "", ""], [""]);
  rows.push(["Updated by AMA OS from the Toolkit every hour. Last update: " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(now) + ". Do not type in this tab; it is rewritten each hour."]);
  return [...rows, ...notes.map((n) => [n])];
}
/** dry = read the sheet and say what would be written (counts and labels only). */
export async function gnTick(dry = false) {
  const on = await canSend("grading_sheet"); if (!on && !dry) return { ok: true, off: true };
  const now = new Date(), T = await gnTabs(), S = gnParse(T); if (!S.hist.length || !Object.keys(S.targets).length) throw new Error("The grading numbers sheet came back empty: nothing written.");
  const GR = await import("./grading.ts"), D = ((await sql`select ama_os.grading_money() as j`)[0]?.j ?? {}) as Row, o = await GR.gnumsBuild(S as never, D), { rows, notes } = gnResults(D, T, now);
  const seen = ((await sql`select data from ama_os.cache where key = 'gn_done'`)[0]?.data ?? {}) as Record<string, string>, next = { ...seen }, todo: Upsert[] = [];
  // A row already in the sheet the first time AMA OS meets a grading was written by the hub or typed by hand: leave it, and write only if the results change later.
  for (const u of rows) { if (seen[u.done] === u.sig) continue; if (!(u.done in seen) && gnFind(T[u.tab], u.keys).there) { next[u.done] ??= u.sig; continue; } todo.push(u); }
  const today = ymd(now), logged = (T["Booking log"] ?? []).some((r) => s(r[0]) === today), entry = [...((o.colour ?? []) as Row[]), ...(o.black ? [o.black as Row] : [])].filter((x) => x.gradingEnd && x.daysToGo != null).map((x) => [today, x.round, x.key, x.daysToGo, x.booked, x.invited ?? "", x.base || "", "Written by AMA OS"]);
  const hubRow = ((await sql`select data from ama_os.mirror where source = 'GNUMS read' limit 1`)[0]?.data ?? {}) as Row, count = (x: unknown) => Array.isArray(x) ? x.length : Object.keys((x ?? {}) as Row).length;
  if (dry) return { ok: true, owner: on ? "amaos" : "hub", read: Object.fromEntries(["hist", "targets", "plan", "styles", "log"].map((k) => [k, { sheet: count((S as unknown as Row)[k]), hub: count(hubRow[k]) }])), would: todo.map((u) => ({ tab: u.tab, row: u.keys.map((k) => k[1]).join(" "), total: u.vals["Total graded"] ?? u.vals["Total not graded"] })), logToday: logged ? 0 : entry.length, notes };
  const data: { range: string; values: unknown[][] }[] = [];
  for (const u of todo) { const g = T[u.tab], h = (g[0] ?? []).map((x) => s(x).toLowerCase()), { row, there } = gnFind(g, u.keys); if (!there) { const r: string[] = []; u.keys.forEach(([k, v]) => { const c = h.indexOf(k.toLowerCase()); if (c > -1) r[c] = String(v); }); g.push(Array.from(r, (x) => x ?? "")); }
    for (const [k, v] of [...u.keys, ...Object.entries(u.vals)]) { const c = h.indexOf(k.toLowerCase()); if (c > -1) data.push({ range: q(u.tab) + "!" + colL(c) + row, values: [[v]] }); } next[u.done] = u.sig; }
  if (T[LIVE_TAB]) { await gapi(API + "/values/" + enc(q(LIVE_TAB)) + ":clear", { method: "POST", body: "{}" }); gnLiveRows(o, notes, now).forEach((r, i) => data.push({ range: q(LIVE_TAB) + "!A" + (i + 1), values: [r] })); }
  if (data.length) await gapi(API + "/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data }) });
  await save("gn_done", next);
  if (!logged && entry.length && T["Booking log"]) await gapi(API + "/values/" + enc(q("Booking log") + "!A1") + ":append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS", { method: "POST", body: JSON.stringify({ values: entry }) });
  await save("gn_read", S);
  return { ok: true, wrote: todo.length, logged: logged ? 0 : entry.length, notes };
}

// ---------------------------------------------------------------- signed forms
const MAX = 9 * 1024 * 1024;
export const driveId = (u: unknown) => { const t = s(u), m = /\/d\/([\w-]{20,})/.exec(t) || /[?&]id=([\w-]{20,})/.exec(t); return m ? m[1] : ""; };
/** Opens a signed form, only if that file is on a signed hold, cancellation or membership change. */
export async function docOpen(me: { hubRole: string }, b: Row, tab: (n: string, k: string) => Promise<Row[]>) {
  if (me.hubRole === "instructor") return { ok: false, error: "Not available on the instructor view." };
  const id = s(b.fileId); if (!/^[\w-]{20,}$/.test(id)) return { ok: false, error: "No file." };
  const all = (await Promise.all(["Cancellations", "Holds", "Membership changes"].map((t) => tab(t, "Request ID")))).flat();
  if (!all.some((r) => s(r["Signed at"]) && driveId(r["Agreement PDF"]) === id)) return { ok: false, error: "That file is not a signed form." };
  const f = await gapi("https://www.googleapis.com/drive/v3/files/" + id + "?fields=name,mimeType,size&supportsAllDrives=true"); if (Number(f.size) > MAX) return { ok: false, error: "File too large to open here." };
  const r = await fetch("https://www.googleapis.com/drive/v3/files/" + id + "?alt=media&supportsAllDrives=true", { headers: { Authorization: "Bearer " + await googleAccess() } }); if (!r.ok) throw new Error("Google Drive " + r.status);
  const { encodeBase64 } = await import("jsr:@std/encoding@1/base64");
  return { ok: true, name: s(f.name), mime: s(f.mimeType) || "application/pdf", b64: encodeBase64(new Uint8Array(await r.arrayBuffer())) };
}
