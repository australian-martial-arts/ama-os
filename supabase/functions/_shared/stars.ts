// AMA Stars, the game (8 Dec 2026, Tate). Owned by AMA OS (migration 0029); it had never been switched on in the hub.
// - Every class earns stars at once: on a check-in tablet the moment the student signs in, and within 5 minutes when an
//   instructor marks them present in EFC (starsEfcTick). One class only ever earns once (ref class:<day>:<class>:<member>).
// - Students level up by their lifetime stars (spending never lowers a level), earn badges at class milestones (with bonus
//   stars) and a bonus for training every week for a run of weeks. Families spend their stars on rewards (staff redeem).
// - Stars expire expire_months after they were earned; rewards use the oldest stars first (as the hub planned it).
// - Nothing is given while it is off, and it cannot be switched on while the hub's own Stars is on (one owner).
import { sql } from "./amaos.ts";
import { dayAt, members, minsNow, type Row, s, TZ, ymdNow } from "./checkday.ts";
import { SCHOOLS } from "./efc.ts";

export const EARN_DEF: Record<string, number> = { cls: 1, grading: 15, party: 50, camp: 5, pno: 10, cgd: 10, referral: 100, review: 25, engage: 10 };
export const EARN_LABELS: Record<string, string> = { cls: "Each class", grading: "Each grading", party: "Hosting a birthday party", camp: "Each day of holiday camp",
  pno: "Each Parents' Night Out", cgd: "Coming to Community Growth Day", referral: "Each friend who joins (referral)", review: "Leaving a Google review",
  engage: "Engaging with us (social tag, helping at an event, feedback)" };
export const MANUAL: Record<string, string> = { grading: "Grading", referral: "Referral", party: "Party", camp: "Camp", pno: "Parents' Night Out", cgd: "Growth Day", review: "Review", engage: "Engage", other: "Other" };
export const REWARDS_DEF = [{ s: 150, t: "$10 pro shop voucher" }, { s: 300, t: "$25 pro shop voucher" }, { s: 400, t: "10% off a birthday party" }, { s: 600, t: "$50 pro shop voucher" }, { s: 1000, t: "Free birthday party" }];
export const GAME_DEF = {
  levels: [{ s: 0, t: "Rookie" }, { s: 20, t: "Fighter" }, { s: 50, t: "Warrior" }, { s: 100, t: "Champion" }, { s: 200, t: "Hero" }, { s: 400, t: "Legend" }, { s: 750, t: "Grand Master" }],
  badges: [{ n: 1, t: "First class", s: 0 }, { n: 10, t: "10 classes", s: 5 }, { n: 25, t: "25 classes", s: 10 }, { n: 50, t: "50 classes", s: 20 }, { n: 100, t: "100 classes", s: 40 },
    { n: 150, t: "150 classes", s: 50 }, { n: 200, t: "200 classes", s: 60 }, { n: 300, t: "300 classes", s: 80 }, { n: 500, t: "500 classes", s: 100 }],
  streak: { weeks: 4, bonus: 10 }, // every 4 weeks in a row with at least one class: +10
  board: false, // tablets show this week's top students at the school (first name and initial)
};
export type Cfg = { on: boolean; startedAt: string; earn: Record<string, number>; rewards: { s: number; t: string }[]; expireMonths: number; game: typeof GAME_DEF };

export const famKey = (m: unknown) => { const d = s(m).replace(/\D/g, ""); return d.length >= 9 ? d.slice(-9) : ""; };
const weekKey = (d: Date) => { // Monday of the week, in Sydney
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d), x = new Date(ymd + "T00:00:00Z"), dow = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - dow); return x.toISOString().slice(0, 10);
};

let cfgMemo: { at: number; c: Cfg } | null = null;
export async function starsCfg(fresh = false): Promise<Cfg> {
  if (!fresh && cfgMemo && Date.now() - cfgMemo.at < 30000) return cfgMemo.c;
  const r = (await sql`select is_on, started_at, earn, rewards, expire_months, game from ama_os.stars_settings where id = 1`)[0] ?? {};
  const g = (r.game ?? {}) as Partial<typeof GAME_DEF>;
  const c: Cfg = { on: !!r.is_on, startedAt: r.started_at ? new Date(r.started_at as string).toISOString() : "", earn: { ...EARN_DEF, ...(r.earn as Record<string, number> ?? {}) },
    rewards: Array.isArray(r.rewards) && (r.rewards as unknown[]).length ? r.rewards as { s: number; t: string }[] : REWARDS_DEF, expireMonths: Number(r.expire_months) || 12,
    game: { levels: g.levels?.length ? g.levels : GAME_DEF.levels, badges: g.badges?.length ? g.badges : GAME_DEF.badges, streak: { ...GAME_DEF.streak, ...(g.streak ?? {}) }, board: !!g.board } };
  cfgMemo = { at: Date.now(), c }; return c;
}
export const forgetCfg = () => { cfgMemo = null; };
/** Is the hub's own Stars switched on? (from AMA OS's saved copy of the hub's Stars settings) */
export async function hubStarsOn() {
  const c = await sql`select data from ama_os.cache where key like 'hub:%:stars:cfg' order by at desc limit 1`;
  return !!(c[0]?.data as { cfg?: { on?: boolean } })?.cfg?.on;
}

