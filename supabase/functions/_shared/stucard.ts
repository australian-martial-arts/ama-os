// 12 Dec 2026 (Mark: "took 7-10 seconds", then "6 seconds"): the student record (hub stuCard_/stuCardBuild_) built by AMA OS from its
// own copies of the hub's tabs, so it opens at once. Same matching rules as the hub (a row with a student on it belongs to that student,
// never to the parent who signed it), same answer shape. Tabs the hub has that AMA OS doesn't copy (old weekly History sheets, Joining
// forms, EFC feed) are filled in from the hub's own record in the background and kept for an hour.
import { sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { beltEdits, decide, newBelts } from "./newbelts.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney";
const TABS = ["Enrolments", "EFC students", "Grading EFC", "Holds", "Cancellations", "New members", "Trial follow-up", "Hub trial bookings", "Recommendations"];
const SKIP = /^(Combination key|Key|Member ID|Contact ID|Pulled at|Care texts|Sign link sent|Updated at|_row)$/i;
const MONEY = /rate|weekly|due|balance|price|fee|amount|paid|\$|revenue|cost/i;
const DATED = ["Enrolled date", "Logged at", "Enrolled on", "Week starting", "Start date", "Submitted date", "Received date", "Date", "Booked", "Trial date", "Created"];
export const VIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "phu", "tate"], NOMONEY = ["laurie", "phu"]; // hub MGMT.viewers / noMoney
const low = (x: unknown) => String(x ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const m9 = (x: unknown) => { const d = String(x ?? "").replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
const asDate = (v: unknown): Date | null => { if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return null; const d = new Date(v); return isNaN(d.getTime()) ? null : d; };
const fmtDay = (d: Date) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(d).replace(/,/g, "");
const fmt = (v: unknown) => {
  const d = asDate(v); if (!d) return String(v ?? "").trim();
  if (d.getUTCFullYear() < 1900) return new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(" ", "").toLowerCase();
  const hm = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return fmtDay(d) + (hm !== "00:00" ? " " + new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(" ", "").toLowerCase() : "");
};
const NAMEC = /^(student name|students|student|name|account holder|first name|last name|family|child|student first name|student last name)$/i;
const STUC = /^(student name|students|student|child|student first name|student last name)$/i;
const PARENTISH = /parent|account|holder|guardian|emergency|pick ?up|signed by|payer|booked by|reported by|followed up by|staff|referred/i;
const filled = (v: unknown) => v != null && String(v).trim() !== "" && !asDate(v);

export async function stuCardNative(name0: string, noMoney: boolean, school: string) {
  const name = String(name0 ?? "").replace(/\s+/g, " ").trim(); if (name.length < 2) return { ok: false, error: "No name given." };
  const toks = low(name).split(" ").filter(Boolean), one = toks.length === 1, first = toks[0];
  const fw = new RegExp("(^|[^a-z])" + first.replace(/[^a-z]/g, "") + "([^a-z]|$)");
  const data = (await Promise.all(TABS.map(async (t) => { const rows = await tab(t, "_row").catch(() => [] as Row[]); const H: string[] = [];
    for (const r of rows) for (const k of Object.keys(r)) if (k !== "_row" && !H.includes(k)) H.push(k); return { tab: t, H, rows }; }))).filter((t) => t.rows.length);
  const cols = (H: string[], re: RegExp) => H.filter((h) => re.test(h));
  const whoCols = (t: { H: string[] }, r: Row) => { const sc = cols(t.H, STUC); if (sc.some((h) => filled(r[h]))) return sc; const nc = cols(t.H, NAMEC); return nc.length ? nc : t.H.filter((h) => !PARENTISH.test(h) && !SKIP.test(h)); };
  const hits = (t: { H: string[] }, r: Row) => {
    const cells = whoCols(t, r).map((h) => r[h]);
    if (one) return cells.some((c) => !asDate(c) && low(c) === first);
    const txt = " " + cells.map((c) => asDate(c) ? "" : low(c)).join(" | ") + " ";
    if (txt.includes(low(name))) return true;
    return txt.includes(toks[toks.length - 1]) && fw.test(txt);
  };
  const mobCols = (H: string[]) => H.filter((h) => /mobile|phone/i.test(h) && !/emergency/i.test(h));
  const fam: Record<string, 1> = {}, found: { t: typeof data[number]; r: Row }[] = [];
  for (const t of data) { const mc = mobCols(t.H); for (const r of t.rows) if (hits(t, r)) { found.push({ t, r }); mc.forEach((c) => { const m = m9(r[c]); if (m) fam[m] = 1; }); } }
  const famRows: { t: typeof data[number]; r: Row }[] = [];
  for (const t of data) { const mc = mobCols(t.H); if (!mc.length) continue;
    for (const r of t.rows) { if (!mc.some((c) => fam[m9(r[c])])) continue; if (found.some((f) => f.r === r)) continue;
      if (whoCols(t, r).some((h) => !asDate(r[h]) && low(r[h]) === first)) found.push({ t, r }); else famRows.push({ t, r }); } }
  const family: Record<string, 1> = {};
  for (const f of famRows.concat(found)) for (const h of ["Student name", "Students", "Name", "Child"]) {
    if (!f.t.H.includes(h)) continue;
    String(f.r[h] ?? "").split(/,| and | & /).forEach((n) => { n = n.replace(/\s+/g, " ").trim().split(" — ")[0]; if (n.length > 1 && low(n) !== low(name) && low(n) !== first && !/family$/i.test(n)) family[n.replace(/(^|[\s-])([a-z])/g, (x) => x.toUpperCase())] = 1; });
  }
  const sections: Record<string, [string, string][][]> = {}, timeline: { t: number; d: string; what: string }[] = [];
  const facts: Row & { contact: Record<string, string> } = { name, school, contact: {} };
  for (const f of found) {
    const H = f.t.H, kv: [string, string][] = [];
    for (const h of H) { if (!h || SKIP.test(h) || (noMoney && MONEY.test(h))) continue; const v = fmt(f.r[h]); if (v) kv.push([h, v.slice(0, 400)]); }
    if (!kv.length) continue;
    (sections[f.t.tab] ??= []).push(kv);
    const get = (h: string) => f.r[h] ?? "";
    if (!facts.school) facts.school = fmt(get("Location") || get("School") || get("Trains at"));
    for (const h of ["Mobile", "Email", "Suburb"]) { const v = fmt(get(h)); if (v && !facts.contact[h]) facts.contact[h] = v; }
    if (get("Parent first name") && !facts.contact.Parent) facts.contact.Parent = (fmt(get("Parent first name")) + " " + fmt(get("Parent last name"))).trim();
    else if (get("Parent") && !facts.contact.Parent) facts.contact.Parent = fmt(get("Parent"));
    let d: Date | null = null; for (const h of DATED) { d = asDate(get(h)); if (d) break; } if (!d) continue;
    const tb = f.t.tab; let what = tb;
    if (tb === "Enrolments") what = "Signed up" + (get("Package") ? ": " + fmt(get("Package")) : " (EFC record)") + (get("Days and times") ? " (" + fmt(get("Days and times")).replace(/\s+/g, " ").slice(0, 80) + ")" : "");
    else if (tb === "EFC students") what = "In EFC since" + (get("EFC groups") ? " (" + fmt(get("EFC groups")) + ")" : "");
    else if (tb === "Cancellations") what = "Cancellation: " + fmt(get("Status")) + (get("Reason") ? " - " + fmt(get("Reason")) : "") + (get("Last class") ? ", last class " + fmt(get("Last class")) : "");
    else if (tb === "Holds") what = "Hold: " + fmt(get("Status")) + (get("Freeze starts") ? " (" + fmt(get("Freeze starts")) + " to " + fmt(get("Freeze ends")) + ")" : "") + (get("Reason") ? " - " + fmt(get("Reason")) : "");
    else if (tb === "New members") what = "Added to the new member list";
    else if (tb === "Grading EFC") what = "Belt: " + fmt(get("Belt")) + (get("Next belt") ? ", next " + fmt(get("Next belt")) : "");
    else if (tb === "Hub trial bookings") what = "Trial booked" + (get("Class") ? ": " + fmt(get("Class")) : "") + (get("Booked by") ? " (by " + fmt(get("Booked by")) + ")" : "");
    else if (tb === "Trial follow-up") what = "After-trial check: " + (fmt(get("Attended")) || "reported") + (get("Reported by") ? " (" + fmt(get("Reported by")) + ")" : "") + (get("Follow-up") ? ", follow-up " + fmt(get("Follow-up")) : "");
    else what = tb + (get("Status") ? ": " + fmt(get("Status")) : "");
    timeline.push({ t: d.getTime(), d: new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d), what });
  }
  // 2 Jan 2027 (Tate: "dont need spreadsheets anymore we use supabase"): signed joining forms from AMA OS's own records, not the "Joining forms" sheet
  for (const r of await formsFor(Object.keys(fam), one ? first : low(name))) { const d = new Date(r.at as string); timeline.push({ t: d.getTime(), d: new Intl.DateTimeFormat("en-AU", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(d), what: "Joining form signed" }); }
  timeline.sort((a, b) => b.t - a.t);
  const pick = (kv: [string, string][] | undefined, h: string) => (kv ?? []).find((p) => p[0] === h)?.[1] ?? "";
  const efc = (sections["EFC students"] ?? [])[0] ?? (sections["Grading EFC"] ?? [])[0], gr = (sections["Grading EFC"] ?? [])[0];
  if (efc) for (const h of ["Reference", "Age", "EFC groups", "Sessions per week", "Classes last month", "Last attended", "Usual classes"]) { const v = pick(efc, h); if (v) facts[h] = v; }
  if (gr) for (const h of ["Belt", "Next belt", "Classes since belt", "Classes needed"]) { const v = pick(gr, h); if (v) facts[h] = v; }
  // grading passes from the Toolkit (ama_os.grading_new_belts): matched by EFC member ID, or by full name when there is no ID
  const mids = new Set(found.map((x) => String(x.r["Member ID"] ?? "").trim()).filter(Boolean));
  const passes = (await newBelts()).filter((b) => (b.mid && mids.has(b.mid)) || (!one && low(b.name) === low(name)));
  for (const b of passes) { const d = new Date(b.date + "T12:00:00Z");
    timeline.push({ t: d.getTime(), d: new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(d),
      what: "Passed grading: " + (b.from ? b.from.replace(/ Belt$/i, "") + " to " : "") + b.belt + (b.programme ? " (" + b.programme + ")" : "") }); }
  const rule = decide(passes, (await beltEdits()).filter((e) => mids.has(e.mid))).filter((b) => !b.since || /^taekwondo$/i.test(b.programme)); // 2 Jan 2027: a belt changed by hand beats the gradings before it
  if (rule.length) { const b = rule[0];
    if (low(String(facts.Belt ?? "")).replace(/ belt$/, "") !== low(b.belt).replace(/ belt$/, "")) { facts.Belt = b.belt; delete facts["Next belt"]; delete facts["Classes since belt"]; delete facts["Classes needed"]; }  }
  if (passes.length) { const b = passes[0];
    facts["Last graded"] = new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(b.date + "T12:00:00Z")); }
  timeline.sort((a, b) => b.t - a.t);
  const cx = (sections["Cancellations"] ?? []).slice(-1)[0], ho = (sections["Holds"] ?? []).slice(-1)[0];
  if (cx) facts.Cancellation = pick(cx, "Status") + (pick(cx, "Last class") ? ", last class " + pick(cx, "Last class") : "");
  if (ho) facts.Hold = pick(ho, "Status") + (pick(ho, "Freeze ends") ? ", back " + pick(ho, "Freeze ends") : "");
  const order = ["Enrolments", "EFC students", "Grading EFC", "Holds", "Cancellations", "Joining forms", "EFC feed", "New members"];
  const secList = Object.keys(sections).sort((a, b) => { const ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 50 : ia) - (ib < 0 ? 50 : ib) || a.localeCompare(b); })
    .map((k) => ({ tab: k, rows: sections[k].slice(-6) }));
  return { ok: true, name, facts, timeline: timeline.slice(0, 40), sections: secList, family: Object.keys(family).slice(0, 12), noMoney,
    at: new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date()),
    found: found.length, native: true };
}

