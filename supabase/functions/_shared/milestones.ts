// 18 Dec 2026 (Mark): "AMA OS should congratulate people once they've hit 100 lessons, 150 lessons, 200 lessons and so on".
// Every 30 minutes (timer 'amaosmilestones'): each enrolled member's total classes from EFC (the saved school pulls,
// efc_school_<school>, "Total classes"). When a member reaches a new 50 from 100 up, the family gets one congratulations
// text (9am to 7pm only), and staff see it in the milestones list to congratulate them in class.
// - Off until Mark approves the wording (cache key 'milestones_cfg' {on}). Owned by AMA OS only (the hub never sent these).
// - The first run only records where everyone is up to, so nobody already past 100 gets a late text.
import { sql } from "./amaos.ts";
import { sendSms } from "./send.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const TZ = "Australia/Sydney";
const first = (n: unknown) => s(n).split(/\s+/)[0] ?? "";
const cap = (w: string) => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
export const STEP = 50, FROM = 100;
export const milestoneOf = (tot: number) => tot >= FROM ? Math.floor(tot / STEP) * STEP : 0;

async function getKey<T>(k: string, d: T): Promise<T> { const r = await sql`select data from ama_os.cache where key = ${k}`; return r.length ? r[0].data as T : d; }
async function setKey(k: string, v: unknown) { await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(v as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }

/** The text, word for word (Mark approves before it is switched on). Adults (no separate parent) get the "you" version. */
export function msText(r: { student: string; parent: string; school: string; n: number }) {
  const st = cap(first(r.student)), pa = cap(first(r.parent)), self = !pa || pa.toLowerCase() === st.toLowerCase();
  return self
    ? "Hi " + st + ", congratulations on reaching " + r.n + " classes at AMA " + r.school + "! That's a huge effort and we're so proud of you. Keep it up and see you on the mats!"
    : "Hi " + pa + ", congratulations to " + st + " on reaching " + r.n + " classes at AMA " + r.school + "! That's a huge effort and we're so proud of them. Keep it up and see you on the mats!";
}

async function members() {
  const hit = await sql`select key, data from ama_os.cache where key like 'efc_school_%'`;
  const out: { id: string; school: string; student: string; parent: string; mobile: string; tot: number }[] = [];
  for (const h of hit) for (const r of ((h.data as { rows?: Row[] })?.rows ?? [])) {
    const id = s(r["Member ID"]), tot = Number(r["Total classes"]) || 0; if (!id) continue;
    out.push({ id, school: s(r["School"]), student: s(r["Student"]), parent: s(r["Parent"]), mobile: s(r["Mobile"]), tot });
  }
  return out;
}
const hourNow = () => +new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()) % 24;

/** Timer: record new milestones; text them while switched on and between 9am and 7pm. */
export async function msTick() {
  const cfg = await getKey("milestones_cfg", { on: false }), state = await getKey<Record<string, number>>("milestones_state", {}), seeded = Object.keys(state).length > 0;
  const M = await members(); if (M.length < 200) return { ok: true, skipped: "EFC pulls not saved yet", members: M.length };
  if (!seeded) { for (const m of M) state[m.id] = milestoneOf(m.tot); state._seeded = 1; await setKey("milestones_state", state); return { ok: true, seeded: M.length }; }
  const due = M.filter((m) => milestoneOf(m.tot) > (state[m.id] ?? 0));
  // a member new to the pulls (just enrolled or moved school) only starts being counted from here
  for (const m of M) if (!(m.id in state)) state[m.id] = milestoneOf(m.tot);
  if (cfg.on && !(await (await import("./msgcat.ts")).msgOn("milestones:family"))) cfg.on = false; // 22 Dec 2026: the Messages switch
  if (!cfg.on || !due.length) { await setKey("milestones_state", state); return { ok: true, on: cfg.on, due: cfg.on ? 0 : due.length }; }
  const h = hourNow(); if (h < 9 || h >= 19) { await setKey("milestones_state", state); return { ok: true, waiting: due.length }; }
  const log = await getKey<Row[]>("milestones_log", []); let sent = 0;
  for (const m of due) {
    const n = milestoneOf(m.tot), txt = msText({ ...m, n });
    const res = m.mobile ? await sendSms(m.mobile, txt).catch((e) => "failed - " + String(e).slice(0, 80)) : "not sent - no mobile";
    state[m.id] = n; if (/^sent/.test(res)) sent++;
    log.unshift({ at: new Date().toISOString(), id: m.id, school: m.school, student: m.student, n, result: res });
  }
  await setKey("milestones_state", state); await setKey("milestones_log", log.slice(0, 500));
  return { ok: true, sent, tried: due.length };
}

/** For Mark's preview and the staff list: the wording, who is due now, the recent ones and who is close. */
export async function msView() {
  const cfg = await getKey("milestones_cfg", { on: false }), state = await getKey<Record<string, number>>("milestones_state", {}), M = await members();
  const due = M.filter((m) => Object.keys(state).length && milestoneOf(m.tot) > (state[m.id] ?? milestoneOf(m.tot)));
  const close = M.filter((m) => m.tot >= FROM - 5 && (m.tot + 5) % STEP < 5 && m.tot % STEP !== 0).map((m) => ({ school: m.school, student: m.student, tot: m.tot, next: milestoneOf(m.tot + 5) }))
    .sort((a, b) => b.tot - a.tot).slice(0, 60);
  return { ok: true, on: !!cfg.on, seeded: Object.keys(state).length > 0, members: M.length,
    sample: [msText({ student: "Ava Smith", parent: "Sarah Smith", school: "Marrickville", n: 100 }), msText({ student: "John Citizen", parent: "", school: "Sydenham", n: 150 })],
    due: due.map((m) => ({ school: m.school, student: m.student, n: milestoneOf(m.tot), hasMobile: !!m.mobile })), close,
    recent: (await getKey<Row[]>("milestones_log", [])).slice(0, 50) };
}
export async function msSet(on: boolean) { const c = await getKey("milestones_cfg", { on: false }); await setKey("milestones_cfg", { ...c, on, at: new Date().toISOString() }); return { ok: true, on }; }
