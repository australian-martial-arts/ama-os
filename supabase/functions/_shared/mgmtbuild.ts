// 11 Dec 2026 (Mark: "build everything else"): the management dashboard's numbers built by AMA OS, as the hub's mgmtBuild_ (Code.gs).
// Stage 1: everything that comes from AMA OS's own copies (Enrolments, Cancellations, Holds, Trial follow-up, Lead sources) and from GHL
// (trial bookings, the staff recommendation form, the Enquiries pipeline): the 7 / 30 / 90 day periods, the previous periods, last week,
// the 12-week trend, the months and the snapshot. Still taken from the hub's own result until their tabs come across: the old weekly
// stats sheet (periods before 26 Oct), Targets, student numbers, Close the sale and referral numbers, campaigns.
import { tab } from "./wave1.ts";
import { ghl, promoCids, sydMidnight, tagCids, trialEvents } from "./ghl.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", DAY = 864e5, LOCATION = "mJHWOMMUzCTf7U6UVESA";
const LOCS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
const LOOKBACK = 182, AHEAD = 30, NOTICE_DAYS = 30; // hub MGMT.lookbackDays, MGMT.aheadDays, CANCEL.noticeDays
const s = (v: unknown) => String(v || "").trim(); // the hub's String(v || ''): 0 and false read as empty
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(String(v ?? ""));
const YMD_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }), YMD_HOURS = new Map<number, string>(); // 12 Dec 2026: one formatter, each hour worked out once (the year view reads 8,500 rows)
const ymd = (ms: number) => { const h = Math.floor(ms / 36e5); let v = YMD_HOURS.get(h); if (v === undefined) { v = YMD_FMT.format(new Date(ms)); YMD_HOURS.set(h, v); } return v; };
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;
/** hub hubDay_: a date cell (time of day kept) or a typed date (Sydney midnight), in ms; 0 if none. */
function when(v: unknown): number {
  const t = s(v); if (!t) return 0;
  if (ISO.test(t)) { const d = new Date(t).getTime(); return isNaN(d) ? 0 : d; }
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return sydMidnight(m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"));
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return sydMidnight(m[0]);
  const d = new Date(t).getTime(); return isNaN(d) ? 0 : d;
}
const sod = (ms: number) => sydMidnight(ymd(ms));
const num = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isNaN(n) ? 0 : n; };
const m9 = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(-9);
const truthy = (v: unknown) => /true|yes/i.test(s(v));
const FMTS = new Map<string, Intl.DateTimeFormat>();
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => { const k = JSON.stringify(o); let f = FMTS.get(k); if (!f) { f = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, ...o }); FMTS.set(k, f); } return f.format(new Date(ms)); };
const dMMM = (ms: number) => fmt(ms, { day: "numeric", month: "short" }).replace(/\.$/, "").replace("Sept", "Sep");
const pct = (x: number, y: number) => (y ? Math.round(1000 * x / y) / 10 : null);
const r1 = (x: number) => Math.round(x * 10) / 10;
const staffAlias = (x: string) => { const t = String(x || "").replace(/\s+/g, " ").trim(); return /^bianca(\s+velkovski)?$/i.test(t) ? "Bianca" : t; };
const mgmtSrc = (x: unknown) => { const t = s(x); if (!t) return "Not recorded"; return /^book a trial/i.test(t) ? "Booked a trial online" : t; };

type En = { d: number; loc: string; pkg: string; rate: number; promo: string; m9: string; heard: string; rec: string; cid: string; prog: string; nm: string; full: number };
type Cx = { d: number; st: string; saved: boolean; withdrawn: boolean; loc: string; reason: string; off: string; n: number; mos: number | null; comp: boolean; shortN: boolean; lost: number; by: string; running: boolean;
  ends: number; recv: number; wanted: number; last: number; early: boolean; waitEmail: boolean; waitSig: boolean; awaiting: boolean; compOut: boolean; rating: number | null; rejoined: boolean; sheet?: boolean };
type Ho = { d: number; mob: string; st: string; saved: boolean; declined: boolean; loc: string; reason: string; fs: number; fe: number; wk: number; wg: number; rate: number; approved: boolean; waiting: boolean; outside: boolean; sheet?: boolean };
type Visit = { cid: string; loc: string; d: number; st: number; added: number; ids: string[]; cls: Record<string, 1>; noshow: boolean; kids: number; walkin: boolean };

