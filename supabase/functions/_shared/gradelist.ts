// 23 Dec 2026 (Mark: "keep moving across"): the Gradings list (hub gradeListRaw_), built by AMA OS from its copies of the hub's
// "Grading EFC", "Grading review", "EFC parents", Holds and Cancellations tabs. Same groups, flags and suggestions as the hub. It replaces
// the hub's answer only once wave 3's side-by-side check finds it identical. Reading only: replies are still filed by the hub.
import { tab, pauses, day } from "./wave1.ts";
import { sql } from "./amaos.ts";
import { stamp as nowStamp } from "./holds.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney", DAY = 864e5;
export const GRADE = {
  round: "Dec 2026",
  dates: { Concord: "2026-12-01", Sylvania: "2026-12-02", Marrickville: "2026-12-07", Sydenham: "2026-12-07", Auburn: "2026-12-11" } as Record<string, string>,
  labels: { Concord: "Tue 1 Dec", Sylvania: "Wed 2 Dec", Marrickville: "Mon 7 to Thu 10 Dec", Sydenham: "Mon 7 to Thu 10 Dec, at Marrickville", Auburn: "Fri 11 Dec" } as Record<string, string>,
  order: ["Concord", "Sylvania", "Marrickville", "Sydenham", "Auburn"],
  reviewers: ["mark", "sarah", "hakan", "bianca", "mady", "maddie", "madeleine", "busra", "ridvan", "tate"],
  closeBy: 3, falseWhiteDays: 183, overdueWeeks: 13,
};
const first = (n: string) => n.trim().split(" ")[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/ş/g, "s");
const last9 = (v: unknown) => s(v).replace(/\D/g, "").slice(-9);
const todayYmd = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const ymd = (v: unknown) => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return day(t); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ""; };
const utc = (y: string) => { const p = y.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; // the hub's MMM (en-AU would say "Sept")
const nice = (y: string) => { if (!y) return ""; const [a, b, c] = y.split("-").map(Number); return c + " " + MON[b - 1] + " " + a; };
const stamp = (v: unknown) => { const t = s(v); if (!/^\d{4}-\d{2}-\d{2}T/.test(t)) return ""; const d = new Date(t), P = Object.fromEntries(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${P.day} ${s(P.month).replace("Sept", "Sep")} ${P.hour}:${P.minute}${s(P.dayPeriod).toUpperCase()}`; };
const roundOf = (v: unknown) => { const t = s(v).replace(/^'/, ""); if (/^\d{4}-\d{2}-\d{2}T/.test(t)) { const d = new Date(t); return new Intl.DateTimeFormat("en-AU", { timeZone: TZ, month: "short", year: "numeric" }).format(d).replace(/,/g, ""); } return t; };
const yes = (v: unknown) => v === true || s(v).toLowerCase() === "yes" || s(v).toLowerCase() === "true";

export async function gradeList(me: { name: string }) {
  if (!GRADE.reviewers.includes(first(me.name))) return { ok: false, error: "Gradings are open to Mark, Sarah, Hakan, Busra, Ridvan, Bianca, Mady and Tate." };
  const [data, rv, par, holds, cx] = await Promise.all([tab("Grading EFC", "_none"), tab("Grading review", "Key", true), tab("EFC parents", "_none"), tab("Holds", "Request ID"), tab("Cancellations", "Request ID")]);
  if (!data.length) return { ok: false, error: "No EFC grading data yet." };
  const rev: Record<string, Row> = {};
  for (const r of rv) if (roundOf(r["Round"]) === GRADE.round) rev[s(r["Key"])] = { d: s(r["Decision"]), t: yes(r["Technique help"]), tn: s(r["Technique note"]), n: s(r["Note"]), by: s(r["Reviewed by"]), at: stamp(r["Reviewed at"]),
    s: stamp(r["Sent at"]), rp: s(r["Reply"]), rpa: stamp(r["Reply at"]), f: s(r["EFC fix"]), fn: s(r["EFC fix note"]), fb: s(r["EFC fix by"]), fx: stamp(r["EFC fixed at"]).split(" ").slice(0, 2).join(" ") }; // the hub shows only the day here (d MMM)
  const parM: Record<string, { first: string; mob: string }> = {}; for (const r of par) parM[s(r["Member ID"])] = { first: s(r["Parent first name"]), mob: last9(r["Parent mobile"]) };
  const t = todayYmd(), today = utc(t), PZ = pauses(holds, cx, t), out: Record<string, Row[]> = {}; let pulled = "";
  for (const r of data) {
    const school = s(r["School"]); if (!GRADE.dates[school]) continue;
    const id = s(r["Member ID"]); if (!id) continue;
    if (!pulled) { const v = s(r["Pulled at"]); pulled = /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(v)).replace("Sept", "Sep") : v; }
    const prog = s(r["Programme"]), ld = /little dragon/i.test(prog), weeks = Math.max(0, (utc(GRADE.dates[school]) - today) / DAY / 7);
    const need = Number(r["Classes needed"]) || 0, done = Number(r["Classes since belt"]) || 0, month = Number(r["Classes last month"]) || 0;
    const proj = Math.floor(done + month / 4.3 * weeks), promoted = ymd(r["Promoted"]), belt = s(r["Belt"]), flags: string[] = [];
    if (!month) flags.push("No classes in the last month");
    const pm = parM[id], fn = s(r["First name"]).toLowerCase(), ag = Number(r["Age"]);
    if (pm && pm.first && pm.first.toLowerCase() === fn && !(ag >= 16)) flags.push("EFC contact has the student's own name: add the parent's name in EFC");
    if (pm && !pm.mob) flags.push("No parent mobile in EFC");
    const efcAuto = flags.some((f) => /in EFC/.test(f)); let paused = "";
    for (const m of [last9(pm?.mob), last9(r["Mobile"])]) { if (paused || m.length !== 9) continue; const c = PZ.can[m], h = PZ.hold[m];
      if (c) paused = /^cancel/i.test(c.text) ? c.text : "Cancelling: " + (c.text || "see Cancellations"); else if (h && h.active) paused = h.text || "On hold"; }
    if (paused) flags.push(paused + " (from the hub, family not texted)");
    let group: string;
    if (ld) group = "ld";
    else { const old = !!promoted && /white/i.test(belt) && (today - utc(promoted)) / DAY > GRADE.falseWhiteDays;
      if (old) flags.push("White belt since " + nice(promoted) + ": check the belt in EFC");
      group = old ? "check" : done >= need ? "ready" : proj >= need ? "ontrack" : proj >= need - GRADE.closeBy ? "close" : "notyet"; }
    let odw = 0; if (group === "ready" && need > 0 && done >= need) { const wk = Number(r["Weeks at belt"]) || 0; if (wk && done) { const w = Math.floor(wk - need / (done / wk)); odw = w >= GRADE.overdueWeeks ? w : 0; } }
    if (odw) flags.push("Missed a grading: ready since about " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, month: "long", year: "numeric" }).format(new Date(Date.now() - odw * 7 * DAY)).replace(",", ""));
    const key = school + "|" + id, rr = rev[key] ?? null;
    const sug = ld ? (/master/i.test(belt) ? "Grade into Dragons: Orange belt (has Master belt)" : "Grade into Dragons: Yellow belt") : ({ ready: "Invite", ontrack: "Invite", close: "Get ready", notyet: "Not this time", check: "Check belt" } as Record<string, string>)[group];
    (out[school] = out[school] || []).push({
      key, id, name: (s(r["First name"]) + " " + s(r["Last name"])).trim(), age: s(r["Age"]) === "" ? "" : Number(r["Age"]),
      belt, rank: Number(r["Rank"]) || 0, need, done, month, perWeek: Number(r["Membership per week"]) || 0,
      last: nice(ymd(r["Last attended"])), promoted: nice(promoted), proj, toGo: Math.max(0, need - done), extra: Math.max(0, need - proj),
      group, overdue: odw, sug: paused ? "Not this time" : sug, flags, ld, next: s(r["Next belt"]), mobile: s(r["Mobile"]),
      sentAt: rr ? rr.s : "", reply: rr ? rr.rp : "", replyAt: rr ? rr.rpa : "", paused, fix: rr ? rr.f : "", fixNote: rr ? rr.fn : "", fixBy: rr ? rr.fb : "", fixedAt: rr ? rr.fx : "",
      efc: !!((rr && rr.f && !rr.fx) || (efcAuto && !(rr && rr.fx))), intends: !!(rr && /^\s*(yes|yep|yeah|y|confirm(ed)?|ok|okay)\b/i.test(s(rr.rp))),
      dec: rr ? rr.d : "", tech: rr ? rr.t : false, techNote: rr ? rr.tn : "", note: rr ? rr.n : "", by: rr ? rr.by : "", at: rr ? rr.at : "",
    });
  }
  const schools = GRADE.order.map((sc) => { const items = (out[sc] || []).sort((a, b) => (Number(a.rank) - Number(b.rank)) || s(a.name).localeCompare(s(b.name)));
    return { school: sc, label: GRADE.labels[sc], weeks: Math.max(0, Math.round((utc(GRADE.dates[sc]) - today) / DAY / 7 * 10) / 10), items, reviewed: items.filter((x) => x.dec).length }; });
  return { ok: true, round: GRADE.round, pulled, schools };
}

// 23 Dec 2026: saving a decision and flagging/fixing an EFC detail (hub gradeSaveRaw_ / gradeFixRaw_), done by AMA OS: the change is
// queued for the hub's "Grading review" tab (by sheet row, as each student has a row per round) and shows at once on the list.
const DECS = ["Invite", "Get ready", "Not this time", "Check belt", "Working towards", "Grade into Dragons: Yellow belt", "Grade into Dragons: Orange belt (has Master belt)", ""];
async function reviewRow(key: string) { return (await tab("Grading review", "Key", true)).filter((r) => s(r["Key"]) === key && roundOf(r["Round"]) === GRADE.round).pop() ?? null; }
async function put(r: (Row & { _row: number }) | null, key: string, f: Row, actor: string) {
  if (r && r._row >= 1e9) return { ok: false, error: "That student was saved a moment ago. Try again in a minute." };
  const op = r ? "set" : "add", id = r ? String(r._row) : key, kc = r ? "_row" : "Key";
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Grading review', ${id}, ${kc}, ${op}, ${sql.json(f as never)}, ${actor})`;
  return { ok: true };
}
export async function gradeSave(me: { name: string }, b: Row) {
  if (!GRADE.reviewers.includes(first(me.name))) return { ok: false, error: "Gradings are open to Mark, Sarah, Hakan, Busra, Ridvan, Bianca, Mady and Tate." };
  const key = s(b.key); if (!/\|/.test(key)) return { ok: false, error: "Refresh and try again." };
  const dec = s(b.dec); if (!DECS.includes(dec)) return { ok: false, error: "Unknown decision" };
  // the hub rewrites the whole review part of the row (the sent-text and EFC-fix columns are kept)
  const f: Row = { "Key": key, "Round": "'" + GRADE.round, "School": "", "Member ID": "", "Student": s(b.name).slice(0, 80), "Decision": dec, "Technique help": b.tech ? "Yes" : "",
    "Technique note": s(b.techNote).slice(0, 300), "Note": s(b.note).slice(0, 300), "Reviewed by": me.name, "Reviewed at": nowStamp() };
  return await put(await reviewRow(key), key, f, me.name);
}
export async function gradeFix(me: { name: string }, b: Row) {
  if (!GRADE.reviewers.includes(first(me.name))) return { ok: false, error: "Gradings are open to Mark, Sarah, Hakan, Busra, Ridvan, Bianca, Mady and Tate." };
  const key = s(b.key); if (!/\|/.test(key)) return { ok: false, error: "Refresh and try again." };
  const act = s(b.act), reason = s(b.reason).slice(0, 60), note = s(b.note).slice(0, 300);
  if (act === "flag" && !reason) return { ok: false, error: "Pick what needs fixing." };
  if (act !== "flag" && act !== "fixed") return { ok: false, error: "Unknown action" };
  const r = await reviewRow(key);
  const base: Row = r ? {} : { "Key": key, "Round": "'" + GRADE.round, "School": key.split("|")[0], "Member ID": key.split("|")[1], "Student": s(b.name).slice(0, 80) };
  const f: Row = act === "flag" ? { ...base, "EFC fix": reason, "EFC fix note": note, "EFC fix by": me.name, "EFC fixed at": "" }
    : { ...base, "EFC fixed at": nowStamp(), ...(r && s(r["EFC fix"]) ? {} : { "EFC fix": reason || "Flagged by the hub" }), "EFC fix by": me.name };
  return await put(r, key, f, me.name);
}
