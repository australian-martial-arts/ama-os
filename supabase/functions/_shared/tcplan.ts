// 11 Dec 2026 (Mark: "keep going"): the hub's after-trial check reminders (sendTrialChecks, every 5 minutes) worked out by AMA OS.
// For each school with trials today that still have no update: who gets the reminder (the day's list per school, plus anyone the
// hub's COVER texts added), when (a school's fixed time, else 30 minutes after its last trial ends), and the words. BJJ trials also go
// to the BJJ coaches. SHADOW: nothing is sent; each run records what it would send and when (cache 'tcplan_shadow'), to check against
// what the hub sends. Once it matches, AMA OS sends these as AMA OS alerts (a text only for anyone without alerts on) and the hub stops.
import { canSend, sql } from "./amaos.ts";
import { tab } from "./wave1.ts";
import { hubSetting } from "./deputy.ts";
import { sydMidnight } from "./ghl.ts";

const TZ = "Australia/Sydney";
const TO: Record<string, Record<string, string[]>> = { // hub TRIALCHECK_TO
  Mon: { Marrickville: ["Mady"], Sydenham: ["Busra"], Auburn: ["Bianca"], Sylvania: ["Phu"] },
  Tue: { Concord: ["Mady"], Marrickville: ["Bianca"], Sydenham: ["Phu"], Sylvania: ["Phu"] },
  Wed: { Marrickville: ["Mady"], Sydenham: ["Tate"], Sylvania: ["Phu"] },
  Thu: { Concord: ["Mady"], Marrickville: ["Sarah"], Sydenham: ["Phu"], Sylvania: ["Phu"] },
  Fri: { Auburn: ["Bianca"], Marrickville: ["Tate"], Concord: ["Mady"], Sylvania: ["Phu"] },
  Sat: { Marrickville: ["Tate"], Sylvania: ["Phu"] },
  Sun: { Marrickville: ["Bianca"], Sylvania: ["Phu"] },
};
const SEND_AT: Record<string, string | Record<string, string>> = { Marrickville: "19:30", Concord: "18:40", Auburn: { Mon: "20:00", Fri: "20:00" } }; // hub TRIALCHECK.sendAt
const FALLBACK = ["mady", "sarah"]; // 22 Dec 2026: who gets a school's reminder when nobody is rostered or listed there
const AFTER_MIN = 30, LATEST_HOUR = 21, LOCS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
const BJJ_CALS = ["nmSCcgCDxpEYQSfjW4sz", "RTM9Q14QQ8sYq0ZpBHqZ", "2njMoeXsanUECo6EDLRl", "7NKMcTG0Z1h9rad8qXFH", "LvqZyE6tdfYTFwvjDFsZ", "gkGSbfUcjH5ORxPvt6d8"], BJJ_COACHES = ["martyn", "oscar"];
const ymd = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms));
const dow = (ms: number) => new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short" }).format(new Date(ms)).slice(0, 3);
const s = (v: unknown) => String(v ?? "");

