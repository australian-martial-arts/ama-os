// 8 Dec 2026 (Mark: "rebuild the systems so they run natively in the OS at instant speed"): My work, built by AMA OS.
// Same items, wording and order as the hub's myworkRaw_ + mywork_. Records come from the tabs the hub sends (until each moves into
// AMA OS for good), leave from Deputy, the front-desk queues from AMA OS's own My Day, approvals from AMA OS's own Approvals.
// Ticks: the hub's ticks (sent with its tabs) plus ticks made in AMA OS (ama_os.cache "mwt_<first>"), AMA OS's winning.
import { workingToday } from "./clockin.ts";
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { depAll, depQuery } from "./deputy.ts";

type Row = Record<string, unknown>;
type Tab = (source: string, keyCol: string) => Promise<(Row & { _row: number })[]>;
const TZ = "Australia/Sydney";
const s = (v: unknown) => String(v ?? "").trim();
const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const isoish = (v: unknown) => /^\d{4}-\d{2}-\d{2}T/.test(s(v));
const dayOf = (v: unknown) => { const t = s(v); if (!t) return ""; if (isoish(t)) return ymd(new Date(t)); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0]; const d = new Date(t); return isNaN(d.getTime()) ? "" : ymd(d); };
const diff = (a: string, b: string) => Math.round((new Date(a + "T12:00:00Z").getTime() - new Date(b + "T12:00:00Z").getTime()) / 864e5);
/** hub myDays_: whole days from that day to today (Sydney), null if no date */
const myDays = (v: unknown) => { const d = dayOf(v); return d ? diff(ymd(new Date()), d) : null; };
const fmt = (v: unknown, o: Intl.DateTimeFormatOptions) => { const t = s(v); if (!t) return ""; const d = new Date(isoish(t) || !/^\d{4}-\d{2}-\d{2}$/.test(t) ? t : t + "T12:00:00+11:00"); return isNaN(d.getTime()) ? t.slice(0, 10) : AU({ timeZone: TZ, ...o }).format(d).replace(/,/g, ""); };
const eeeDMMM = (v: unknown) => fmt(v, { weekday: "short", day: "numeric", month: "short" });

const BBCF_WHO = ["mark", "sarah", "busra", "bianca", "mady", "tate", "dilek", "di"];
const PARTY_OWNERS = ["busra", "mark"];
const STOCK_LOCS = ["Marrickville", "Sydenham"];
const MYQ = {
  areaOf: { callback: "Front desk", reply: "Sales", confirm: "Sales", call24: "Sales", follow: "Sales", close: "Sales", recnow: "Sales", newmem: "Front desk", absreply: "Front desk", absent: "Front desk", ref: "Referrals", winback: "Cancellations", hold: "Holds" } as Record<string, string>,
  skip: ["req", "cx", "__desk"],
  // 15 Dec 2026: where Open goes for a list with no page of its own (it used to fall back to My Day itself, so Open just reloaded My Day)
  href: { callback: "#texts", confirm: "#today", call24: "#today", reply: "#followup", follow: "#followup", close: "#close", recnow: "#check", newmem: "#newmem", absreply: "#absent", absent: "#absent", ref: "#referrals", winback: "#cancels", hold: "#holdlist" } as Record<string, string>,
  verb: { reply: "Reply", confirm: "Confirm", call24: "Confirm", follow: "Call", close: "Call", recnow: "Check", newmem: "Call", absreply: "Reply", absent: "Call", ref: "Call", winback: "Call", hold: "Open" } as Record<string, string>,
};

/** hub hubMyAccess_ (areas from the Hub staff tab). */
async function access(tab: Tab, me: { name: string; hubRole: string }) {
  const role = s(me.hubRole || "staff").toLowerCase();
  if (role === "instructor") return { all: false, areas: [] as string[], instructor: true };
  const r = (await tab("Hub staff", "Name")).find((x) => s(x["Name"]).toLowerCase() === s(me.name).toLowerCase());
  const areas = r ? s(r["Areas"]).split(",").map((x) => x.trim()).filter(Boolean) : [];
  return { all: role === "owner" || role === "full" || role === "head", areas, instructor: false };
}
/** hub myWorkDays_: weekdays (0 Sunday) this person is rostered on in the next 7 days. 8 Dec 2026: from Deputy (the hub used the
 *  trial-text roster sheet, which leaves out anyone not on it, so their items counted calendar days instead of shifts). */
