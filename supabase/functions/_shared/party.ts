// 8 Dec 2026 (Mark): Parties owned by AMA OS (was the hub's partyHub_ / partyUpdate_ / partySlots_ / partyGhlSync_). The parties list,
// open slots (from staff availability and the staffing rule), suppliers, staff, scorecard; and every change to a party (stage, checklist,
// details, price, slot, release), copied to the hub's "Parties" tab through the outbox, with the GHL Birthday Parties opportunity kept in
// step. Sends nothing (family and staff party texts are still off and stay in the hub). The family booking pages stay in the hub (January).
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { hubSetting, staffLevels } from "./deputy.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney", LOC = "mJHWOMMUzCTf7U6UVESA", s = (v: unknown) => String(v ?? "");
export const PARTY = {
  pkg: { name: "General Package", price: 680, kids: 20, max: 30, extraKid: 25, mins: 90 },
  upgrades: [
    { id: "turtle", name: "Ninja Turtle Upgrade", price: 150, mins: 0, desc: "Party host dressed as Michelangelo, themed decorations" },
    { id: "warrior", name: "Ninja Warrior Upgrade", price: 200, mins: 30, desc: "Ninja Warrior obstacle course, extra 30 minutes" },
    { id: "nerf", name: "Nerf Wars Upgrade", price: 200, mins: 30, desc: "Nerf guns included, extra 30 minutes" },
    { id: "disco", name: "Disco Party Upgrade", price: 200, mins: 30, desc: "Disco lighting (K-pop Demon Hunters theme available), extra 30 minutes" },
    { id: "castle", name: "Jumping Castle Upgrade", price: 250, mins: 30, desc: "Jumping castle, extra 30 minutes", schools: ["Sydenham"] },
  ],
  days: { Marrickville: { 6: { first: "13:00", period: "pm", max: 2, latest: "18:00" }, 0: { first: "13:30", period: "pm", max: 2, latest: "18:00" } }, Sydenham: { 0: { first: "09:30", period: "am", max: 1, latest: "12:45" } } } as Record<string, Record<number, { first: string; period: string; max: number; latest: string }>>,
  gapMins: 30, minLeadDays: 7, horizonDays: 61, holdHours: 24, deposit: 200, requireStaff: true, hostRoles: ["Head Instructor", "Senior Instructor", "Instructor"],
  familyTextsOn: false, staffTextsOn: false,
  stages: ["New enquiry", "Contacted", "Held (24h)", "Confirmed", "Planning", "Locked (7 days)", "Ready", "Completed", "Follow-up", "Closed", "Lost"],
};
const CHECKS = [
  { k: "booking", t: "At booking", items: ["Date, start and finish time confirmed", "Package and guest numbers confirmed", "Deposit received", "Upgrades recorded", "Confirmation sent to the family", "Guest RSVP link sent", "Not a member yet: free trial class before the party offered (and booked if wanted)"] },
  { k: "d21", t: "21 days before", items: ["Cake, balloons and parent catering discussed (supplier list sent; AMA Café catering is Marrickville only)", "Coffee tab offered (AMA Café, Marrickville only)", "Upgrade confirmed if wanted"] },
  { k: "d14", t: "14 days before", items: ["Family has ordered from suppliers (they order and pay directly)", "Supplier delivery times noted", "Personalised birthday board ordered"] },
  { k: "d7", t: "7 days before (party lock)", items: ["Final child and parent numbers confirmed", "Balance and extra children paid", "Pizza and drinks quantity confirmed", "Host and assistant(s) assigned", "Run sheet personalised (birthday child profile)"] },
  { k: "h48", t: "48 hours before", items: ["Outstanding RSVPs and waivers chased", "Allergies and medical info reviewed", "Café / catering reconfirmed (Marrickville)", "Equipment, boards, medal, guest passes checked", "Staff know arrival time"] },
  { k: "day", t: "On the day", items: ["Pizza ordered / reconfirmed", "Room set up 30 minutes before (tables, cake table, signage, drinks)", "Staff briefing done", "Party started and finished on time", "Board break, cake ceremony, medal, guest passes", "Room reset"] },
  { k: "after", t: "After the party", items: ["Host thank-you sent", "Review request sent", "Guest trial follow-up started", "Revenue and guest numbers recorded", "Any issues followed up"] },
];
const MANAGE = ["mark", "sarah", "hakan", "ridvan", "busra"];

