// 10 Dec 2026: the management "names" lists (who enrolled, held and cancelled in a period), as the hub's mgmtPeople_, built by AMA OS
// from its copy of the Enrolments, Holds and Cancellations tabs. Periods that start before the hub took over (26 Oct 2026) need the old
// weekly stats sheet, which only the hub has, so those still go to the hub (returns null).
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { AU } from "./au.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", DAY = 86400000;
const VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"], NOMONEY = ["laurie", "phu"]; // hub MGMT.viewers / noMoney
const HUB_FROM = "2026-10-26"; // hub HIST.hubFrom
const s = (v: unknown) => String(v ?? "");
const isTest = (v: unknown) => /^\s*zz\b|\btest\b/i.test(s(v)); // hub hubIsTest_
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/; // a sheet date as the hub sends it
/** hub hubDay_: the calendar day (yyyy-mm-dd) of a cell, or "". */
function day(v: unknown): string {
  const t = s(v).trim(); if (!t) return "";
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  const d = new Date(t); return isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
}
const addDays = (d: string, n: number) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => AU({ timeZone: "UTC", ...o }).format(new Date(d + "T00:00:00Z"));
/** hub hubDay_ as a number to sort by: a sheet date keeps its time of day. */
const when = (v: unknown) => { const t = s(v).trim(); if (ISO.test(t)) return new Date(t).getTime(); const d = day(t); return d ? new Date(d + "T00:00:00+11:00").getTime() : 0; };
/** hub fmt: a date cell as 'Thu 10 Dec 2026', anything else as text. */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const t = s(v); if (ISO.test(t)) { const d = new Date(t); const p = AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).formatToParts(d); const g = (k: string) => p.find((x) => x.type === k)?.value ?? ""; return g("weekday") + " " + g("day") + " " + g("month") + " " + g("year"); }
  return t;
}

// The tabs' header rows (hub HOLD.headers, CANCEL.headers; Enrolments as the hub showed them on 10 Dec 2026, "\nTimeframe" included).
// Columns that are empty in every row never reach the mirror, so the order and the full set come from here; anything new is added after.
const KNOWN: Record<string, string[]> = {
  Holds: ["Request ID", "Logged at", "Status", "Account holder", "Mobile", "Email", "Students", "Trains at", "Reason", "Detail", "In their words", "Offered instead", "Certificate", "Freeze starts", "Freeze ends", "Weeks",
    "Next payment", "Notice days", "Meets terms", "Exception reason", "Taken by", "Prior freezes", "Approved by", "Approved at", "Agreement sent at", "Signed at", "EFC actioned at", "EFC actioned by", "Notes", "Resumed at", "Resumed by",
    "Weekly rate", "Weeks granted", "Signed name", "Agreement PDF", "Sign link sent", "Care texts", "Extends", "Extended by", "Staff notes"],
  Cancellations: ["Request ID", "Logged at", "Status", "Account holder", "Mobile", "Email", "Students", "Student count", "Trains at", "Reason", "In their words", "Offered", "Complaint", "Notice email received", "Notice ends",
    "Wanted last class", "Last class", "Short notice", "Joined", "Months a member", "Uniform balance", "Taken by", "Approved by", "Approved at", "EFC actioned at", "EFC actioned by", "Notes", "Notice given", "Parent email",
    "Sign link sent", "Signed at", "Signed name", "Agreement PDF", "Care texts", "Exit rating", "Exit feedback", "Complaint outcome", "Rejoined"],
  Enrolments: ["Enrolled date", "Location", "Student name", "Date of birth", "Package", "Weekly rate", "Promotion", "Family size", "Parent first name", "Parent last name", "Mobile", "Email", "Suburb", "Family weekly",
    "Family due today", "Combination key", "How they heard about AMA", "Recommended by", "Days and times", "Medical / injuries / allergies", "Emergency contact", "Manual billing", "Why", "Why now", "Importance score",
    "\nTimeframe", "Referral", "Referred by member", "Program", "EFC reference"],
};

export async function mgmtPeopleReady() {
  const r = await sql`select source, cols from ama_os.mirror_runs where source in ('Enrolments', 'Holds', 'Cancellations') order by at desc`; // the column order comes from KNOWN
  return new Set(r.map((x) => s(x.source))).size === 3;
}