async function workDays(first: string): Promise<Record<number, 1> | null> {
  const k = "wdaysdep_" + first, hit = await sql`select data, at from ama_os.cache where key = ${k}`.catch(() => []);
  if (hit.length && Date.now() - new Date(hit[0].at as string).getTime() < 3600000) return (hit[0].data as { wd: Record<number, 1> | null }).wd;
  const now = new Date(), [emps, ro] = await Promise.all([depQuery("Employee", { s1: { field: "Active", type: "eq", data: true } }), depAll("Roster", { s1: { field: "Date", type: "ge", data: ymd(now) }, s2: { field: "Date", type: "le", data: ymd(new Date(now.getTime() + 6 * 864e5)) } })]);
  const ids = new Set(emps.filter((e) => s(e.DisplayName).toLowerCase().split(/\s+/)[0] === first).map((e) => Number(e.Id)));
  const days: Record<number, 1> = {}; ro.forEach((r) => { if (ids.has(Number(r.Employee))) days[new Date(ymd(new Date(Number(r.StartTime) * 1000)) + "T12:00:00Z").getUTCDay()] = 1; });
  const wd = Object.keys(days).length ? days : null;
  await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ wd } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`.catch(() => {});
  return wd;
}
const workDaysSince = (wd: Record<number, 1> | null, daysAgo: number) => { const d = Math.max(0, Math.round(daysAgo || 0)); if (!wd) return d; const today = new Date(ymd(new Date()) + "T12:00:00Z").getTime(); let n = 0; for (let k = d; k >= 1; k--) if (wd[new Date(today - k * 864e5).getUTCDay() as 0]) n++; return n; };
const rank = (it: Row) => { const a = s(it.area), st = s(it.stage);
  if (/^(cancel|hold)/i.test(st) || /^(cancellations|holds)$/i.test(a)) return 9; if (/close the sale|joining|join/i.test(st)) return 0; if (/new member|enrol|membership change/i.test(st)) return 1;
  if (/absent/i.test(st)) return 2; if (/trial|booking|confirm/i.test(st)) return 3; if (a === "Sales") return 4; if (a === "Members" || a === "Front desk") return 5; return 6; };

/** Ticks: hub's (tab "My work ticks") overlaid with AMA OS's own. Value "" = untick made in AMA OS. */
export async function ticks(tab: Tab, first: string): Promise<Record<string, string>> {
  let hub: Record<string, string> = {}; try { const r = (await tab("My work ticks", "Name")).find((x) => s(x["Name"]) === first); hub = r ? JSON.parse(s(r["Ticks"]) || "{}") : {}; } catch { /* none */ }
  const own = await sql`select data from ama_os.cache where key = ${"mwt_" + first}`.catch(() => []);
  return { ...hub, ...((own[0]?.data ?? {}) as Record<string, string>) };
}
export async function tick(first: string, b: Row) {
  const k = s(b.k).slice(0, 300); if (!k) return { ok: false, error: "Missing item." };
  const own = await sql`select data from ama_os.cache where key = ${"mwt_" + first}`.catch(() => []), T = { ...((own[0]?.data ?? {}) as Record<string, string>) }, today = ymd(new Date()), cut = ymd(new Date(Date.now() - 7 * 864e5));
  T[k] = b.undo ? "" : today;
  for (const x of Object.keys(T)) if (T[x] && T[x] < cut) delete T[x];
  await sql`insert into ama_os.cache (key, data, at) values (${"mwt_" + first}, ${sql.json(T as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: true };
}

export async function mywork(me: { name: string; first: string; hubRole: string }, tab: Tab, deps: { approvals: () => Promise<Row[]>; queues: () => Promise<Row[]> }) {
  const items: Row[] = [], add = (o: Row) => items.push(o), first = me.first, acc = await access(tab, me), areas = acc.areas.map((a) => a.toLowerCase());
  const tm: Record<string, number> = {}, T0 = Date.now(), step = async (n: string, f: () => Promise<void>) => { try { await f(); } catch (e) { console.log("mywork " + n + ": " + String((e as Error).message ?? e).slice(0, 120)); } tm[n] = Date.now() - T0; };
  await step("req", async () => {
    const rq = (await tab("Requests received", "Request ID")).filter((r) => s(r["Status"]) === "received" && (r["Type"] === "cancel" || r["Type"] === "hold"));
    rq.sort((a, b) => (new Date(s(a["Received at"])).getTime() || 0) - (new Date(s(b["Received at"])).getTime() || 0));
    rq.forEach((r) => add({ area: "Members", stage: r["Type"] === "hold" ? "Hold request, not logged" : "Cancellation request, not logged", who: s(r["From"]), why: s(r["Summary"]).slice(0, 140), days: myDays(r["Received at"]), href: r["Type"] === "hold" ? "#holdlist" : "#cxlist", team: true }));
  });
  await step("leave", async () => {
    if (first !== "mark" && first !== "busra") return;
    (await depAll("Leave", { s1: { field: "Status", type: "eq", data: 0 } })).forEach((x) => add({ area: "Team", stage: "Leave request waiting in Deputy", who: s(x.EmployeeName) || "Team member " + x.Employee,
      why: eeeDMMM(x.DateStart) + " to " + eeeDMMM(x.DateEnd) + (s(x.Comment) ? ". " + s(x.Comment).slice(0, 100) : "") + ". Approve only if their shifts are covered.", days: myDays(typeof x.Created === "number" ? new Date(Number(x.Created) * 1000).toISOString() : x.Created), href: "https://748e6a11114707.au.deputy.com/#/home", team: true }));
  });
  await step("bbc", async () => {
    if (!BBCF_WHO.includes(first)) return;
    // 9 Dec 2026 (Tate): Mark and Tate always; the rest of the team only on a day Deputy has them rostered or clocked in (shown if Deputy can't be read)
    if (first !== "mark" && first !== "tate" && !(await workingToday(first).catch(() => true))) return;
    (await tab("BBC sign-ups", "Member key")).filter((x) => !s(x["Done at"])).forEach((x) => add({ area: "Members", stage: "Black Belt Club sign-up", who: s(x["Name"]) + (s(x["Phone"]) ? " (" + s(x["Phone"]) + ")" : ""),
      why: "Call them, set up the +$20/week in EFC" + (x["Uniform ($65)"] === "Yes" ? " and sort their $65 half-price uniform" : "") + ". Tap Done on the sign-ups page once it is set up.", days: myDays(x["Signed at"] || new Date().toISOString()), href: "#bbcsignups" }));
  });
  await step("cx", async () => {
    const n = (await tab("Cancellations", "Request ID")).filter((v) => /^(notice running|approved early stop)$/.test(s(v["Status"])) && !s(v["EFC actioned at"])).length;
    if (n && (["mark", "sarah", "hakan", "ridvan", "busra"].includes(first) || /^(owner|full)$/i.test(me.hubRole))) add({ area: "Members", stage: "Cancellations", who: n + " to action in EFC", why: "Set the last payment date in EFC, then tap Done in EFC on each card.", days: 0, href: "#cxlist" });
  });
  await step("party", async () => {
    if (!PARTY_OWNERS.includes(first)) return;
    for (const p of (await tab("Parties", "Id")).filter((o) => s(o["Id"]))) {
      if (p["Stage"] === "New enquiry") add({ area: "Events", stage: "Birthday party enquiry", who: s(p["Parent"]), why: "Call to check dates and recommend a package." + (s(p["Mobile"]) ? " " + s(p["Mobile"]) : ""), days: myDays(p["Created"]), href: "#parties", partyId: p["Id"] });
      if (p["Stage"] === "Held (24h)" && p["Deposit"] !== "Paid") add({ area: "Events", stage: "Party on hold", who: s(p["Parent"]), why: "Deposit not paid yet. Hold ends " + (s(p["Hold until"]) ? fmt(p["Hold until"], { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (x) => x.trim().toUpperCase()) : "soon") + ".", days: 0, href: "#parties" });
    }
  });
  await step("later", async () => { // hub tcLaterItems_
    const v = await tab("Trial follow-up", "Event ID"), sent: Record<string, 1> = {}, later: Record<string, { t: string; r: Row }> = {};
    v.forEach((r) => { const cid = s(r["Contact ID"]), rec = s(r["Recommendation sent"]); if (!cid) return; if (rec === "Yes") sent[cid] = 1; if (rec === "Later") { const t = dayOf(r["Trial date"]); if (!t) return; if (!later[cid] || t > later[cid].t) later[cid] = { t, r }; } });
    const enrolled: Record<string, 1> = {}; (await tab("Enrolments", "Contact ID")).forEach((r) => { const id = s(r["Contact ID"]); if (id) enrolled[id] = 1; });
    const today = ymd(new Date());
    for (const cid of Object.keys(later)) {
      if (sent[cid] || enrolled[cid]) continue; const { t, r } = later[cid], by = s(r["Reported by"]);
      if (first !== "mark" && by.split(" ")[0].toLowerCase() !== first) continue;
      const due = new Date(new Date(t + "T12:00:00Z").getTime() + 14 * 864e5).toISOString().slice(0, 10); if (diff(due, today) > 7) continue;
      const d = diff(today, due);
      add({ area: "Members", stage: "School readiness: send recommendation", who: s(r["Child"]) + (s(r["Parent"]) ? " (" + s(r["Parent"]) + ")" : ""), why: "Held at " + s(r["Location"]) + " on " + eeeDMMM(t) + (by ? " by " + by : "") + ". Send it before the 6 classes finish." + (s(r["Mobile"]) ? " " + s(r["Mobile"]) : ""), days: d > 0 ? d : 0, href: "#close" });
    }
  });
  await step("queues", async () => { // hub myQueueItems_
    if (acc.instructor) return;
    for (const g of await deps.queues()) {
      if (!g.n || MYQ.skip.includes(s(g.k))) continue;
      if (!acc.all) { const need = s(MYQ.areaOf[s(g.k)]).toLowerCase(); if (need && !(areas.includes(need) && !areas.includes("-" + s(g.k)))) continue; }
      // 22 Dec 2026 (Tate: "fix this in my day so it goes somewhere useful"): Close the sale calls are one row per family, each opening that family's card
      const cl = s(g.k) === "close" && Array.isArray(g.cards) ? (g.cards as Row[]).filter((c) => s(c.n)) : [];
      if (cl.length) { cl.slice(0, 15).forEach((c) => add({ area: "Sales", stage: "Close the sale call", who: s(c.n) + (s(c.p) ? " (" + s(c.p) + ")" : ""), why: [s(c.d), s(c.s)].filter(Boolean).join(" · ").slice(0, 160), days: 0, href: "#close?fam=" + encodeURIComponent(s(c.n)), team: true, verb: "Call" }));
        if (cl.length > 15) add({ area: "Sales", stage: "Close the sale calls", who: (cl.length - 15) + " more families", why: s(g.why).slice(0, 160), days: 0, href: "#close", team: true, verb: "Open" });
        continue; }
      const names = ((g.names as string[]) || []).slice(0, 3).join(", "), n = Number(g.n);
      add({ area: "Members", stage: g.title || g.t || "My Day list", who: n + (n === 1 ? " family" : " families") + (names ? ": " + names + (n > 3 ? " and more" : "") : ""), why: s(g.why).slice(0, 160), days: 0, href: g.href && g.href !== "#" && g.href !== "#myday" ? g.href : (MYQ.href[s(g.k)] || "#today"), team: true, verb: MYQ.verb[s(g.k)] || "Open" });
    }
  });
  await step("mc", async () => { // hub mcWork_
    if (acc.instructor || (!acc.all && !areas.includes("cancellations") && !areas.includes("holds"))) return;
    (await tab("Membership changes", "Request ID")).filter((r) => /^signed/i.test(s(r["Status"]))).forEach((r) => add({ area: "Members", stage: "Membership change signed", who: s(r["Account holder"]) + (s(r["Students"]) ? " (" + s(r["Students"]) + ")" : ""),
      why: "Update EFC: " + s(r["Current membership"]) + " to " + s(r["New membership"]) + ", " + s(r["New price"]) + " " + s(r["Billing"]) + " from " + eeeDMMM(r["Starts"]) + ". Then tap Done in EFC on the family page.", days: myDays(r["Signed at"]) || 0, verb: "Open", famopen: s(r["Mobile"]) }));
  });
  await step("stock", async () => { // hub stockWork_
    if (acc.instructor || (!acc.all && !areas.includes("front desk"))) return;
    const ms = (v: unknown) => { const t = new Date(s(v)).getTime(); return isNaN(t) ? 0 : t; };
    const it = (await tab("Stock", "SKU")).filter((r) => s(r["SKU"]) && s(r["Active"]).toLowerCase() !== "no").map((r) => { const q: Record<string, number> = {}, c: Record<string, number> = {}; for (const l of STOCK_LOCS) { q[l] = Number(r[l]) || 0; c[l] = s(r[l + " counted"]) ? ms(r[l + " counted"]) : 0; } return { item: s(r["Item"]), opt: s(r["Option"]), reorder: Number(r["Reorder at"]) || 0, q, counted: c }; });
    for (const loc of STOCK_LOCS) {
      const low = it.filter((i) => i.counted[loc] && i.reorder > 0 && i.q[loc] <= i.reorder); if (!low.length) continue;
      const list = low.slice(0, 6).map((i) => i.item + (i.opt ? " " + i.opt : "") + " (" + i.q[loc] + ")").join(", ");
      add({ area: "Front desk", stage: "Low stock at " + loc, who: low.length + " item" + (low.length === 1 ? "" : "s"), why: list + (low.length > 6 ? " and " + (low.length - 6) + " more" : "") + ". Reorder or move stock across.", days: 0, verb: "Open", href: "#stock" });
    }
    if (acc.all) { const n = it.filter((i) => STOCK_LOCS.some((l) => !i.counted[l])).length; if (n) add({ area: "Front desk", stage: "Stock count needed", who: n + " item" + (n === 1 ? "" : "s"), why: "These have no count yet at Marrickville or Sydenham. Open Shop and stock, pick the location and tap Count.", days: 0, verb: "Open", href: "#stock" }); }
  });
  await step("refrewards", async () => { const RR = await import("./refreward.ts"); (await RR.forMyWork(first)).forEach(add); }); // 12 Dec 2026: referral gift cards (owner and the school's head instructor)
  let appr: Row[] = [];
  await step("approvals", async () => { appr = await deps.approvals(); });
  appr.forEach((a) => add({ area: a.area === "Cover" || a.area === "Leave" ? "Team" : "Members", stage: "Waiting on you: " + s(a.area).toLowerCase(), who: a.title, why: s(a.detail).slice(0, 160), days: Number(a.age) || 0, approval: true }));
  // hub mywork_: ticks (hidden for 3 days), working-day ages, rank order
  const wd = await workDays(first).catch(() => null), TK = await ticks(tab, first), tkCut = ymd(new Date(Date.now() - 2 * 864e5));
  const late: Row[] = [], today: Row[] = [], bottom: Row[] = [];
  for (const it of items) {
    const tk = TK[s(it.stage) + "|" + s(it.who)]; if (tk && tk >= tkCut) continue;
    const d = Number(it.days) || 0, nd = workDaysSince(wd, d); it.days = nd;
    it.due = wd ? (nd >= 2 ? nd + " shifts waiting" : nd === 1 ? "Since your last shift" : (d ? "Due this shift" : "Today")) : (nd >= 2 ? nd + " days waiting" : nd === 1 ? "Since yesterday" : "Today");
    const r = rank(it); it.rank = r; (r === 9 ? bottom : nd >= 2 ? late : today).push(it);
  }
  const srt = (x: Row, y: Row) => (Number(x.rank) - Number(y.rank)) || ((Number(y.days) || 0) - (Number(x.days) || 0));
  const groups = [{ label: "Overdue", items: late.sort(srt) }, { label: "Today", items: today.sort(srt) }, { label: "Cancellations and holds", items: bottom.sort(srt) }].map((g) => ({ ...g, count: g.items.length })).filter((g) => g.count);
  return { ok: true, name: me.name, approvals: appr.length, groups, total: items.length, native: true, timing: tm };
}