export async function tcPlan(now = Date.now()) {
  const date = ymd(now), day = dow(now), sod = sydMidnight(date), end = sod + 864e5;
  const tl = await sql`select data from ama_os.cache where key = 'trials_live'`;
  const all = ((tl[0]?.data ?? {}) as { trials?: Record<string, unknown>[] }).trials ?? [];
  const staff = (await tab("Hub staff", "Mobile")).filter((r) => !/false|no/i.test(s(r["Active"]))).map((r) => ({ name: s(r["Name"]).trim(), first: s(r["Name"]).trim().toLowerCase().split(/\s+/)[0] }));
  const covers = await hubSetting(tab as never, "tc_cover").catch(() => ({} as Record<string, unknown>));
  const useRoster = ((await sql`select value from ama_os.settings where key = 'tc_to_roster'`)[0]?.value ?? "") === "on";
  const plan: Record<string, unknown>[] = [];
  for (const loc of LOCS) {
    const today = all.filter((t) => !t.walkin && !t.promo && s(t.loc) === loc && Number(t.t) >= sod && Number(t.t) < end);
    if (!today.length) continue;
    const ev = today.filter((t) => !s(t.status) || s(t.status) === "No update"); // the hub's tcStatus_ with isPast false
    if (!ev.length) { plan.push({ loc, n: 0, allDone: today.length }); continue; }
    const endOf = (t: Record<string, unknown>) => { const st = Number(t.t), f = Number(t.end) || NaN; return isNaN(f) || f < st ? st + 45 * 60000 : f; };
    const lastEnd = Math.max(...today.map(endOf));
    let fixed = SEND_AT[loc]; if (fixed && typeof fixed === "object") fixed = (fixed as Record<string, string>)[day];
    const fm = s(fixed).match(/^(\d{1,2}):(\d{2})$/), dueAt = fm ? sod + (+fm[1] * 60 + +fm[2]) * 60000 : lastEnd + AFTER_MIN * 60000;
    const names = (TO[day]?.[loc] ?? []).map((n) => n.toLowerCase()).concat(((covers[date + "|" + loc] ?? []) as string[]).map((n) => String(n).toLowerCase()));
    let to = staff.filter((p) => names.includes(p.first)).map((p) => p.name);
    // 12 Dec 2026: option (setting tc_to_roster = on, Mark's OK): whoever Matside has in that school's Admin area today, plus any COVER names;
    // the fixed list only if nobody is in Admin there. Shown as rosterTo either way, to compare.
    const { rosteredUnitsAt } = await import("./clockin.ts");
    const adm = (await rosteredUnitsAt(loc, date, undefined, "matside").catch(() => [])).filter((p) => /admin/i.test(p.unit)).map((p) => p.first.toLowerCase());
    const coverN = ((covers[date + "|" + loc] ?? []) as string[]).map((n) => String(n).toLowerCase());
    const rosterTo = adm.length ? staff.filter((p) => adm.includes(p.first) || coverN.includes(p.first)).map((p) => p.name) : to;
    if (useRoster) to = rosterTo;
    if (!to.length) to = staff.filter((p) => FALLBACK.includes(p.first)).map((p) => p.name); // 22 Dec 2026 (Mark, trial audit): a school with nobody listed that day still gets its reminder (it was skipped)
    plan.push({ loc, n: ev.length, dueAt, to, rosterTo, text: "AMA " + loc + ": thanks for running today's trials. Please fill in the after-trial check for the " + ev.length + (ev.length === 1 ? " trial" : " trials") + " (attended or absent, plus any notes). Takes 2 minutes: https://ama-os.train-ama.com" });
    const bj = ev.filter((t) => BJJ_CALS.includes(s(t.cal)));
    if (bj.length) plan.push({ loc, key: loc + "-bjj", n: bj.length, dueAt: Math.max(...bj.map(endOf)) + AFTER_MIN * 60000, to: staff.filter((p) => BJJ_COACHES.includes(p.first)).map((p) => p.name), alert: true,
      text: "AMA " + loc + " BJJ: thanks for running today's trials. Please fill in the after-trial check for the " + bj.length + (bj.length === 1 ? " trial" : " trials") + " (attended or absent, plus any notes). Takes 2 minutes: https://ama-os.train-ama.com" });
  }
  return { date, plan };
}

