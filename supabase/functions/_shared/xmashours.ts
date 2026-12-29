// 21 Dec 2026 (Tate: "For locations affected by closures e.g Sylvania and Sydenham today, let's sms those who regularly attend those days
// (especially Sylvania) with a link to the Xmas hours ... put something together and send me a test"): a text to the families who usually
// train on a day their school is closed over Christmas, with the link to the Christmas hours page (site/christmas/).
// Regulars = came (EFC attended / checked in) on that weekday at that school in at least 2 of the last 4 weeks. One text per mobile.
// Sending to families is OFF (XMAS_SMS_ON) until Mark has seen the exact text and link and said OK; until then only "send me a test" works.
import { sql } from "./amaos.ts";
import { efcGet, efcLoc } from "./efc.ts";
import { members, type Row, s, ymdNow } from "./checkday.ts";
import { sendSms, smsClean } from "./send.ts";

export const XMAS_SMS_ON = false; // Mark's OK first (CLAUDE.md: bulk sends and every family text)
// 21 Dec 2026 (Mark, via Tate: "just the affected schools, for those who regularly attend on that day"): sending on for these days only
export const XMAS_SEND_DAYS = ["2026-12-21"];
// 21 Dec 2026 (Tate): "if they train 2 days they shouldn't get 2 SMS; once they have gotten 1 they get skipped. Then an automation at 10 each day
// that a school is closed, excluding Marrickville's closed dates": one Christmas text per family for the whole break, Marrickville left out,
// sent by AMA OS at 10am Sydney on each closed day (XMAS_AUTO_ON). Every text is kept (cache xmassms_<day>_<mobile>) and shown in the panel.
export const XMAS_AUTO_ON = true;
const XMAS_NO_AUTO = ["12-25", "01-01"]; // 21 Dec 2026 (Tate: "skip christmas day, and nyd"): the Send button still works on those days
export const XMAS_SKIP_SCHOOLS = ["Marrickville"];
const sendOn = (ymd: string) => XMAS_SMS_ON || XMAS_AUTO_ON || XMAS_SEND_DAYS.includes(ymd);
export const XMAS_LINK = "https://ama-os.train-ama.com/christmas/";
// 21 Dec 2026: closed days per school, from the Christmas break emails families were sent (site/fammail/xmas26-<school>.html); full timetable back Mon 4 Jan
const CLOSED: Record<string, string[]> = {
  Sylvania: ["2026-12-21", "2026-12-26", "2026-12-28", "2026-12-30"],
  Sydenham: ["2026-12-21", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-28", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-26"],
  Concord: ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-01-26"],
  Auburn: ["2026-12-25", "2026-12-28", "2027-01-01"],
  Marrickville: ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-28", "2026-12-31", "2027-01-01", "2027-01-26"],
};
const SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
export function closedOn(ymd: string) { return SCHOOLS.filter((x) => (CLOSED[x] ?? []).includes(ymd) && !XMAS_SKIP_SCHOOLS.includes(x)); }
export const xmasLink = (school: string) => XMAS_LINK + school.toLowerCase() + "/";
const dayLabel = (ymd: string) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(ymd + "T12:00:00Z"));
const back = (ymd: string, n: number) => { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const mob = (v: unknown) => { let d = s(v).replace(/\D/g, ""); if (/^61\d{9}$/.test(d)) d = "0" + d.slice(2); if (/^4\d{8}$/.test(d)) d = "0" + d; return /^04\d{8}$/.test(d) ? d : ""; };
const firstOf = (v: unknown) => { const f = s(v).trim().split(/\s+/)[0] ?? ""; return /^[A-Za-z'-]{2,20}$/.test(f) ? f.charAt(0).toUpperCase() + f.slice(1).toLowerCase() : ""; };

export function xmasText(first: string, school: string, ymd: string, today: boolean) {
  return smsClean("Hi" + (first ? " " + first : "") + ", just a reminder that AMA " + school + " is closed " + (today ? "today" : "on " + dayLabel(ymd)) + " for the Christmas break. " +
    "Here are the Christmas hours for " + school + ", including the days it is open: " + xmasLink(school) + " Any questions, just reply to this message. Merry Christmas from the AMA team");
}

/** Members who usually train at a school on that weekday: attended in 2 or more of the last 4 same weekdays. */
async function regulars(school: string, ymd: string) {
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc, n = new Map<string, number>(), errs: string[] = [];
  await Promise.all([7, 14, 21, 28].map(async (k) => { const d = back(ymd, k), r = await efcGet(school, L + "/calendar/sessions/" + d + "/bookings");
    if (r.code !== 200) { errs.push(school + " " + d + ": EFC " + r.code); return; }
    const seen = new Set<string>(); for (const x of (Array.isArray(r.body) ? r.body as Row[] : [])) { if (x.status === "cancelled") continue; const mid = s((x.member as Row)?.id);
      if (mid && (x.attended || (x.checkIn as Row)?.status === "present")) seen.add(mid); }
    for (const m of seen) n.set(m, (n.get(m) ?? 0) + 1); }));
  return { ids: [...n].filter(([, c]) => c >= 2).map(([m]) => m), errs };
}

export async function xmasAudience(ymd: string) {
  const shut = closedOn(ymd), all = await members(), byId = new Map(all.map((m) => [s(m["Member ID"]), m])), fam = new Map<string, { mobile: string; first: string; school: string; kids: string[] }>(), errors: string[] = [], per: Record<string, number> = {};
  for (const sc of shut) { const r = await regulars(sc, ymd).catch((e) => ({ ids: [] as string[], errs: [sc + ": " + String((e as Error).message ?? e).slice(0, 80)] })); errors.push(...r.errs); per[sc] = 0;
    for (const id of r.ids) { const m = byId.get(id); if (!m) continue; const mobile = mob(m["Mobile"]); if (!mobile) continue; per[sc]++;
      const f = fam.get(mobile); if (f) { if (!f.kids.includes(s(m["Student"]))) f.kids.push(s(m["Student"])); continue; }
      fam.set(mobile, { mobile, first: firstOf(m["Parent"]) || "", school: sc, kids: [s(m["Student"])] }); } }
  const had = new Set((await sql`select key from ama_os.cache where key like 'xmassms_%'`).map((r) => s(r.key).split("_").pop()!)); // one text per family for the whole break
  const fresh = [...fam.values()].filter((f) => !had.has(f.mobile));
  return { ymd, closed: shut, families: fresh, already: fam.size - fresh.length, perSchool: per, errors };
}

export async function xmasSms(me: { name: string; email: string }, b: Row) {
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(s(b.date)) ? s(b.date) : ymdNow(), today = ymd === ymdNow(), op = s(b.op) || "preview";
  if (!closedOn(ymd).length && op !== "test") return { ok: true, ymd, closed: [], count: 0, sample: xmasText("Sarah", "Sylvania", ymd, today), on: sendOn(ymd), note: "Every school is open (or it's not a Christmas closure day) that day." };
  if (op === "test") { // to the signed-in staff member's own mobile only
    const r = await sql`select phone from ama_os.staff where lower(email) = lower(${me.email}) limit 1`, to = mob(r[0]?.phone);
    if (!to) return { ok: false, error: "No mobile on your AMA OS staff record." };
    const sc = closedOn(ymd).includes("Sylvania") ? "Sylvania" : closedOn(ymd)[0] ?? "Sylvania", text = xmasText(firstOf(me.name), sc, ymd, today), res = await sendSms(to, text);
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, '', 'staff', 'christmas hours text: test', ${sql.json({ to: to.slice(0, 4) + "..." + to.slice(-3), res, text } as never)})`;
    return { ok: res === "sent", result: res, text, to: to.slice(0, 4) + " ... " + to.slice(-3) };
  }
  if (op === "sent") { // 21 Dec 2026 (Tate: "keep track of people who already got it"): who was texted for this day
    const r = await sql`select data, at from ama_os.cache where key like ${"xmassms_" + ymd + "_%"} order by at`;
    return { ok: true, ymd, list: r.map((x) => { const d = x.data as Row; return { first: s(d.first), school: s(d.school), kids: (d.kids as string[]) ?? [], mobile: mob(d.mobile).replace(/^(\d{4})\d+(\d{3})$/, "$1 ... $2"), by: s(d.by), result: s(d.result) || "sent", at: x.at }; }) };
  }
  const a = await xmasAudience(ymd);
  if (op === "preview") return { ok: true, ymd, closed: a.closed, count: a.families.length, already: a.already, perSchool: a.perSchool, errors: a.errors, on: sendOn(ymd),
    sample: xmasText(a.families[0]?.first ?? "Sarah", a.families[0]?.school ?? a.closed[0], ymd, today), schools: a.families.reduce((o, f) => (o[f.school] = (o[f.school] ?? 0) + 1, o), {} as Record<string, number>) };
  if (op === "send") {
    if (!sendOn(ymd)) return { ok: false, error: "Sending to families is off until Mark has OK'd the exact text and link." };
    return await sendDay(ymd, me.name, a, today);
  }
  return { ok: false, error: "Unknown action" };
}

async function sendDay(ymd: string, by: string, a: Awaited<ReturnType<typeof xmasAudience>>, today: boolean) {
  {
    let sent = 0, skipped = 0, failed = 0;
    for (const f of a.families) { const k = "xmassms_" + ymd + "_" + f.mobile, done = await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ by, first: f.first, school: f.school, kids: f.kids, mobile: f.mobile } as never)}, now()) on conflict (key) do nothing returning key`;
      if (!done.length) { skipped++; continue; } const r = await sendSms(f.mobile, xmasText(f.first, f.school, ymd, today)); if (r === "sent") sent++; else failed++;
      await sql`update ama_os.cache set data = data || ${sql.json({ result: r } as never)} where key = ${k}`; }
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', 'staff', 'christmas hours text: sent', ${sql.json({ ymd, sent, skipped, failed, closed: a.closed } as never)})`;
    return { ok: true, sent, skipped: skipped + a.already, failed };
  }
}

// 29 Dec 2026 (Mark OK'd the text, via Tate: "send to all"): one text to every Concord family today only: no 6pm class. Runs on the same 15-minute timer;
// each mobile is claimed before it is texted (cache notice6pm_<day>_<mobile>), so nobody gets it twice, and nothing goes after 5:30pm or on another day.
export const C6_DAY = "2026-12-29";
export const c6Text = (first: string) => smsClean("Hi" + (first ? " " + first : "") + ", AMA Concord has no 6pm class today (Tuesday 29 December) due to our Christmas and New Year closures. Classes are on from 4pm to 6pm only. " +
  "Christmas opening hours: " + xmasLink("Concord") + " Any questions, just reply to this message. AMA team");
export const c6Open = (ymd: string, hhmm: string) => ymd === C6_DAY && hhmm >= "10:00" && hhmm < "17:30";
/** One per mobile among Concord's members: the parent's first name as EFC has it. */
export function c6List(all: (Row & { school?: string })[]) {
  const m = new Map<string, { mobile: string; first: string }>();
  for (const r of all) { if (r.school !== "Concord") continue; const mobile = mob(r["Mobile"]), f = s(r["Parent"]).trim().split(/\s+/)[0] ?? ""; if (!mobile || m.has(mobile)) continue;
    m.set(mobile, { mobile, first: /^[A-Za-z'-]{2,20}$/.test(f) ? f.charAt(0).toUpperCase() + f.slice(1) : "" }); }
  return [...m.values()];
}
async function c6Tick(hhmm: string) {
  if (!c6Open(ymdNow(), hhmm)) return null;
  if (!(await (await import("./msgcat.ts")).msgOn("xmas:family"))) return { skip: "switched off in Messages" };
  const L = c6List(await members()), stop = Date.now() + 90000; let sent = 0, failed = 0, had = 0;
  if (L.length > 150) return { skip: "more families than expected (" + L.length + ")" };
  for (const f of L) {
    if (Date.now() > stop) break; // the next timer run carries on
    const k = "notice6pm_" + C6_DAY + "_" + f.mobile;
    if (!(await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ first: f.first, result: "started" } as never)}, now()) on conflict (key) do nothing returning key`).length) { had++; continue; }
    const r = await sendSms(f.mobile, c6Text(f.first)).catch((e) => "failed - " + String(e).slice(0, 100)); if (r === "sent") sent++; else failed++;
    await sql`update ama_os.cache set data = data || ${sql.json({ result: r } as never)} where key = ${k}`;
  }
  if (sent || failed) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Tate (Mark OK)', '', 'staff', 'concord no 6pm class text: sent', ${sql.json({ day: C6_DAY, families: L.length, sent, failed, had, text: c6Text("") } as never)})`;
  return { families: L.length, sent, failed, had };
}

/** 10am Sydney on a closed day (not Marrickville's): text the regulars of the closed schools who haven't had a Christmas text yet. Timer: amaosxmassms (0152). */
export async function xmasTick() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const ymd = ymdNow(), hr = Number(p.hour);
  const c6 = await c6Tick(new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date())); if (c6) return { ok: true, concord6pm: c6 };
  if (!XMAS_AUTO_ON || hr !== 10 || !closedOn(ymd).length) return { ok: true, skip: "not 10am on a closed day", ymd, hr };
  if (!(await (await import("./msgcat.ts")).msgOn("xmas:family"))) return { ok: true, skip: "switched off in Messages", ymd };
  if (XMAS_NO_AUTO.includes(ymd.slice(5))) return { ok: true, skip: "no automatic text on Christmas Day or New Year's Day", ymd }; // 21 Dec 2026 (Tate)
  const won = await sql`insert into ama_os.cache (key, data, at) values (${"xmasauto_" + ymd}, '{}', now()) on conflict (key) do nothing returning key`;
  if (!won.length) return { ok: true, skip: "already ran today", ymd };
  const a = await xmasAudience(ymd);
  return { ymd, closed: a.closed, errors: a.errors, ...(await sendDay(ymd, "AMA OS (10am Christmas text)", a, true)) };
}