const levelOf = (cfg: Cfg, life: number) => {
  const L = [...cfg.game.levels].sort((a, b) => a.s - b.s); let i = 0; L.forEach((l, j) => { if (life >= l.s) i = j; });
  return { n: i + 1, t: L[i]?.t ?? "", at: L[i]?.s ?? 0, next: L[i + 1] ?? null };
};

/** A family's wallet: balance (expiry, oldest stars used first), stars earned in the last 12 months, the next reward. */
export async function famWallet(key: string, cfg?: Cfg) {
  cfg = cfg ?? await starsCfg();
  const rows = await sql`select at, stars from ama_os.stars_ledger where fam_key = ${key} and voided_at is null order by at`;
  const cut = new Date(); cut.setMonth(cut.getMonth() - cfg.expireMonths);
  let spent = rows.filter((x) => Number(x.stars) < 0).reduce((a, x) => a - Number(x.stars), 0), balance = 0, earned12 = 0; const yr = Date.now() - 365 * 864e5;
  for (const x of rows.filter((x) => Number(x.stars) > 0)) { let left = Number(x.stars); const use = Math.min(left, spent); left -= use; spent -= use; const at = new Date(x.at as string);
    if (at >= cut) balance += left; if (at.getTime() >= yr) earned12 += Number(x.stars); }
  const next = cfg.rewards.filter((r) => r.s > balance).sort((a, b) => a.s - b.s)[0] ?? null;
  return { balance, earned12, next, canHave: cfg.rewards.filter((r) => r.s <= balance) };
}

/** One student's game: lifetime stars, level, classes, badges, weekly streak. */
export async function studentGame(memberId: string, cfg?: Cfg) {
  cfg = cfg ?? await starsCfg();
  const rows = await sql`select at, source, stars from ama_os.stars_ledger where member_id = ${memberId} and voided_at is null and stars > 0`;
  const life = rows.reduce((a, x) => a + Number(x.stars), 0), cls = rows.filter((x) => x.source === "Class");
  const weeks = new Set(cls.map((x) => weekKey(new Date(x.at as string))));
  let streak = 0; const d = new Date(); if (!weeks.has(weekKey(d))) d.setUTCDate(d.getUTCDate() - 7); // this week still counts until it is over
  while (weeks.has(weekKey(d))) { streak++; d.setUTCDate(d.getUTCDate() - 7); }
  const badges = cfg.game.badges.filter((b) => cls.length >= b.n).map((b) => b.t), nextBadge = cfg.game.badges.filter((b) => cls.length < b.n).sort((a, b) => a.n - b.n)[0] ?? null;
  return { stars: life, level: levelOf(cfg, life), classes: cls.length, badges, nextBadge, streak, trainedThisWeek: weeks.has(weekKey(new Date())) };
}

async function give(r: { fam: string; family: string; mid: string | null; student: string; school: string; source: string; ref: string; stars: number; note: string; by: string }) {
  if (!r.fam || !r.stars) return false;
  const x = await sql`insert into ama_os.stars_ledger (fam_key, family, member_id, student, school, source, ref, stars, note, by_who)
    values (${r.fam}, ${r.family.slice(0, 80)}, ${r.mid}, ${r.student.slice(0, 80)}, ${r.school}, ${r.source}, ${r.ref}, ${r.stars}, ${r.note.slice(0, 200)}, ${r.by.slice(0, 80)})
    on conflict (ref) do nothing returning id`;
  return x.length > 0;
}

/** A student came to a class: give the class stars, and any badge or streak bonus it unlocks. Returns what happened (for the
    tablet's celebration), or null when Stars is off, the class has already earned, or the member has no family mobile. */
export async function classStar(m: Row & { school?: string }, c: { ymd: string; sessionId: string; className: string; school: string }, by: string) {
  const cfg = await starsCfg(); if (!cfg.on) return null;
  const mid = s(m["Member ID"]), fam = famKey(m["Mobile"]); if (!mid || !fam) return null;
  const base = { fam, family: s(m["Parent"]) || s(m["Student"]), mid, student: s(m["Student"]), school: c.school, by };
  const before = await studentGame(mid, cfg);
  const per = Math.max(0, Math.round(Number(cfg.earn.cls) || 0));
  if (!per || !(await give({ ...base, source: "Class", ref: "class:" + c.ymd + ":" + c.sessionId + ":" + mid, stars: per, note: c.className }))) return null;
  let earned = per; const unlocked: { t: string; s: number; kind: string }[] = [];
  const cls = before.classes + 1;
  for (const b of cfg.game.badges.filter((b) => b.n === cls)) { unlocked.push({ t: b.t, s: b.s, kind: "badge" }); if (b.s && await give({ ...base, source: "Badge", ref: "badge:" + mid + ":" + b.n, stars: b.s, note: b.t })) earned += b.s; }
  const after0 = await studentGame(mid, cfg), W = Math.max(0, Number(cfg.game.streak.weeks) || 0), bonus = Math.max(0, Number(cfg.game.streak.bonus) || 0);
  if (W && bonus && !before.trainedThisWeek && after0.streak > 0 && after0.streak % W === 0) {
    if (await give({ ...base, source: "Streak", ref: "streak:" + mid + ":" + weekKey(new Date()), stars: bonus, note: after0.streak + " weeks in a row" })) { earned += bonus; unlocked.push({ t: after0.streak + " weeks in a row", s: bonus, kind: "streak" }); }
  }
  const after = await studentGame(mid, cfg), wallet = await famWallet(fam, cfg);
  return { earned, unlocked, levelUp: after.level.n > before.level.n ? after.level : null, game: after, wallet };
}
/** A sign-in was taken out: take its class stars back (kept, marked voided). Badges and streaks already given stay. */
export async function voidClassStar(ymd: string, sessionId: string, mid: string, by: string) {
  await sql`update ama_os.stars_ledger set voided_at = now(), voided_by = ${by} where ref = ${"class:" + ymd + ":" + sessionId + ":" + mid} and voided_at is null`;
}