/** Every run (shadow): note each school's reminder the first time it falls due (between 9am and 9pm), once a day. Sends nothing. */
export async function tcTick(now = Date.now()) {
  const hr = Number(new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date(now))) % 24;
  if (hr >= LATEST_HOUR || hr < 9) return [];
  const { date, plan } = await tcPlan(now), done: string[] = [];
  const prev = await sql`select data from ama_os.cache where key = 'tcplan_shadow'`;
  const log = ((prev[0]?.data ?? []) as Record<string, unknown>[]).filter((x) => s(x.date) >= ymd(now - 7 * 864e5));
  for (const p of plan) {
    const key = s(p.key || p.loc); if (!p.n || now < Number(p.dueAt) || !(p.to as string[]).length) continue;
    if (log.some((x) => x.date === date && x.key === key)) continue;
    log.push({ date, key, at: now, n: p.n, to: p.to, text: p.text }); done.push(key);
    // 12 Dec 2026: once AMA OS owns the after-trial check reminders (Automations), it sends them: an AMA OS alert, a text without alerts
    if (await canSend("trial_checks") && await (await import("./msgcat.ts")).msgOn("tccheck:staff")) {
      const { notify } = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts"), to = (p.to as string[]).map((x) => String(x).toLowerCase());
      const r = await notify(to, { title: "After-trial check", body: String(p.text), url: "/", tag: "staff-trialcheck" }).catch(() => ({ sent: [] as string[] }));
      const got = new Set(((r as { sent?: string[] }).sent ?? []).map((x) => x.toLowerCase()));
      for (const q of to) if (!got.has(q)) { const m = await staffMobile(q); if (m) await sendSms(m, String(p.text)).catch(() => ""); }
      (log[log.length - 1] as Record<string, unknown>).sent = true;
    }
  }
  if (done.length) await sql`insert into ama_os.cache (key, data, at) values ('tcplan_shadow', ${sql.json(log as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return done;
}

/** 22 Dec 2026 (Mark, trial audit): the next morning at 9:30, a school whose trials yesterday still have no report gets one more
 *  reminder, to the same people plus Mady and Sarah. OFF until Mark OKs the words (setting tc_morning = on); until then each one is noted
 *  in cache 'tcmorning_shadow' as "would send". */
export const morningText = (loc: string, n: number, dayName: string) => "AMA " + loc + ": " + n + (n === 1 ? " trial" : " trials") + " from " + dayName + " still need the after-trial check (attended or absent). Families can't be followed up until it's done. Please fill it in this morning: https://ama-os.train-ama.com";
export async function tcMorning(now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const m = Number(p.hour) * 60 + Number(p.minute); if (m < 570 || m > 720) return [];
  const date = ymd(now), key = "tcmorning_" + date; if ((await sql`select 1 from ama_os.cache where key = ${key}`).length) return [];
  const y = ymd(now - 864e5), yName = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "long" }).format(new Date(now - 864e5));
  const plan = (await tcPlan(sydMidnight(y) + 20 * 3600e3)).plan.filter((x) => Number(x.n) > 0 && !x.key);
  const on = ((await sql`select value from ama_os.settings where key = 'tc_morning'`)[0]?.value ?? "") === "on" && await (await import("./msgcat.ts")).msgOn("tcmorning:staff");
  const staff = (await tab("Hub staff", "Mobile")).filter((r) => !/false|no/i.test(s(r["Active"]))).map((r) => s(r["Name"]).trim());
  const out: Record<string, unknown>[] = [];
  for (const x of plan) { const to = [...new Set([...(x.to as string[]), ...staff.filter((n) => FALLBACK.includes(n.toLowerCase().split(/\s+/)[0]))])], text = morningText(s(x.loc), Number(x.n), yName);
    out.push({ loc: x.loc, n: x.n, to, text, sent: on });
    if (on) { const { notify } = await import("./push.ts"), { sendSms, staffMobile } = await import("./send.ts"), low = to.map((n) => n.toLowerCase());
      const r = await notify(low, { title: "After-trial check", body: text, url: "/", tag: "staff-trialcheck" }).catch(() => ({ sent: [] as string[] }));
      const got = new Set(((r as { sent?: string[] }).sent ?? []).map((q) => q.toLowerCase())); for (const q of low) if (!got.has(q)) { const mo = await staffMobile(q); if (mo) await sendSms(mo, text).catch(() => ""); } } }
  await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json(out as never)}, now()) on conflict (key) do nothing`;
  return out.map((o) => s(o.loc) + (on ? " sent" : " would send"));
}
