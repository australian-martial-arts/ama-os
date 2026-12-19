// 8 Dec 2026 (Mark): Parties owned by AMA OS (was the hub's partyHub_ / partyUpdate_ / partySlots_ / partyGhlSync_). The parties list,
// open slots (from staff availability and the staffing rule), suppliers, staff, scorecard; and every change to a party (stage, checklist,
// details, price, slot, release), copied to the hub's "Parties" tab through the outbox, with the GHL Birthday Parties opportunity kept in
// step. Sends nothing (family and staff party texts are still off and stay in the hub). The family booking pages stay in the hub (January).
// 19 Dec 2026 (Tate: "move everything from the hub to AMA OS for bday parties"): AMA OS's own tables are now the master (ama_os.parties,
// party_avail, party_suppliers, party_staff_tokens; migration 0133). Parties the hub's booking page still makes are pulled in (pullHub)
// until that page is switched off, and every change is still copied to the hub's tabs (HUB_COPY) so the hub copy stays in step.
// The family booking page (site/party/book/) and the staff availability link (site/party/staff/) are AMA OS's (amaos-party).
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { notify } from "./push.ts";
import { key as secretKey } from "./keys.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney", LOC = "mJHWOMMUzCTf7U6UVESA", s = (v: unknown) => String(v ?? "");
export const PARTY = {
  pkg: { name: "General Package", price: 720, kids: 20, max: 30, extraKid: 20, mins: 90 }, // 19 Dec 2026 (Tate): new parties $720, $20 per extra child (was $680 / $25)
  upgrades: [
    { id: "turtle", name: "Ninja Turtle Upgrade", price: 150, mins: 0, desc: "Party host dressed as Michelangelo, themed decorations" },
    { id: "warrior", name: "Ninja Warrior Upgrade", price: 200, mins: 30, desc: "Ninja Warrior obstacle course, extra 30 minutes" },
    { id: "nerf", name: "Nerf Wars Upgrade", price: 200, mins: 30, desc: "Nerf guns included, extra 30 minutes" },
    { id: "disco", name: "Disco Party Upgrade", price: 200, mins: 30, desc: "Disco lighting (K-pop Demon Hunters theme available), extra 30 minutes" },
    { id: "castle", name: "Jumping Castle Upgrade", price: 250, mins: 30, desc: "Jumping castle, extra 30 minutes", schools: ["Sydenham"] },
  ],
  days: { Marrickville: { 6: { first: "13:00", period: "pm", max: 2, latest: "18:00" }, 0: { first: "13:30", period: "pm", max: 2, latest: "18:00" } }, Sydenham: { 0: { first: "09:30", period: "am", max: 1, latest: "12:45" } } } as Record<string, Record<number, { first: string; period: string; max: number; latest: string }>>,
  gapMins: 30, minLeadDays: 7, horizonDays: 61, holdHours: 24, deposit: 100, /* 19 Dec 2026 (Tate): $100, as in the party emails */ requireStaff: true, hostRoles: ["Head Instructor", "Senior Instructor", "Instructor"],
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
const ADDRESS: Record<string, string> = { Marrickville: "Studio 35, 142 Addison Road, Marrickville", Sydenham: "47-51 Unwins Bridge Road, Sydenham" };
const OWNERS = ["busra", "mark"]; // new enquiries and holds (in-app notice only; the hub's texts to them stay off)

// ---- small helpers (same results as the hub's partyCell_, partyHm_, partyNice_ ...)
const ymdOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const cell = (v: unknown) => { const t = s(v).replace(/^'/, ""); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t; };
const hm = (v: unknown) => { const m = /(\d{1,2}):(\d{2})/.exec(s(v)); return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : ""; };
const mins = (x: string) => { const p = x.split(":"); return (+p[0]) * 60 + (+p[1] || 0); };
const hmOf = (m: number) => ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2);
const nice = (x: string) => { const m = mins(x), h = Math.floor(m / 60), mm = m % 60; return ((h + 11) % 12 + 1) + (mm ? ":" + ("0" + mm).slice(-2) : "") + (h < 12 ? "am" : "pm"); };
const dayNice = (ymd: string) => AU({ timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00Z")).replace(",", "");
const upList = (ids: unknown) => s(ids).split(",").map((x) => x.trim()).filter(Boolean).map((id) => PARTY.upgrades.find((u) => u.id === id)).filter(Boolean) as typeof PARTY.upgrades;
// Parties made before the 19 Dec 2026 price rise keep the old package price ($680, $25 per extra child) when staff change their numbers.
const PRICE_FROM = Date.parse("2026-12-19T00:00:00+11:00");
const price = (kids: unknown, ups: typeof PARTY.upgrades, created?: unknown) => { const old = !!created && Date.parse(s(created)) < PRICE_FROM, base = old ? 680 : PARTY.pkg.price, extra = old ? 25 : PARTY.pkg.extraKid;
  return base + Math.max(0, (Number(kids) || 0) - PARTY.pkg.kids) * extra + ups.reduce((t, u) => t + u.price, 0); };
const firstCap = (n: unknown) => { const f = s(n).trim().split(/\s+/)[0]; return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); };
const holdGone = (p: Row) => p.Stage === "Held (24h)" && !!p["Hold until"] && new Date(s(p["Hold until"])).getTime() < Date.now();
const live = (p: Row) => !!cell(p.Date) && !!p.Start && p.Stage !== "Lost" && !holdGone(p) && ["Held (24h)", "Confirmed", "Planning", "Locked (7 days)", "Ready", "Completed", "Follow-up", "Closed"].includes(s(p.Stage));
const fmt = (v: unknown, o: Intl.DateTimeFormatOptions) => { const d = new Date(s(v)); return isNaN(d.getTime()) ? "" : AU({ timeZone: TZ, ...o }).format(d).replace(/,/g, ""); };

const HUB_COPY = false; // 19 Dec 2026 (Tate: "should all be in OS not hub"): parties live only in AMA OS; nothing is copied to the hub's Parties tabs any more
const iso = (v: unknown) => { if (!v) return ""; const d = new Date(v as string); return isNaN(d.getTime()) ? "" : d.toISOString(); };
const ymdStr = (v: unknown) => !v ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : s(v).slice(0, 10);
/** A party from ama_os.parties, in the hub's column names (the rest of this file and the screens use those). */
function asRow(r: Row): Row & { _row: number } {
  return { _row: Number(r.hub_row) || 0, Id: s(r.id), Created: iso(r.created_at), Stage: s(r.stage), Parent: s(r.parent), Mobile: s(r.mobile), Email: s(r.email), Child: s(r.child), Turning: s(r.turning),
    Date: ymdStr(r.ymd), School: s(r.school), Start: s(r.start_hm), End: s(r.end_hm), Kids: r.kids == null ? "" : Number(r.kids), Upgrades: s(r.upgrades), Total: r.total == null ? "" : Number(r.total),
    Deposit: s(r.deposit), Balance: s(r.balance), "Hold until": iso(r.hold_until), Host: s(r.host), Assistants: s(r.assistants), "Contact ID": s(r.contact_id), "Opportunity ID": s(r.opp_id),
    Checklist: JSON.stringify(r.checklist ?? {}), Notes: s(r.notes), Source: s(r.source), Updated: iso(r.updated_at), "Updated by": s(r.updated_by), Extras: JSON.stringify(r.extras ?? {}) };
}
const mob0 = (v: unknown) => { const d = s(v).replace(/\D/g, ""); return /^4\d{8}$/.test(d) ? "0" + d : /^614\d{8}$/.test(d) ? "0" + d.slice(2) : d; };
const jsonOf = (v: unknown) => { try { const o = JSON.parse(s(v) || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } };
/** Hub column name -> ama_os.parties column and value. */
function colOf(k: string, v: unknown): [string, unknown] | null {
  const t = typeof v === "string" ? v.replace(/^'/, "") : v, d = (x: unknown) => (x && typeof x === "object" && "$date" in (x as Row) ? s((x as Row).$date) : x);
  switch (k) {
    case "Stage": return ["stage", s(t)]; case "Parent": return ["parent", s(t)]; case "Mobile": return ["mobile", mob0(t)]; case "Email": return ["email", s(t)];
    case "Child": return ["child", s(t)]; case "Turning": return ["turning", s(t)]; case "Date": return ["ymd", /^\d{4}-\d\d-\d\d/.test(s(t)) ? s(t).slice(0, 10) : null];
    case "School": return ["school", s(t)]; case "Start": return ["start_hm", hm(t)]; case "End": return ["end_hm", hm(t)];
    case "Kids": return ["kids", s(t) === "" ? null : Math.round(Number(t)) || null]; case "Upgrades": return ["upgrades", s(t)]; case "Total": return ["total", s(t) === "" ? null : Number(t) || 0];
    case "Deposit": return ["deposit", s(t)]; case "Balance": return ["balance", s(t)]; case "Hold until": { const x = d(t); return ["hold_until", x ? new Date(s(x)) : null]; }
    case "Host": return ["host", s(t)]; case "Assistants": return ["assistants", s(t)]; case "Contact ID": return ["contact_id", s(t)]; case "Opportunity ID": return ["opp_id", s(t)];
    case "Checklist": return ["checklist", jsonOf(t)]; case "Notes": return ["notes", s(t)]; case "Source": return ["source", s(t)]; case "Extras": return ["extras", jsonOf(t)];
    case "Updated by": return ["updated_by", s(t)];
  }
  return null;
}
async function saveNative(id: string, f: Row) {
  const set: Row = {}; for (const [k, v] of Object.entries(f)) { const c = colOf(k, v); if (c) set[c[0]] = c[1]; }
  set.updated_at = new Date();
  await sql`update ama_os.parties set ${sql(set as never)} where id = ${id}`;
}
/** Copy a change to the hub's Parties tab (until the hub's party pages are off). */
async function hubCopy(id: string, op: "set" | "add", f: Row, actor: string) {
  if (!HUB_COPY) return;
  const g: Row = { ...f }; for (const k of ["Date", "Start", "End"]) if (typeof g[k] === "string" && g[k]) g[k] = "'" + String(g[k]).replace(/^'/, "");
  await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Parties', ${id}, 'Id', ${op}, ${sql.json(g as never)}, ${actor})`.catch((e) => console.log("party hub copy: " + e));
}
let PULLED = 0;
/** Parties the hub's own booking page made (until it is switched off) come into AMA OS. */
async function pullHub(tab?: Tab) {
  if (!tab || Date.now() - PULLED < 60e3) return; PULLED = Date.now();
  try {
    const hub = (await tab("Parties", "Id")).filter((p) => s(p.Id)); if (!hub.length) return;
    const have = new Map((await sql`select id, updated_at from ama_os.parties where id in ${sql(hub.map((p) => s(p.Id)))}`).map((r) => [s(r.id), new Date(r.updated_at as string).getTime()]));
    for (const p of hub) {
      if (have.has(s(p.Id))) { // changed in the hub's own Birthday Parties tile after AMA OS last changed it: take the hub's version (only while the hub still had a copy)
        if (!HUB_COPY) continue;
        const u = p.Updated as unknown, t = new Date(s(u && typeof u === "object" && "$date" in (u as Row) ? (u as Row).$date : u)).getTime();
        if (t && t > (have.get(s(p.Id)) || 0) + 5000 && s(p["Updated by"]) !== "Auto") { const set: Row = {}; for (const [k, v] of Object.entries(p)) { const c = colOf(k, v); if (c) set[c[0]] = c[1]; }
          set.updated_at = new Date(t); await sql`update ama_os.parties set ${sql(set as never)} where id = ${s(p.Id)}`; }
        continue; }
      const set: Row = { id: s(p.Id), created_at: p.Created ? new Date(s(p.Created)) : new Date(), hub_row: p._row || null, updated_by: "Hub" };
      for (const [k, v] of Object.entries(p)) { const c = colOf(k, v); if (c) set[c[0]] = c[1]; }
      await sql`insert into ama_os.parties ${sql(set as never)} on conflict (id) do nothing`;
    }
  } catch (e) { console.log("party pull: " + String((e as Error).message ?? e).slice(0, 160)); }
}
async function rows(tab?: Tab) {
  await pullHub(tab); await autoTick();
  return (await sql`select * from ama_os.parties order by created_at`).map(asRow);
}
function sessions(fromYmd: string, days: number) {
  const out: { date: string; school: string; period: string; cfg: { first: string; period: string; max: number; latest: string } }[] = [], t0 = new Date(fromYmd + "T12:00:00Z").getTime();
  for (let i = 0; i < days; i++) { const d = new Date(t0 + i * 864e5), dow = d.getUTCDay(), ymd = d.toISOString().slice(0, 10);
    for (const school of Object.keys(PARTY.days)) { const c = PARTY.days[school][dow]; if (c) out.push({ date: ymd, school, period: c.period, cfg: c }); } }
  return out;
}
/** 19 Dec 2026 (Tate: "only approved people"; "birthday parties don't go through Deputy or Matside"): the party staff are AMA OS's own
 * list (setting party_staff), by AMA OS name. Hosts can run a party; assistants help. Every party school unless a person has schools set. */
type Mate = { id: number; name: string; role: string; schools?: string[] };
async function team(): Promise<Mate[]> {
  try { const j = JSON.parse(s((await sql`select value from ama_os.settings where key = 'party_staff'`)[0]?.value) || "{}");
    return ((j.people || []) as Mate[]).filter((x) => Number(x.id) > 0 && s(x.name).trim()).map((x) => ({ id: Number(x.id), name: s(x.name).trim(), role: x.role === "host" ? "host" : "assistant", schools: x.schools })); }
  catch { return []; }
}
export async function staffList(_tab?: Tab, _people?: unknown) {
  return (await team()).map((x) => ({ id: x.id, name: x.name, host: x.role === "host", schools: (x.schools || []).filter((y) => PARTY.days[y]).length ? (x.schools || []).filter((y) => PARTY.days[y]) : Object.keys(PARTY.days) }));
}
async function availMap(_tab?: Tab) {
  const m: Record<string, Record<string, boolean>> = {}, saved: Record<string, number> = {};
  (await sql`select emp_id as "Deputy ID", to_char(ymd, 'YYYY-MM-DD') as "Date", school as "School", period as "Period", yes as "Available", saved_at as "Saved" from ama_os.party_avail where ymd >= current_date - 120`).forEach((r: Row) => { const k = cell(r["Date"]) + "|" + s(r["School"]) + "|" + s(r["Period"]); (m[k] = m[k] || {})[s(r["Deputy ID"])] = r["Available"] === true || r["Available"] === "TRUE" || r["Available"] === "Yes";
    const t = new Date(s(r["Saved"])).getTime(); if (t) saved[s(r["Deputy ID"])] = Math.max(saved[s(r["Deputy ID"])] || 0, t); });
  return { m, saved };
}
async function slots(ps: Row[], tab: Tab | undefined, staff: Awaited<ReturnType<typeof staffList>>, av: Awaited<ReturnType<typeof availMap>>["m"], opt: { all?: boolean; school?: string } = {}) {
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
  const ps = await rows(tab), staff = await staffList(), av = await availMap(tab), sl = await slots(ps, tab, staff, av.m, { all: true });
  const sup = (await sql`select * from ama_os.party_suppliers order by active desc, type, name`).map((r) => ({ row: Number(r.id), type: s(r.type), name: s(r.name), contact: s(r.contact), phone: s(r.phone), email: s(r.email), link: s(r.link), orderBy: r.order_by ?? "", notes: s(r.notes), active: !!r.active }));
  const today = new Date(ymdOf(new Date()) + "T12:00:00Z").getTime();
  const parties = ps.map((p) => {
    let ck = {}; try { ck = JSON.parse(s(p.Checklist) || "{}"); } catch { /* */ }
    let ex = {}; try { ex = JSON.parse(s(p.Extras) || "{}"); } catch { /* */ }
    const d = cell(p.Date);
    return { id: p.Id, created: p.Created ? fmt(p.Created, { day: "numeric", month: "short" }) : "", stage: p.Stage, parent: p.Parent, mobile: s(p.Mobile), email: p.Email, child: p.Child, turning: p.Turning,
      date: d, label: d ? dayNice(d) : "", school: p.School, start: hm(p.Start), end: hm(p.End), time: p.Start ? nice(hm(p.Start)) + "–" + nice(hm(p.End)) : "",
      kids: p.Kids, upgrades: upList(p.Upgrades).map((u) => u.name), upgradeIds: s(p.Upgrades), total: p.Total, deposit: p.Deposit, balance: p.Balance,
      holdUntil: p["Hold until"] ? fmt(p["Hold until"], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/,/g, "").replace(/\s?(am|pm)$/i, (x) => x.trim().toLowerCase()).replace(/:00(?=[ap]m$)/, "") : "", holdExpired: holdGone(p),
      host: p.Host, assistants: p.Assistants, checks: ck, notes: p.Notes, source: p.Source, extras: ex, opp: p["Opportunity ID"] ? "https://app.gohighlevel.com/v2/location/" + LOC + "/opportunities/list" : "",
      days: d ? Math.round((new Date(d + "T12:00:00Z").getTime() - today) / 864e5) : null };
  }).reverse();
  const st = await settings(), mates = await team();
  const names = (await sql`select name from ama_os.staff where active order by name`).map((r) => s(r.name)).filter(Boolean);
  return { ok: true, team: mates, staffNames: [...new Set(names)], parties, slots: sl, stages: PARTY.stages, checks: CHECKS, pkg: PARTY.pkg, upgrades: PARTY.upgrades, deposit: PARTY.deposit, suppliers: sup,
    staff: staff.map((x) => ({ id: x.id, name: x.name, host: x.host, schools: x.schools, saved: av.saved[String(x.id)] ? fmt(new Date(av.saved[String(x.id)]).toISOString(), { day: "numeric", month: "short" }) : "" })),
    payLink: st.payLink, auto: st.auto, familyTextsOn: PARTY.familyTextsOn, staffTextsOn: PARTY.staffTextsOn, canManage: MANAGE.includes(s(who.name).toLowerCase().split(" ")[0]), score: score(ps), native: true, days: PARTY.days, address: ADDRESS };
}

export async function partyUpdate(who: { name: string }, b: Row, tab: Tab) {
  const p = (await rows(tab)).find((x) => s(x.Id) === s(b.id)); if (!p) return { ok: false, error: "Party not found." };
  const f: Row = {}, bf = (b.f || null) as Row | null;
  if (b.stage && PARTY.stages.includes(s(b.stage)) && b.stage !== p.Stage) { f.Stage = b.stage; if (b.stage === "Confirmed") f["Hold until"] = ""; }
  if (b.check) { let ck: Record<string, string> = {}; try { ck = JSON.parse(s(p.Checklist) || "{}"); } catch { /* */ } if (b.on) ck[s(b.check)] = s(who.name) + " " + AU({ timeZone: TZ, day: "numeric", month: "short" }).format(new Date()); else delete ck[s(b.check)]; f.Checklist = JSON.stringify(ck); }
  ["Parent", "Mobile", "Email", "Child", "Turning", "Kids", "Host", "Assistants", "Notes", "Deposit", "Balance"].forEach((k) => { if (bf && bf[k] !== undefined) f[k] = s(bf[k]).slice(0, 600); });
  if (bf && bf.Deposit === "Paid" && p.Stage === "Held (24h)") { f.Stage = "Confirmed"; f["Hold until"] = ""; }
  if (bf && (bf.Kids !== undefined || bf.Upgrades !== undefined)) { const ups = upList(bf.Upgrades !== undefined ? bf.Upgrades : p.Upgrades); if (bf.Upgrades !== undefined) f.Upgrades = ups.map((u) => u.id).join(","); f.Total = price(bf.Kids !== undefined ? bf.Kids : p.Kids, ups, p.Created); }
  if (b.slot) {
    const x = s(b.slot).split("|"), m = PARTY.pkg.mins + upList(f.Upgrades !== undefined ? f.Upgrades : p.Upgrades).reduce((a, u) => Math.max(a, u.mins), 0);
    f.Date = x[0]; f.School = x[1]; f.Start = x[2]; f.End = hmOf(mins(x[2]) + m);
    if (["New enquiry", "Contacted", "Lost"].includes(s(p.Stage))) { f.Stage = "Held (24h)"; f["Hold until"] = { $date: new Date(Date.now() + PARTY.holdHours * 3600e3).toISOString() }; }
  }
  if (b.release) { f.Date = ""; f.Start = ""; f.End = ""; f["Hold until"] = ""; f.Stage = b.lost ? "Lost" : "Contacted"; }
  f.Updated = { $date: new Date().toISOString() }; f["Updated by"] = s(who.name) || "Hub";
  await saveNative(s(p.Id), f); await hubCopy(s(p.Id), "set", f, who.name);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, '', 'staff', 'party updated', ${sql.json({ id: s(p.Id), fields: Object.keys(f).filter((k) => k !== "Updated" && k !== "Updated by") } as never)})`.catch(() => {});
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
  if (cid !== s(p["Contact ID"]) || oid !== s(p["Opportunity ID"])) { await saveNative(s(p.Id), { "Contact ID": cid, "Opportunity ID": oid }); await hubCopy(s(p.Id), "set", { "Contact ID": cid, "Opportunity ID": oid }, actor); }
}

/** Suppliers: add or change one (AMA OS's own list), copied onto the hub's "Party suppliers" tab while HUB_COPY. */
export async function partySupplier(who: { name: string }, b: Row) {
  if (!who?.name) return { ok: false, error: "Sign in again." };
  const v = { type: s(b.type).slice(0, 30), name: s(b.name).trim().slice(0, 80), contact: s(b.contact).slice(0, 60), phone: s(b.phone).slice(0, 30), email: s(b.email).slice(0, 80), link: s(b.link).slice(0, 200),
    order_by: Number(b.orderBy) || null, notes: s(b.notes).slice(0, 300), active: b.active !== false, updated_at: new Date() };
  if (!v.name) return { ok: false, error: "Enter the supplier name." };
  const id = Number(b.row) || 0;
  const r = id ? await sql`update ama_os.party_suppliers set ${sql(v as never)} where id = ${id} returning hub_row` : await sql`insert into ama_os.party_suppliers ${sql(v as never)} returning hub_row`;
  if (id && !r.length) return { ok: false, error: "Supplier not found." };
  if (HUB_COPY) { const f: Row = { Type: v.type, Name: v.name, Contact: v.contact, Phone: v.phone, Email: v.email, Link: v.link, "Order by (days before)": v.order_by ?? "", Notes: v.notes, Active: v.active }, hr = Number(r[0]?.hub_row) || 0;
    if (HUB_COPY) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('Party suppliers', ${hr > 1 ? String(hr) : "new"}, '_row', ${hr > 1 ? "set" : "add"}, ${sql.json(f as never)}, ${who.name})`.catch(() => {}); }
  return { ok: true };
}
/** Party settings (hub partySettings_): the payment link, management only; copied into the hub's own settings. */
export async function partySettings(who: { name: string }, b: Row) {
  if (!MANAGE.includes(s(who.name).toLowerCase().split(" ")[0])) return { ok: false, error: "Only management can change party settings." };
  if (b.payLink !== undefined) { const l = s(b.payLink).trim(); if (l && !/^https:\/\//.test(l)) return { ok: false, error: "The payment link must start with https://" };
    await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('party_paylink', ${l}, ${who.name}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
    if (HUB_COPY) await sql`insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor) values ('(setting)', 'party_paylink', '', 'prop', ${sql.json({ v: l } as never)}, ${who.name})`.catch(() => {}); }
  if (Array.isArray(b.team)) { // who does parties: hosts (can run one) and assistants
    const old = await team(), seen = new Set<string>(); let next = Math.max(0, ...old.map((x) => x.id)) + 1;
    const people = (b.team as Row[]).map((x) => ({ name: s(x.name).replace(/[<>\u0000-\u001f]/g, " ").trim().slice(0, 60), role: x.role === "host" ? "host" : "assistant", id: Number(x.id) || 0 }))
      .filter((x) => x.name && !seen.has(x.name.toLowerCase()) && seen.add(x.name.toLowerCase()))
      .map((x) => ({ ...x, id: old.some((o) => o.id === x.id) ? x.id : (old.find((o) => o.name.toLowerCase() === x.name.toLowerCase())?.id ?? next++) })).slice(0, 40);
    if (!people.some((x) => x.role === "host")) return { ok: false, error: "Add at least one host." };
    await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('party_staff', ${JSON.stringify({ people })}, ${who.name}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, '', 'staff', 'party staff', ${sql.json({ people } as never)})`.catch(() => {}); }
  if (b.auto !== undefined) { // 19 Dec 2026: hold expiry and stage moves by date (the hub had these off for Mark: PARTYOFF); Mark's call
    if (s(who.name).toLowerCase().split(" ")[0] !== "mark" && s(who.name).toLowerCase().split(" ")[0] !== "tate") return { ok: false, error: "Only Mark can switch party automations on or off." };
    await sql`insert into ama_os.settings (key, value, set_by, set_at) values ('party_auto', ${b.auto ? "on" : "off"}, ${who.name}, now()) on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, '', 'staff', 'party automations', ${sql.json({ on: !!b.auto } as never)})`.catch(() => {}); }
  return { ok: true };
}

// ---- 19 Dec 2026: the rest of the hub's party system, now AMA OS's own

async function settings() {
  const r = await sql`select key, value from ama_os.settings where key in ('party_paylink', 'party_auto')`, m: Record<string, string> = {};
  r.forEach((x) => m[s(x.key)] = s(x.value));
  return { payLink: m.party_paylink || "", auto: m.party_auto === "on" };
}

let TICKED = 0;
/** The hub's partyTick_ / partyAuto_ stage moves (no texts): a hold that ran out without a deposit frees its slot, and booked parties
 * move Planning (21 days), Locked (7), Ready (2, with a host), Follow-up (after), Closed (14 days after). Only while Mark has party
 * automations on (setting party_auto; the hub had them off: PARTYOFF). Runs when the parties are read, at most every 5 minutes. */
async function autoTick() {
  if (Date.now() - TICKED < 300e3) return; TICKED = Date.now();
  try {
    if (!(await settings()).auto) return;
    const ps = (await sql`select * from ama_os.parties where stage not in ('Lost', 'Closed', 'New enquiry', 'Contacted')`).map(asRow), today = new Date(ymdOf(new Date()) + "T12:00:00Z").getTime();
    for (const p of ps) {
      const f: Row = {};
      if (holdGone(p) && p.Deposit !== "Paid") {
        f.Stage = "Contacted"; f.Notes = (p.Notes ? p.Notes + " | " : "") + "Hold on " + dayNice(cell(p.Date)) + " " + nice(hm(p.Start)) + " expired " + AU({ timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date());
        f.Date = ""; f.Start = ""; f.End = ""; f["Hold until"] = "";
        await notify(OWNERS, { title: "Party hold ran out", body: "The 24-hour hold for " + s(p.Parent) + " (" + (s(p.Child) || "party") + ") ended without a deposit, so the slot is open again. Give them a call: " + s(p.Mobile), url: "/#parties", tag: "party-" + s(p.Id) }).catch(() => {});
      } else {
        const order = ["Confirmed", "Planning", "Locked (7 days)", "Ready", "Completed", "Follow-up", "Closed"], at = order.indexOf(s(p.Stage)), ymd = cell(p.Date);
        if (at > -1 && ymd) { const d = Math.round((new Date(ymd + "T12:00:00Z").getTime() - today) / 864e5); let to = s(p.Stage);
          if (d <= 21 && at < 1) to = "Planning"; if (d <= 7 && order.indexOf(to) < 2) to = "Locked (7 days)"; if (d <= 2 && p.Host && order.indexOf(to) < 3) to = "Ready";
          if (d < 0 && order.indexOf(to) < 5) to = "Follow-up"; if (d <= -14 && order.indexOf(to) < 6) to = "Closed";
          if (to !== p.Stage) f.Stage = to; }
      }
      if (!Object.keys(f).length) continue;
      f["Updated by"] = "Auto"; await saveNative(s(p.Id), f); await hubCopy(s(p.Id), "set", { ...f, Updated: { $date: new Date().toISOString() } }, "Auto");
      await ghlSync({ ...p, ...f }, "Auto").catch(() => {});
    }
  } catch (e) { console.log("party auto: " + String((e as Error).message ?? e).slice(0, 160)); }
}

const clean = (v: unknown, n = 80) => s(v).replace(/\s+/g, " ").trim().slice(0, n);
const newId = () => "P" + ymdOf(new Date()).slice(2).replace(/-/g, "") + "-" + crypto.randomUUID().slice(0, 4).toUpperCase();
async function insertParty(v: Row, actor: string) {
  const id = newId(), set: Row = { id, created_at: new Date(), updated_by: actor };
  for (const [k, x] of Object.entries(v)) { const c = colOf(k, x); if (c) set[c[0]] = c[1]; }
  await sql`insert into ama_os.parties ${sql(set as never)}`;
  await hubCopy(id, "add", { Id: id, Created: { $date: new Date().toISOString() }, ...v, Updated: { $date: new Date().toISOString() }, "Updated by": actor }, actor);
  const p = (await sql`select * from ama_os.parties where id = ${id}`).map(asRow)[0];
  await ghlSync(p, actor).catch((e) => console.log("party ghl: " + String((e as Error).message ?? e).slice(0, 160)));
  return p;
}

/** Staff add an enquiry by hand (a phone call, a walk-in). */
export async function partyAdd(who: { name: string }, b: Row) {
  if (!who?.name) return { ok: false, error: "Sign in again." };
  const parent = clean(b.parent), mob = mob0(b.mobile);
  if (!parent) return { ok: false, error: "Enter the parent's name." };
  if (!/^04\d{8}$/.test(mob)) return { ok: false, error: "Enter a mobile starting 04." };
  const kids = Math.max(1, Math.min(PARTY.pkg.max, Number(b.kids) || PARTY.pkg.kids)), ups = upList(b.upgrades);
  const p = await insertParty({ Stage: "New enquiry", Parent: parent, Mobile: mob, Email: clean(b.email, 120).toLowerCase(), Child: clean(b.child), Turning: clean(b.turning, 4), School: PARTY.days[s(b.school)] ? s(b.school) : "",
    Kids: kids, Upgrades: ups.map((u) => u.id).join(","), Total: price(kids, ups), Deposit: "Not paid", Balance: "Not paid", Checklist: "{}", Notes: clean(b.notes, 600), Source: clean(b.source, 40) || "Staff (" + firstCap(who.name) + ")",
    Extras: JSON.stringify({ dates: clean(b.dates, 120) }) }, who.name);
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, '', 'staff', 'party enquiry added', ${sql.json({ id: p.Id } as never)})`.catch(() => {});
  return { ok: true, id: p.Id };
}

async function staffPeople() {
  const { tab } = await import("./wave1.ts");
  return { tab, staff: await staffList() };
}

/** Public: the slots a family can book (hub partyPublic_). */
export async function partyPublic(b: Row) {
  const { tab, staff } = await staffPeople(), ps = await rows(tab), av = await availMap();
  const all = await slots(ps, tab, staff, av.m, { school: PARTY.days[s(b.school)] ? s(b.school) : undefined });
  const sl = all.filter((x) => x.bookable && x.next).map((x) => ({
    id: x.date + "|" + x.school + "|" + x.next!.start, date: x.date, label: x.label, school: x.school, start: x.next!.start, time: nice(x.next!.start) + "–" + nice(x.next!.end), longOk: x.next!.longOk, bigOk: x.bigOk }));
  // 19 Dec 2026 (Tate: a calendar on the booking page): every party day in the window, so the calendar can show days that are open, full,
  // or a party day with no team yet ("ask": the family can ask about it). Names of staff or other families are never sent.
  const days = all.map((x) => ({ date: x.date, school: x.school, label: x.label, state: x.bookable && x.next ? "open" : x.next ? "ask" : "full" }));
  return { ok: true, pkg: PARTY.pkg, deposit: PARTY.deposit, upgrades: PARTY.upgrades, slots: sl, days, address: ADDRESS, schools: Object.keys(PARTY.days), minLeadDays: PARTY.minLeadDays };
}

/** Public: a family holds a slot for 24 hours, or asks for more information (hub partyRequest_). Sends nothing to the family. */
export async function partyRequest(b: Row) {
  const parent = clean(b.parent), child = clean(b.child), email = clean(b.email, 120).toLowerCase(), mob = mob0(b.mobile);
  if (!parent || !/^04\d{8}$/.test(mob)) return { ok: false, error: "Please enter your name and mobile." };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Please check your email address." };
  const kids = Math.max(1, Math.min(PARTY.pkg.max, Number(b.kids) || PARTY.pkg.kids)), mode = b.mode === "book" ? "book" : "info";
  const recent = await sql`select count(*)::int as n from ama_os.parties where mobile = ${mob} and created_at > now() - interval '10 minutes'`;
  if (Number(recent[0]?.n) >= 3) return { ok: false, error: "We already have your request. We'll be in touch soon." };
  let date = "", school = PARTY.days[s(b.school)] ? s(b.school) : "", start = "", end = "", ups = upList(b.upgrades);
  if (mode === "book") {
    const x = s(b.slot).split("|"); date = x[0]; school = x[1]; start = x[2];
    const pub = await partyPublic({ school }), sl = (pub.slots as { date: string; start: string; longOk: boolean; bigOk: boolean }[]).find((y) => y.date === date && y.start === start);
    if (!sl) return { ok: false, error: "Sorry, that time has just been taken. Please pick another." };
    ups = ups.filter((u) => !u.schools || u.schools.includes(school));
    const m = PARTY.pkg.mins + ups.reduce((a, u) => Math.max(a, u.mins), 0);
    if (m > PARTY.pkg.mins && !sl.longOk) return { ok: false, error: "That time is too late for a 30-minute upgrade. Please pick an earlier time or remove the upgrade." };
    if (kids > 20 && !sl.bigOk) return { ok: false, error: 'For more than 20 children we need to confirm extra staff. Please choose "Ask us first" and we will call you.' };
    end = hmOf(mins(start) + m);
  } else ups = ups.filter((u) => !u.schools || !school || u.schools.includes(school));
  const total = price(kids, ups), until = mode === "book" ? new Date(Date.now() + PARTY.holdHours * 3600e3) : null;
  const p = await insertParty({ Stage: mode === "book" ? "Held (24h)" : "New enquiry", Parent: parent, Mobile: mob, Email: email, Child: child, Turning: clean(b.turning, 4), Date: date, School: school, Start: start, End: end,
    Kids: kids, Upgrades: ups.map((u) => u.id).join(","), Total: total, Deposit: "Not paid", Balance: "Not paid", "Hold until": until ? { $date: until.toISOString() } : "", Checklist: "{}", Notes: clean(b.notes, 600),
    Source: clean(b.source, 40) || "Party page", Extras: JSON.stringify({ dates: clean(b.dates, 120), interests: clean(b.interests, 200), medical: clean(b.medical, 300), member: clean(b.member, 10), trial: clean(b.trial, 10) }) }, "Family");
  // a second family who took the same slot at the same moment: the later one gives it back
  if (mode === "book") { const clash = await sql`select id from ama_os.parties where ymd = ${date} and school = ${school} and start_hm = ${start} and stage <> 'Lost' and id <> ${s(p.Id)} and (stage <> 'Held (24h)' or hold_until > now()) and created_at <= ${new Date(s(p.Created))}`;
    if (clash.length) { await saveNative(s(p.Id), { Stage: "Contacted", Date: "", Start: "", End: "", "Hold until": "", Notes: "Tried to book " + dayNice(date) + " " + nice(start) + " just after someone else" }); await hubCopy(s(p.Id), "set", { Stage: "Contacted", Date: "", Start: "", End: "", "Hold until": "" }, "Family");
      return { ok: false, error: "Sorry, that time has just been taken. Please pick another, or choose \"Ask us first\" and we'll call you." }; } }
  const what = mode === "book" ? "held " + dayNice(date) + " " + nice(start) + " at " + school + " (24h hold, $" + PARTY.deposit + " deposit due)" : "wants more info" + (b.dates ? " (dates: " + clean(b.dates, 60) + ")" : "");
  await notify(OWNERS, { title: mode === "book" ? "Party on hold" : "New party enquiry", body: parent + " (" + mob + ") for " + (child || "their child") + ", " + kids + " kids: " + what + ".", url: "/#parties", tag: "party-" + s(p.Id) }).catch(() => {});
  const st = await settings();
  return { ok: true, id: p.Id, mode, holdUntil: until ? AU({ timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(until).replace(/,/g, "") : "", total, deposit: PARTY.deposit, payLink: mode === "book" ? st.payLink : "" };
}

// ---- staff party availability (hub partyStaffAvail_ / partyTokenFor_): the Instructor Hub's My availability, and a personal link
async function tokenFor(empId: number) {
  const r = await sql`select token from ama_os.party_staff_tokens where emp_id = ${empId}`; if (r.length) return s(r[0].token);
  const t = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  await sql`insert into ama_os.party_staff_tokens (token, emp_id) values (${t}, ${empId}) on conflict (emp_id) do nothing`;
  return s((await sql`select token from ama_os.party_staff_tokens where emp_id = ${empId}`)[0].token);
}
async function availFor(me: { id: number; name: string; schools: string[] }, b: Row) {
  const today = ymdOf(new Date()), sess = sessions(today, PARTY.horizonDays).filter((x) => me.schools.includes(x.school));
  if (b.save) {
    const want = new Set((Array.isArray(b.yes) ? b.yes : []).map((k) => s(k)));
    await sql.begin(async (q) => {
      await q`delete from ama_os.party_avail where emp_id = ${me.id} and ymd >= ${today}`;
      for (const x of sess) await q`insert into ama_os.party_avail (emp_id, name, ymd, school, period, yes, saved_at) values (${me.id}, ${me.name}, ${x.date}, ${x.school}, ${x.period}, ${want.has(x.date + "|" + x.school + "|" + x.period)}, now())`;
      await q`delete from ama_os.party_avail where ymd < current_date - 120`;
    });
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', 'staff', 'party availability saved', ${sql.json({ sessions: want.size } as never)})`.catch(() => {});
    return { ok: true, saved: want.size };
  }
  const av = await availMap();
  return { ok: true, name: firstCap(me.name), sessions: sess.map((x) => { const k = x.date + "|" + x.school + "|" + x.period;
    return { key: k, date: x.date, label: dayNice(x.date), school: x.school, when: (x.period === "am" ? "Morning from " : "Afternoon from ") + nice(x.cfg.first), yes: (av.m[k] || {})[String(me.id)] === true }; }) };
}
/** Public with a personal link (site/party/staff/?t=): load or save that staff member's party availability. */
export async function partyStaffPublic(b: Row) {
  const t = s(b.t).replace(/[^a-f0-9]/g, ""); if (!t) return { ok: false, error: "This link is not active. Ask Busra for a new one." };
  const r = await sql`select emp_id from ama_os.party_staff_tokens where token = ${t}`;
  const { staff } = await staffPeople(), me = staff.find((x) => x.id === Number(r[0]?.emp_id));
  if (!me) return { ok: false, error: "This link is not active. Ask Busra for a new one." };
  return availFor(me, b);
}
/** Signed in (Instructor Hub, My availability): the same, for the person signed in. */
export async function partyAvailMine(name: string, b: Row) {
  const { staff } = await staffPeople(), n = s(name).trim().toLowerCase(), first = n.split(" ")[0];
  const me = staff.find((x) => x.name.toLowerCase() === n) || (staff.filter((x) => x.name.toLowerCase().split(" ")[0] === first).length === 1 ? staff.find((x) => x.name.toLowerCase().split(" ")[0] === first) : undefined);
  if (!me) return { ok: false, error: "You are not set up for parties yet." };
  return availFor(me, b);
}
/** Management: each party staff member's personal availability link (hub partyStaffLinks_). */
export async function partyLinks(who: { name: string }, origin: string) {
  if (!MANAGE.includes(s(who.name).toLowerCase().split(" ")[0]) && s(who.name).toLowerCase().split(" ")[0] !== "tate") return { ok: false, error: "Not allowed." };
  const { staff } = await staffPeople(), out: { name: string; link: string }[] = [];
  for (const x of staff) out.push({ name: x.name, link: origin.replace(/\/$/, "") + "/party/staff/?t=" + (await tokenFor(x.id)) });
  return { ok: true, links: out };
}
