// amaos-checkin: the class check-in tablets (8 Dec 2026, Tate; from the Toolkit's check-in mock-up).
// Tablet actions (no sign-in): a tablet is connected once with a 6-digit code made in AMA OS, then sends its device key with
//   every call (only its hash is stored). Students type 2+ letters of their name, tap their name, tap their classes.
//   Classes and who is already in come from EFC (today's timetable and bookings for the tablet's school).
// Practice mode (default for every school): sign-ins are recorded in AMA OS only. With EFC booking switched on for the school
//   (admins, after Mark's OK), each sign-in is also booked into the EFC class and marked present (Live attendance's own step).
// Staff actions (signed in to AMA OS, screen permission s.ckadmin): make a connect code, list and disconnect tablets, today's
//   sign-ins, the staff PIN; EFC booking on/off needs admin.
// Deployed with --no-verify-jwt. Uses the ama_os_app login only.
import { ldMoves, ldSplit } from "../_shared/lddouble.ts";
import { msgFor, msgList, msgOk, msgSet } from "../_shared/dblmsg.ts";
import { can, cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";
import { clientIp, hitLimit } from "../_shared/seclimit.ts";
import { efcCanWrite, efcGet, efcLoc, SCHOOLS } from "../_shared/efc.ts";
import { subsUps } from "../_shared/efcatt.ts";
import { dayAt, groupsOf, members, mins, minsNow, type Row, s, ymdNow } from "../_shared/checkday.ts";
import { liveAdd } from "../_shared/liveatt.ts";
import { tab } from "../_shared/wave1.ts";
import { campDaysAhead, campOpen, campOutNow, evAct, evDash, evDetails, evIn, evJoin, evOnlyNow, evOutSelf, evRules, evSearch, evStay, evStudent, mask } from "../_shared/eventck.ts";
import { clock, clockButtons, clockRes, clockFor, clockList, managerRows, staffNameHit, staffOnNow } from "../_shared/clockin.ts";
import { cached, promoToday, trialsToday } from "../_shared/ghl.ts";
import { dropDblSub, notify, pushPublicKey, saveDblSub } from "../_shared/push.ts";
import { classStar, famKey, famWallet, starsCfg, studentGame, voidClassStar, weekBoard } from "../_shared/stars.ts";

// 9 Dec 2026 (Tate): modelled on the EFC kiosk AMA uses now: a student can pre-check in to any of today's classes, up to
// closeAfter minutes after it starts; a class marked "booking" (a grading, unless staff set it otherwise) says "Booking required"
// at the kiosk and staff check those in. The rules are changed in AMA OS (Check-in tablets), kept on the settings row for '*'.
// 19 Dec 2026 (Tate): seconds since midnight in Sydney, so the Double class countdown can show m:ss
const secsNow = () => { const [h, m, x] = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number); return h * 3600 + m * 60 + x; };
const RULES_DEF = { closeAfter: 15, staffMinutes: 3, clearAfter: 20, idleAfter: 45, offlineHours: 2, offlineNames: true, newHere: true, clockAll: true, promoIn: false, clockApp: "deputy", ldPush: true, trialIn: false, trialCallMins: 15 }; // 9 Dec 2026 (Tate): every staff member can clock in on the tablets
type Rules = typeof RULES_DEF & { classes: Record<string, string> };
const KINDS = ["open", "booking", "hidden"];
const isGrading = (name: unknown) => /grading/i.test(s(name));
const classKey = (name: unknown) => s(name).toLowerCase().replace(/\s+/g, " ").trim().slice(0, 120);
const between = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== "" && v !== null ? Math.max(lo, Math.min(hi, n)) : d; };
function cleanRules(x: unknown): Rules {
  const r = (x && typeof x === "object" ? x : {}) as Row, cls = (r.classes && typeof r.classes === "object" ? r.classes : {}) as Row;
  return { closeAfter: between(r.closeAfter, 0, 120, RULES_DEF.closeAfter), staffMinutes: between(r.staffMinutes, 1, 30, RULES_DEF.staffMinutes),
    clearAfter: between(r.clearAfter, 5, 120, RULES_DEF.clearAfter), idleAfter: between(r.idleAfter, 15, 300, RULES_DEF.idleAfter),
    offlineHours: between(r.offlineHours, 0, 12, RULES_DEF.offlineHours), offlineNames: r.offlineNames === undefined ? RULES_DEF.offlineNames : !!r.offlineNames,
    newHere: r.newHere === undefined ? RULES_DEF.newHere : !!r.newHere, clockAll: r.clockAll === undefined ? RULES_DEF.clockAll : !!r.clockAll, promoIn: !!r.promoIn, trialIn: !!r.trialIn, trialCallMins: between(r.trialCallMins, 5, 60, RULES_DEF.trialCallMins), ldPush: r.ldPush === undefined ? RULES_DEF.ldPush : !!r.ldPush, clockApp: s(r.clockApp) === "matside" ? "matside" : "deputy",
    classes: Object.fromEntries(Object.entries(cls).map(([k, v]) => [classKey(k), s(v)]).filter(([k, v]) => k && KINDS.includes(v)).slice(0, 300)) };
}
const kindOf = (name: unknown, r: Rules) => r.classes[classKey(name)] ?? (isGrading(name) ? "booking" : "open");
const nameKey = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

function newToken(n = 24) { const b = new Uint8Array(n); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function newCode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 1000000).padStart(6, "0"); }

/** 20 Dec 2026 (Tate: "for check in tablets, family program is for dragons program and above"): Family classes are for students in
 *  Dragons or an older group (Ninjas, Teens, Adults, Kung Fu, BJJ...), never Little Dragons or Mini Dragons only. */