export async function mgmtNative(weekKey?: string) {
  const now = Date.now(), today = sod(now), from = today - LOOKBACK * DAY, ahead = today + (AHEAD + 1) * DAY, notes: string[] = [];

  // ---- Enrolments (one row per student)
  const en: En[] = [];
  (await tab("Enrolments", "_row")).forEach((r) => {
    const d = when(r["Enrolled date"]); if (!d || isTest(r["Student name"])) return;
    en.push({ d, loc: s(r["Location"]), pkg: s(r["Package"]) || "Not recorded", rate: num(r["Weekly rate"]), promo: s(r["Promotion"]) || "None", m9: m9(r["Mobile"]),
      heard: s(r["How they heard about AMA"]) || "Not recorded", rec: s(r["Recommended by"]) || "Not recorded", cid: s(r["Contact ID"]), prog: s(r["Program"]),
      nm: s(r["Student name"]).toLowerCase().split(/\s+/)[0], full: s(r["Package"]) ? 1 : 0 });
  });
  try { const L = await import("./livejoins.ts"); for (const j of await L.liveJoins(await tab("Enrolments", "_row"))) en.push({ d: j.at, loc: j.loc, pkg: "Not recorded", rate: 0, promo: "None", m9: j.m9, heard: j.heard || "Not recorded", rec: "Not recorded", cid: j.cid, prog: "", nm: j.nm, full: 0 }); } catch (_) { /* the Enrolments tab alone, as before */ } // 12 Dec 2026: joins count the moment the joining form is signed
  { const seen: Record<string, 1> = {}, keep: En[] = []; // hub mgmtEnrolDedupe_
    en.slice().sort((a, b) => (b.full - a.full) || (a.d - b.d)).forEach((e) => { const k = e.m9 && e.nm ? e.m9 + "|" + e.nm : ""; if (k && seen[k]) return; if (k) seen[k] = 1; keep.push(e); });
    en.length = 0; en.push(...keep); }
  const enrolCid: Record<string, number> = {}, famRate: Record<string, number> = {}, famN: Record<string, number> = {};
  en.forEach((e) => { if (e.cid && (!enrolCid[e.cid] || e.d < enrolCid[e.cid])) enrolCid[e.cid] = e.d; if (e.m9) { famRate[e.m9] = (famRate[e.m9] || 0) + e.rate; famN[e.m9] = (famN[e.m9] || 0) + 1; } });
  const rated = en.filter((e) => e.rate > 0), avgRateAll = rated.length ? rated.reduce((a, e) => a + e.rate, 0) / rated.length : 0;

  // ---- Cancellations
  const cx: Cx[] = [];
  (await tab("Cancellations", "_row")).forEach((r) => {
    const d = when(r["Logged at"]); if (!d || isTest(r["Account holder"])) return;
    const st = s(r["Status"]), mob = m9(r["Mobile"]), n = num(r["Student count"]) || 1;
    if (/^duplicate/i.test(st)) return;
    if (/outside( the)? hub/i.test(st) && !s(r["Trains at"])) return;
    const per = mob && famN[mob] ? famRate[mob] / famN[mob] : avgRateAll;
    cx.push({ d, st, saved: /^saved/i.test(st), withdrawn: /withdrawn|stayed|staying/i.test(st), loc: s(r["Trains at"]), reason: s(r["Reason"]) || "Not recorded", off: s(r["Offered"]), n,
      mos: s(r["Months a member"]) === "" ? null : num(r["Months a member"]), comp: truthy(r["Complaint"]), shortN: truthy(r["Short notice"]), lost: n * per, by: s(r["Taken by"]),
      running: /notice running|awaiting|waiting|approved early/i.test(st), ends: when(r["Notice ends"]), recv: when(r["Notice email received"]), wanted: when(r["Wanted last class"]), last: when(r["Last class"]),
      early: /approved early/i.test(st), waitEmail: /waiting for email/i.test(st), waitSig: /waiting for signature/i.test(st), awaiting: /awaiting approval/i.test(st),
      compOut: !!s(r["Complaint outcome"]), rating: num(r["Exit rating"]) || null, rejoined: !!s(r["Rejoined"]) });
  });

  // ---- Holds (the same hold logged twice counts once, in the week it was first logged)
  const ho0: Ho[] = [];
  (await tab("Holds", "_row")).forEach((r) => {
    const d = when(r["Logged at"]); if (!d || isTest(r["Account holder"])) return;
    const st = s(r["Status"]), mob = m9(r["Mobile"]), approved = /^approved|^auto/i.test(st) && !/declin/i.test(st), wk = num(r["Weeks"]);
    const wg = s(r["Weeks granted"]) !== "" ? num(r["Weeks granted"]) : (approved ? wk : 0), rate = num(r["Weekly rate"]) || (mob && famRate[mob] ? famRate[mob] : avgRateAll);
    ho0.push({ d, mob, st, saved: /^no freeze needed/i.test(st), declined: /declin/i.test(st), loc: s(r["Trains at"]), reason: s(r["Reason"]) || "Not recorded",
      fs: when(r["Freeze starts"]), fe: when(r["Freeze ends"]), wk, wg, rate, approved, waiting: /awaiting/i.test(st), outside: /false|no/i.test(s(r["Meets terms"])) });
  });
  const ho: Ho[] = []; { const byM: Record<string, Ho[]> = {};
    ho0.slice().sort((x, y) => x.d - y.d).forEach((x) => { if (x.mob && !x.declined && x.fs && x.fe) { if ((byM[x.mob] ?? []).some((p) => x.fs < p.fe && x.fe > p.fs)) return; (byM[x.mob] ??= []).push(x); } ho.push(x); }); }
  // ---- Before the hub took over (26 Oct 2026), stops and holds come from the old weekly stats sheet ("History 2026", copied from the hub).
  const HUB_FROM = sydMidnight("2026-10-26");
  const histWkEnd = (d: number) => { const e = d + 6 * DAY; return e >= HUB_FROM ? HUB_FROM - 1 : e; };
  const hist = await tab("History 2026", "_row").catch(() => [] as Row[]);
  if (!hist.length) notes.push("Old weekly stats sheet not in AMA OS yet.");
  hist.forEach((r) => {
    const d = when(r["Week starting"]); if (!d || d >= HUB_FROM) return;
    const type = String(r["Type"] ?? ""), cat = s(r["Category"]), wkN = r["Hold weeks"] === "" || r["Hold weeks"] == null ? 0 : Number(r["Hold weeks"]) || 0;
    const ten = r["Tenure (months)"] === "" || r["Tenure (months)"] == null ? null : Number(r["Tenure (months)"]), resume = when(r["Resume date"]);
    if (type === "Stop") cx.push({ d: histWkEnd(d), st: "Old sheet", sheet: true, saved: false, withdrawn: false, loc: String(r["School"] ?? ""), reason: cat || "Not recorded", off: "", n: 1, mos: ten, comp: false, shortN: false,
      lost: avgRateAll, by: staffAlias(String(r["Staff"] ?? "")), running: false, ends: 0, recv: 0, wanted: 0, last: 0, early: false, waitEmail: false, waitSig: false, awaiting: false, compOut: false, rating: null, rejoined: false });
    else if (type === "Hold" && !/package change/i.test(cat)) ho.push({ d: histWkEnd(d), mob: "", st: "Old sheet", sheet: true, saved: false, declined: false, loc: String(r["School"] ?? ""), reason: cat || "Not recorded",
      fs: d, fe: resume && resume > d ? resume : (wkN ? d + wkN * 7 * DAY : 0), wk: wkN, wg: wkN, rate: avgRateAll, approved: true, waiting: false, outside: false });
  });
  const hubOnly = (x: { sheet?: boolean }) => !x.sheet;

  // ---- Trial follow-up (reports, absences, walk-ins)
  let repSince = 0; const absent: Record<string, 1> = {}, reported: Record<string, 1> = {}, recYes: Record<string, 1> = {}, walk: { d: number; loc: string; cid: string; id: string }[] = [];
  (await tab("Trial follow-up", "_row")).forEach((r) => {
    const id = s(r["Event ID"]); if (!id || isTest(r["Child"]) || isTest(r["Parent"])) return;
    reported[id] = 1; const ra = when(r["Reported at"]); if (ra && (!repSince || ra < repSince)) repSince = ra;
    if (s(r["Attended"]) === "Absent") absent[id] = 1;
    if (/yes/i.test(s(r["Recommendation sent"])) && s(r["Contact ID"])) recYes[s(r["Contact ID"])] = 1;
    if (id.charAt(0) === "W") { const d = ra || when(r["Trial date"]); if (d) walk.push({ d, loc: s(r["Location"]), cid: s(r["Contact ID"]), id }); }
  });

  // ---- GHL trial bookings -> family visits (one family, one day = one visit); promotion families left out, as the hub's eventsForLocation_
  const visits: Record<string, Visit> = {};
  try {
    const promo = new Set(await promoCids().catch(() => [] as string[]));
    const evs = (await trialEvents(from, ahead, "ghl_trial_events_mgmt_" + ymd(today), 1800)).map((x, i) => ({ ...x, i })).sort((a, b) => (LOCS.indexOf(a.loc) - LOCS.indexOf(b.loc)) || (a.i - b.i)); // the hub's school order
    evs.forEach(({ loc, e }) => {
      const status = s(e.appointmentStatus); if (/cancel|invalid/i.test(status) || !e.contactId || promo.has(e.contactId)) return;
      const st = new Date(e.startTime).getTime(); if (st < from || st >= ahead) return;
      const k = e.contactId + "|" + ymd(st);
      const v = visits[k] ??= { cid: e.contactId, loc, d: sod(st), st, added: 0, ids: [], cls: {}, noshow: true, kids: 0, walkin: false };
      v.ids.push(e.id); v.kids++; v.cls[(e as unknown as { cls?: string }).cls || "Unknown"] = 1;
      if (!(absent[e.id] || /no.?show/i.test(status))) v.noshow = false;
      const added = e.dateAdded ? new Date(e.dateAdded).getTime() : 0; if (added && (!v.added || added < v.added)) v.added = added;
      if (st < v.st) v.st = st;
    });
  } catch (_) { notes.push("Trials could not be read from GHL."); }
  walk.forEach((w) => { const k = (w.cid || w.id) + "|" + ymd(w.d); if (!visits[k]) visits[k] = { cid: w.cid, loc: w.loc, d: sod(w.d), st: w.d, added: w.d, ids: [w.id], cls: { "Walk-in": 1 }, noshow: false, kids: 1, walkin: true }; });
  const V = Object.values(visits), firstTrial: Record<string, number> = {};
  V.forEach((v) => { if (v.cid && (!firstTrial[v.cid] || v.d < firstTrial[v.cid])) firstTrial[v.cid] = v.d; });

  // ---- Staff recommendation form (GHL form submissions)
  const recs: { d: number; cid: string; staff: string; loc: string }[] = [];
  try {
    const f = await ghl("/forms/", { locationId: LOCATION, limit: 50 }) as { forms?: { id: string; name: string }[] };
    const form = (f.forms ?? []).find((x) => /recommend/i.test(x.name));
    if (form) for (let p = 1; p <= 20; p++) {
      const r = await ghl("/forms/submissions", { locationId: LOCATION, formId: form.id, limit: 100, page: p, startAt: ymd(from), endAt: ymd(ahead) }) as { submissions?: Row[] };
      const subs = r.submissions ?? [];
      subs.forEach((x) => { const o = (x.others ?? {}) as Row; let txt = ""; Object.keys(o).forEach((k) => { if (typeof o[k] === "string" && /Recommended by:/.test(o[k] as string)) txt = o[k] as string; });
        const g = (re: RegExp) => { const mm = txt.match(re); return mm ? mm[1].trim() : ""; };
        const nm = (s(o.first_name) + " " + s(o.last_name)).trim(); if (isTest(nm)) return;
        recs.push({ d: new Date(s(x.createdAt)).getTime(), cid: s(x.contactId), staff: g(/Recommended by:\s*(.*)/) || "Not recorded", loc: g(/Venue:\s*(.*)/) }); });
      if (subs.length < 100) break;
    } else notes.push("No recommendation form found in GHL.");
  } catch (_) { notes.push("Recommendation form could not be read."); }
  const recCid: Record<string, number> = {}, recStaff: Record<string, string> = {};
  recs.forEach((r) => { if (r.cid && (!recCid[r.cid] || r.d < recCid[r.cid])) { recCid[r.cid] = r.d; recStaff[r.cid] = r.staff; } });

  // ---- Enquiries pipeline
  const opps: { d: number; cid: string; src: string; stage: string; status: string }[] = [];
  try {
    const p = await ghl("/opportunities/pipelines", { locationId: LOCATION }) as { pipelines?: { id: string; name: string; stages?: { id: string; name: string }[] }[] };
    const pipe = (p.pipelines ?? []).find((x) => /enquir/i.test(x.name));
    if (pipe) {
      const stageName: Record<string, string> = {}; (pipe.stages ?? []).forEach((x) => { stageName[x.id] = x.name; });
      let params: Record<string, string | number> = { location_id: LOCATION, pipeline_id: pipe.id, limit: 100 };
      for (let pg = 0; pg < 40; pg++) {
        const r = await ghl("/opportunities/search", params) as { opportunities?: Row[]; meta?: { startAfter?: number; startAfterId?: string } };
        const ops = r.opportunities ?? []; let older = false;
        ops.forEach((o) => { const d = new Date(s(o.createdAt || o.dateAdded) || 0).getTime(); if (d < from) { older = true; return; }
          opps.push({ d, cid: s(o.contactId || (o.contact as Row | undefined)?.id), src: mgmtSrc(o.source), stage: stageName[s(o.pipelineStageId)] || "Unknown", status: s(o.status) }); });
        const meta = r.meta ?? {}; if (older || !ops.length || !meta.startAfterId) break;
        params = { location_id: LOCATION, pipeline_id: pipe.id, limit: 100, startAfter: meta.startAfter ?? "", startAfterId: meta.startAfterId };
      }
    } else notes.push("No Enquiries pipeline found in GHL.");
  } catch (_) { notes.push("Enquiries could not be read from GHL."); }

  // ---- Lead sources (the hub's 30-minute warm-up still fills the tab)
  const LS: Record<string, { channel: string; campaign: string; mins: number | null; replyType: string; checked: boolean }> = {};
  (await tab("Lead sources", "_row").catch(() => [] as Row[])).forEach((r) => { const k = s(r["Contact ID"]); if (!k) return;
    const mn = r["Minutes to first reply"]; LS[k] = { channel: s(r["Channel"]), campaign: s(r["Campaign"]), mins: mn === "" || mn === null || mn === undefined ? null : Number(mn), replyType: s(r["Reply type"]), checked: !!s(r["Checked at"]) }; });
  // ---- Campaigns (hub campTagMap_ / campNorm_): promotion tags first, then the enquiry's campaign from Lead sources
  const campNorm = (k: string) => { const t = String(k || "").replace(/[_+\-]+/g, " ").replace(/\s+/g, " ").trim(); if (!t) return ""; if (/school ?readiness/i.test(t)) return "School readiness"; if (/black ?friday|bf ?2026/i.test(t)) return "Black Friday 2026"; return t.charAt(0).toUpperCase() + t.slice(1); };
  const CT: Record<string, string> = {};
  try {
    const CTA: Record<string, string[]> = { "School readiness": ["school-readiness-paid"], "Black Friday 2026": ["bf2026-paid", "bf2026-gift"] };
    (await tab("Promotions", "_row").catch(() => [] as Row[])).filter((r) => s(r["Id"])).forEach((r) => { const tags = String(r["Tags"] ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean); if (!tags.length) return;
      const k = Object.keys(CTA).find((n) => CTA[n].some((t) => tags.includes(t))) || s(r["Name"]); CTA[k] ??= []; tags.forEach((t) => { if (!CTA[k].includes(t)) CTA[k].push(t); }); });
    for (const name of Object.keys(CTA)) for (const tag of CTA[name]) (await tagCids(tag)).forEach((id) => { if (!CT[id]) CT[id] = name; });
  } catch (_) { notes.push("Campaign tags could not be read from GHL."); }
  const campOf = (cid: string) => { if (!cid) return ""; if (CT[cid]) return CT[cid]; const k = LS[cid] && LS[cid].campaign; return k ? campNorm(k) : ""; };
  const chOf = (cid: string) => { if (!cid) return "No GHL contact linked"; const k = LS[cid]; return k && k.channel ? k.channel : "Not looked up yet"; };

  const inP = (d: number, a: number, b: number) => !!d && d >= a && d < b;
  const count = <T,>(list: T[], keyFn: (x: T) => string, wFn?: (x: T) => number) => {
    const m: Record<string, number> = {}; list.forEach((x) => { const k = keyFn(x) || "Not recorded"; m[k] = (m[k] || 0) + (wFn ? wFn(x) : 1); });
    return Object.keys(m).map((k) => ({ k, n: r1(m[k]) })).sort((a, b) => b.n - a.n);
  };
  const enrolledAfter = (cid: string, d: number) => !!(cid && enrolCid[cid] && enrolCid[cid] >= d - 3 * DAY);
  const recFor = (cid: string, d: number) => !!(cid && ((recCid[cid] && recCid[cid] >= d - DAY) || recYes[cid] || enrolledAfter(cid, d)));

  // deno-lint-ignore no-explicit-any
  function period(a: number, b: number, full: boolean): Record<string, any> {
    const E = en.filter((e) => inP(e.d, a, b)), X = cx.filter((c) => inP(c.d, a, b)), lostX = X.filter((c) => !c.saved && !c.withdrawn), savedX = X.filter((c) => c.saved);
    const H = ho.filter((h) => inP(h.d, a, b)), O = opps.filter((o) => inP(o.d, a, b)), R = recs.filter((r) => inP(r.d, a, b));
    const held = V.filter((v) => inP(v.d, a, b) && v.st < now), booked = V.filter((v) => !v.walkin && inP(v.added || v.d, a, b));
    const fam: Record<string, { cid: string; d: number; loc: string; cls: Record<string, 1>; attended: boolean; walkin: boolean }> = {};
    held.forEach((v) => { const k = v.cid || v.ids[0]; if (!fam[k] || v.d > fam[k].d) fam[k] = { cid: v.cid, d: v.d, loc: v.loc, cls: v.cls, attended: false, walkin: v.walkin }; });
    held.forEach((v) => { if (!v.noshow) fam[v.cid || v.ids[0]].attended = true; });
    const F = Object.values(fam), att = F.filter((f) => f.attended), rec = att.filter((f) => recFor(f.cid, f.d)), enr = att.filter((f) => enrolledAfter(f.cid, f.d));
    const reportable = held.filter((v) => !v.walkin && v.d < today && !!repSince && v.d >= sod(repSince));
    const reportedN = reportable.filter((v) => v.ids.some((id) => reported[id])).length;
    const sumRate = E.reduce((t, e) => t + e.rate, 0);
    // deno-lint-ignore no-explicit-any
    const o: Record<string, any> = {
      enrolStudents: E.length, enrolFamilies: new Set(E.map((e, i) => e.cid || e.m9 || "x" + i)).size, newWeekly: Math.round(sumRate),
      avgRate: E.length ? Math.round(10 * sumRate / E.length) / 10 : null,
      cancelStudents: lostX.reduce((t, c) => t + c.n, 0), cancelFamilies: lostX.length, lostWeekly: Math.round(lostX.reduce((t, c) => t + c.lost, 0)),
      saves: savedX.length, saveRate: pct(savedX.length, savedX.length + lostX.filter(hubOnly).length),
      holds: H.filter((h) => !h.saved && !h.declined).length, holdSaves: H.filter((h) => h.saved).length,
      enquiries: O.length, enquiryToTrial: pct(O.filter((x) => x.cid && firstTrial[x.cid]).length, O.length), enquiryToEnrol: pct(O.filter((x) => x.cid && enrolCid[x.cid]).length, O.length),
      trialsBooked: booked.length, trialFamilies: F.length, attended: att.length, noShows: F.length - att.length, showRate: pct(att.length, F.length),
      recSent: rec.length, recRate: pct(rec.length, att.length), trialEnrolled: enr.length, trialToEnrol: pct(enr.length, att.length),
      walkins: held.filter((v) => v.walkin).length, reportRate: pct(reportedN, reportable.length), recsLogged: R.length,
    };
    o.net = o.enrolStudents - o.cancelStudents; o.netWeekly = o.newWeekly - o.lostWeekly;
    if (!full) return o;
    o.byLoc = LOCS.map((loc) => {
      const Fl = F.filter((f) => f.loc === loc), al = Fl.filter((f) => f.attended), rl = reportable.filter((v) => v.loc === loc);
      const El = E.filter((e) => e.loc === loc), Xl = lostX.filter((c) => c.loc === loc), xn = Xl.reduce((t, c) => t + c.n, 0);
      return { loc, enrol: El.length, cancel: xn, net: El.length - xn, newWeekly: Math.round(El.reduce((t, e) => t + e.rate, 0)), trials: Fl.length, showRate: pct(al.length, Fl.length),
        recRate: pct(al.filter((f) => recFor(f.cid, f.d)).length, al.length), conv: pct(al.filter((f) => enrolledAfter(f.cid, f.d)).length, al.length),
        reportRate: pct(rl.filter((v) => v.ids.some((id) => reported[id])).length, rl.length),
        holds: H.filter((h) => h.loc === loc && !h.saved && !h.declined).length, saves: X.filter((c) => c.loc === loc && c.saved).length + H.filter((h) => h.loc === loc && h.saved).length };
    });
    const staff: Record<string, { k: string; recs: number; enrolled: number; credited: number; conv?: number | null }> = {};
    R.forEach((r) => { const sk = staffAlias(r.staff), x = staff[sk] ??= { k: sk, recs: 0, enrolled: 0, credited: 0 }; x.recs++; if (r.cid && enrolCid[r.cid] && enrolCid[r.cid] >= r.d - DAY) x.enrolled++; });
    E.forEach((e) => { const w = staffAlias(e.rec !== "Not recorded" ? e.rec : (recStaff[e.cid] || "Not recorded")); (staff[w] ??= { k: w, recs: 0, enrolled: 0, credited: 0 }).credited++; });
    o.staff = Object.values(staff).map((x) => { x.conv = pct(x.enrolled, x.recs); return x; }).sort((x, y) => (y.credited + y.recs) - (x.credited + x.recs));
    o.heard = count(E, (e) => e.heard); o.enquirySources = count(O, (x) => x.src); o.packages = count(E, (e) => e.pkg); o.promos = count(E, (e) => e.promo);
    o.programs = count(E.filter((e) => e.prog), (e) => e.prog); o.cancelReasons = count(lostX, (c) => c.reason, (c) => c.n); o.saveReasons = count(savedX, (c) => c.reason);
    o.offersThatSaved = count(savedX, (c) => c.off); o.offersMade = count(X.filter((c) => c.off), (c) => c.off);
    const ten = lostX.filter((c) => c.mos !== null);
    o.tenure = { avgMonths: ten.length ? r1(ten.reduce((t, c) => t + (c.mos as number), 0) / ten.length) : null, under3: ten.filter((c) => (c.mos as number) < 3).length, under12: ten.filter((c) => (c.mos as number) < 12).length, known: ten.length };
    o.complaints = X.filter((c) => c.comp).length; o.complaintsResolved = X.filter((c) => c.comp && c.compOut).length;
    const rt = X.filter((c) => c.rating); o.exitRating = rt.length ? r1(rt.reduce((t, c) => t + (c.rating as number), 0) / rt.length) : null; o.exitRatings = rt.length;
    o.rejoined = X.filter((c) => c.rejoined).length; o.shortNotice = X.filter((c) => c.shortN).length; o.holdReasons = count(H, (h) => h.reason);
    const HR = H.filter((h) => !h.saved);
    o.holdsDetail = { requests: HR.length, approved: HR.filter((h) => h.approved).length, declined: HR.filter((h) => h.declined).length, waiting: HR.filter((h) => h.waiting).length, saves: H.filter((h) => h.saved).length,
      weeksRequested: r1(HR.reduce((t, h) => t + h.wk, 0)), weeksGranted: r1(HR.reduce((t, h) => t + h.wg, 0)), cost: Math.round(HR.reduce((t, h) => t + h.wg * h.rate, 0)),
      outside: HR.filter((h) => h.outside).length, outsideApproved: HR.filter((h) => h.outside && h.approved).length };
    const XN = X.filter((c) => !c.saved && !c.withdrawn), wks = (x: number, y: number) => (x && y && y > x ? (y - x) / (7 * DAY) : 0), XE = XN.filter((c) => c.ends);
    o.cancelDetail = { logged: X.filter(hubOnly).length, saved: savedX.length, withdrawn: X.filter((c) => c.withdrawn).length, lost: lostX.filter(hubOnly).length, fromSheet: X.filter((c) => c.sheet).length,
      saveRate: pct(savedX.length, savedX.length + lostX.filter(hubOnly).length), savedWeekly: Math.round(savedX.reduce((t, c) => t + c.lost, 0)),
      avgNoticeWeeks: XE.length ? r1(XE.reduce((t, c) => t + wks(c.d, c.ends), 0) / XE.length) : null,
      noticeRevenue: Math.round(XN.reduce((t, c) => t + wks(c.d, c.early && c.last ? c.last : c.ends) * c.lost, 0)),
      earlyAsked: XN.filter((c) => c.wanted && c.ends && c.wanted < c.ends).length, earlyApproved: XN.filter((c) => c.early).length,
      earlyCost: Math.round(XN.filter((c) => c.early).reduce((t, c) => t + wks(c.last, c.recv ? sod(c.recv) + NOTICE_DAYS * DAY : c.ends) * c.lost, 0)),
      shortNotice: X.filter((c) => c.shortN).length, waitingEmail: X.filter((c) => c.waitEmail).length, waitingSig: X.filter((c) => c.waitSig).length, awaiting: X.filter((c) => c.awaiting).length };
    o.enquiryStages = count(O.filter((x) => /open/i.test(x.status)), (x) => x.stage); o.enquiryStatus = count(O, (x) => x.status);
    const chan: Record<string, { k: string; enquiries: number; trials: number; joined: number; newWeekly: number; enqJoined: number; conv?: number | null }> = {};
    const chRow = (k: string) => chan[k] ??= { k, enquiries: 0, trials: 0, joined: 0, newWeekly: 0, enqJoined: 0 };
    O.forEach((x) => { const c = chRow(chOf(x.cid)); c.enquiries++; if (x.cid && firstTrial[x.cid]) c.trials++; });
    E.forEach((e) => { const c = chRow(chOf(e.cid)); c.joined++; c.newWeekly += e.rate; });
    O.forEach((x) => { if (x.cid && enrolCid[x.cid] && enrolCid[x.cid] >= x.d - 3 * DAY) chRow(chOf(x.cid)).enqJoined++; });
    o.channels = Object.values(chan).map((c) => { c.newWeekly = Math.round(c.newWeekly); c.conv = c.enquiries ? pct(Math.min(c.enqJoined, c.enquiries), c.enquiries) : null; return c; })
      .sort((x, y) => (y.joined * 3 + y.enquiries) - (x.joined * 3 + x.enquiries));
    const speedOf = (list: { cid: string }[]) => {
      const sp = list.map((x) => (x.cid ? LS[x.cid] : undefined)).filter((k): k is (typeof LS)[string] => !!k && k.checked && /staff|automatic|none/.test(k.replyType));
      const mins = sp.filter((k) => k.mins !== null && !isNaN(k.mins as number)).map((k) => k.mins as number).sort((a, b) => a - b);
      return { checked: sp.length, replied: mins.length, median: mins.length ? mins[Math.floor((mins.length - 1) / 2)] : null, in5: pct(mins.filter((m) => m <= 5).length, sp.length),
        in60: pct(mins.filter((m) => m <= 60).length, sp.length), autoOnly: sp.filter((k) => k.mins === null && /automatic/.test(k.replyType)).length, none: sp.filter((k) => k.mins === null && !/automatic/.test(k.replyType)).length };
    };
    o.speed = speedOf(O); o.speedEnq = speedOf(O.filter((x) => x.src === "Make Enquiry"));
    const camp: Record<string, { k: string; enquiries: number; joined: number }> = {};
    O.forEach((x) => { const k = campOf(x.cid); if (k) (camp[k] ??= { k, enquiries: 0, joined: 0 }).enquiries++; });
    E.forEach((e) => { const k = campOf(e.cid); if (k) (camp[k] ??= { k, enquiries: 0, joined: 0 }).joined++; });
    o.campaigns = Object.values(camp).sort((x, y) => (y.joined * 3 + y.enquiries) - (x.joined * 3 + x.enquiries)).slice(0, 10);
    const cls: Record<string, { k: string; trials: number; attended: number; enrolled: number; conv?: number | null }> = {};
    F.forEach((f) => Object.keys(f.cls).forEach((k) => { const c = cls[k] ??= { k, trials: 0, attended: 0, enrolled: 0 }; c.trials++; if (f.attended) c.attended++; if (f.attended && enrolledAfter(f.cid, f.d)) c.enrolled++; }));
    o.classes = Object.values(cls).map((c) => { c.conv = pct(c.enrolled, c.attended); return c; }).sort((x, y) => y.trials - x.trials).slice(0, 15);
    return o;
  }

  const next7 = today + 8 * DAY, up: Record<string, number> = {};
  V.forEach((v) => { if (!v.walkin && v.st >= now && v.st < next7) up[v.loc] = (up[v.loc] || 0) + 1; });
  const hc = cx.filter(hubOnly), hh = ho.filter(hubOnly);
  const snapshot = {
    activeHolds: ho.filter((h) => !h.saved && !h.declined && h.fs && h.fe && h.fs <= now && h.fe >= today).length,
    pausedWeekly: Math.round(ho.filter((h) => h.approved && h.fs && h.fe && h.fs <= now && h.fe >= today).reduce((t, h) => t + h.rate, 0)),
    noticesRunning: cx.filter((c) => c.running).length, upcomingTrials: LOCS.map((l) => ({ loc: l, n: up[l] || 0 })), upcomingTotal: Object.values(up).reduce((t, n) => t + n, 0),
    openEnquiries: opps.filter((o) => /open/i.test(o.status)).length,
    cancelSince: hc.length ? fmt(Math.min(...hc.map((c) => c.d)), { day: "numeric", month: "short", year: "numeric" }) : "",
    holdSince: hh.length ? fmt(Math.min(...hh.map((h) => h.d)), { day: "numeric", month: "short", year: "numeric" }) : "",
    reportSince: repSince ? fmt(repSince, { day: "numeric", month: "short", year: "numeric" }) : "",
  };
  // deno-lint-ignore no-explicit-any
  const periods: Record<string, any> = {}, prev: Record<string, any> = {};
  [7, 30, 90].forEach((n) => { const b = today + DAY, a = b - n * DAY; periods[n] = period(a, b, true); prev[n] = period(a - n * DAY, a, false); });
  const dow = (new Date(ymd(today) + "T12:00:00Z").getUTCDay() + 6) % 7; let monday = today - dow * DAY; // the hub's millisecond sums (an hour out across a clock change, as the hub)
  if (weekKey && /^\d{4}-\d{2}-\d{2}$/.test(weekKey)) { const wk = sydMidnight(weekKey); if (wk <= monday && wk > today - 120 * DAY) monday = wk; }
  const lastWeek = period(monday - 7 * DAY, monday, true); lastWeek.label = dMMM(monday - 7 * DAY) + " to " + dMMM(monday - DAY);
  const trend = [];
  for (let w = 11; w >= 0; w--) { const b = today + DAY - w * 7 * DAY, a = b - 7 * DAY, p = period(a, b, false);
    trend.push({ label: dMMM(a), enquiries: p.enquiries, booked: p.trialsBooked, trials: p.trialFamilies, attended: p.attended, enrolled: p.enrolStudents, cancelled: p.cancelStudents, net: p.net, saves: p.saves, newWeekly: p.newWeekly, lostWeekly: p.lostWeekly }); }
  // ---- Student numbers (hub hubDashboard_): each school's EFC count on the Student counts tab, plus enrolments and less cancellations since
  const fmtD = (ms: number) => fmt(ms, { day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep");
  let students: number | null = null; const studentsByLoc: { loc: string; n: number | null }[] = []; let studentsAsOf = "";
  try {
    const cnt = await tab("Student counts", "_row"), enAll = await tab("Enrolments", "_row"), cxAll = await tab("Cancellations", "_row");
    const key = (r: Row) => { const mm = m9(r["Mobile"]), n = s(r["Student name"]).toLowerCase().split(/\s+/)[0]; return mm.length === 9 && n ? mm + "|" + n : ""; };
    const best: Record<string, { i: number; full: number }> = {}; enAll.forEach((r, i) => { const k = key(r); if (!k) return; const full = s(r["Package"]) ? 1 : 0; if (!best[k] || full > best[k].full) best[k] = { i, full }; });
    const enL = enAll.filter((r, i) => { const k = key(r); return !k || best[k].i === i; }).map((r) => ({ d: when(r["Enrolled date"]), loc: s(r["Location"]), nm: r["Student name"] })).filter((e) => e.d && LOCS.includes(e.loc) && !isTest(e.nm));
    const cxL: { d: number; loc: string }[] = [];
    cxAll.forEach((r) => { if (isTest(r["Account holder"])) return; const st = s(r["Status"]); if (/withdrawn|saved|stayed|^duplicate/i.test(st)) return; const d = when(r["Logged at"]), loc = s(r["Trains at"]); if (!d || !LOCS.includes(loc)) return;
      const n = Number(r["Student count"]) || 1; for (let k = 0; k < n; k++) cxL.push({ d: when(r["Last class"]) || d, loc }); });
    let tot = 0, known = 0;
    LOCS.forEach((loc) => { const row = cnt.find((r) => s(r["School"]) === loc), base = row && s(row["Students (from EFC)"]) !== "" ? Number(row["Students (from EFC)"]) : null, asOf = row ? when(row["Correct as of"]) : 0;
      if (base === null || isNaN(base) || !asOf) { studentsByLoc.push({ loc, n: null }); return; }
      const since = sod(asOf) + DAY, n = base + enL.filter((e) => e.loc === loc && e.d >= since).length - cxL.filter((c) => c.loc === loc && c.d >= since).length;
      studentsByLoc.push({ loc, n }); if (loc === LOCS[0]) studentsAsOf = fmtD(asOf); tot += n; known++; });
    students = known ? tot : null;
    if (!cnt.length) notes.push("Student counts not in AMA OS yet.");
  } catch (_) { notes.push("Student numbers could not be read."); }

  // ---- Close the sale (hub chaseStats_) and referrals (hub refStats_) for a period
  const chaseRows = await tab("Sales chase", "_row").catch(() => [] as Row[]), refRows = await tab("Referral history", "_row").catch(() => [] as Row[]);
  const chaseStats = (a: number, b: number) => {
    const out = { worked: 0, attempts: 0, lost: 0, joined: 0, setupDone: 0, reasons: [] as { k: string; n: number }[] }, rs: Record<string, number> = {};
    chaseRows.forEach((v) => { const d = when(v["Recommended at"]); if (!d || d < a || d >= b) return;
      if (/^S:/.test(s(v["Opportunity ID"]))) { if (s(v["Outcome"]) === "Enrolled") out.setupDone++; return; }
      const at = Number(v["Attempts"] || 0); if (at > 0) out.worked++; out.attempts += at;
      if (s(v["Outcome"]) === "Not going ahead") out.lost++; if (/^joined/i.test(s(v["Outcome"]))) out.joined++;
      const k = s(v["Reason not joined"]); if (k) rs[k] = (rs[k] || 0) + 1; });
    out.reasons = Object.keys(rs).map((k) => ({ k, n: rs[k] })).sort((x, y) => y.n - x.n); return out;
  };
  const refStats = (a: number, b: number) => {
    const out = { students: 0, families: 0, thanked: 0, presented: 0, medianDays: null as number | null, top: [] as { k: string; n: number }[], share: null as number | null }, by: Record<string, number> = {}, fam: Record<string, 1> = {}, gaps: number[] = [];
    refRows.forEach((v) => { const d = when(v["Enrolled date"]); if (!d || d < a || d >= b) return;
      const who = s(v["Member who referred"]) || "Not recorded"; out.students++; fam[who.toLowerCase() + "|" + String(v["Location"] ?? "")] = 1; by[who] = (by[who] || 0) + 1;
      if (/^(called|sms|notified|thanked)/i.test(s(v["Action"]))) { out.thanked++; const ad = when(v["Action date"]); if (ad) gaps.push(Math.max(0, Math.round((sod(ad) - sod(d)) / DAY))); }
      if (s(v["Presented at"])) out.presented++; });
    out.families = Object.keys(fam).length; gaps.sort((x, y) => x - y); out.medianDays = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
    out.top = Object.keys(by).map((k) => ({ k, n: by[k] })).sort((x, y) => y.n - x.n).slice(0, 10); return out;
  };
  [7, 30, 90].forEach((n) => { const b = today + DAY, a = b - n * DAY; periods[n].chase = chaseStats(a, b); const rf = refStats(a, b); rf.share = periods[n].enrolStudents ? Math.round(100 * rf.students / periods[n].enrolStudents) : null; periods[n].referrals = rf; });
  Object.assign(snapshot, { students, studentsByLoc, studentsAsOf, churn30: students ? pct(periods[30].cancelStudents, students) : null });

  // ---- The year view (hub mgmtHistBuild_): the old weekly stats sheet before 26 Oct, the hub's own records from then on
  // deno-lint-ignore no-explicit-any
  let histOut: Record<string, any> | null = null; let histDebug: Record<string, unknown> | null = null;
  try {
    const ymdOf = (ms: number) => ymd(ms), yOf = (ms: number) => Number(ymdOf(ms).slice(0, 4)), mOf = (ms: number) => Number(ymdOf(ms).slice(5, 7)) - 1;
    const catStop = (t: string) => { const x = t.toLowerCase().trim(); if (!x || x === "-") return "Not given"; if (/^[\d.]+\s*(years?|months?|weeks?)$/.test(x)) return "Not given";
      const R: [string, RegExp][] = [["Admin (form not returned or never cancelled)", /never returned|never cancelled|\bform\b/], ["Moving or distance", /mov|relocat|overseas|interstate|brisbane|queens|beaches|distance|\bfar\b/], ["Cost", /cost|expens|afford|financ|money|price|income/],
        ["Injury or health", /injur|health|medical|surgery|sick|pregnan|operation|anxi|pain|asthma|hamstring/], ["Other sport or activity", /other sport|another spo|soccer|footy|afl|swim|danc|gymnast|volleyball|basketball|tennis|taekwondo|different martial|switch gym|other activit|try (another|different)|extra curric|too many activ|taking up|music|arts/],
        ["Time, work or school", /time|schedul|busy|work|commit|homework|school|study|studies|hsc|exam|clash|timing|kindy|job|demands|weekend|attend/], ["Lost interest", /interest|intrest|interes|something (else|new|different)|enjoy|bored|doesn.?t want|no longer wants|not want|wish|motivat|not really|growing up|new directions/],
        ["Not the right fit", /overwhelm|loud|young|not ready|too many kids|crowd|tantrum|not suitable/], ["Achieved goals", /achiev|goal|graduat/], ["Personal or family", /personal|family|domestic|life chang|circumstanc|husband|divorce|baby/],
        ["Unhappy with classes or service", /unhappy|not happy|teacher|coach|instruct|promo|disciplin|quality|bully/], ["Needs a break", /break|holiday/]];
      for (const [k, re] of R) if (re.test(x)) return k; return "Other"; };
    const catHold = (t: string) => { const x = t.toLowerCase().trim(); if (!x || x === "-") return "Not given";
      const R: [string, RegExp][] = [["Package change (not a hold)", /\bbbc\b|kickstarter|\bks\b|\bgold\b|1pw|class(es)? per week|dropped|added/], ["Injury or medical", /injur|medical|broken|surgery|sick|fractur|sprain|knee|ankle|wrist|finger|foot|back|cast|concuss|health|pregnan|operation|\bill|hospital|accident|asthma|astma|sciatica|fatigue|acl|menisc|exhaust|medication|torn/],
        ["Travel or holiday", /travel|holiday|hoilday|overseas|oversea|trip|vacation|away|abroad|visit/], ["Cost or income", /financ|cost|afford|money|income|job loss/], ["Other commitments", /soccer|commit|schedule|clash|ramad|fasting|relig|season|work|exam|hsc|school|study|\buni|transport|time/],
        ["Needs a break", /break|motivation|not wanting|adjust/], ["Family", /family|baby|birth|funeral|grief/], ["Catch-up classes", /catch ?up|makeup|make up/]];
      for (const [k, re] of R) if (re.test(x)) return k; return "Other"; };
    type H = { school: string; d: number; type: string; cat: string; tenure: number | null; weeks: number; staff: string };
    const Hs: H[] = hist.map((r) => ({ school: String(r["School"] ?? ""), d: ISO.test(s(r["Week starting"])) ? when(r["Week starting"]) : 0, /* 12 Dec 2026: like the hub, only rows whose Week starting is a real date (typed-in text dates are skipped) */ type: String(r["Type"] ?? ""), cat: s(r["Category"]), tenure: r["Tenure (months)"] === "" || r["Tenure (months)"] == null ? null : Number(r["Tenure (months)"]),
      weeks: r["Hold weeks"] === "" || r["Hold weeks"] == null ? 0 : Number(r["Hold weeks"]) || 0, staff: staffAlias(String(r["Staff"] ?? "")) })).filter((x) => x.d);
    const hubH: H[] = [];
    en.forEach((e) => hubH.push({ school: e.loc, d: e.d, type: "Start", cat: "", tenure: null, weeks: 0, staff: staffAlias(e.rec !== "Not recorded" ? e.rec : (recStaff[e.cid] || "")) }));
    cx.filter(hubOnly).forEach((c) => { if (c.saved || c.withdrawn) return; for (let i = 0; i < (c.n || 1); i++) hubH.push({ school: c.loc, d: c.d, type: "Stop", cat: catStop(c.reason), tenure: c.mos, weeks: 0, staff: c.by }); });
    ho.filter(hubOnly).forEach((h) => { if (h.saved || h.declined) return; hubH.push({ school: h.loc, d: h.d, type: "Hold", cat: catHold(h.reason), tenure: null, weeks: h.wg || h.wk || 0, staff: "" }); });
    const mon = (d: number) => { const day = sydMidnight(ymdOf(d)), w = (new Date(ymdOf(d) + "T12:00:00Z").getUTCDay() + 6) % 7; return sydMidnight(ymdOf(day - w * DAY + 12 * 36e5)); };
    const kk = (x: H) => x.school.toLowerCase() + "|" + mon(x.d), hs: Record<string, number> = {}, hb: Record<string, number> = {};
    Hs.forEach((x) => { if (x.type === "Start") hs[kk(x)] = (hs[kk(x)] || 0) + 1; }); hubH.forEach((x) => { if (x.type === "Start") hb[kk(x)] = (hb[kk(x)] || 0) + 1; });
    { const mm = (L: H[]) => { const o = Array(12).fill(0); L.forEach((x) => { if (x.type === "Start" && yOf(x.d) === yOf(now)) o[mOf(x.d)]++; }); return o; }; histDebug = { histStarts: mm(Hs), hubStarts: mm(hubH), histRows: Hs.length, weeks: Object.keys(hs).length, hubWeeks: Object.keys(hb).length, both: Object.keys(hs).filter((k) => k in hb).length }; }
    const HH = Hs.filter((x) => x.type === "Start" ? (hs[kk(x)] || 0) >= (hb[kk(x)] || 0) : x.d < HUB_FROM).concat(hubH.filter((x) => x.type === "Start" ? (hb[kk(x)] || 0) > (hs[kk(x)] || 0) : x.d >= HUB_FROM));
    const year = yOf(now), schools = ["All schools"].concat(LOCS), bySchool: Record<string, unknown> = {}, monthly: Record<string, { starts: number; stops: number; holds: number; holdWeeks: number }[]> = {};
    schools.forEach((sc) => {
      const rows = HH.filter((x) => yOf(x.d) === year && (sc === "All schools" || x.school.toLowerCase() === sc.toLowerCase())); if (!rows.length) return;
      const months = []; for (let m = 0; m < 12; m++) { const r = rows.filter((x) => mOf(x.d) === m), hl = r.filter((x) => x.type === "Hold" && !/package change/i.test(x.cat));
        months.push({ starts: r.filter((x) => x.type === "Start").length, stops: r.filter((x) => x.type === "Stop").length, holds: hl.length, holdWeeks: hl.reduce((a2, x) => a2 + x.weeks, 0) }); }
      monthly[sc] = months;
      const tally = (list: H[], f: (x: H) => string) => { const m: Record<string, number> = {}; list.forEach((x) => { const k = f(x) || "Not given"; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map((k) => ({ k, n: m[k] })).sort((x, y) => y.n - x.n); };
      const stops = rows.filter((x) => x.type === "Stop"), holds = rows.filter((x) => x.type === "Hold" && !/package change/i.test(x.cat)), starts = rows.filter((x) => x.type === "Start");
      const tb = (t: number | null) => t === null || isNaN(t) ? "Not recorded" : t < 3 ? "Under 3 months" : t < 12 ? "3 to 12 months" : t < 36 ? "1 to 3 years" : "3 years or more";
      const hw = holds.reduce((a2, x) => a2 + x.weeks, 0), hwn = holds.filter((x) => x.weeks).length;
      bySchool[sc] = { months: months.map((x, i) => ({ ...x, m: i })), ytd: { starts: starts.length, stops: stops.length, holds: holds.length, holdWeeks: hw, holdCost: Math.round(hw * avgRateAll), avgHoldWeeks: hwn ? Math.round(10 * hw / hwn) / 10 : null },
        stopReasons: tally(stops, (x) => x.cat), holdReasons: tally(holds, (x) => x.cat),
        tenure: ["Under 3 months", "3 to 12 months", "1 to 3 years", "3 years or more", "Not recorded"].map((k) => ({ k, n: stops.filter((x) => tb(x.tenure) === k).length })),
        startStaff: tally(starts, (x) => x.staff).slice(0, 10), stopStaff: tally(stops, (x) => x.staff).slice(0, 10) };
    });
    histOut = { bySchool, monthly };
  } catch (e) { notes.push("Year view could not be built: " + String(e).slice(0, 80)); }

  // ---- Targets (hub mgmtTargetsRead_ / mgmtTargetsBuild_), from the Targets grid the hub sends as it is laid out
  // deno-lint-ignore no-explicit-any
  let targets: any[] | null = null;
  try {
    const tw = (await tab("My work ticks", "Name")).find((x) => String(x["Name"] ?? "") === "setting:targets_grid");
    const grid = tw ? ((JSON.parse(String(tw["Ticks"] ?? "{}")) as { v?: unknown[][] }).v ?? []) : [];
    if (grid.length >= 3) {
      const yNow = Number(ymd(now).slice(0, 4)), mi = Number(ymd(now).slice(5, 7)) - 1, day = Number(ymd(now).slice(8, 10)), dim = new Date(Date.UTC(yNow, mi + 1, 0)).getUTCDate();
      const MN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const cellNum = (x: unknown) => x === "" || x === null || x === undefined ? null : Number(x);
      const T: Record<string, Record<string, { years: number[]; rows: { month: string; byYear: Record<number, number | null>; avg: number; best: number; target: number }[] }>> = {};
      for (let i = 0; i < grid.length - 13; i++) {
        const mm = String(grid[i][0] ?? "").trim().match(/^(.+?)\s*-\s*(start|stop)$/i); if (!mm) continue;
        const school = mm[1].trim(), kind = mm[2].toLowerCase(), h = (grid[i + 1] ?? []).map((x) => String(x ?? "").trim()), yc: { y: number; c: number }[] = [];
        h.forEach((x, c) => { if (/^20\d\d$/.test(x)) yc.push({ y: Number(x), c }); });
        const ai = h.findIndex((x) => /^avg/i.test(x)), bi = h.findIndex((x) => /^best/i.test(x)), ti = h.findIndex((x) => /target|30%/i.test(x));
        const rows = [];
        for (let r = i + 2; r < i + 14; r++) { const v = grid[r] ?? [], by: Record<number, number | null> = {}; yc.forEach((o) => { by[o.y] = cellNum(v[o.c]); });
          const past = yc.filter((o) => o.y < yNow && (by[o.y] ?? 0) > 0).map((o) => by[o.y] as number), pastAvg = past.length ? past.reduce((a2, b2) => a2 + b2, 0) / past.length : 0, isStart = kind === "start";
          rows.push({ month: String(v[0] ?? "").slice(0, 3), byYear: by, avg: isStart && pastAvg ? Math.round(pastAvg) : (Number(v[ai]) || 0), best: Number(v[bi]) || 0, target: isStart && pastAvg ? Math.round(pastAvg * 1.3) : (Number(v[ti]) || 0) }); }
        (T[school] ??= {})[kind] = { years: yc.map((o) => o.y), rows };
      }
      const yOf2 = (ms: number) => Number(ymd(ms).slice(0, 4)), mOf2 = (ms: number) => Number(ymd(ms).slice(5, 7)) - 1;
      const inMonth = (d: number, m: number) => !!d && yOf2(d) === yNow && mOf2(d) === m;
      const enFrom = en.reduce((a2, e) => !a2 || e.d < a2 ? e.d : a2, 0);
      const hubHas = (m: number) => !!enFrom && Date.UTC(yNow, m, 1) >= Date.UTC(yOf2(enFrom), mOf2(enFrom) + 1, 1);
      const out: Record<string, unknown>[] = [];
      Object.keys(T).forEach((school) => {
        const t = T[school]; if (!t.start || !t.stop) return;
        const mine = (loc: string) => school === "All schools" || String(loc || "").toLowerCase() === school.toLowerCase();
        const hubStarts = (m: number) => en.filter((e) => mine(e.loc) && inMonth(e.d, m)).length;
        const hubStops = (m: number) => cx.filter((c) => mine(c.loc) && !c.saved && !c.withdrawn && inMonth(c.d, m)).reduce((a2, c) => a2 + c.n, 0);
        const hm0 = histOut?.monthly?.[school] as { starts: number; stops: number }[] | undefined;
        const rows: Record<string, number | string | null>[] = []; let ytdS = 0, ytdST = 0, ytdSL = 0, ytdP = 0, ytdPT = 0, ytdPL = 0;
        for (let m = 0; m < 12; m++) {
          const rs = t.start.rows[m] ?? { byYear: {}, target: 0, avg: 0, month: "" }, rp = t.stop.rows[m] ?? { byYear: {}, target: 0, avg: 0, month: "" };
          const sheetS = rs.byYear ? rs.byYear[yNow] : null, sheetP = rp.byYear ? rp.byYear[yNow] : null, hm = hm0 ? hm0[m] : null;
          let sv: number | null = null, pv: number | null = null;
          if (m < mi) { sv = sheetS !== null && sheetS !== undefined && sheetS !== 0 ? sheetS : (hm && hm.starts ? hm.starts : (hubHas(m) ? hubStarts(m) : null)); pv = sheetP !== null && sheetP !== undefined && sheetP !== 0 ? sheetP : (hm ? hm.stops : null); }
          if (m === mi) { sv = Math.max(hubStarts(m), hm ? hm.starts : 0); pv = Math.max(hubStops(m), hm ? hm.stops : 0); }
          const ls = rs.byYear ? rs.byYear[yNow - 1] ?? null : null, lp = rp.byYear ? rp.byYear[yNow - 1] ?? null : null;
          rows.push({ label: rs.month || MN[m].slice(0, 3), starts: sv, startsTarget: rs.target || 0, startsAvg: rs.avg || 0, stops: pv, stopsTarget: rp.target || 0, stopsAvg: rp.avg || 0,
            lastStarts: ls, lastStops: lp, startsMin: ls ? Math.round(ls * 1.1) : null, stopsMax: lp ? Math.round(lp * 0.9) : null });
          if (m <= mi) { if (sv !== null) { ytdS += sv; ytdST += rs.target || 0; ytdSL += ls || 0; } if (pv !== null) { ytdP += pv; ytdPT += rp.target || 0; ytdPL += lp || 0; } }
        }
        let l12S = 0, l12P = 0; for (let m = 0; m < 12; m++) { if (m <= mi) { l12S += Number(rows[m].starts) || 0; l12P += Number(rows[m].stops) || 0; } else { l12S += Number(rows[m].lastStarts) || 0; l12P += Number(rows[m].lastStops) || 0; } }
        const cur = rows[mi] as Record<string, number | null>;
        out.push({ school, monthName: MN[mi], day, daysInMonth: dim,
          starts: { actual: cur.starts, target: cur.startsTarget, min: cur.startsMin, avg: cur.startsAvg, lastYear: cur.lastStarts, pace: Math.round((cur.startsTarget || 0) * day / dim), minPace: cur.startsMin ? Math.round(cur.startsMin * day / dim) : null },
          stops: { actual: cur.stops, target: cur.stopsTarget, max: cur.stopsMax, avg: cur.stopsAvg, lastYear: cur.lastStops, pace: Math.round((cur.stopsTarget || 0) * day / dim) },
          ytd: { starts: ytdS, startsTarget: Math.round(ytdST), startsLastYear: ytdSL, stops: ytdP, stopsTarget: Math.round(ytdPT), stopsLastYear: ytdPL }, last12: { starts: l12S, stops: l12P }, rows, stopsFrom: snapshot.cancelSince || "" });
      });
      const order = ["All schools"].concat(LOCS); out.sort((a2, b2) => { const i = order.indexOf(String(a2.school)), j = order.indexOf(String(b2.school)); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
      out.forEach((t) => { const n = t.school === "All schools" ? students : (studentsByLoc.find((x) => x.loc === t.school) ?? { n: null }).n; t.students = n || null;
        const l12 = t.last12 as { stops: number } | undefined; t.churn12 = n && l12 ? pct(l12.stops, n) : null; }); // hub: yearly churn per school
      const tAll = out.find((t) => t.school === "All schools");
      Object.assign(snapshot, { churn12: tAll ? tAll.churn12 : null, stops12: tAll && tAll.last12 ? (tAll.last12 as { stops: number }).stops : null });
      targets = out;
      // 12 Dec 2026 (hub, same step): new students in the year view match the Targets section (EFC numbers for past months, live for this month)
      if (histOut) out.forEach((t) => { const bs = (histOut!.bySchool as Record<string, { months: { starts: number }[]; ytd: { starts: number } }>)[String(t.school)]; if (!bs) return;
        let n = 0; (t.rows as { starts: number | null }[]).forEach((r, m) => { if (r.starts !== null && r.starts !== undefined) bs.months[m].starts = r.starts; n += bs.months[m].starts || 0; }); bs.ytd.starts = n; });
    } else notes.push("Targets not in AMA OS yet.");
  } catch (e) { notes.push("Targets could not be read: " + String(e).slice(0, 80)); }

  // Calendar months for the Month picker: this month so far, plus every full month the live data covers (chase and referrals still from the hub)
  // deno-lint-ignore no-explicit-any
  const months: Record<string, any> = {}, monthList: { k: string; label: string }[] = [];
  const ty = Number(ymd(today).slice(0, 4)), tm0 = Number(ymd(today).slice(5, 7)) - 1;
  const mStart = (y: number, m: number) => { const d = new Date(Date.UTC(y, m, 1)); return sydMidnight(d.toISOString().slice(0, 10)); };
  for (let i = 0; i < 12; i++) {
    const a = mStart(ty, tm0 - i), b0 = mStart(ty, tm0 - i + 1), pa = mStart(ty, tm0 - i - 1); if (pa < from) break;
    const b = b0 > today ? today + DAY : b0, k = ymd(a + 12 * 36e5).slice(0, 7), p = period(a, b, true), pv = period(pa, a, false);
    p.chase = chaseStats(a, b); const rf = refStats(a, b); rf.share = p.enrolStudents ? Math.round(100 * rf.students / p.enrolStudents) : null; p.referrals = rf;
    p.label = fmt(a + 12 * 36e5, { month: "long", year: "numeric" }) + (b0 > today ? " (so far)" : "");
    months[k] = { p, prev: pv, full: !(b0 > today) }; monthList.push({ k, label: p.label });
  }
  return { ok: true, native: true, generated: now, generatedText: fmt(now, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(",", "").replace(/\s?(am|pm)$/i, (x) => " " + x.trim().toUpperCase()),
    snapshot, periods, prev, lastWeek, trend, months, monthList, histNative: histOut, histDebug, targetsNative: targets, notes, locations: LOCS, avgRateAll, counts: { en: en.length, cx: cx.length, ho: ho.length, visits: V.length, recs: recs.length, opps: opps.length, leads: Object.keys(LS).length } };
}
