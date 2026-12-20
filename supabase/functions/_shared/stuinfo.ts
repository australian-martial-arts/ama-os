// 9 Dec 2026 (Mark): student details for the class lists done by AMA OS (hub stuInfo_): every enrolled student's age, group, style,
// belt, last graded, package, classes and usual times, from the Enrolments, Grading EFC and EFC students tabs AMA OS keeps.
import { AU } from "./au.ts";
import { latestBelt } from "./newbelts.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const s = (v: unknown) => String(v ?? ""), TZ = "Australia/Sydney";
const BANDS: [number, number, string][] = [[0, 3, "Mini Dragons"], [4, 5, "Little Dragons"], [6, 8, "Dragons"], [9, 12, "Ninjas"], [13, 17, "Teens"], [18, 120, "Adults"]];
const key = (x: unknown) => s(x).toLowerCase().replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim();
const blank = (v: unknown) => v === undefined || v === null || v === "";
function band(age: number | null, programme: string) {
  if (/little dragon/i.test(programme)) return age && age <= 3 ? "Mini Dragons" : "Little Dragons";
  if (!age && age !== 0) return "";
  for (const b of BANDS) if (age >= b[0] && age <= b[1]) return b[2];
  return "";
}
function style(prog: string, pkg: string, programme: string) {
  const t = prog + " " + pkg, out: string[] = [];
  if (/bjj|jiu/i.test(t)) out.push("BJJ");
  if (/kickbox/i.test(t)) out.push("Kickboxing");
  if (/trick/i.test(t)) out.push("Tricking");
  if (/recovery|neuro/i.test(t)) out.push("Recovery Martial Arts");
  if (/kung ?fu|tigers/i.test(t)) out.push("Kung Fu");
  if (!out.length || /taekwondo|tkd/i.test(t)) out.unshift(/little dragon/i.test(programme) ? "Little Dragons program" : "Taekwondo");
  if (/bbc|black belt club/i.test(t)) out.push("Black Belt Club");
  return out.join(" + ");
}
/** A sheet date as a Sydney calendar day (yyyy-mm-dd), or "". */
function ymd(x: unknown) {
  const t = s(x); if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t));
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? m[0] : "";
}
const f = (d: string, o: Intl.DateTimeFormatOptions) => d ? AU({ timeZone: "UTC", ...o }).format(new Date(d + "T12:00:00Z")).replace(/,/g, "") : "";

export async function stuInfo(tab: Tab): Promise<Row> {
  const [en, g, st, nb] = await Promise.all([tab("Enrolments", "_none"), tab("Grading EFC", "_none"), tab("EFC students", "_none"), latestBelt()]);
  const enr: Record<string, { prog: string; pkg: string; dt: string }> = {};
  for (const r of en) { const k = key(r["Student name"]); if (!k) continue;
    enr[k] = { prog: s(r["Program"]).trim(), pkg: s(r["Package"]).trim(), dt: s(r["Days and times"]).replace(/\s+/g, " ").trim().slice(0, 90) }; }
  const belt: Record<string, string> = {}, lastGraded: Record<string, string> = {};
  for (const r of g) { const mid = s(r["Member ID"]); belt[mid] = s(r["Belt"]).replace(/ Belt$/, "").trim(); const pd = ymd(r["Promoted"]); if (pd) lastGraded[mid] = f(pd, { day: "numeric", month: "short", year: "numeric" }); }
  // a pass in the Toolkit (ama_os.grading_new_belts) wins over the hub's Grading EFC row when it is the same day or newer
  const gd: Record<string, string> = {}; for (const r of g) { const pd = ymd(r["Promoted"]); if (pd) gd[s(r["Member ID"])] = pd; }
  for (const [mid, b] of Object.entries(nb)) { if (mid.includes("|") || !b.date || (gd[mid] && gd[mid] > b.date)) continue;
    belt[mid] = b.belt.replace(/ Belt$/i, "").trim(); lastGraded[mid] = f(b.date, { day: "numeric", month: "short", year: "numeric" }); }
  const by: Record<string, Row & { _n6?: number }> = {}; let pulled = "";
  for (const r of st) {
    const name = (s(r["First name"]).trim() + " " + s(r["Last name"]).trim()).trim(), k = key(name); if (!k) continue;
    const n6 = Number(r["Classes last 6 weeks"]) || 0; if (by[k] && (by[k]._n6 ?? 0) > n6) continue;
    if (!pulled && r["Pulled at"]) pulled = s(r["Pulled at"]).split(",")[0];
    let age: number | null = blank(r["Age"]) ? null : Number(r["Age"]); if (age !== null && isNaN(age)) age = null;
    const groups = s(r["EFC groups"]).split(",").map((x) => x.trim()).filter((x) => x && !/birthday|part(y|ies)|staff|test|^holds?$|manual payment|old leads|ndis|lead/i.test(x));
    const e = enr[k] || { prog: "", pkg: "", dt: "" }, usual = s(r["Usual classes"]);
    const grp = groups.length ? groups.join(", ") : (/^(mini dragons|little dragons|dragons|ninjas|teens|adults)/i.test(e.prog) ? e.prog.split("/")[0].trim() : band(age, ""));
    const la = ymd(r["Last attended"]), eo = ymd(r["Enrolled on"]), mid = s(r["Member ID"]).trim();
    by[k] = { n: name, a: age, g: grp, s: style(e.prog + " " + groups.join(" ") + " " + usual, e.pkg, ""),
      b: belt[mid] || "", lg: lastGraded[mid] || "", p: e.pkg || "", w: blank(r["Sessions per week"]) ? "" : Number(r["Sessions per week"]),
      c: blank(r["Classes last month"]) ? "" : Number(r["Classes last month"]), sc: s(r["School"]),
      e: f(eo, { month: "short", year: "numeric" }), la: f(la, { weekday: "short", day: "numeric", month: "short" }),
      u: usual, d: s(r["Usual days"]), t: usual ? "" : (e.dt || ""), _n6: n6 };
  }
  for (const k of Object.keys(by)) delete by[k]._n6;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { ok: true, by, pulled, at: `${p.hour}:${p.minute}${s(p.dayPeriod).toUpperCase()}` };
}