// ---- small helpers (same results as the hub's partyCell_, partyHm_, partyNice_ ...)
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const cell = (v: unknown) => { const t = s(v).replace(/^'/, ""); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t; };
const hm = (v: unknown) => { const m = /(\d{1,2}):(\d{2})/.exec(s(v)); return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : ""; };
const mins = (x: string) => { const p = x.split(":"); return (+p[0]) * 60 + (+p[1] || 0); };
const hmOf = (m: number) => ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2);
const nice = (x: string) => { const m = mins(x), h = Math.floor(m / 60), mm = m % 60; return ((h + 11) % 12 + 1) + (mm ? ":" + ("0" + mm).slice(-2) : "") + (h < 12 ? "am" : "pm"); };
const dayNice = (ymd: string) => AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00Z")).replace(",", "");
const upList = (ids: unknown) => s(ids).split(",").map((x) => x.trim()).filter(Boolean).map((id) => PARTY.upgrades.find((u) => u.id === id)).filter(Boolean) as typeof PARTY.upgrades;
const price = (kids: unknown, ups: typeof PARTY.upgrades) => PARTY.pkg.price + Math.max(0, (Number(kids) || 0) - PARTY.pkg.kids) * PARTY.pkg.extraKid + ups.reduce((t, u) => t + u.price, 0);
const firstCap = (n: unknown) => { const f = s(n).trim().split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };
const holdGone = (p: Row) => p.Stage === "Held (24h)" && !!p["Hold until"] && new Date(s(p["Hold until"])).getTime() < Date.now();
const live = (p: Row) => !!cell(p.Date) && !!p.Start && p.Stage !== "Lost" && !holdGone(p) && ["Held (24h)", "Confirmed", "Planning", "Locked (7 days)", "Ready", "Completed", "Follow-up", "Closed"].includes(s(p.Stage));
const fmt = (v: unknown, o: Intl.DateTimeFormatOptions) => { const d = new Date(s(v)); return isNaN(d.getTime()) ? "" : AU({ timeZone: TZ, ...o }).format(d).replace(/,/g, ""); };

async function rows(tab: Tab) {
  const all = await tab("Parties", "Id");
  // parties added by AMA OS (or the hub's pages) not yet copied back: only what is already on the tab is shown, as the hub does
  return all.filter((p) => s(p.Id));
}
function sessions(fromYmd: string, days: number) {
  const out: { date: string; school: string; period: string; cfg: { first: string; period: string; max: number; latest: string } }[] = [], t0 = new Date(fromYmd + "T12:00:00Z").getTime();
  for (let i = 0; i < days; i++) { const d = new Date(t0 + i * 864e5), dow = d.getUTCDay(), ymd = d.toISOString().slice(0, 10);
    for (const school of Object.keys(PARTY.days)) { const c = PARTY.days[school][dow]; if (c) out.push({ date: ymd, school, period: c.period, cfg: c }); } }
  return out;
}
export async function staffList(tab: Tab, people: { id: number; name: string }[]) {
  const lv = await staffLevels(tab), out: { id: number; name: string; host: boolean; schools: string[] }[] = [];
  people.forEach((p) => { const l = lv[String(p.id)]; if (!l) return; const schools = (l.schools || []).filter((x) => PARTY.days[x]);
    if (!schools.length || !l.roles.some((r) => /Instructor/.test(r))) return; out.push({ id: p.id, name: p.name, host: l.roles.some((r) => PARTY.hostRoles.includes(r)), schools }); });
  return out;
}
async function availMap(tab: Tab) {
  const m: Record<string, Record<string, boolean>> = {}, saved: Record<string, number> = {};
  (await tab("Party availability", "Deputy ID")).forEach((r) => { const k = cell(r["Date"]) + "|" + s(r["School"]) + "|" + s(r["Period"]); (m[k] = m[k] || {})[s(r["Deputy ID"])] = r["Available"] === true || r["Available"] === "TRUE" || r["Available"] === "Yes";
    const t = new Date(s(r["Saved"])).getTime(); if (t) saved[s(r["Deputy ID"])] = Math.max(saved[s(r["Deputy ID"])] || 0, t); });
  return { m, saved };
}
async function slots(ps: Row[], tab: Tab, staff: Awaited<ReturnType<typeof staffList>>, av: Awaited<ReturnType<typeof availMap>>["m"], opt: { all?: boolean; school?: string } = {}) {
  const lv = ps.filter(live), from = ymdOf(new Date(Date.now() + (opt.all ? 0 : PARTY.minLeadDays) * 864e5));
  return sessions(from, PARTY.horizonDays - (opt.all ? 0 : PARTY.minLeadDays)).filter((x) => !opt.school || opt.school === x.school).map((x) => {
    const yes = staff.filter((st) => st.schools.includes(x.school) && (av[x.date + "|" + x.school + "|" + x.period] || {})[String(st.id)] === true), hosts = yes.filter((st) => st.host).length;
    const booked = lv.filter((p) => cell(p.Date) === x.date && p.School === x.school).sort((a, b) => mins(hm(a.Start)) - mins(hm(b.Start)));
    let t = mins(x.cfg.first), n = 0; const chain: Row[] = [];
    booked.forEach((p) => { chain.push({ start: hm(p.Start), end: hm(p.End), party: p.Id, stage: p.Stage, child: p.Child }); t = Math.max(t, mins(hm(p.End)) + PARTY.gapMins); n++; });
    const latest = mins(x.cfg.latest), staffed = !PARTY.requireStaff || (yes.length >= 2 && hosts >= 1);
    const next = n < x.cfg.max && t + PARTY.pkg.mins <= latest ? { start: hmOf(t), end: hmOf(t + PARTY.pkg.mins), longOk: t + PARTY.pkg.mins + 30 <= latest } : null;
    return { date: x.date, label: dayNice(x.date), school: x.school, period: x.period, staff: yes.map((y) => firstCap(y.name)), staffCount: yes.length, bigOk: yes.length >= 3, staffed, filled: chain, next, bookable: !!(next && staffed) };
  });
}
function score(ps: Row[]) {
  const now = new Date(), ym = ymdOf(now).slice(0, 7), lm = new Date(Date.UTC(now.getUTCFullYear(), Number(ym.slice(5, 7)) - 2, 15)).toISOString().slice(0, 7);
  const calc = (m: string) => {
    const inM = ps.filter((p) => cell(p.Date).slice(0, 7) === m && live(p)), done = inM.filter((p) => ["Completed", "Follow-up", "Closed"].includes(s(p.Stage)));
    const sl = sessions(m + "-01", 31).filter((x) => x.date.slice(0, 7) === m).reduce((n, x) => n + x.cfg.max, 0), rev = inM.reduce((t, p) => t + (Number(p.Total) || 0), 0);
    const enq = ps.filter((p) => p.Created && fmt(p.Created, { year: "numeric", month: "2-digit" }).split("/").reverse().join("-") === m).length;
    return { month: m, enquiries: enq, booked: inM.length, delivered: done.length, slots: sl, utilisation: sl ? Math.round(inM.length / sl * 100) : 0, revenue: rev, avg: inM.length ? Math.round(rev / inM.length) : 0, kids: inM.reduce((t, p) => t + (Number(p.Kids) || 0), 0) };
  };
  return [calc(ym), calc(lm)];
}

export async function partyHub(who: { name: string }, tab: Tab, people: { id: number; name: string }[]) {
  const ps = await rows(tab), staff = await staffList(tab, people), av = await availMap(tab), sl = await slots(ps, tab, staff, av.m, { all: true });
  const supRows = await tab("Party suppliers", "_row"); if (!supRows.length) throw new Error("suppliers not copied to AMA OS yet"); // the hub always has at least its 3 starting suppliers
  const sup = supRows.map((r) => ({ row: r._row, type: r["Type"] ?? "", name: r["Name"] ?? "", contact: r["Contact"] ?? "", phone: r["Phone"] ?? "", email: r["Email"] ?? "", link: r["Link"] ?? "", orderBy: r["Order by (days before)"] ?? "", notes: r["Notes"] ?? "", active: r["Active"] !== false }));
  const today = new Date(ymdOf(new Date()) + "T12:00:00Z").getTime();
  const parties = ps.map((p) => {
    let ck = {}; try { ck = JSON.parse(s(p.Checklist) || "{}"); } catch { /* */ }
    let ex = {}; try { ex = JSON.parse(s(p.Extras) || "{}"); } catch { /* */ }
    const d = cell(p.Date);
    return { id: p.Id, created: p.Created ? fmt(p.Created, { day: "numeric", month: "short" }) : "", stage: p.Stage, parent: p.Parent, mobile: s(p.Mobile), email: p.Email, child: p.Child, turning: p.Turning,
      date: d, label: d ? dayNice(d) : "", school: p.School, start: hm(p.Start), end: hm(p.End), time: p.Start ? nice(hm(p.Start)) + "–" + nice(hm(p.End)) : "",
      kids: p.Kids, upgrades: upList(p.Upgrades).map((u) => u.name), upgradeIds: s(p.Upgrades), total: p.Total, deposit: p.Deposit, balance: p.Balance,
      holdUntil: p["Hold until"] ? fmt(p["Hold until"], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (x) => x.trim().toUpperCase()) : "", holdExpired: holdGone(p),
      host: p.Host, assistants: p.Assistants, checks: ck, notes: p.Notes, source: p.Source, extras: ex, opp: p["Opportunity ID"] ? "https://app.gohighlevel.com/v2/location/" + LOC + "/opportunities/list" : "",
      days: d ? Math.round((new Date(d + "T12:00:00Z").getTime() - today) / 864e5) : null };
  }).reverse();
  const pp = await sql`select fields from ama_os.hub_outbox where op = 'prop' and record_id = 'party_paylink' and done_at is null order by id desc limit 1`;
  const pl = pp.length ? pp[0].fields as Row : await hubSetting(tab, "party_paylink");
  return { ok: true, parties, slots: sl, stages: PARTY.stages, checks: CHECKS, pkg: PARTY.pkg, upgrades: PARTY.upgrades, deposit: PARTY.deposit, suppliers: sup,
    staff: staff.map((x) => ({ id: x.id, name: x.name, host: x.host, schools: x.schools, saved: av.saved[String(x.id)] ? fmt(new Date(av.saved[String(x.id)]).toISOString(), { day: "numeric", month: "short" }) : "" })),
    payLink: s(pl.v), familyTextsOn: PARTY.familyTextsOn, staffTextsOn: PARTY.staffTextsOn, canManage: MANAGE.includes(s(who.name).toLowerCase().split(" ")[0]), score: score(ps) };
}

export async function partyUpdate(who: { name: string }, b: Row, tab: Tab) {
  const p = (await rows(tab)).find((x) => s(x.Id) === s(b.id)); if (!p) return { ok: false, error: "Party not found." };
  const f: Row = {}, bf = (b.f || null) as Row | null;
  if (b.stage && PARTY.stages.includes(s(b.stage)) && b.stage !== p.Stage) { f.Stage = b.stage; if (b.stage === "Confirmed") f["Hold until"] = ""; }
  if (b.check) { let ck: Record<string, string> = {}; try { ck = JSON.parse(s(p.Checklist) || "{}"); } catch { /* */ } if (b.on) ck[s(b.check)] = s(who.name) + " " + AU({ timeZone: TZ, day: "numeric", month: "short" }).format(new Date()); else delete ck[s(b.check)]; f.Checklist = JSON.stringify(ck); }
  ["Parent", "Mobile", "Email", "Child", "Turning", "Kids", "Host", "Assistants", "Notes", "Deposit", "Balance"].forEach((k) => { if (bf && bf[k] !== undefined) f[k] = s(bf[k]).slice(0, 600); });
  if (bf && bf.Deposit === "Paid" && p.Stage === "Held (24h)") { f.Stage = "Confirmed"; f["Hold until"] = ""; }
  if (bf && (bf.Kids !== undefined || bf.Upgrades !== undefined)) { const ups = upList(bf.Upgrades !== undefined ? bf.Upgrades : p.Upgrades); if (bf.Upgrades !== undefined) f.Upgrades = ups.map((u) => u.id).join(","); f.Total = price(bf.Kids !== undefined ? bf.Kids : p.Kids, ups); }
  if (b.slot) {
    const x = s(b.slot).split("|"), m = PARTY.pkg.mins + upList(f.Upgrades !== undefined ? f.Upgrades : p.Upgrades).reduce((a, u) => Math.max(a, u.mins), 0);
    f.Date = x[0]; f.School = x[1]; f.Start = x[2]; f.End = hmOf(mins(x[2]) + m);
    if (["New enquiry", "Contacted", "Lost"].includes(s(p.Stage))) { f.Stage = "Held (24h)"; f["Hold until"] = { $date: new Date(Date.now() + PARTY.holdHours * 3600e3).toISOString() }; }
  }
  if (b.release) { f.Date = ""; f.Start = ""; f.End = ""; f["Hold until"] = ""; f.Stage = b.lost ? "Lost" : "Contacted"; }
  f.Updated = { $date: new Date().toISOString() }; f["Updated by"] = s(who.name) || "Hub";
  // Date, Start and End are kept as text on the tab (the hub sets them as plain text); a leading ' keeps Sheets from turning them into dates
  for (const k of ["Date", "Start", "End"]) if (typeof f[k] === "string" && f[k]) f[k] = "'" + f[k];
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Parties', ${s(p.Id)}, 'Id', 'set', ${sql.json(f as never)}, ${who.name})`;
  if (f.Stage || f.Total !== undefined || f.Date !== undefined) {
    const np: Row = { ...p }; for (const [k, v] of Object.entries(f)) np[k] = typeof v === "string" ? v.replace(/^'/, "") : v;
    await ghlSync(np, who.name).catch((e) => console.log("party ghl: " + String((e as Error).message ?? e).slice(0, 160)));
  }
  return { ok: true };
}

// ---- GHL Birthday Parties pipeline (hub partyGhlSync_)
const GHL_MAP: Record<string, RegExp> = { "New enquiry": /new lead/i, "Contacted": /sms follow up 1|phone call 1/i, "Held (24h)": /tentativ/i, "Confirmed": /^party booked$/i, "Planning": /^party booked$/i,
  "Locked (7 days)": /^party booked$/i, "Ready": /^party booked$/i, "Completed": /^party booked$/i, "Follow-up": /^party booked$/i, "Closed": /^party booked$/i, "Lost": /dnd|stop/i };
async function ghl(method: string, path: string, body?: unknown) {
  const r = await fetch("https://services.leadconnectorhq.com" + path, { method, signal: AbortSignal.timeout(15000), headers: { Authorization: "Bearer " + (await secretKey("GHL_TOKEN")), Version: "2021-07-28", Accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j: Row = {}; try { j = JSON.parse(t); } catch { /* */ } return { code: r.status, j };
}
async function ghlSync(p: Row, actor: string) {
  const { cached } = await import("./ghl.ts");
  const pipe = await cached("party_pipe", 21600, async () => { const r = await ghl("GET", "/opportunities/pipelines?locationId=" + LOC); const x = ((r.j.pipelines as Row[]) || []).find((y) => /birthday/i.test(s(y.name)));
    if (!x) throw new Error("no pipeline"); return { id: s(x.id), stages: ((x.stages as Row[]) || []).map((y) => ({ id: s(y.id), name: s(y.name) })) }; });
  const e164 = "+61" + s(p.Mobile).replace(/\D/g, "").slice(-9);
  let cid = s(p["Contact ID"]);
  if (!cid) { const d = await ghl("GET", "/contacts/search/duplicate?locationId=" + LOC + "&number=" + encodeURIComponent(e164)); cid = s((d.j.contact as Row)?.id); }
  if (!cid) { const parts = s(p.Parent).split(" "); const c = await ghl("POST", "/contacts/", { locationId: LOC, firstName: parts[0], lastName: parts.slice(1).join(" "), phone: e164, email: s(p.Email) || undefined, tags: ["birthday party"], source: "AMA party page" }); cid = s((c.j.contact as Row)?.id); }
  if (!cid) return;
  const stage = pipe.stages.find((x) => GHL_MAP[s(p.Stage)] && GHL_MAP[s(p.Stage)].test(x.name)) || pipe.stages[0];
  const name = s(p.Parent) + " - " + (s(p.Child) || "Birthday party") + (cell(p.Date) ? " - " + dayNice(cell(p.Date)) + " " + s(p.School) : "");
  const body = { pipelineId: pipe.id, pipelineStageId: stage.id, name, monetaryValue: Number(p.Total) || 0, status: p.Stage === "Lost" ? "lost" : "open" };
  let oid = s(p["Opportunity ID"]);
  if (oid) { const r = await ghl("PUT", "/opportunities/" + oid, body); if (r.code < 200 || r.code >= 300) oid = ""; }
  if (!oid) { const o = await ghl("POST", "/opportunities/", { locationId: LOC, contactId: cid, source: "AMA party page", ...body }); oid = s((o.j.opportunity as Row)?.id); }
  if (cid !== s(p["Contact ID"]) || oid !== s(p["Opportunity ID"])) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Parties', ${s(p.Id)}, 'Id', 'set', ${sql.json({ "Contact ID": cid, "Opportunity ID": oid } as never)}, ${actor})`;
}

/** Suppliers (hub partySupplier_): add or change one, saved in AMA OS and copied onto the hub's "Party suppliers" tab. */
export async function partySupplier(who: { name: string }, b: Row) {
  if (!who?.name) return { ok: false, error: "Sign in again." };
  const f: Row = { Type: s(b.type).slice(0, 30), Name: s(b.name).slice(0, 80), Contact: s(b.contact).slice(0, 60), Phone: s(b.phone).slice(0, 30), Email: s(b.email).slice(0, 80), Link: s(b.link).slice(0, 200),
    "Order by (days before)": Number(b.orderBy) || "", Notes: s(b.notes).slice(0, 300), Active: b.active !== false };
  if (!f.Name) return { ok: false, error: "Enter the supplier name." };
  const row = Number(b.row);
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Party suppliers', ${row > 1 ? String(row) : "new"}, '_row', ${row > 1 ? "set" : "add"}, ${sql.json(f as never)}, ${who.name})`;
  return { ok: true };
}
/** Party settings (hub partySettings_): the payment link, management only; copied into the hub's own settings. */
export async function partySettings(who: { name: string }, b: Row) {
  if (!MANAGE.includes(s(who.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Only management can change party settings." };
  if (b.payLink !== undefined) { const l = s(b.payLink).trim(); if (l && !/^https:\/\//.test(l)) return { ok: false, error: "The payment link must start with https://" };
    await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'party_paylink', '', 'prop', ${sql.json({ v: l } as never)}, ${who.name})`; }
  return { ok: true };
}