export async function mgmtPeople(me: { name: string }, b: Row) {
  const first = s(me.name).toLowerCase().split(" ")[0];
  if (first === "laurie") return { ok: false, error: "Names are not part of the marketing view." };
  if (!VIEW.includes(first)) return { ok: false, error: "Management only." };
  const today = todayYmd(); let a: string, z: string, label: string;
  if (/^\d{4}-\d{2}$/.test(s(b.month))) {
    const [y, m] = s(b.month).split("-").map(Number); a = s(b.month) + "-01"; z = m === 12 ? (y + 1) + "-01-01" : y + "-" + String(m + 1).padStart(2, "0") + "-01";
    label = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(a + "T00:00:00Z")); // full month name, as the hub's MMMM
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(s(b.week))) {
    z = s(b.week); a = addDays(z, -7); label = fmtDay(a, { day: "numeric", month: "short" }) + " to " + fmtDay(addDays(z, -1), { day: "numeric", month: "short" });
  } else if (s(b.week) === "last") {
    const dow = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7, mon = addDays(today, -dow); a = addDays(mon, -7); z = mon;
    label = fmtDay(a, { day: "numeric", month: "short" }) + " to " + fmtDay(addDays(mon, -1), { day: "numeric", month: "short" });
  } else {
    const n = [7, 30, 90].includes(Number(b.period)) ? Number(b.period) : 7; z = addDays(today, 1); a = addDays(z, -n); label = "Last " + n + " days";
  }
  if (a < HUB_FROM) return null; // needs the old weekly stats sheet: the hub answers
  const noMoney = NOMONEY.includes(first);
  const hide = /contact id|event id|\bid$|token|url|link|hash|pdf|signature|json|pin|row/i;
  const money = /rate|\$|fee|price|amount|payment|paid|revenue|cost|balance|uniform/i;
  const colsOf = async (src: string) => { const r = await sql`select cols from ama_os.mirror_runs where source = ${src} and cols is not null order by at desc limit 1`; const m = (r[0]?.cols as string[]) ?? [], k = KNOWN[src] ?? [], kt = k.map((x) => x.trim()); return k.concat(m.filter((x) => !kt.includes(x))); };
  const read = async (src: string, dateCol: string, nameCols: string[], skip?: (all: Row[]) => (r: Row) => boolean) => {
    const H = await colsOf(src); if (!H.some((h) => h.trim() === dateCol)) return { cols: [] as string[], rows: [] as string[][] };
    const keep = H.filter((h) => h && !hide.test(h) && !(noMoney && money.test(h)));
    const all = await tab(src, "_row"), sk = skip ? skip(all) : null;
    const rows = all.filter((r) => { const d = day(r[dateCol]); if (!d || d < a || d >= z) return false; if (sk && sk(r)) return false; return !nameCols.some((c) => isTest(r[c])); })
      .sort((x, y) => when(y[dateCol]) - when(x[dateCol])).slice(0, 400)
      .map((r) => keep.map((h) => cell(r[h.trim()]))); // the mirror's keys are trimmed
    return { cols: keep, rows };
  };
  // hub mgmtHoldSkip_: duplicates, and a second hold overlapping one already logged for the same mobile
  const holdSkip = (all: Row[]) => {
    const dup = new Set<Row>(), byM: Record<string, { fs: string; fe: string }[]> = {};
    all.filter((r) => day(r["Logged at"])).sort((x, y) => when(x["Logged at"]) - when(y["Logged at"])).forEach((r) => {
      const st = s(r["Status"]), mob = s(r["Mobile"]).replace(/\D/g, "").slice(-9), fs = day(r["Freeze starts"]), fe = day(r["Freeze ends"]);
      if (/^duplicate/i.test(st)) { dup.add(r); return; }
      if (!mob || /declin/i.test(st) || !fs || !fe) return;
      if ((byM[mob] ?? []).some((p) => fs < p.fe && fe > p.fs)) { dup.add(r); return; }
      (byM[mob] ??= []).push({ fs, fe });
    });
    return (r: Row) => dup.has(r);
  };
  const cxSkip = () => (r: Row) => { const st = s(r["Status"]); return /^duplicate/i.test(st) || (/outside( the)? hub/i.test(st) && !s(r["Trains at"]).trim()); };
  // hub mgmtEnrolMerge_: one row per student; a row without a package (set up in EFC) only when there's no joining-form row for them
  const merge = (t: { cols: string[]; rows: string[][] }) => {
    const c = (n: string) => t.cols.indexOf(n), P = c("Package"), M = c("Mobile"), S = c("Student name"), E = c("EFC reference");
    if (P < 0 || M < 0 || S < 0) return t;
    const key = (r: string[]) => { const m = s(r[M]).replace(/\D/g, "").slice(-9), n = s(r[S]).trim().toLowerCase().split(/\s+/)[0]; return m && n ? m + "|" + n : ""; };
    const has = (r: string[]) => s(r[P]).trim() !== "", rep: Record<string, string[]> = {};
    t.rows.forEach((r) => { const k = key(r); if (has(r) && k && !rep[k]) rep[k] = r; });
    t.rows.forEach((r) => { const k = key(r), f = k && rep[k]; if (!has(r) && f && E > -1 && !s(f[E]).trim()) f[E] = r[E]; });
    const rows = t.rows.filter((r) => { const k = key(r); return has(r) ? (!k || rep[k] === r) : !(k && rep[k]); }).map((r) => r.concat([has(r) ? "" : "Set up in EFC; no joining form on file"]));
    return { cols: t.cols.concat(["Note"]), rows };
  };
  return { ok: true, label, native: true,
    enrolled: merge(await read("Enrolments", "Enrolled date", ["Student name", "Parent name", "Account holder"])),
    holds: await read("Holds", "Logged at", ["Account holder"], holdSkip),
    cancellations: await read("Cancellations", "Logged at", ["Account holder"], cxSkip) };
}
