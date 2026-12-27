// 27 Dec 2026 (Tate: "do the 13 hub timers"): new members' EFC billing (hub efcBillRun_). Every 15 minutes, for each family waiting on payment
// setup: are they in EFC, is a subscription set up, was the first payment taken? Once it is, they are moved to Enrolled in GHL (the same
// workflow as the office's "EFC payment confirmed" link). A problem still there after 24 hours is told once to Bianca and Busra, 9am to
// 7pm. Reads EFC only. Nothing is moved or sent until the automation efc_billing is AMA OS's.
import { AU } from "./au.ts";
import { sql } from "./amaos.ts";
import { chaseOpps, ghl } from "./ghl.ts";
import { efcGet, efcLoc, SCHOOLS } from "./efc.ts";
import { deliver, ghlPost, owns, staffTell } from "./send.ts";
import { claim, clockOf, DAY, err, HUB_LINK, load, m9, now$, queue, type Row, s, save, shift, ymd } from "./tick.ts";
import { tab } from "./wave1.ts";

const SETUP = /pending enrolment|joining form completed|manual billing/i, WORKFLOW = "774bd710-c102-491a-a296-48630386897c", SCHOOL_FIELD = "xM7ipPRLADGnUba0UWYP", STAFF = ["bianca", "busra"];
export const schoolOf = (v: unknown) => { const t = s(v); return /marrick/i.test(t) ? "Marrickville" : /concord/i.test(t) ? "Concord" : /syden/i.test(t) ? "Sydenham" : /auburn|west/i.test(t) ? "Auburn" : /sylvan/i.test(t) ? "Sylvania" : ""; };
export const howMany = (v: unknown) => { const t = s(v); return !t ? 0 : /^\d+$/.test(t) ? Number(t) : t.split(/\s*(?:,|&|\+|\band\b|\n)\s*/i).filter(Boolean).length; };
const nice = (d: string) => AU({ timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00Z")), money = (v: unknown) => { const n = Number(v || 0); return "$" + (n % 1 ? n.toFixed(2) : n); };
const names = (L: Row[]) => L.map((m) => s(m.firstName)).join(", ");
export type Member = Row & { _subs?: Row[]; _inv?: Row[]; _enr?: Row };
export type Level = "check" | "problem" | "wait" | "ok";
/** What the hub says about a family, from their EFC records. `want` is how many students were recommended. */
export function judge(mem: Member[], want: number, today: string, now = Date.now()): { level: Level; text: string } {
  const cut = now - 60 * DAY, subs: (Row & { _m: Member })[] = [];
  for (const m of mem) for (const x of m._subs ?? []) { const e = s(x.endDate).slice(0, 10); if (!x.cancelled && (!e || e >= today) && Date.parse(s(x.createdOn)) >= cut) subs.push({ ...x, _m: m }); }
  if (!mem.length) return { level: "problem", text: "Not in EFC yet. Add the family in EFC and set up billing." };
  if (!subs.length) return { level: "problem", text: "In EFC (" + names(mem) + ") but no new subscription yet. Set up billing in EFC." };
  const enrolled = mem.filter((m) => (Date.parse(s(m.createdOn)) >= cut || subs.some((x) => x._m === m)) && s(m._enr?.status || m.status) === "enrolled");
  const what = subs.map((x) => s(x.description) + ": " + money(x.firstPaymentAmount) + " then " + money(x.followingPaymentAmount) + "/" + s(x.frequency)).join("; "), ids = new Set(subs.map((x) => s(x.id)));
  const inv = mem.flatMap((m) => m._inv ?? []).filter((i) => !i.cancelled && ids.has(s(i.subscriptionId))).sort((a, b) => s(a.dateDue).localeCompare(s(b.dateDue)));
  const paid = inv.some((i) => Number(i.amountPaid) > 0), going = inv.some((i) => Number(i.amountPending) > 0 || Number(i.amountCharged) > 0), due = s(inv[0]?.dateDue || inv[0]?.dateScheduled).slice(0, 10), issues: string[] = [];
  if (want && enrolled.length < want) issues.push("only " + enrolled.length + " of " + want + " students enrolled in EFC" + (enrolled.length ? " (" + names(enrolled) + ")" : ""));
  const none = enrolled.filter((m) => Array.isArray(m._enr?.programmes) && !(m._enr!.programmes as unknown[]).length); if (none.length) issues.push("no programme on " + names(none) + "'s enrolment");
  let level: Level = "wait", text: string;
  if (paid || going) { level = "ok"; text = "EFC billing working: first payment " + (paid ? "paid" : "being collected") + " (" + what + ")."; }
  else if (due && due < shift(today, -2)) { level = "problem"; text = "First payment (" + nice(due) + ") has not been taken. Check the family signed the direct debit in EFC."; }
  else text = "Billing set up in EFC (" + what + "). First payment " + (due ? nice(due) : "date not set") + ". They are moved to Enrolled in GHL once EFC takes it.";
  return issues.length ? { level: "problem", text: text + " Fix in EFC: " + issues.join("; ") + "." } : { level, text };
}
export type Bill = { name: string; text: string; level: Level; since: number; at: number; texted: number; done: number };
/** The card's note for next time: when the problem started, and whether it has been told. */
export const carry = (prev: Bill | undefined, name: string, r: { level: Level; text: string }, now: number): Bill => ({ name, ...r, since: r.level === "problem" ? (prev?.level === "problem" && prev.since) || now : 0, at: now, texted: r.level === "problem" ? prev?.texted ?? 0 : 0, done: prev?.done ?? 0 });
/** For the Close the sale cards: AMA OS's notes once it does the check, else null (the hub's are used). */
export async function billNotes() { return await owns("efcbill") ? await load<Record<string, Bill>>("efc_bill") : null; }

async function family(school: string, mob: string): Promise<Member[]> {
  const L = "/version/1/locations/" + await efcLoc(school), get = async (p: string) => { const r = await efcGet(school, L + p); if (r.code !== 200 && r.code !== 404) throw new Error("EFC " + r.code); return r.body; };
  const mem = (((await get("/members/query?pageSize=20&search=" + mob)) as Row | null)?.records as Member[] ?? []).filter((m) => m9(m.telephoneMobile) === mob && !m.archived);
  for (const m of mem) { const [a, b, c] = await Promise.all(["/subscriptions", "/invoices", "/enrolment"].map((x) => get("/members/" + s(m.id) + x))); m._subs = Array.isArray(a) ? a as Row[] : []; m._inv = Array.isArray(b) ? b as Row[] : []; m._enr = (c ?? undefined) as Row | undefined; }
  return mem;
}
async function schoolField(cid: string) { const c = ((await ghl("/contacts/" + cid)).contact ?? {}) as Row; return schoolOf(((c.customFields ?? []) as Row[]).find((f) => f.id === SCHOOL_FIELD)?.value); }

/** Every 15 minutes. */
export async function billTick(o: { preview?: boolean } = {}): Promise<Row> {
  if (!o.preview) { if (!(await owns("efcbill"))) return { off: true }; if (!(await claim("efcbill_run", 13))) return { busy: true }; }
  const today = ymd(), now = Date.now(), h = clockOf().h, st = (await load<Record<string, Bill>>("efc_bill")) ?? {}, keep = new Set<string>(), out: Row[] = [];
  const [opps, recs, chase] = await Promise.all([chaseOpps(), tab("Recommendations", "Contact ID"), tab("Sales chase", "Opportunity ID", true)]), recBy = new Map(recs.map((r) => [s(r["Contact ID"]), r])), rows = new Map(chase.map((r) => [s(r["Opportunity ID"]), r]));
  const list = opps.filter((x) => SETUP.test(x.stage) && !/test/i.test(x.name) && !/^zz/i.test(x.name)), one = async (x: typeof list[number]) => {
    const key = "S:" + x.id, rec = recBy.get(x.cid), row = rows.get(key); keep.add(key);
    const mob = m9(x.phone); let school = schoolOf(rec?.["Location"]), r: { level: Level; text: string }; if (!school) school = await schoolField(x.cid).catch(() => "");
    if (!school || !mob || !SCHOOLS.includes(school)) r = { level: "check", text: !school ? "AMA OS could not tell which school they are at." : "No mobile on the GHL contact, so AMA OS cannot find them in EFC." };
    else try { r = judge(await family(school, mob), howMany(rec?.["Students"]), today, now); } catch (e) { r = { level: "check", text: st[key]?.text || "EFC did not answer (" + err(e) + ")." }; if (st[key]) { out.push({ name: x.name, level: st[key].level, text: "EFC did not answer" }); return; } } // a slow EFC never turns into a problem text
    if (o.preview) { out.push({ name: x.name, stage: x.stage, school, ...r }); return; }
    const b = carry(st[key], x.name, r, now), closed = !!s(row?.["Closed at"]) || !!s(row?.["Outcome"]);
    if (r.level === "ok" && !b.done && !closed) {
      const res = await deliver("efcbill:enrol:" + x.id, { flow: "efcbill", record: key, kind: "enrol", channel: "staff", to: x.cid, body: "Moved to Enrolled in GHL. " + r.text }, async () => { const w = await ghlPost("/contacts/" + x.cid + "/workflow/" + WORKFLOW, {}); return w.ok ? "sent to GHL" : "failed - GHL " + w.status; });
      if (/^sent|^already: sent/.test(res)) { b.done = now;
        if (row) await queue("Sales chase", "Opportunity ID", key, "set", { "Last action": "EFC billing confirmed - enrolled by AMA OS", "Last action at": now$(), "Last action by": "AMA OS", "Outcome": "Enrolled", "Closed at": now$() });
        await ghlPost("/contacts/" + x.cid + "/notes", { body: r.text + "\nAMA OS moved them to Enrolled (same as the office's EFC payment confirmed link).\n\n(AMA OS, EFC billing check)" });
        await queue("Activity log", "Staff", "AMA OS", "add", { When: now$(), Area: "Enrolments", Action: "Auto-enrolled (EFC billing working)", "Family / ref": x.name, Detail: r.text.slice(0, 300) });
        await sql`delete from ama_os.cache where key like 'hubdash%'`.catch(() => {});
      } else { b.level = "check"; b.text += " (Could not move them in GHL: " + res.slice(0, 80) + ")"; }
    }
    if (b.level === "problem" && !b.texted && !closed && now - b.since >= DAY && h >= 9 && h < 19) {
      const t = "EFC check: " + x.name + (school ? " (" + school + ")" : "") + ". " + b.text + " Sales chase in the hub: " + HUB_LINK;
      for (const n of STAFF) await staffTell("efcbill:" + x.id + ":" + b.since + ":" + n, "efcbill", key, "problem", n, t, "", { title: "EFC billing", now: true, url: "/#chase", tag: "staff-efcbill" }); b.texted = now;
    }
    st[key] = b; out.push({ name: x.name, level: b.level, text: b.text });
  };
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(one));
  if (!o.preview) { for (const k of Object.keys(st)) if (!keep.has(k) && (!st[k].done || st[k].at < now - 14 * DAY)) delete st[k]; await save("efc_bill", st); }
  return { ok: true, n: list.length, list: out };
}