const familyOk = (groups: string[]) => groups.some((g) => !/^(little|mini) dragons?$/i.test(g.trim()));
/** Does this class suit this student? By their EFC groups against the class name (Little/Mini Dragons only see their own). */
function fits(groups: string[], className: string) {
  const c = className.toLowerCase().replace(/['\u2019]/g, ""); // "Master's Club" -> "masters club"
  if (/grading/.test(c)) return false; // gradings are booked separately
  const has = (re: RegExp) => groups.some((g) => re.test(g));
  // 13 Dec 2026 (Tate): add-on clubs only for students who have them; Kung Fu and BJJ classes only for those styles
  if (/masters club/.test(c)) return has(/^masters? club$/i);
  if (/black belt club/.test(c)) return has(/^black belt club$/i);
  if (/kung fu|cubs|tigers|falcons/.test(c)) { const named = ["cubs", "tigers", "falcons"].filter((k) => c.includes(k));
    return named.length ? named.some((k) => has(new RegExp("^" + k + "$", "i"))) || (/adults/.test(c) && has(/kung fu/i)) : has(/^(cubs|tigers|falcons)$|kung fu/i); }
  if (/bjj|jiu/.test(c)) return has(/bjj|jiu/i);
  if (/family/.test(c)) return familyOk(groups);
  return groups.some((g) => { const w = g.toLowerCase();
    if (w === "dragons") return /\bdragons?\b/.test(c.replace(/(little|mini) dragons?/g, ""));
    return c.includes(w.replace(/s$/, "")); });
}
const pnorm = (x: unknown) => s(x).toLowerCase().replace(/['\u2019]/g, "").replace(/\s+/g, " ").trim();
type Who = { progs: Set<string>; dan: number; gender: string };
const DAN: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9 };
/** "Black Belt: Third Dan Level 2" -> 3, "3rd Dan" -> 3, anything else 0. */
// 19 Dec 2026 (Tate: "have the iPad also show what belt they are"): belt by Member ID, from the hub's Grading EFC tab,
// with a newer pass from the Toolkit's grading (ama_os.grading_new_belts) winning, as on the student card. Kept 5 minutes.
let BELTS: { at: number; m: Record<string, string> } = { at: 0, m: {} };
async function beltMap(): Promise<Record<string, string>> {
  if (Date.now() - BELTS.at < 300000) return BELTS.m;
  const [g, nb] = await Promise.all([tab("Grading EFC", "_none").catch(() => [] as Row[]), import("../_shared/newbelts.ts").then((N) => N.latestBelt()).catch(() => ({} as Record<string, { belt: string; date: string }>))]);
  const ymd = (v: unknown) => { const x = s(v), m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x) ?? null; if (m) return m[0]; const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(x); return d ? d[3] + "-" + d[2].padStart(2, "0") + "-" + d[1].padStart(2, "0") : ""; };
  const m: Record<string, string> = {}, gd: Record<string, string> = {};
  for (const r of g as Row[]) { const id = s(r["Member ID"]).trim(), b = s(r["Belt"]).replace(/ Belt$/i, "").trim(); if (id && b) { m[id] = b; gd[id] = ymd(r["Promoted"]); } }
  for (const [id, b] of Object.entries(nb)) { if (id.includes("|") || !b.belt || !b.date || (gd[id] && gd[id] > b.date)) continue; m[id] = b.belt.replace(/ Belt$/i, "").trim(); }
  BELTS = { at: Date.now(), m }; return m;
}
const danOf = (belt: string) => { const t = belt.toLowerCase(), w = /(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth) dan/.exec(t), n = /(\d)(?:st|nd|rd|th)? dan/.exec(t);
  return /cho dan bo|probationary/.test(t) ? 0 : w ? DAN[w[1]] : n ? Number(n[1]) : 0; };
/** The EFC programmes a student is enrolled in, their highest Dan and their gender (cached an hour), or null when EFC can't say
 *  (then class names decide). */
// 13 Dec 2026 (Tate): keep work going after the answer is sent (warming EFC lookups), where the runtime allows it
const later = (p: Promise<unknown>) => { const w = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (x: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil; p.catch(() => {}); if (w) w(p); };
/** whoOf, but never more than ms: a slow EFC answers the next tap from the cache instead (class names decide this time). */
async function whoQuick(m: Row, school: string, ms = 1200): Promise<Who | null> {
  const p = whoOf(m, school); later(p);
  return await Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}
async function whoOf(m: Row, school: string): Promise<Who | null> {
  const id = s(m["Member ID"]); if (!id) return null; const sc = s(m.school) || school;
  try {
    const w = await cached("efc_who_" + id, 3600, async () => {
      const base = "/version/1/locations/" + await efcLoc(sc) + "/members/" + encodeURIComponent(id);
      const [en, me] = await Promise.all([efcGet(sc, base + "/enrolment"), efcGet(sc, base)]);
      if (en.code !== 200) throw new Error("EFC " + en.code);
      const ps = (((en.body as Row)?.programmes ?? []) as Row[]);
      return { progs: ps.map((p) => pnorm(p.name)).filter(Boolean), dan: Math.max(0, ...ps.map((p) => danOf(s((p.grade as Row)?.name)))),
        gender: me.code === 200 ? s((me.body as Row)?.gender ?? ((me.body as Row)?.member as Row)?.gender).toLowerCase() : "" };
    });
    return w.progs.length ? { progs: new Set(w.progs), dan: w.dan, gender: w.gender } : null;
  } catch { return null; }
}
/** Can this student do this class? Its EFC programme when both are known, then their group within Taekwondo and Kung Fu. */
function allowed(c: Row, groups: string[], who: Who | null) {
  const name = s(c.name), cp = pnorm(c.prog), n = pnorm(name);
  if (/grading/.test(n)) return false;
  // 13 Dec 2026 (Mark, via Tate): Women's Only is not for male students; 3rd Dan Prep is for 3rd Dan and above
  if (/women?s only|ladies/.test(n) && who?.gender === "male") return false;
  const needDan = /(\d)(?:st|nd|rd|th) dan prep|(first|second|third|fourth|fifth) dan prep/.exec(n);
  if (needDan) return !!who && who.dan >= (needDan[1] ? Number(needDan[1]) : DAN[needDan[2]]);
  if (/family/.test(n) && (!familyOk(groups) || (who && ![...who.progs].some((p) => !/^(little|mini) dragons?$/.test(p))))) return false; // then the usual checks
  if (!who || !cp) return fits(groups, name);
  const progs = who.progs;
  if (!progs.has(cp)) return false;
  if (!/^(taekwondo|kung fu)$/.test(cp)) return true; // the programme is the class (Little Dragons, BJJ, Kick Boxing, Tricking, clubs, teams)
  if (cp === "kung fu") { const n = pnorm(name);
    if (/masters club/.test(n)) return progs.has("masters club");
    const named = ["cubs", "tigers", "falcons"].filter((k) => n.includes(k)), mine = groups.filter((x) => /^(cubs|tigers|falcons)$/i.test(x)).map(pnorm);
    return !named.length || !mine.length || named.some((k) => mine.includes(k)) || /adults/.test(n); }
  if (!/dragon|ninja|teen|adult|cub|tiger|falcon|family|club/i.test(name)) return true; // e.g. Women's Only, Low Impact, Kung Fu Kids
  return fits(groups, name);
}
const winOf = (c: Row, r: Rules) => { const st = mins(s(c.start)); return { opens: st - 24 * 60, closes: st + r.closeAfter }; };

/** A student's stars for the tablet: their level, badges and streak, and the family's balance. Null while Stars is off. */
async function starsFor(m: Row) {
  try {
    const cfg = await starsCfg(); if (!cfg.on) return null;
    const fam = famKey(m["Mobile"]), [game, wallet] = await Promise.all([studentGame(s(m["Member ID"]), cfg), fam ? famWallet(fam, cfg) : Promise.resolve(null)]);
    return { game, wallet, perClass: Number(cfg.earn.cls) || 0, streakWeeks: cfg.game.streak.weeks };
  } catch (e) { console.error("stars", String(e)); return null; }
}

// 9 Dec 2026 (Tate): promotion families (Black Friday and the like, the hub's Promotions list) aren't in EFC yet. On the day of their
// booked first class they can find their name on the tablet (tagged with the promotion) and check in to that class only. Nothing goes
// to EFC and no stars; staff clocked in at the school and whoever is on an Admin shift get an AMA OS alert that they are here.
type Promo = { id: string; ev: string; name: string; promo: string; isPromo: boolean; cid: string; cls: string; start: string; parent: string; t: number };
// 23 Dec 2026 (Tate): with "Trials can check in" on, every trial booked here today can check in too (labelled Free trial), not just promotions
async function promosHere(school: string, rules?: Rules): Promise<Promo[]> {
  const [rows, list] = await Promise.all([rules?.trialIn ? trialsToday(school) : promoToday(school), tab("Promotions", "Id").catch(() => [])]);
  const label = (tags: string[]) => { for (const p of list) { const pt = s(p["Tags"]).toLowerCase().split(/[,;]/).map((x) => x.trim()).filter(Boolean); if (pt.some((x) => tags.includes(x))) return s(p["Name"]).replace(/\s*20\d\d$/, "") || "Promotion"; } return "Promotion"; };
  return rows.filter((r) => r.promo ? rules?.promoIn !== false : true).map((r) => ({ id: "p_" + r.ev + "_" + r.i, ev: r.ev, name: r.name, promo: r.promo ? label(r.tags) : "Free trial", isPromo: r.promo, cid: r.cid, cls: r.cls, start: r.start, parent: r.parent, t: r.t }));
}
async function promoClass(school: string, p: Promo, rules: Rules) { // their booked class: today's EFC class at that time if there is one, else the booking itself
  const day = await dayAt(school), c = day.classes.find((x) => s(x.start) === p.start) as Row | undefined;
  const cl = c ? { id: s(c.id), name: s(c.name), start: s(c.start), end: s(c.end) } : { id: "ghl_" + p.id, name: p.cls, start: p.start, end: "" };
  const w = winOf(cl, rules), now = minsNow();
  const mine = await sql`select 1 from ama_os.checkin_signins where ymd = ${ymdNow()} and member_id = ${"promo:" + p.id} and removed_at is null`;
  return { ...cl, kind: "open", grading: false, signed: mine.length > 0, open: now >= w.opens && now <= w.closes, opens: w.opens, closes: w.closes, count: 0 };
}
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return isNaN(h) ? hhmm : ((h % 12) || 12) + ":" + String(m || 0).padStart(2, "0") + (h < 12 ? "am" : "pm"); };

/** 13 Dec 2026 (Tate): connect the tablet showing this QR nonce (it must be on screen and asking now) to a school. */
async function linkTablet(n: string, schoolIn: unknown, nameIn: unknown, by: string, how: string) {
  const school = SCHOOLS.find((x) => x === s(schoolIn)); if (!school) return { ok: false, error: "Choose the school." };
  if (n.length < 24) return { ok: false, error: "That QR code isn't right. Scan it again." };
  const h = await sha256("qr:" + n), w = await sql`select 1 from ama_os.cache where key = ${"ckqrw_" + h} and at > now() - interval '1 minute'`;
  if (!w.length) return { ok: false, expired: true, error: "That QR code has expired. The tablet shows a new one: scan that." };
  const token = newToken(), name = s(nameIn).trim().slice(0, 40) || "Tablet";
  const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by) values (${school}, ${name}, ${await sha256(token)}, ${by}) returning id`;
  await sql`insert into ama_os.cache (key, data, at) values (${"ckqr_" + h}, ${sql.json({ token, school, name } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, '', 'staff', ${"check-in tablet connected (QR, " + how + ")"}, ${sql.json({ school, name, device: d[0].id } as never)})`;
  return { ok: true, school, name };
}
/** The staff member a mobile and AMA OS PIN belong to (amaos-pin checks it, with its lockouts), with their permissions. */
async function pinWho(mobile: unknown, pin: unknown): Promise<{ ok: boolean; error?: string; name?: string; perms?: string[] }> {
  const sec = Deno.env.get("AMAOS_PIN_SECRET") ?? ""; if (sec.length < 32) return { ok: false, error: "PIN sign-in isn't set up yet." };
  const r = await fetch((Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-pin", { method: "POST", headers: { "content-type": "application/json", "x-amaos-pin-secret": sec },
    body: JSON.stringify({ kind: "login", mobile: s(mobile), pin: s(pin) }), signal: AbortSignal.timeout(35000) }).catch(() => null);
  const j = r ? await r.json().catch(() => null) as { ok?: boolean; error?: string; name?: string } | null : null;
  if (!j) return { ok: false, error: "The PIN check is having trouble. Try again." };
  if (!j.ok) return { ok: false, error: j.error || "That mobile and PIN didn't match." };
  const m9 = s(mobile).replace(/\D/g, "").slice(-9);
  const st = await sql`select email, name from ama_os.staff where active and right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${m9} limit 1`;
  const perms = st.length ? (await sql`select perm from ama_os.permissions where lower(email) = lower(${s(st[0].email)})`).map((x) => s(x.perm)) : [];
  return { ok: true, name: s(st[0]?.name || j.name), perms };
}
/** 19 Dec 2026 (Tate): connect the staff class iPad (train-ama.com/class): a connected device marked staff_ipad, named after who connected it. */
async function classIpad(school: string, who: string, how: string, old: unknown) {
  const token = newToken(), name = ("Class iPad: " + who).slice(0, 40);
  const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by, staff_ipad) values (${school}, ${name}, ${await sha256(token)}, ${who}, true) returning id`;
  await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who}, '', 'staff', ${"class iPad connected (" + how + ")"}, ${sql.json({ school, device: d[0].id } as never)})`;
  await retire(old, "Connected again");
  return { ok: true, token, school, name, who };
}
async function deviceOf(token: string) {
  if (!token || token.length < 20) return null;
  const r = await sql`select id, school, name, staff_ipad, created_by from ama_os.checkin_devices where token_hash = ${await sha256(token)} and revoked_at is null`;
  if (!r.length) return null;
  await sql`update ama_os.checkin_devices set last_seen = now() where id = ${r[0].id} and (last_seen is null or last_seen < now() - interval '1 minute')`;
  return r[0] as { id: string; school: string; name: string; staff_ipad?: boolean; created_by?: string };
}
// 13 Dec 2026: a tablet connected again retires the sign-in it had before, so old entries don't pile up in Check-in tablets
async function retire(old: unknown, by: string) {
  const t = s(old); if (t.length < 20) return;
  await sql`update ama_os.checkin_devices set revoked_at = now(), revoked_by = ${by} where token_hash = ${await sha256(t)} and revoked_at is null`;
}
// 15 Dec 2026: FreeKiosk's REST API on each tablet (http://127.0.0.1:port, X-Api-Key), the same port and key as the Toolkit's TV Settings
function fkOf(x: unknown) { const k = (x && typeof x === "object" ? x : {}) as Row; return { port: between(k.port, 1, 65535, 8080), key: s(k.key).slice(0, 200), key2: s(k.key2).slice(0, 200) }; }   // key2 (16 Dec 2026, Tate): a backup key, tried when FreeKiosk turns the first one down
async function settingsOf(school: string) {
  // one staff PIN for every school (kept on the row for school '*'); EFC booking is still switched on school by school
  const r = await sql`select school, efc_on, staff_pin_hash, rules, kiosk from ama_os.checkin_settings where school in (${school}, '*')`, all = r.find((x) => x.school === "*");
  return { efcOn: !!r.find((x) => x.school === school)?.efc_on, pinHash: s(all?.staff_pin_hash), rules: cleanRules(all?.rules), fk: fkOf(all?.kiosk) };
}
/** A staff PIN typed on a tablet. 5 wrong tries lock that tablet's PIN pad for 5 minutes. */
async function pinOk(dev: { id: string; school: string }, pin: string) {
  // 22 Dec 2026 (security review): each try counted before the check, in one step; a right PIN clears it
  const lk = "checkin_pinfail_" + dev.id;
  if (!(await hitLimit(sql, lk, 5, 300))) return { ok: false, error: "Too many wrong PINs. Wait 5 minutes." };
  const st = await settingsOf(dev.school);
  if (!st.pinHash) return { ok: false, error: "No staff PIN is set yet. Set it in AMA OS (Check-in tablets)." };
  if (/^\d{4,8}$/.test(pin) && (await sha256("all:" + pin)) === st.pinHash) { await sql`delete from ama_os.cache where key = ${lk}`; return { ok: true, error: "" }; }
  return { ok: false, error: "Wrong PIN." };
}

/** Sign one student in to one class: recorded here; booked into EFC as well when EFC booking is on for the school. */
async function signIn(dev: { id: string; school: string; name: string }, m: Row & { school: string }, c: Row, byStaff: string, efcOn: boolean) {
  const ymd = ymdNow(), mid = s(m["Member ID"]), sid = s(c.id);
  const had = await sql`select id, efc_ok from ama_os.checkin_signins where ymd = ${ymd} and session_id = ${sid} and member_id = ${mid} and removed_at is null`;
  if (had.length && (had[0].efc_ok !== false || !efcOn)) return { id: sid, ok: true, already: true, signin: Number(had[0].id) };
  let efcResult: string | null = null, efcOk: boolean | null = null;
  if (efcOn) {
    const r = await liveAdd({ first: "checkin", name: byStaff ? byStaff + " (check-in tablet)" : "Check-in tablet (" + (dev.name || dev.school) + ")" },
      { school: dev.school, session: sid, memberId: mid, student: s(m["Student"]), className: s(c.name), time: s(c.start), reason: byStaff ? "Signed in by staff on the check-in tablet" : "Signed in on the check-in tablet" }, ymd, tab);
    efcOk = !!r.ok; efcResult = s(r.ok ? r.result : r.error).slice(0, 300);
  }
  let signin = had.length ? Number(had[0].id) : 0;
  if (had.length) await sql`update ama_os.checkin_signins set efc_result = ${efcResult}, efc_ok = ${efcOk}, at = now() where id = ${had[0].id}`;
  else { const ins = await sql`insert into ama_os.checkin_signins (school, ymd, session_id, class_name, class_start, member_id, student, device_id, by_staff, efc_result, efc_ok)
    values (${dev.school}, ${ymd}, ${sid}, ${s(c.name)}, ${s(c.start)}, ${mid}, ${s(m["Student"])}, ${dev.id}, ${byStaff || null}, ${efcResult}, ${efcOk}) on conflict do nothing returning id`; signin = Number(ins[0]?.id ?? 0); }
  if (efcOn) await sql`delete from ama_os.cache where key = ${"checkin_day_" + dev.school + "_" + ymd}`;
  const star = had.length ? null : await classStar(m, { ymd, sessionId: sid, className: s(c.name), school: dev.school }, byStaff ? "Staff (check-in tablet)" : "Check-in tablet").catch((e) => { console.error("stars", String(e)); return null; });
  return { id: sid, ok: efcOn ? !!efcOk : true, error: efcOn && !efcOk ? "EFC didn't take it" : "", star, signin };
}

/** 19 Dec 2026 (Tate): after a sign-in is taken out, cancel in EFC the booking it made (efcundo.ts), and say what happened. */
async function undoNote(r: Row, by: string): Promise<{ note: string; efc: string }> {
  if (!r.efc_ok) return { note: "", efc: "" };
  if (!/^Added/.test(s(r.efc_result))) return { note: "Taken out of AMA OS's list. They were already booked in EFC, so that booking stays: change it in EFC if they aren't coming.", efc: "kept" };
  const st = await (await import("../_shared/efcundo.ts")).efcUndoOne(Number(r.id), by).catch((e) => "error " + String((e as Error).message ?? e).slice(0, 80));
  if (/cancelled|already not booked/.test(st)) return { note: "", efc: "cancelled" };
  return { note: "Taken out of AMA OS's list, but EFC didn't cancel the booking (" + st + "). Take it out in EFC.", efc: "failed" };
}
/** One student's classes today at this tablet's school. */
async function classesFor(dev: { id: string; school: string }, m: Row, all: boolean, rules: Rules) {
  const day = await dayAt(dev.school), now = minsNow(), mid = s(m["Member ID"]), g = groupsOf(m);
  // 13 Dec 2026 (Tate): like the EFC kiosk, a class's EFC programme must be one the student is enrolled in (their EFC enrolment, plus
  // Black Belt Club / Masters Club from their subscriptions); within Taekwondo and Kung Fu their group must fit the class too
  const who = all ? null : await whoQuick(m, dev.school);
  if (who && day.classes.some((c) => /black belt club|master'?s club/i.test(s(c.name) + " " + s(c.prog)))) (await subsUps(s(m.school) || dev.school, mid)).forEach((u) => who.progs.add(pnorm(u)));
  const mine = await sql`select id, session_id from ama_os.checkin_signins where ymd = ${ymdNow()} and member_id = ${mid} and removed_at is null`;
  const signed = new Set(mine.map((r) => s(r.session_id))), sidOf = Object.fromEntries(mine.map((r) => [s(r.session_id), Number(r.id)]));
  return { error: day.error, classes: day.classes.filter((c) => all || allowed(c, g, who) || (day.booked[s(c.id)]?.[mid] !== undefined && !(/family/i.test(s(c.name)) && !familyOk(g)))).filter((c) => mins(s(c.end || c.start)) + 5 > now || signed.has(s(c.id)))
    .map((c) => { const w = winOf(c, rules), inEfc = day.booked[s(c.id)]?.[mid] === true, kind = kindOf(c.name, rules);
      return { id: c.id, name: c.name, start: c.start, end: c.end, kind, grading: kind !== "open", signed: signed.has(s(c.id)) || inEfc, ...(sidOf[s(c.id)] ? { sid: sidOf[s(c.id)] } : {}), open: now >= w.opens && now <= w.closes, opens: w.opens, closes: w.closes,
        count: Object.values(day.booked[s(c.id)] ?? {}).filter(Boolean).length }; }) };
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const b = await req.json().catch(() => ({})) as Row;
    const act = s(b.act);

    // ---------- connecting a tablet ----------
    if (act === "pair") {
      const code = s(b.code).replace(/\D/g, "");
      // 22 Dec 2026 (security review): every try counted before the check (the old counter stopped working after its first window)
      const fk = "checkin_pairfail";
      if (!(await hitLimit(sql, "checkin_pair_ip_" + clientIp(req), 10, 600)) || !(await hitLimit(sql, fk, 30, 600))) return json({ ok: false, error: "Too many wrong codes. Wait 10 minutes and make a new code." });
      const r = code.length === 6 ? await sql`update ama_os.checkin_codes set used_at = now() where code_hash = ${await sha256("code:" + code)} and used_at is null and expires_at > now() returning school, name, created_by` : [];
      if (!r.length) { return json({ ok: false, error: "That code didn't work. Codes last 10 minutes and work once." }); }
      const token = newToken(), name = s(b.name).trim().slice(0, 40) || s(r[0].name) || "Tablet";
      const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by) values (${r[0].school}, ${name}, ${await sha256(token)}, ${r[0].created_by}) returning id`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${s(r[0].created_by)}, '', 'staff', 'check-in tablet connected', ${sql.json({ school: r[0].school, name, device: d[0].id } as never)})`;
      await retire(b.old, "Connected again");
      return json({ ok: true, token, school: r[0].school, name });
    }

    // 13 Dec 2026 (Tate): link a tablet by QR. The tablet shows a QR with a random nonce (made on the tablet); a manager signed in to AMA
    // OS scans it, picks the school (qrlink, below), and the tablet picks up its token here. A nonce works once, for 10 minutes.
    if (act === "qrpoll") {
      const n = s(b.nonce); if (n.length < 24) return json({ ok: false, error: "Bad request." }, 400);
      const h = await sha256("qr:" + n), k = "ckqr_" + h, r = await sql`delete from ama_os.cache where key = ${k} and at > now() - interval '10 minutes' returning data`;
      if (!r.length) { // still waiting: say so, so the link page knows this QR is on a tablet right now
        await sql`insert into ama_os.cache (key, data, at) values (${"ckqrw_" + h}, ${sql.json({} as never)}, now()) on conflict (key) do update set at = now()`; return json({ ok: true, wait: true }); }
      await sql`delete from ama_os.cache where key = ${"ckqrw_" + h}`;
      await retire(b.old, "Connected again");
      const d = r[0].data as { token: string; school: string; name: string }; return json({ ok: true, token: d.token, school: d.school, name: d.name });
    }
    // 13 Dec 2026 (Tate): the Little Dragons double class page (train-ama.com/double) signs in with a staff member's own mobile and PIN
    // (checked by amaos-pin, with its lockouts) or a tablet code; either way it becomes a connected device that can be disconnected.
    if (act === "pinlogin") {
      const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose your school." });
      const j = await pinWho(b.mobile, b.pin); if (!j.ok) return json({ ok: false, error: j.error });
      const token = newToken(), mus = s(b.app) === "music", name = ((mus ? "Music: " : "Double class: ") + s(j.name)).slice(0, 40); // 27 Dec 2026: the music page (/music/) signs in the same way
      const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by) values (${school}, ${name}, ${await sha256(token)}, ${s(j.name)}) returning id`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${s(j.name)}, '', 'staff', ${mus ? "music page signed in (PIN)" : "double class page signed in (PIN)"}, ${sql.json({ school, device: d[0].id } as never)})`;
      return json({ ok: true, token, school, name, who: s(j.name) });
    }

    // 19 Dec 2026 (Tate): the staff class iPad, connected with a staff member's own mobile and AMA OS PIN
    if (act === "clspin") {
      const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose your school." });
      const j = await pinWho(b.mobile, b.pin); if (!j.ok) return json({ ok: false, error: j.error });
      return json(await classIpad(school, s(j.name), "PIN", b.old));
    }
    if (act === "qrinfo") { // the link page: is this QR on a tablet right now?
      const n = s(b.nonce); if (n.length < 24) return json({ ok: false, error: "That QR code isn't right." });
      const w = await sql`select 1 from ama_os.cache where key = ${"ckqrw_" + await sha256("qr:" + n)} and at > now() - interval '1 minute'`;
      return json({ ok: true, waiting: !!w.length, schools: SCHOOLS });
    }
    if (act === "qrlinkpin") { // the link page, signed in with a manager's own mobile and AMA OS PIN
      const j = await pinWho(b.mobile, b.pin); if (!j.ok) return json({ ok: false, error: j.error });
      if (!j.perms?.some((p) => p === "admin" || p === "ckboss")) return json({ ok: false, error: "Connecting tablets isn't switched on for you. Ask Mark (Staff access: Set up check-in tablets)." });
      return json(await linkTablet(s(b.nonce), b.school, b.name, s(j.name), "PIN"));
    }
    // ---------- the tablet ----------
    if (["state", "search", "student", "signin", "staff", "remove", "roster", "photos", "undo", "names", "lead", "photo", "clock", "clocklist", "clockfor", "clockfind", "clockres", "setschool", "lddouble", "ldbelts", "ldbeltset", "ldbeltlog", "dblpushkey", "dblpush", "dblpushoff", "beat", "spotify", "spdo", "music", "musiclog", "musdev", "bye", "evdash", "evdo", "dblbeat", "dblmsgok", "ldmove"].includes(act)) {
      let dev = await deviceOf(s(b.device));
      // 19 Dec 2026 (Tate): the staff class iPad (train-ama.com/class) is staff mode without the PIN: it was connected by a staff member signed in as themselves
      const ipad = !!dev?.staff_ipad; if (ipad) b.pin = "class-ipad";
      const pinChk = (pin: string) => ipad ? Promise.resolve({ ok: true, error: "" }) : pinOk(dev as { id: string; school: string }, pin);
      // 19 Dec 2026 (Tate: "see the double class without connecting my device"): signed in to AMA OS, the list can be looked at with no device connected
      let viewer: { name: string; perms?: string[] } | null = null;
      if (!dev && (act === "lddouble" || act === "ldmove" || act.startsWith("ldbelt")) && !s(b.device)) { const a0 = await requireStaff(req); if (a0.staff) { viewer = a0.staff; dev = { id: "", school: SCHOOLS[0], name: "AMA OS: " + a0.staff.name } as unknown as typeof dev; } }
      // 19 Dec 2026 (Tate): who may move children on the double class list (dblmove): the person signed in, or for a connected device, whoever connected it
      const dblWho = async () => { if (viewer) return viewer; if (!dev?.created_by) return null;
        const r = await sql`select name, array(select perm from ama_os.permissions p where lower(p.email) = lower(st.email)) as perms from ama_os.staff st where active and lower(name) = lower(${s(dev.created_by)}) limit 1`;
        return r.length ? { name: s(r[0].name), perms: r[0].perms as string[] } : null; };
      if (!dev) return json({ ok: false, unpaired: true, error: "This tablet isn't connected. Ask a staff member for a code." }, 401);
      if (act === "musdev") { // 27 Dec 2026 (Tate): the hidden dev panel on the music page. 5 wrong codes lock it on that device for 5 minutes
        const lk = "musdev_fail_" + dev.id; if (!(await hitLimit(sql, lk, 5, 300))) return json({ ok: false, error: "Too many wrong codes. Wait 5 minutes." });
        const want = s((await sql`select value from ama_os.connections where name = 'MUSIC_DEV_CODE'`)[0]?.value); if (!want) return json({ ok: false, error: "No dev code is set yet. Set it in AMA OS: Check-in tablets, Music, Dev code." });
        if ((await sha256(s(b.code))) !== (await sha256(want))) return json({ ok: false, error: "Wrong code." });
        await sql`delete from ama_os.cache where key = ${lk}`; return json({ ok: true, dev: true });
      }
      if (act === "bye") { // the tablet or the double class page disconnected itself
        await sql`update ama_os.checkin_devices set revoked_at = now(), revoked_by = 'Disconnected on the device' where id = ${dev.id} and revoked_at is null`;
        return json({ ok: true });
      }
      // 15 Dec 2026 (Tate): the Double class app turns alerts on for itself (the school it is showing)
      // 18 Dec 2026 (Tate): the Double class page's Spotify remote (the Spotify app on the same tablet, AMA's account)
      if (act === "musiclog") { // 19 Dec 2026: what the Double class page played, for the music report (amaos-conn musreport)
        const mus = b.app === "music", L = (Array.isArray(b.plays) ? b.plays : []).slice(0, mus ? 50 : 30) as Record<string, unknown>[], sch = SCHOOLS.find((x) => x === s(b.school)) ?? dev.school;
        for (const p of L) { const sec = Math.round(Number(p.seconds)), t = new Date(s(p.at)); if (!(sec >= 3 && sec <= 3600) || isNaN(+t) || Math.abs(Date.now() - +t) > (mus ? 14 : 2) * 864e5) continue; // 27 Dec 2026: the music page keeps its log while offline and sends it later
          const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(t);
          await sql`insert into ama_os.music_plays (device_id, school, ymd, started_at, seconds, title, artist, playlist, class_name, class_start, class_end, page, uid)
            values (${dev.id}, ${SCHOOLS.find((x) => x === s(p.school)) ?? sch}, ${ymd}, ${t.toISOString()}, ${sec}, ${s(p.title).slice(0, 200)}, ${s(p.artist).slice(0, 200)}, ${s(p.list).slice(0, 100)}, ${s(p.cls).slice(0, 100)}, ${s(p.start).slice(0, 5)}, ${s(p.end).slice(0, 5)}, ${mus ? "music" : "double"}, ${mus && p.uid ? s(p.uid).slice(0, 40) : null}) on conflict (device_id, uid) do nothing`; }
        // the music page also says what it is doing, for Check-in tablets > Tablets (an iPhone can't report its volume or battery)
        if (mus && b.state) { const k = b.state as Row, cl = (v: unknown, n: number) => s(v).replace(/[\u0000-\u001f<>]/g, "").slice(0, n);
          await sql`update ama_os.checkin_devices set kiosk = ${sql.json({ app: "music", at: new Date().toISOString(), school: sch, playing: !!k.playing, song: cl(k.song, 120), list: cl(k.list, 60), saved: (Array.isArray(k.saved) ? k.saved : []).slice(0, 12).map((x) => cl(x, 60)) } as never)} where id = ${dev.id}`; }
        return json({ ok: true });
      }
      if (act === "dblbeat") { // 19 Dec 2026 (Tate: "I want to see it on the back end"): the Double class page says, once a minute, what FreeKiosk reports and what's playing
        const k = (b.kiosk ?? {}) as Row, cl = (v: unknown, n: number) => s(v).replace(/[\u0000-\u001f<>]/g, "").slice(0, n), num = (v: unknown) => v == null || v === "" || !isFinite(Number(v)) ? null : Math.round(Math.max(0, Math.min(100, Number(v))));
        const rep = { app: "double", at: new Date().toISOString(), fk: !!k.fk, fkErr: cl(k.fkErr, 80), volume: num(k.volume), volAt: cl(k.volAt, 30), playing: !!k.playing, song: cl(k.song, 120), list: cl(k.list, 60),
          saved: num(k.saved) === null ? null : Math.round(Number(k.saved)), total: Number.isFinite(Number(k.total)) ? Math.round(Number(k.total)) : null, spotify: !!k.spotify,
          lists: (Array.isArray(k.lists) ? k.lists : []).slice(0, 12).map((x) => cl(x, 60)), shuf: !!k.shuf, loop: !!k.loop, want: !!k.want, stops: (Array.isArray(k.stops) ? k.stops : []).slice(-8).map((x) => ({ at: cl((x as Row)?.at, 30), why: cl((x as Row)?.why, 60), vis: cl((x as Row)?.vis, 12), pos: Number.isFinite(Number((x as Row)?.pos)) ? Math.round(Number((x as Row)?.pos)) : null })), pos: num(k.pos), dur: Number.isFinite(Number(k.dur)) ? Math.round(Number(k.dur)) : null };
        const done = s(b.done); // 19 Dec 2026: and picks up a Reload sent from AMA OS (Check-in tablets > Tablets)
        const r = await sql`update ama_os.checkin_devices set kiosk = ${sql.json({ ...rep, ver: cl(k.ver, 20) } as never)}, last_seen = now(),
            cmd = case when ${done} <> '' and cmd->>'id' = ${done} then null else cmd end where id = ${dev.id} returning cmd`;
        const cmd = r[0]?.cmd as Row | null;
        // 19 Dec 2026 (Tate: "make it so I can control the music"): music buttons pressed in AMA OS reach the tablet on its next report (every 15 s)
        const age = cmd ? Date.now() - new Date(s(cmd.at)).getTime() : 1e12;
        return json({ ok: true, cmd: cmd && ((s(cmd.do) === "reload" && age < 15 * 60000) || (s(cmd.do) === "music" && age < 2 * 60000)) ? cmd : null,
          msg: await msgFor(sql, SCHOOLS.find((x) => x === s(b.school)) ?? dev.school).catch(() => undefined) });
      }
      if (act === "dblmsgok") return json({ ok: await msgOk(sql, SCHOOLS.find((x) => x === s(b.school)) ?? dev.school, s(b.id) || "none") }); // 2 Jan 2027: OK tapped on a message
      if (act === "music") { const M = await import("../_shared/music.ts"); return json({ ...(await M.musPlay(s(b.app) === "music" ? "music" : "double")), school: dev.school, fk: (await settingsOf(dev.school)).fk }); } // 18 Dec 2026: AMA's own songs
      if (act === "spotify" || act === "spdo") { const S = await import("../_shared/spotify.ts"); return json(act === "spotify" ? await S.spState(s(b.dev), !!b.lists) : await S.spDo(s(b.op), b)); }
      if (act === "dblpushkey") return json({ ok: true, key: await pushPublicKey() });
      if (act === "dblpush") return json(await saveDblSub(dev, SCHOOLS.find((x) => x === s(b.school)) ?? dev.school, (b.sub ?? {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }));
      if (act === "dblpushoff") return json(await dropDblSub(dev, s(b.endpoint)));
      const st = await settingsOf(dev.school);
      if (act === "beat") { // 15 Dec 2026 (Tate): every 30 s the tablet says what FreeKiosk reports (battery, its name) and picks up a waiting command
        const k = (b.kiosk ?? {}) as Row, lv = Number(k.battery);
        const rep = { battery: k.battery != null && isFinite(lv) ? Math.round(Math.max(0, Math.min(100, lv))) : null,
          charging: typeof k.charging === "boolean" ? k.charging : null, device: s(k.device).replace(/[\u0000-\u001f<>]/g, "").slice(0, 60), fk: !!k.fk, fkErr: s(k.fkErr).replace(/[\u0000-\u001f<>]/g, "").slice(0, 80),
          app: s(k.app).slice(0, 20), fkVer: s(k.fkVer).replace(/[\u0000-\u001f<>]/g, "").slice(0, 20) || undefined, fkOpen: s(k.fkOpen).replace(/[\u0000-\u001f<>]/g, "").slice(0, 90) || undefined, at: new Date().toISOString() };
        const done = s(b.done);
        const r = await sql`update ama_os.checkin_devices set kiosk = ${sql.json(rep as never)}, cmd = case when ${done} <> '' and cmd->>'id' = ${done} then null else cmd end, last_seen = now()
          where id = ${dev.id} returning cmd`;
        const cmd = r[0]?.cmd as Row | null;
        return json({ ok: true, cmd: cmd && Date.now() - new Date(s(cmd.at)).getTime() < 15 * 60000 ? cmd : null, fk: st.fk });
      }
      if (act === "ldbelts" || act === "ldbeltset" || act === "ldbeltlog") { // 22 Dec 2026 (Tate): Little Dragons belts and stripes on the double class app
        const who = await dblWho(), LB = await import("../_shared/ldbelts.ts");
        if (!who || !(await LB.ldBeltsOpen(who.name))) return json({ ok: false, closed: true, error: "Belts aren't open yet." });
        const school = SCHOOLS.find((x) => x === s(b.school)) ?? dev.school;
        if (act === "ldbelts") { const day = await dayAt(school, !!b.fresh); return json({ ...(await LB.ldBeltsView(school, day.booked, day.classes, s(b.q))), school, canEdit: can(who, "ldbelt"), who: who.name, error: day.error }); }
        if (act === "ldbeltlog") return json({ ...(await LB.ldBeltLog(s(b.member))), kid: s(b.member) ? (await LB.ldKids([s(b.member)]))[0] : null, ladder: LB.LADDER, canEdit: can(who, "ldbelt") }); // 2 Jan 2027: and where they are now, for the editor on the family page
        if (!can(who, "ldbelt")) return json({ ok: false, error: "Promoting and fixing belts isn't switched on for " + who.name.split(" ")[0] + ". Ask Mark (Staff access: Promote and correct Little Dragons belts)." });
        const r = await LB.ldBeltSet(who.name, { ...b, school });
        if (r.ok) await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who.name}, '', 'staff', 'little dragons belt', ${sql.json({ member: s(b.member), op: s(b.op), device: dev.id || "AMA OS" } as never)})`;
        return json(r);
      }
      if (act === "ldmove") { // 19 Dec 2026 (Tate): double-tap on the double class page: move a child between staying (both classes) and going home
        const who = await dblWho();
        if (!can(who, "dblmove")) return json({ ok: false, error: "Moving children on this list isn't switched on for " + (who ? who.name.split(" ")[0] : "this device") + ". Ask Mark (Staff access: Move kids on the double class list)." });
        const school = SCHOOLS.find((x) => x === s(b.school)) ?? dev.school, first = s(b.first), mid = s(b.member), day = await dayAt(school);
        const c = day.classes.find((x) => s(x.id) === first); if (!c || !mid) return json({ ok: false, error: "That class isn't on today." });
        if (b.reset) await sql`delete from ama_os.ld_double_moves where ymd = ${ymdNow()}::date and first_id = ${first} and member_id = ${mid}`;
        else await sql`insert into ama_os.ld_double_moves (ymd, school, first_id, member_id, stay, by_name) values (${ymdNow()}::date, ${school}, ${first}, ${mid}, ${!!b.stay}, ${who!.name})
          on conflict (ymd, first_id, member_id) do update set stay = excluded.stay, by_name = excluded.by_name, at = now()`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${who!.name}, '', 'staff', 'double class: child moved', ${sql.json({ school, cls: s(c.name), start: s(c.start), member: mid, stay: !!b.stay, reset: !!b.reset, device: dev.id } as never)})`;
        return json({ ok: true });
      }
      if (act === "lddouble") { // 13 Dec 2026 (Tate): Little Dragons double classes today at a school: who is staying and who is going home
        const school = SCHOOLS.find((x) => x === s(b.school)) ?? dev.school, day = await dayAt(school, !!b.fresh), byId = new Map((await members()).map((m) => [s(m["Member ID"]), s(m["Student"])]));
        const isLd = (n: unknown) => /little dragons?/i.test(s(n)) && !/grading/i.test(s(n)), nm = (id: string) => byId.get(id) || "Someone (in EFC)";
        const ld = day.classes.filter((c) => isLd(c.name));
        const MV = await ldMoves(ymdNow(), ld.map((c) => s(c.id)));
        const pairs = ld.map((c) => ({ c, n: ld.find((x) => x !== c && s(c.end) && Math.abs(mins(s(x.start)) - mins(s(c.end))) <= 5) })).filter((x) => x.n).map(({ c, n }) => {
          const bk = day.booked[s(c.id)] ?? {}, next = day.booked[s(n!.id)] ?? {}, here = Object.keys(bk).filter((id) => bk[id]), notYet = Object.keys(bk).filter((id) => !bk[id]);
          const sort = (a: string[]) => a.map(nm).sort((x, y) => x.localeCompare(y));
          const sp = ldSplit(here, next, MV[s(c.id)]), ids = (a: string[]) => a.slice().sort((x, y) => nm(x).localeCompare(nm(y)));
          return { first: { id: c.id, name: c.name, start: c.start, end: c.end }, next: { id: n!.id, name: n!.name, start: n!.start, end: n!.end },
            staying: sort(sp.stay), going: sort(sp.go), stayIds: ids(sp.stay), goIds: ids(sp.go), moved: sp.moved, notHere: sort(notYet), onlyNext: sort(Object.keys(next).filter((id) => !(id in bk))) }; });
        const who = await dblWho();
        const beltsOn = !!who && await (await import("../_shared/ldbelts.ts")).ldBeltsOpen(who.name); // 22 Dec 2026: the Belts tab (Mark and Tate first)
        return json({ ok: true, msg: await msgFor(sql, school).catch(() => undefined), belts: beltsOn, canMove: can(who, "dblmove"), mover: who?.name ?? "", school, schools: SCHOOLS, now: minsNow(), nowS: secsNow(), error: day.error, pairs, singles: ld.filter((c) => !pairs.some((p) => p.first.id === c.id || p.next.id === c.id)).map((c) => ({ name: c.name, start: c.start, end: c.end })) });
      }
      if (act === "state") {
        const day = await dayAt(dev.school, !!b.fresh), now = minsNow(), sc = await starsCfg();
        const camp = await campOpen(dev.school).catch(() => ({ open: false })); // 21 Dec 2026: shows "Here for camp? Can't find your name"
        const campDays = camp.open ? await campDaysAhead().catch(() => []) : []; // and the days they could book as well
        const campOut = await campOutNow(dev.school).catch(() => ({ on: false, kids: [] })); // 21 Dec 2026: 2:30 to 3:30 camp pick-up takes over the tablet
        return json({ ok: true, campOpen: camp.open, campDays, campOut, fk: st.fk, starsOn: sc.on, board: sc.on && sc.game.board ? await weekBoard(dev.school) : null, school: dev.school, name: dev.name, efcOn: st.efcOn, pin: !!st.pinHash, now, error: day.error,
          rules: { ...st.rules, classes: undefined }, classes: day.classes.filter((x) => mins(s(x.end || x.start)) + 5 > now).map((x) => { const w = winOf(x, st.rules), kind = kindOf(x.name, st.rules); return { id: x.id, name: x.name, start: x.start, end: x.end, kind, grading: kind !== "open", opens: w.opens, closes: w.closes, open: now >= w.opens && now <= w.closes, on: now >= mins(s(x.start)) && now < mins(s(x.end || x.start)) }; }) });
      }
      if (act === "search") { // names only show after 2 letters, and only up to 12, so no one can scroll the member list
        const q = nameKey(b.q); if (q.replace(/ /g, "").length < 2) return json({ ok: true, results: [] });
        const words = q.split(" "), all = await members();
        let hits = all.filter((m) => { const n = nameKey(m["Student"]).split(" "); return words.every((w) => n.some((x) => x.startsWith(w))); })
          .sort((x, y) => (x.school === dev.school ? 0 : 1) - (y.school === dev.school ? 0 : 1) || s(x["Student"]).localeCompare(s(y["Student"]))).slice(0, 12);
        const promo = st.rules.promoIn || st.rules.trialIn ? (await promosHere(dev.school, st.rules).catch((e) => { console.error("promo", String(e)); return [] as Promo[]; }))
          .filter((p) => { const n = nameKey(p.name).split(" "); return words.every((w) => n.some((x) => x.startsWith(w))); }).slice(0, 4).map((p) => ({ id: p.id, name: p.name, prog: p.cls + " " + t12(p.start), promo: p.promo, away: "" })) : [];
        const SBM = ipad ? await beltMap().catch(() => ({} as Record<string, string>)) : {} as Record<string, string>; // 19 Dec 2026: belts on the staff iPad's search
        const evHits = await evSearch(dev.school, q).catch((e) => { console.error("evck search", String(e)); return []; }); // 18 Dec 2026: camp and PNO kids booked for today
        const staffHit = await staffNameHit(q, st.rules.clockAll).catch(() => false); // 9 Dec 2026: the clock buttons come from a second call (act clockfind), so names show at once
        if (hits.length && hits.length <= 4) hits.forEach((m) => later(whoOf(m, dev.school))); // warm their EFC details before they tap their name
        // 19 Dec 2026 (Tate): Event check-in setting "also sign in to classes": off hides a member's own classes while they're booked in an event today
        const evNames = (await evRules()).alsoClasses ? null : new Set(evHits.map((x) => nameKey(x.name)));
        if (evNames && evNames.size) hits = hits.filter((m) => !evNames.has(nameKey(m["Student"])));
        // 21 Dec 2026 (Tate): Event check-in setting "Camp only": while camp (or a PNO) is open for sign-in here, promo kids don't show and
        // members only get the camp (their normal classes are hidden when they tap their name)
        const only = await evOnlyNow(dev.school).catch(() => false);
        if (only) return json({ ok: true, staffHit, eventOnly: true, results: [...evHits, ...hits.map((m) => ({ id: m["Member ID"], name: m["Student"], prog: "Holiday camp", away: m.school !== dev.school ? m.school : "" }))] });
        return json({ ok: true, staffHit, results: [...evHits, ...promo, ...hits.map((m) => ({ id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), away: m.school !== dev.school ? m.school : "", ...(SBM[s(m["Member ID"])] ? { belt: SBM[s(m["Member ID"])] } : {}) }))] });
      }
      if (act === "names") { // the names list kept on the tablet so students can still find themselves when the internet drops
        if (!st.rules.offlineNames) return json({ ok: true, off: true, names: [] });
        const seen = new Set<string>(), names: string[][] = [];
        for (const m of await members()) { const id = s(m["Member ID"]); if (!id || seen.has(id)) continue; seen.add(id); names.push([id, s(m["Student"]), m.school, groupsOf(m).join(", ")]); }
        return json({ ok: true, at: Date.now(), names });
      }
      if (act === "lead") { // "New here? Register your interest": kept in AMA OS for staff to follow up; nothing is sent anywhere
        const clean = (v: unknown, n: number) => s(v).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
        const child = clean(b.child, 80), parent = clean(b.parent, 80), mobile = s(b.mobile).replace(/[^\d+]/g, "").slice(0, 15), age = clean(b.age, 10);
        if (child.length < 2) return json({ ok: false, error: "Add the child's name." });
        if (!/^(\+?61|0)4\d{8}$/.test(mobile)) return json({ ok: false, error: "Add a mobile number, like 0412 345 678." });
        const n = await sql`select count(*)::int as n from ama_os.checkin_leads where device_id = ${dev.id} and at > now() - interval '1 day'`;
        if (n[0].n >= 40) return json({ ok: false, error: "Please speak to a member of staff." });
        await sql`insert into ama_os.checkin_leads (school, device_id, child, parent, mobile, age) values (${dev.school}, ${dev.id}, ${child}, ${parent}, ${mobile}, ${age})`;
        return json({ ok: true });
      }
      if (act === "photos") { // photos for the tablet to keep while it runs (up to 60 at a time)
        const ids = (Array.isArray(b.ids) ? b.ids : []).map(s).filter(Boolean).slice(0, 60).map((x) => "efc:" + x);
        const r = ids.length ? await sql`select member_key, mime, encode(img, 'base64') as b64 from ama_os.profile_photos where member_key = any(${ids})` : [];
        return json({ ok: true, photos: Object.fromEntries(r.map((x) => [s(x.member_key).replace(/^efc:/, ""), "data:" + x.mime + ";base64," + s(x.b64).replace(/\s/g, "")])) });
      }
      if (act === "undo") { // "Not me / wrong class": a student can undo their own sign-in on this tablet within 3 minutes
        const ids = (Array.isArray(b.signins) ? b.signins : []).map(Number).filter((x) => x > 0).slice(0, 6);
        const r = ids.length ? await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = 'Undone on the check-in tablet' where id = any(${ids}) and device_id = ${dev.id} and at > now() - interval '3 minutes' and removed_at is null returning ymd::text, session_id, member_id, efc_ok` : [];
        for (const x of r) await voidClassStar(s(x.ymd), s(x.session_id), s(x.member_id), "Undone on the check-in tablet");
        return json({ ok: r.length > 0, undone: r.length, note: r.some((x) => x.efc_ok) ? "It was booked in EFC too: a staff member needs to take it out in EFC." : "" });
      }
      if ((act === "student" || act === "signin") && s(b.id).startsWith("e_")) { // 18 Dec 2026 (Tate): holiday camp and Parents' Night Out
        const x = await evStudent(dev.school, s(b.id));
        if (!x) return json({ ok: false, error: "We couldn't find your booking for today. Please see a member of staff." });
        if (act === "student") return json({ ok: true, id: s(b.id), name: x.p.name, prog: x.e.title, promo: x.e.title, age: x.p.age, away: "", photo: "", stars: null, siblings: [], classes: [x.cls] });
        if (x.cls.signed) return json({ ok: true, results: [{ id: x.cls.id, ok: true, already: true }], name: x.p.name, stars: null, siblings: [] });
        if (!s(b.pin) && !x.cls.open) return json({ ok: false, results: [{ id: x.cls.id, ok: false, error: x.why }], name: x.p.name });
        if (s(b.pin)) { const pp = await pinChk(s(b.pin)); if (!pp.ok) return json({ ok: false, pinError: pp.error }); }
        const r = await evIn(dev.school, s(b.id), s(b.pin) ? "Staff on the tablet" : "Tablet", dev.id);
        return json({ ok: r.ok, results: [{ id: x.cls.id, ok: r.ok, error: r.error, signin: 0 }], efcOn: false, stars: null, siblings: [], name: x.p.name, askStay: !!(r as { askStay?: boolean }).askStay, details: (r as { details?: unknown }).details ?? null });
      }
      if (act === "campjoin") { const m = s(b.member) ? (await members()).find((x) => s(x["Member ID"]) === s(b.member)) ?? null : null; // 21 Dec 2026: camp at the door, from the tablet
        if (s(b.member) && !m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        return json(await evJoin(dev.school, b, dev.id, m)); }
      if (act === "evdetails" && s(b.id).startsWith("e_")) return json(await evDetails(dev.school, s(b.id), b));
      if (act === "evstay" && s(b.id).startsWith("e_")) return json(await evStay(dev.school, s(b.id), b.stay === true ? true : b.stay === false ? false : null)); // 21 Dec 2026: "Staying for classes after camp?"
      if (act === "evout" && s(b.id).startsWith("e_")) return json(await evOutSelf(dev.school, s(b.id), b, dev.id)); // 19 Dec 2026: a parent signs their child out
      if (act === "evdash" || act === "evdo") { // staff only (PIN): today's events at this school, and signing kids out
        const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        if (act === "evdash") return json(await evDash(dev.school));
        if (s(b.op) === "in") return json(await evIn(dev.school, "e_" + s(b.ev) + "|" + s(b.person), "Staff on the tablet", dev.id));
        return json(await evAct(s(b.op), b, "Staff on the tablet"));
      }
      if ((act === "student" || act === "signin") && s(b.id).startsWith("p_")) {
        const p = st.rules.promoIn || st.rules.trialIn ? (await promosHere(dev.school, st.rules)).find((x) => x.id === s(b.id)) : undefined;
        if (!p) return json({ ok: false, error: "We couldn't find your booking for today. Please see a member of staff." });
        const cl = await promoClass(dev.school, p, st.rules);
        if (act === "student") return json({ ok: true, id: p.id, name: p.name, prog: p.promo, promo: p.promo, age: "", away: "", photo: "", stars: null, siblings: [], classes: [cl] });
        const want = (Array.isArray(b.sessions) ? b.sessions : []).map(s);
        if (!want.includes(cl.id)) return json({ ok: false, results: want.map((id) => ({ id, ok: false, error: "You can only check in to your booked class" })), name: p.name });
        if (cl.signed) return json({ ok: true, results: [{ id: cl.id, ok: true, already: true }], name: p.name, stars: null, siblings: [] });
        if (!s(b.pin) && !cl.open) return json({ ok: false, results: [{ id: cl.id, ok: false, error: minsNow() < cl.opens ? "Sign-in hasn't opened yet" : "Sign-in has closed" }], name: p.name });
        const ins = await sql`insert into ama_os.checkin_signins (school, ymd, session_id, class_name, class_start, member_id, student, device_id, by_staff, efc_result, efc_ok)
          values (${dev.school}, ${ymdNow()}, ${cl.id}, ${cl.name}, ${cl.start}, ${"promo:" + p.id}, ${p.name}, ${dev.id}, ${s(b.pin) ? "Staff" : null}, ${(p.isPromo ? "Promotion: " : "") + p.promo + " (not in EFC)"}, ${null}) on conflict do nothing returning id`;
        // 23 Dec 2026 (Tate): the after-trial check says Attended by itself, and any no-show call for them is called off
        await (await import("../_shared/trialck.ts")).trialArrived({ ev: p.ev, school: dev.school, kid: p.name, cid: p.cid, parent: p.parent, cls: p.cls, t: p.t, by: s(b.pin) ? "Staff on the tablet" : "Check-in tablet" }).catch((e) => console.error("trial arrived", String(e)));
        const to = await staffOnNow(dev.school).catch((e) => { console.error("promo staff", String(e)); return [] as string[]; });
        const sent = to.length ? await notify(to, { title: p.promo + ": " + p.name.split(" ")[0] + " is here", body: p.name + " (" + p.promo + ") has checked in at " + dev.school + " for " + cl.name + " at " + t12(cl.start) + ".", url: "/", tag: "promo-" + p.id }).catch(() => null) : null;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Check-in tablet', '', 'staff', 'promotion family checked in', ${sql.json({ school: dev.school, device: dev.id, promo: p.promo, contact: p.cid, name: p.name, cls: cl.name, told: sent?.sent ?? [], notSet: sent?.none ?? to } as never)})`.catch(() => {});
        return json({ ok: true, results: [{ id: cl.id, ok: true, signin: Number(ins[0]?.id ?? 0) }], efcOn: false, stars: null, siblings: [], name: p.name });
      }
      const m = s(b.id) ? (await members()).find((x) => s(x["Member ID"]) === s(b.id)) : null;
      if (act === "student") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        const ph = await sql`select mime, encode(img, 'base64') as b64 from ama_os.profile_photos where member_key = ${"efc:" + s(m["Member ID"])}`.catch(() => []);
        const [r, stars] = await Promise.all([classesFor(dev, m, !!b.all, st.rules), starsFor(m)]);
        const fk = famKey(m["Mobile"]), sibs = fk ? [...new Map((await members()).filter((x) => famKey(x["Mobile"]) === fk && s(x["Member ID"]) !== s(m["Member ID"])).map((x) => [s(x["Member ID"]), { id: s(x["Member ID"]), name: s(x["Student"]) }])).values()].slice(0, 6) : [];
        // 21 Dec 2026 (Tate): camp is open here: every member gets a Holiday camp option (the tablet asks who is picking up, the best number, classes after)
        const co = await campOpen(dev.school).catch(() => ({ open: false, only: false, camp: null })), inCamp = co.camp?.people.some((p) => nameKey(p.name) === nameKey(m["Student"]));
        const cj = co.open && !inCamp ? { id: "campjoin", name: "Holiday camp", start: co.camp!.start, end: co.camp!.end, kind: "campjoin", grading: false, open: true, signed: false } : null;
        const rr = co.only ? { ...r, classes: cj ? [cj] : [] } : cj ? { ...r, classes: [cj, ...((r as { classes?: unknown[] }).classes ?? [])] } : r;
        return json({ stars, siblings: sibs, ok: true, id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), age: m["Age"], away: m.school !== dev.school ? m.school : "",
          photo: ph.length ? "data:" + ph[0].mime + ";base64," + s(ph[0].b64).replace(/\s/g, "") : "", ...rr, ...(cj ? { campJoin: { parent: s(m["Parent"]).trim(), mobileMask: mask(String(m["Mobile"] ?? "").replace(/\D/g, "").replace(/^61/, "0").replace(/^4/, "04")) } } : {}) });
      }
      if (act === "signin") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        let byStaff = "";
        if (s(b.pin)) { const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error }); byStaff = "Staff"; }
        const tap = Number(b.at) || 0, late = tap > Date.now() - st.rules.offlineHours * 3600e3 && tap <= Date.now() + 60e3 ? Math.round((Date.now() - tap) / 60000) : 0; // saved on the tablet while offline: judged at the time it was tapped
        const day = await dayAt(dev.school), now = minsNow() - late, want = (Array.isArray(b.sessions) ? b.sessions : []).map(s).slice(0, 6);
        const results = [];
        for (const sid of want) {
          const cl = day.classes.find((x) => s(x.id) === sid); if (!cl) { results.push({ id: sid, ok: false, error: "That class isn't on today" }); continue; }
          if (!byStaff && kindOf(cl.name, st.rules) !== "open") { results.push({ id: sid, ok: false, booking: true, error: "Booking required" }); continue; }
          const w = winOf(cl, st.rules); if (!byStaff && (now < w.opens || now > w.closes)) { results.push({ id: sid, ok: false, error: now < w.opens ? "Sign-in hasn't opened yet" : "Sign-in has closed" }); continue; }
          results.push(await signIn(dev, m, cl, byStaff, st.efcOn));
        }
        // the stars were given there and then; the tablet celebrates the stars, any badge or streak bonus, and a level-up
        const got = results.map((r) => (r as { star?: Awaited<ReturnType<typeof classStar>> }).star).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof classStar>>>[];
        const stars = got.length ? { earned: got.reduce((a, x) => a + x.earned, 0), unlocked: got.flatMap((x) => x.unlocked), levelUp: got.map((x) => x.levelUp).filter(Boolean).pop() ?? null,
          ...(await starsFor(m)) } : await starsFor(m);
        const fk = famKey(m["Mobile"]), siblings = fk ? [...new Map((await members()).filter((x) => famKey(x["Mobile"]) === fk && s(x["Member ID"]) !== s(m["Member ID"])).map((x) => [s(x["Member ID"]), { id: s(x["Member ID"]), name: s(x["Student"]) }])).values()].slice(0, 6) : [];
        return json({ ok: results.every((r) => r.ok), results: results.map((r) => ({ ...r, star: undefined })), efcOn: st.efcOn, stars, siblings, name: m["Student"] });
      }
      if (act === "setschool") { // 12 Dec 2026 (Tate): staff mode moves this tablet to another school (staff PIN), with no new code
        const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        if (!b.school) return json({ ok: true, schools: SCHOOLS, school: dev.school });
        const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose the school." });
        await sql`update ama_os.checkin_devices set school = ${school} where id = ${dev.id} and revoked_at is null`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Check-in tablet', '', 'staff', 'check-in tablet school changed', ${sql.json({ device: dev.id, name: dev.name, from: dev.school, to: school } as never)})`;
        return json({ ok: true, school });
      }
      if (act === "clock") return json(await clock(dev, b, st.rules.clockAll));
      if (act === "clockres") return json(await clockRes(dev, s(b.ticket)));
      if (act === "clockfind") { // the staff clock buttons for a name typed on the tablet (Deputy), with the managers who can do it for them
        const q = nameKey(b.q), [clk, mg] = await Promise.all([clockButtons(q, dev.school, st.rules.clockAll).catch((e) => { console.error("clock", String(e)); return []; }), managerRows()]);
        // 15 Dec 2026 (Tate: "I tap on my EFC name and can either sign in to class or clock in or out"): the EFC records that are this
        // staff member (same mobile, or the same full name), so the tablet shows one name with both
        if (clk.length) {
          const ph = new Map((await sql`select email, regexp_replace(coalesce(phone, ''), '\\D', '', 'g') as p from ama_os.staff where email = any(${clk.map((c) => c.key).filter(Boolean)})`).map((r) => [s(r.email), s(r.p).slice(-9)]));
          const all = await members().catch(() => [] as Row[]);
          const lkKey = (c: { key: string; emp?: unknown }) => c.key || "deputy:" + String(c.emp ?? ""); // Deputy-only staff are linked by employee id
          // linked by hand (ama_os.staff_efc_link) when the EFC record has a parent's mobile and email
          const lk = new Map<string, string[]>(); for (const r of await sql`select staff_email, member_id from ama_os.staff_efc_link where staff_email = any(${clk.map(lkKey)})`.catch(() => [])) lk.set(s(r.staff_email), [...(lk.get(s(r.staff_email)) ?? []), s(r.member_id)]);
          for (const c of clk) { const m9 = ph.get(c.key) ?? "", nm = nameKey(c.name);
            // family mobiles and emails are shared, so those also need the same first name (Jarvis isn't Tate)
            const f = nm.split(" ")[0], em = c.key.includes("@staff.") ? "" : c.key.toLowerCase();
            (c as Record<string, unknown>).mids = [...new Set(all.filter((m) => { const sn = nameKey(m["Student"]), sf = sn.split(" ")[0];
              if (nm.includes(" ") && sn === nm) return true;
              const sameF = f.length >= 3 && (sf === f || sf.startsWith(f) || f.startsWith(sf));
              return sameF && ((m9.length === 9 && s(m["Mobile"]).replace(/\D/g, "").slice(-9) === m9) || (!!em && s(m["Email"]).toLowerCase() === em)); })
              .map((m) => s(m["Member ID"])).concat(lk.get(lkKey(c)) ?? []))].slice(0, 6); }
        }
        return json({ ok: true, clock: clk, managers: clk.length ? mg.map((x) => ({ key: x.key, name: x.name })) : [] });
      }
      if (act === "clocklist") { const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error }); return json(await clockList(dev.school)); } // staff menu (tablet staff PIN)
      if (act === "clockfor") return json(await clockFor(dev, b)); // the manager's own PIN is checked inside
      if (act === "staff") { const p = await pinChk(s(b.pin)); return json(p.ok ? { ok: true } : { ok: false, error: p.error }); }
      if (act === "photo") { // staff mode: take a student's photo on the tablet for a student who has none (or a poor one)
        const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        const pm = (await members()).find((x) => s(x["Member ID"]) === s(b.member)); if (!pm) return json({ ok: false, error: "Student not found." });
        const mt = s(b.img).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/); if (!mt) return json({ ok: false, error: "No photo." });
        const img = Uint8Array.from(atob(mt[2]), (ch) => ch.charCodeAt(0)); if (img.length < 500 || img.length > 400000) return json({ ok: false, error: "That photo didn't work. Try again." });
        const nm = s(pm["Student"]), nk = nm.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim(), m9 = s(pm["Mobile"]).replace(/\D/g, "").slice(-9);
        // src_updated_at = now(): a newer photo from the Toolkit (grading photos) still replaces it later
        await sql`insert into ama_os.profile_photos (member_key, name, name_key, efc_reference, school, m9, mime, img, src_updated_at, saved_at)
          values (${"efc:" + s(pm["Member ID"])}, ${nm}, ${nk}, ${s(pm["Reference"]) || null}, ${pm.school}, ${m9}, ${mt[1]}, ${img}, now(), now())
          on conflict (member_key) do update set mime = excluded.mime, img = excluded.img, src_updated_at = now(), saved_at = now()`;
        await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Staff (check-in tablet)', '', 'staff', 'student photo taken on check-in tablet', ${sql.json({ school: dev.school, device: dev.id, member: s(pm["Member ID"]) } as never)})`;
        return json({ ok: true });
      }
      if (act === "roster" || act === "remove") { // staff only (PIN): who is in each class today, and taking out a wrong sign-in
        const p = await pinChk(s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        if (act === "remove") {
          const by = ipad ? s(dev.name) || "Class iPad" : "Staff (check-in tablet)";
          const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = ${by} where id = ${Number(b.signin) || 0} and school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null returning id, efc_ok, efc_result, ymd::text, session_id, member_id`;
          if (r.length) await voidClassStar(s(r[0].ymd), s(r[0].session_id), s(r[0].member_id), by);
          // 19 Dec 2026 (Tate: "if we tap a class they checked into it can undo it and remove the booking from EFC too"): the booking this sign-in made is cancelled in EFC
          return json({ ok: !!r.length, ...(r.length ? await undoNote(r[0], by) : {}) });
        }
        const day = await dayAt(dev.school, ipad ? !!b.fresh : true), list = await sql`select id, session_id, member_id, student, at, by_staff, efc_ok, efc_result from ama_os.checkin_signins where school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null order by student`;
        const byId = Object.fromEntries((await members()).map((x) => [s(x["Member ID"]), x]));
        const awards = await (await import("../_shared/lsa.ts")).lsaByClass(dev.school, ymdNow()).catch(() => ({} as Record<string, never[]>));
        const BM = ipad ? await beltMap().catch(() => ({} as Record<string, string>)) : {} as Record<string, string>; // 14 Dec 2026: service awards to present
        return json({ ok: true, classes: day.classes.map((cl) => {
          const rows = list.filter((r) => s(r.session_id) === s(cl.id)), seen = new Set(rows.map((r) => s(r.member_id)));
          const owes = (id: string) => Math.max(0, Math.round(Number(s(byId[id]?.["Overdue"]).replace(/[^\d.]/g, "")) || 0)); // staff only, never shown to students
          // 13 Dec 2026 (Tate): staff page tags: visiting from another school, new (first few classes), back after a break
          const tags = (id: string) => { const x = byId[id]; if (!x) return { belt: BM[id] || "" }; const tot = Number(s(x["Total classes"]).replace(/\D/g, "")), last = s(x["Last attended"]).slice(0, 10);
            const gap = /^\d{4}-\d{2}-\d{2}$/.test(last) ? Math.floor((Date.parse(ymdNow()) - Date.parse(last)) / 864e5) : 0;
            return { belt: BM[id] || "", away: x.school !== dev.school ? x.school : "", isNew: s(x["Total classes"]) !== "" && tot <= 3, back: gap >= 21 ? Math.floor(gap / 7) : 0 }; };
          const efcOnly = Object.entries(day.booked[s(cl.id)] ?? {}).filter(([id, pres]) => pres && !seen.has(id)).map(([id]) => ({ member_id: id, student: s(byId[id]?.["Student"]) || "Someone (in EFC)", efc: true, overdue: owes(id), ...tags(id) }));
          const waiting = Object.entries(day.booked[s(cl.id)] ?? {}).filter(([id, pres]) => !pres && !seen.has(id)).map(([id]) => ({ member_id: id, student: s(byId[id]?.["Student"]) || "Someone (in EFC)", overdue: owes(id), ...tags(id) })).sort((x, y) => x.student.localeCompare(y.student));
          return { ...cl, lsa: awards[s(cl.id)] || [], waiting, people: rows.map((r) => ({ promo: s(r.member_id).startsWith("promo:") ? s(r.efc_result).replace(/^Promotion: | \(not in EFC\)$/g, "") : "", signin: r.id, member_id: r.member_id, student: r.student, at: r.at, staff: !!r.by_staff, efcOk: r.efc_ok, efcResult: r.efc_result, overdue: owes(s(r.member_id)), ...tags(s(r.member_id)) })).concat(efcOnly as never[]) }; }) });
      }
    }

    // ---------- staff, in AMA OS ----------
    const a = await requireStaff(req);
    if (!a.staff) return json({ ok: false, error: a.error }, a.status ?? 401);
    const me = a.staff;
    // 13 Dec 2026 (Tate): the double class page, opened in a browser already signed in to AMA OS: no PIN needed.
    if (act === "oslogin") {
      const school = SCHOOLS.find((x) => x === s(b.school)) ?? SCHOOLS[0];
      const token = newToken(), mus = s(b.app) === "music", name = ((mus ? "Music: " : "Double class: ") + me.name).slice(0, 40);
      const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by) values (${school}, ${name}, ${await sha256(token)}, ${me.name}) returning id`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${mus ? "music page signed in (AMA OS)" : "double class page signed in (AMA OS)"}, ${sql.json({ school, device: d[0].id } as never)})`;
      return json({ ok: true, token, school, name, who: me.name });
    }
    if (act === "clslogin") return json(await classIpad(SCHOOLS.find((x) => x === s(b.school)) ?? SCHOOLS[0], me.name, "AMA OS", b.old)); // the class iPad, signed in to AMA OS in this browser
    if (!can(me, "s.ckadmin") && !(act === "qrlink" && can(me, "ckboss"))) return json({ ok: false, error: "Check-in tablets isn't switched on for you. Ask Mark (Staff access)." }, 403);
    const audit = (action: string, detail: Row) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${action}, ${sql.json(detail as never)})`;
    if (act === "admin") {
      const ymd = ymdNow();
      const [devices, sets, counts, recent, leads] = await Promise.all([
        sql`select id, school, name, created_by, created_at, last_seen, kiosk, cmd from ama_os.checkin_devices where revoked_at is null order by school, name`,
        sql`select school, efc_on, staff_pin_hash is not null as pin, rules, kiosk, updated_by, updated_at from ama_os.checkin_settings`,
        sql`select school, count(*)::int as n, count(*) filter (where efc_ok = false)::int as efc_failed from ama_os.checkin_signins where ymd = ${ymd} and removed_at is null group by school`,
        sql`select id, school, class_name, class_start, student, at, by_staff, efc_ok, efc_result from ama_os.checkin_signins where ymd = ${ymd} and removed_at is null order by at desc limit 200`,
        sql`select id, at, school, child, parent, mobile, age, done_at, done_by from ama_os.checkin_leads where done_at is null or done_at > now() - interval '7 days' order by done_at nulls first, at desc limit 100`]);
      const writable = Object.fromEntries(await Promise.all(SCHOOLS.map(async (x) => [x, await efcCanWrite(x)])));
      const all = sets.find((x) => x.school === "*");
      const fk = fkOf(all?.kiosk);
      return json({ ok: true, msgs: await msgList(sql).catch(() => ({})), schools: SCHOOLS, devices, fk: { port: fk.port, keySet: !!fk.key, key2Set: !!fk.key2 }, settings: sets.map((x) => ({ ...x, rules: undefined, kiosk: undefined })), counts, recent, leads, writable, canEfc: can(me, "admin"), rules: cleanRules(all?.rules), defaults: RULES_DEF });
    }
    // 13 Dec 2026 (Tate): setting tablets up needs "Set up check-in tablets" (ckboss); seeing them, leads and taking out a sign-in only the screen
    if (["code", "revoke", "rename", "pin", "rules", "qrlink", "ckcmd", "dblmsg", "fkset"].includes(act) && !can(me, "ckboss")) return json({ ok: false, error: "Setting up check-in tablets isn't switched on for you. Ask Mark (Staff access: Set up check-in tablets)." }, 403);
    if (act === "qrlink") { // 13 Dec 2026 (Tate): a manager signed in to AMA OS scanned a tablet's QR
      return json(await linkTablet(s(b.nonce), b.school, b.name, me.name, "AMA OS"));
    }
    if (act === "code") {
      const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose the school." });
      const code = newCode();
      await sql`delete from ama_os.checkin_codes where expires_at < now() - interval '1 day'`;
      await sql`insert into ama_os.checkin_codes (code_hash, school, name, created_by, expires_at) values (${await sha256("code:" + code)}, ${school}, ${s(b.name).trim().slice(0, 40)}, ${me.name}, now() + interval '10 minutes') on conflict (code_hash) do update set school = excluded.school, name = excluded.name, created_by = excluded.created_by, expires_at = excluded.expires_at, used_at = null`;
      await audit("check-in tablet code", { school, name: s(b.name).slice(0, 40) });
      return json({ ok: true, code, school, minutes: 10 });
    }
    if (act === "revoke") {
      const r = await sql`update ama_os.checkin_devices set revoked_at = now(), revoked_by = ${me.name} where id = ${s(b.id)} and revoked_at is null returning school, name`;
      if (r.length) await audit("check-in tablet disconnected", { id: s(b.id), school: r[0].school, name: r[0].name });
      return json({ ok: !!r.length });
    }
    if (act === "dblmsg") { // 2 Jan 2027 (Tate): a message on a school's double class tablet
      const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose the school." });
      if (b.off) { await msgOk(sql, school); await audit("double class tablet message taken off", { school }); return json({ ok: true }); }
      const r = await msgSet(sql, school, me.name, b.text, b.mins); if (r.ok) await audit("double class tablet message", { school, text: r.msg!.text, until: r.msg!.until }); return json(r);
    }
    if (act === "ckcmd") { // 15 Dec 2026 (Tate): reload a tablet's check-in page, show its name on it, or close FreeKiosk's screensaver
      const what = ["reload", "name", "wake", "music"].find((x) => x === s(b.do)); if (!what) return json({ ok: false, error: "Pick what to send." });
      const op = ["play", "pause", "next", "prev", "vol", "list", "shuf", "loop"].find((x) => x === s(b.op)) ?? "";
      if (what === "music" && !op) return json({ ok: false, error: "Pick what the music should do." });
      const cmd = { id: newToken(8), do: what, by: me.name, at: new Date().toISOString(), ...(what === "music" ? { op, v: op === "vol" ? Math.max(0, Math.min(100, Math.round(Number(b.v) || 0))) : op === "list" ? s(b.v).slice(0, 60) : op === "shuf" || op === "loop" ? !!b.v : null } : {}) };
      const r = await sql`update ama_os.checkin_devices set cmd = ${sql.json(cmd as never)} where id = ${s(b.id)} and revoked_at is null returning school, name`;
      if (r.length) await audit("check-in tablet command", { id: s(b.id), school: r[0].school, name: r[0].name, do: what, op: cmd.op });
      return json({ ok: !!r.length, error: r.length ? undefined : "That tablet isn't connected any more." });
    }
    if (act === "fkset") { // FreeKiosk REST API port and key (a blank key keeps the one saved; clear: true removes it)
      const was = fkOf((await sql`select kiosk from ama_os.checkin_settings where school = '*'`)[0]?.kiosk);
      const key = b.clear ? "" : s(b.key).trim() || was.key, key2 = b.clear || b.clear2 ? "" : s(b.key2).trim() || was.key2;
      const fk = { port: between(b.port, 1, 65535, 8080), key: key.slice(0, 200), key2: key2.slice(0, 200) };
      await sql`insert into ama_os.checkin_settings (school, kiosk, updated_by, updated_at) values ('*', ${sql.json(fk as never)}, ${me.name}, now())
        on conflict (school) do update set kiosk = excluded.kiosk, updated_by = excluded.updated_by, updated_at = now()`;
      await audit("check-in FreeKiosk settings saved", { port: fk.port, key: fk.key ? "set" : "none", backup: fk.key2 ? "set" : "none" });
      return json({ ok: true, fk: { port: fk.port, keySet: !!fk.key, key2Set: !!fk.key2 } });
    }
    if (act === "rename") {
      const r = await sql`update ama_os.checkin_devices set name = ${s(b.name).trim().slice(0, 40)} where id = ${s(b.id)} and revoked_at is null returning id`;
      return json({ ok: !!r.length });
    }
    if (act === "pin") {
      const pin = s(b.pin);
      if (!/^\d{4,8}$/.test(pin) || /^(\d)\1+$/.test(pin) || "0123456789".includes(pin)) return json({ ok: false, error: "Use 4 to 8 digits, not all the same and not in order." });
      await sql`insert into ama_os.checkin_settings (school, staff_pin_hash, updated_by, updated_at) values ('*', ${await sha256("all:" + pin)}, ${me.name}, now())
        on conflict (school) do update set staff_pin_hash = excluded.staff_pin_hash, updated_by = excluded.updated_by, updated_at = now()`;
      await audit("check-in staff PIN set", { schools: "all" });
      return json({ ok: true });
    }
    if (act === "classnames") { // every class name in EFC over the next 2 weeks (all schools), so staff can set how each is checked in
      const k = "checkin_classnames", hit = b.fresh ? [] : await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '6 hours'`;
      if (hit.length) return json({ ok: true, ...(hit[0].data as Row) });
      const from = ymdNow(), to = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date(Date.now() + 14 * 864e5)), seen = new Map<string, { name: string; schools: string[] }>();
      let failed = 0;
      await Promise.all(SCHOOLS.map(async (sc) => {
        try { const loc = await efcLoc(sc), r = await efcGet(sc, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + from + "&dateTo=" + to);
          if (r.code !== 200 || !Array.isArray(r.body)) { failed++; return; }
          for (const x of r.body as Row[]) { if ((x.location as Row)?.id !== loc) continue; const key = classKey(x.name); if (!key) continue;
            const e = seen.get(key) ?? { name: s(x.name).trim(), schools: [] }; if (!e.schools.includes(sc)) e.schools.push(sc); seen.set(key, e); }
        } catch { failed++; } }));
      const out = { classes: [...seen.entries()].map(([key, v]) => ({ key, ...v, auto: isGrading(v.name) ? "booking" : "open" })).sort((x, y) => x.name.localeCompare(y.name)), failed };
      if (!failed) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
      return json({ ok: true, ...out });
    }
    if (act === "rules") {
      const r = cleanRules(b.rules);
      if (!["mark", "tate"].includes(s(me.name).trim().split(/\s+/)[0].toLowerCase())) { const was = (await settingsOf("*")).rules; r.clockAll = was.clockAll; r.promoIn = was.promoIn; r.trialIn = was.trialIn; r.trialCallMins = was.trialCallMins; r.clockApp = was.clockApp; r.ldPush = was.ldPush; } // Mark's call // 9 Dec 2026: Deputy clock-in for all staff is Mark's call
      await sql`insert into ama_os.checkin_settings (school, rules, updated_by, updated_at) values ('*', ${sql.json(r as never)}, ${me.name}, now())
        on conflict (school) do update set rules = excluded.rules, updated_by = excluded.updated_by, updated_at = now()`;
      await audit("check-in tablet rules saved", { ...r, classes: Object.keys(r.classes).length });
      return json({ ok: true, rules: r });
    }
    if (act === "leaddone") { // marked done, never deleted
      const r = await sql`update ama_os.checkin_leads set done_at = case when ${!!b.undo} then null else now() end, done_by = case when ${!!b.undo} then null else ${me.name} end where id = ${Number(b.id) || 0} returning id`;
      return json({ ok: !!r.length });
    }
    if (act === "efc") {
      if (!can(me, "admin")) return json({ ok: false, error: "Only an admin can switch EFC booking on or off." }, 403);
      const school = SCHOOLS.find((x) => x === s(b.school)); if (!school) return json({ ok: false, error: "Choose the school." });
      if (b.on && !(await efcCanWrite(school))) return json({ ok: false, error: "AMA OS can't write to EFC for " + school + " yet." });
      await sql`insert into ama_os.checkin_settings (school, efc_on, updated_by, updated_at) values (${school}, ${!!b.on}, ${me.name}, now())
        on conflict (school) do update set efc_on = excluded.efc_on, updated_by = excluded.updated_by, updated_at = now()`;
      await audit("check-in EFC booking " + (b.on ? "on" : "off"), { school });
      return json({ ok: true });
    }
    if (act === "remove") {
      const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = ${me.name} where id = ${Number(b.id) || 0} and removed_at is null returning id, efc_ok, efc_result, school, student, class_name, ymd::text, session_id, member_id`;
      if (r.length) await voidClassStar(s(r[0].ymd), s(r[0].session_id), s(r[0].member_id), me.name);
      if (r.length) await audit("check-in sign-in taken out", { id: Number(b.id), school: r[0].school, class: r[0].class_name });
      return json({ ok: !!r.length, ...(r.length ? await undoNote(r[0], me.name) : {}) });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    console.error("checkin", String((e as Error).message ?? e));
    return json({ ok: false, error: "Something went wrong. Please see a member of staff." }, 500);
  }
});