/** Every 5 minutes: anyone marked present in EFC today who hasn't had their class stars yet gets them (tablet or not). */
export async function starsEfcTick() {
  const cfg = await starsCfg(true); if (!cfg.on) return { stars: "off" };
  const now = minsNow(); if (now < 6 * 60 || now > 22 * 60) return { stars: "closed" }; // classes run 6am to 10pm
  const ymd = ymdNow(), byId = new Map((await members()).map((m) => [s(m["Member ID"]), m]));
  const have = new Set((await sql`select ref from ama_os.stars_ledger where source = 'Class' and ref like ${"class:" + ymd + ":%"}`).map((r) => s(r.ref)));
  let given = 0, missing = 0; const errors: string[] = [];
  for (const school of SCHOOLS) {
    try {
      const day = await dayAt(school);
      if (day.error) { errors.push(school); continue; }
      for (const c of day.classes) for (const [mid, present] of Object.entries(day.booked[s(c.id)] ?? {})) {
        if (!present || have.has("class:" + ymd + ":" + s(c.id) + ":" + mid)) continue;
        const m = byId.get(mid); if (!m) { missing++; continue; }
        if (await classStar(m, { ymd, sessionId: s(c.id), className: s(c.name), school }, "EFC attendance")) given++;
      }
    } catch (e) { errors.push(school + ": " + String((e as Error).message ?? e).slice(0, 80)); }
  }
  return { stars: { given, missing, errors } };
}

/** This week's top students at a school (first name and initial only), for the tablets when the board is on. */
export async function weekBoard(school: string) {
  const r = await sql`select member_id, max(student) as student, sum(stars)::int as n from ama_os.stars_ledger
    where school = ${school} and voided_at is null and stars > 0 and member_id is not null and at >= date_trunc('week', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney'
    group by member_id order by n desc, max(at) limit 5`;
  return r.map((x) => { const p = s(x.student).trim().split(/\s+/); return { name: p[0] + (p.length > 1 ? " " + p[p.length - 1][0] + "." : ""), stars: Number(x.n) }; });
}

/** Staff: award stars by hand, or spend them on a reward. */
export async function manualStars(fam: string, family: string, src: string, n: number, note: string, by: string, mid = "", student = "") {
  return give({ fam, family, mid: mid || null, student, school: "", source: MANUAL[src] ?? "Other", ref: "manual:" + crypto.randomUUID(), stars: n, note, by });
}
/** 9 Dec 2026 (Tate): stars from the Member Hub game. Only while AMA Stars is on; at most `cap` a week for each child
 *  (Monday to Sunday, Sydney time) so real training stays the main way to earn; each ref is given once. */
export async function gameStars(m: { fam: string; family: string; mid: string; student: string; school: string }, ref: string, n: number, note: string, cap = 3) {
  const cfg = await starsCfg(); if (!cfg.on || !m.fam || !m.mid || n <= 0) return 0;
  const wk = await sql`select coalesce(sum(stars), 0)::int as n from ama_os.stars_ledger where member_id = ${m.mid} and source = 'Game' and voided_at is null
    and at >= date_trunc('week', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney'`;
  const give_ = Math.min(n, Math.max(0, cap - Number(wk[0].n))); if (!give_) return 0;
  return (await give({ fam: m.fam, family: m.family, mid: m.mid, student: m.student, school: m.school, source: "Game", ref, stars: give_, note, by: "Member Hub game" })) ? give_ : 0;
}
export async function redeem(fam: string, family: string, reward: { s: number; t: string }, note: string, by: string) {
  const w = await famWallet(fam); if (w.balance < reward.s) return { ok: false, error: "They have " + w.balance + " stars; this reward needs " + reward.s + "." };
  await give({ fam, family, mid: null, student: "", school: "", source: "Reward", ref: "reward:" + crypto.randomUUID(), stars: -reward.s, note: reward.t + (note ? " (" + note + ")" : ""), by });
  return { ok: true };
}