/** The joining forms this student is on: the family's mobile, and their own name on the form (the whole name, or the first when that's all there is). */
export async function formsFor(mobiles: string[], name: string): Promise<Row[]> {
  if (!mobiles.length || !name) return [];
  return await sql`select at from ama_os.joins j where result like 'ok%' and right(regexp_replace(coalesce(data->>'phone', ''), '\\D', '', 'g'), 9) = any(${mobiles})
    and exists (select 1 from jsonb_array_elements_text(coalesce(data->'names', '[]'::jsonb)) n where lower(regexp_replace(trim(n), '\\s+', ' ', 'g')) = ${name} or split_part(lower(trim(n)), ' ', 1) = ${name}) order by at desc limit 10`.catch((e) => { console.log("student forms " + String(e).slice(0, 120)); return []; }) as Row[];
}

/** The hub's tabs AMA OS doesn't copy: taken from the hub's own record (kept an hour), merged into AMA OS's. */
const EXTRA = /^(History \d{4}|Joining forms|EFC feed)$/;
export function mergeHubExtras(nat: Row, hub: Row | null) {
  if (!hub || !hub.ok) return nat;
  const ex = ((hub.sections ?? []) as { tab: string }[]).filter((s) => EXTRA.test(s.tab));
  const exT = ((hub.timeline ?? []) as { d: string; what: string }[]).filter((t) => /Joining form|old weekly sheet|EFC record created/.test(t.what));
  if (!ex.length && !exT.length) return nat;
  const tl = [...(nat.timeline as { d: string; what: string }[]), ...exT].sort((a, b) => new Date(b.d).getTime() - new Date(a.d).getTime());
  return { ...nat, sections: [...(nat.sections as unknown[]), ...ex], timeline: tl.slice(0, 40), found: Number(nat.found || 0) + ex.length };
}
export async function hubExtrasSaved(name: string): Promise<Row | null> {
  const r = await sql`select data from ama_os.cache where key = ${"stux_" + low(name).slice(0, 80)} and at > now() - interval '1 hour'`;
  return r.length ? r[0].data as Row : null;
}
export async function hubExtrasSave(name: string, hub: Row) {
  await sql`insert into ama_os.cache (key, data, at) values (${"stux_" + low(name).slice(0, 80)}, ${sql.json({ ok: true, sections: hub.sections ?? [], timeline: hub.timeline ?? [] } as never)}, now())
    on conflict (key) do update set data = excluded.data, at = now()`;
}
