// amaos-checkin: the class check-in tablets (8 Dec 2026, Tate; from the Toolkit's check-in mock-up).
// Tablet actions (no sign-in): a tablet is connected once with a 6-digit code made in AMA OS, then sends its device key with
//   every call (only its hash is stored). Students type 2+ letters of their name, tap their name, tap their classes.
//   Classes and who is already in come from EFC (today's timetable and bookings for the tablet's school).
// Practice mode (default for every school): sign-ins are recorded in AMA OS only. With EFC booking switched on for the school
//   (admins, after Mark's OK), each sign-in is also booked into the EFC class and marked present (Live attendance's own step).
// Staff actions (signed in to AMA OS, screen permission s.ckadmin): make a connect code, list and disconnect tablets, today's
//   sign-ins, the staff PIN; EFC booking on/off needs admin.
// Deployed with --no-verify-jwt. Uses the ama_os_app login only.
import { can, cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";
import { efcCanWrite, efcGet, efcLoc, SCHOOLS } from "../_shared/efc.ts";
import { liveAdd } from "../_shared/liveatt.ts";
import { tab } from "../_shared/wave1.ts";

type Row = Record<string, unknown>;
const TZ = "Australia/Sydney", s = (v: unknown) => String(v ?? "");
const ymdNow = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const minsNow = () => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number); return h * 60 + m; };
const mins = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const OPEN_BEFORE = 30, CLOSE_AFTER = 15; // sign-in opens 30 minutes before a class and closes 15 minutes after it starts
const NOT_PROGRAMMES = /^(birthday parties|holds|manual payment|old leads|ndis)$/i;
const nameKey = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

function newToken(n = 24) { const b = new Uint8Array(n); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function newCode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 1000000).padStart(6, "0"); }

/** Today's classes at a school from EFC, and who is booked or present in each (kept for 60 seconds). */
async function dayAt(school: string, fresh = false) {
  const ymd = ymdNow(), k = "checkin_day_" + school + "_" + ymd;
  if (!fresh) { const hit = await sql`select data from ama_os.cache where key = ${k} and at > now() - interval '60 seconds'`; if (hit.length) return hit[0].data as { classes: Row[]; booked: Record<string, Record<string, boolean>>; error: string }; }
  const loc = await efcLoc(school), L = "/version/1/locations/" + loc;
  const [ses, bk] = await Promise.all([efcGet(school, L + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd), efcGet(school, L + "/calendar/sessions/" + ymd + "/bookings")]);
  const classes = (Array.isArray(ses.body) ? ses.body as Row[] : []).filter((x) => (x.location as Row)?.id === loc && s(x.date).slice(0, 10) === ymd)
    .map((x) => ({ id: s(x.id), name: s(x.name), prog: s((x.programme as Row)?.name), start: s(x.startTime).slice(0, 5), end: s(x.endTime).slice(0, 5) }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  const booked: Record<string, Record<string, boolean>> = {}; // session id -> member id -> present
  for (const x of (Array.isArray(bk.body) ? bk.body as Row[] : [])) {
    if (x.status === "cancelled") continue; const sid = s((x.bookable as Row)?.id), mid = s((x.member as Row)?.id); if (!sid || !mid) continue;
    (booked[sid] = booked[sid] || {})[mid] = !!(x.attended || (x.checkIn as Row)?.status === "present");
  }
  const out = { classes, booked, error: ses.code !== 200 ? "EFC didn't send today's classes just now." : "" };
  if (!out.error) await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return out;
}

/** Every enrolled member AMA OS has from EFC (all schools), with their home school. */
async function members() {
  const out: (Row & { school: string })[] = [];
  for (const h of await sql`select key, data from ama_os.cache where key like 'efc_school_%'`) for (const r of (h.data as { rows: Row[] }).rows) out.push({ ...r, school: s(h.key).replace("efc_school_", "") });
  return out;
}
const groupsOf = (m: Row) => s(m["Groups"]).split(",").map((g) => g.trim()).filter((g) => g && !NOT_PROGRAMMES.test(g));
/** Does this class suit this student? By their EFC groups against the class name (Little/Mini Dragons only see their own). */
function fits(groups: string[], className: string) {
  const c = className.toLowerCase();
  if (/grading/.test(c)) return false; // gradings are booked separately
  if (/family/.test(c)) return groups.length > 0;
  return groups.some((g) => { const w = g.toLowerCase();
    if (w === "dragons") return /\bdragons?\b/.test(c.replace(/(little|mini) dragons?/g, ""));
    if (w === "adults" && /kung fu|tigers|falcons|cubs/.test(c) && !groups.some((x) => /tigers|falcons|cubs/i.test(x))) return false; // Taekwondo adults don't see Kung Fu adults
    return c.includes(w.replace(/s$/, "")); });
}
const winOf = (c: Row) => { const st = mins(s(c.start)); return { opens: st - OPEN_BEFORE, closes: st + CLOSE_AFTER }; };

/** AMA Stars (owned by the hub): the family's balance, from AMA OS's copy of the hub's Stars ledger and its Stars settings.
    Class stars are given by the hub from EFC attendance, so a tablet sign-in earns a star only once it is booked into EFC.
    Nothing shows while Stars is switched off in the hub. Balance follows the hub: stars expire after expireMonths, rewards use the oldest first. */
async function starsOf(mobile: unknown) {
  const k = s(mobile).replace(/\D/g, "").slice(-9); if (k.length !== 9) return null;
  const c = await sql`select data from ama_os.cache where key like 'hub:%:stars:cfg' order by at desc limit 1`;
  const cfg = (c[0]?.data as { cfg?: { on?: boolean; earn?: { cls?: number }; rewards?: { s: number; t: string }[]; expireMonths?: number } })?.cfg;
  if (!cfg?.on) return null;
  const rows = (await tab("Stars ledger", "Ref")).filter((r) => s(r["Mobile"]).replace(/\D/g, "").slice(-9) === k)
    .map((r) => ({ at: new Date(s(r["At"])), n: Number(r["Stars"]) || 0 }));
  const cut = new Date(); cut.setMonth(cut.getMonth() - (Number(cfg.expireMonths) || 12));
  let spent = rows.filter((x) => x.n < 0).reduce((a, x) => a - x.n, 0), balance = 0;
  for (const x of rows.filter((x) => x.n > 0).sort((a, b) => a.at.getTime() - b.at.getTime())) { let left = x.n; const use = Math.min(left, spent); left -= use; spent -= use; if (x.at >= cut) balance += left; }
  const next = (cfg.rewards ?? []).filter((r) => r.s > balance).sort((a, b) => a.s - b.s)[0] ?? null;
  return { balance, next, perClass: Number(cfg.earn?.cls) || 0 };
}

async function deviceOf(token: string) {
  if (!token || token.length < 20) return null;
  const r = await sql`select id, school, name from ama_os.checkin_devices where token_hash = ${await sha256(token)} and revoked_at is null`;
  if (!r.length) return null;
  await sql`update ama_os.checkin_devices set last_seen = now() where id = ${r[0].id} and (last_seen is null or last_seen < now() - interval '1 minute')`;
  return r[0] as { id: string; school: string; name: string };
}
async function settingsOf(school: string) {
  const r = await sql`select efc_on, staff_pin_hash from ama_os.checkin_settings where school = ${school}`;
  return { efcOn: !!r[0]?.efc_on, pinHash: s(r[0]?.staff_pin_hash) };
}
/** A staff PIN typed on a tablet. 5 wrong tries lock that tablet's PIN pad for 5 minutes. */
async function pinOk(dev: { id: string; school: string }, pin: string) {
  const lk = "checkin_pinfail_" + dev.id, f = await sql`select data, at from ama_os.cache where key = ${lk} and at > now() - interval '5 minutes'`;
  const fails = f.length ? Number((f[0].data as { n?: number }).n ?? 0) : 0;
  if (fails >= 5) return { ok: false, error: "Too many wrong PINs. Wait 5 minutes." };
  const st = await settingsOf(dev.school);
  if (!st.pinHash) return { ok: false, error: "No staff PIN is set for " + dev.school + " yet. Set it in AMA OS (Check-in tablets)." };
  if (/^\d{4,8}$/.test(pin) && (await sha256(dev.school + ":" + pin)) === st.pinHash) { await sql`delete from ama_os.cache where key = ${lk}`; return { ok: true, error: "" }; }
  await sql`insert into ama_os.cache (key, data, at) values (${lk}, ${sql.json({ n: fails + 1 } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
  return { ok: false, error: "Wrong PIN." };
}

/** Sign one student in to one class: recorded here; booked into EFC as well when EFC booking is on for the school. */
async function signIn(dev: { id: string; school: string; name: string }, m: Row & { school: string }, c: Row, byStaff: string, efcOn: boolean) {
  const ymd = ymdNow(), mid = s(m["Member ID"]), sid = s(c.id);
  const had = await sql`select id, efc_ok from ama_os.checkin_signins where ymd = ${ymd} and session_id = ${sid} and member_id = ${mid} and removed_at is null`;
  if (had.length && (had[0].efc_ok !== false || !efcOn)) return { id: sid, ok: true, already: true };
  let efcResult: string | null = null, efcOk: boolean | null = null;
  if (efcOn) {
    const r = await liveAdd({ first: "checkin", name: byStaff ? byStaff + " (check-in tablet)" : "Check-in tablet (" + (dev.name || dev.school) + ")" },
      { school: dev.school, session: sid, memberId: mid, student: s(m["Student"]), className: s(c.name), time: s(c.start), reason: byStaff ? "Signed in by staff on the check-in tablet" : "Signed in on the check-in tablet" }, ymd, tab);
    efcOk = !!r.ok; efcResult = s(r.ok ? r.result : r.error).slice(0, 300);
  }
  if (had.length) await sql`update ama_os.checkin_signins set efc_result = ${efcResult}, efc_ok = ${efcOk}, at = now() where id = ${had[0].id}`;
  else await sql`insert into ama_os.checkin_signins (school, ymd, session_id, class_name, class_start, member_id, student, device_id, by_staff, efc_result, efc_ok)
    values (${dev.school}, ${ymd}, ${sid}, ${s(c.name)}, ${s(c.start)}, ${mid}, ${s(m["Student"])}, ${dev.id}, ${byStaff || null}, ${efcResult}, ${efcOk}) on conflict do nothing`;
  if (efcOn) await sql`delete from ama_os.cache where key = ${"checkin_day_" + dev.school + "_" + ymd}`;
  return { id: sid, ok: efcOn ? !!efcOk : true, error: efcOn && !efcOk ? "EFC didn't take it" : "" };
}

/** One student's classes today at this tablet's school. */
async function classesFor(dev: { id: string; school: string }, m: Row, all: boolean) {
  const day = await dayAt(dev.school), now = minsNow(), mid = s(m["Member ID"]), g = groupsOf(m);
  const mine = await sql`select session_id from ama_os.checkin_signins where ymd = ${ymdNow()} and member_id = ${mid} and removed_at is null`;
  const signed = new Set(mine.map((r) => s(r.session_id)));
  return { error: day.error, classes: day.classes.filter((c) => all || fits(g, s(c.name)) || day.booked[s(c.id)]?.[mid] !== undefined).filter((c) => mins(s(c.end || c.start)) + 5 > now || signed.has(s(c.id)))
    .map((c) => { const w = winOf(c), inEfc = day.booked[s(c.id)]?.[mid] === true;
      return { id: c.id, name: c.name, start: c.start, end: c.end, signed: signed.has(s(c.id)) || inEfc, open: now >= w.opens && now <= w.closes, opens: w.opens, closes: w.closes,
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
      const fk = "checkin_pairfail", f = await sql`select data from ama_os.cache where key = ${fk} and at > now() - interval '10 minutes'`;
      if (f.length && Number((f[0].data as { n?: number }).n ?? 0) >= 30) return json({ ok: false, error: "Too many wrong codes. Wait 10 minutes and make a new code." });
      const r = code.length === 6 ? await sql`update ama_os.checkin_codes set used_at = now() where code_hash = ${await sha256("code:" + code)} and used_at is null and expires_at > now() returning school, name, created_by` : [];
      if (!r.length) { await sql`insert into ama_os.cache (key, data, at) values (${fk}, ${sql.json({ n: 1 } as never)}, now()) on conflict (key) do update set data = jsonb_build_object('n', coalesce((ama_os.cache.data->>'n')::int, 0) + 1)`; return json({ ok: false, error: "That code didn't work. Codes last 10 minutes and work once." }); }
      const token = newToken(), name = s(b.name).trim().slice(0, 40) || s(r[0].name) || "Tablet";
      const d = await sql`insert into ama_os.checkin_devices (school, name, token_hash, created_by) values (${r[0].school}, ${name}, ${await sha256(token)}, ${r[0].created_by}) returning id`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${s(r[0].created_by)}, '', 'staff', 'check-in tablet connected', ${sql.json({ school: r[0].school, name, device: d[0].id } as never)})`;
      return json({ ok: true, token, school: r[0].school, name });
    }

    // ---------- the tablet ----------
    if (["state", "search", "student", "signin", "staff", "remove", "roster"].includes(act)) {
      const dev = await deviceOf(s(b.device));
      if (!dev) return json({ ok: false, unpaired: true, error: "This tablet isn't connected. Ask a staff member for a code." }, 401);
      const st = await settingsOf(dev.school);
      if (act === "state") {
        const day = await dayAt(dev.school, !!b.fresh), now = minsNow();
        return json({ ok: true, school: dev.school, name: dev.name, efcOn: st.efcOn, pin: !!st.pinHash, now, error: day.error,
          classes: day.classes.filter((x) => mins(s(x.end || x.start)) + 5 > now).map((x) => { const w = winOf(x); return { id: x.id, name: x.name, start: x.start, end: x.end, open: now >= w.opens && now <= w.closes, on: now >= mins(s(x.start)) && now < mins(s(x.end || x.start)) }; }) });
      }
      if (act === "search") { // names only show after 2 letters, and only up to 12, so no one can scroll the member list
        const q = nameKey(b.q); if (q.replace(/ /g, "").length < 2) return json({ ok: true, results: [] });
        const words = q.split(" "), all = await members();
        const hits = all.filter((m) => { const n = nameKey(m["Student"]).split(" "); return words.every((w) => n.some((x) => x.startsWith(w))); })
          .sort((x, y) => (x.school === dev.school ? 0 : 1) - (y.school === dev.school ? 0 : 1) || s(x["Student"]).localeCompare(s(y["Student"]))).slice(0, 12);
        return json({ ok: true, results: hits.map((m) => ({ id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), away: m.school !== dev.school ? m.school : "" })) });
      }
      const m = s(b.id) ? (await members()).find((x) => s(x["Member ID"]) === s(b.id)) : null;
      if (act === "student") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        const ph = await sql`select mime, encode(img, 'base64') as b64 from ama_os.profile_photos where member_key = ${"efc:" + s(m["Member ID"])}`.catch(() => []);
        const [r, stars] = await Promise.all([classesFor(dev, m, !!b.all), starsOf(m["Mobile"]).catch(() => null)]);
        return json({ stars, ok: true, id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), age: m["Age"], away: m.school !== dev.school ? m.school : "",
          photo: ph.length ? "data:" + ph[0].mime + ";base64," + s(ph[0].b64).replace(/\s/g, "") : "", ...r });
      }
      if (act === "signin") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        let byStaff = "";
        if (s(b.pin)) { const p = await pinOk(dev, s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error }); byStaff = "Staff"; }
        const day = await dayAt(dev.school), now = minsNow(), want = (Array.isArray(b.sessions) ? b.sessions : []).map(s).slice(0, 6);
        const results = [];
        for (const sid of want) {
          const cl = day.classes.find((x) => s(x.id) === sid); if (!cl) { results.push({ id: sid, ok: false, error: "That class isn't on today" }); continue; }
          const w = winOf(cl); if (!byStaff && (now < w.opens || now > w.closes)) { results.push({ id: sid, ok: false, error: now < w.opens ? "Sign-in hasn't opened yet" : "Sign-in has closed" }); continue; }
          results.push(await signIn(dev, m, cl, byStaff, st.efcOn));
        }
        const stars = await starsOf(m["Mobile"]).catch(() => null), fresh = results.filter((r) => r.ok && !(r as { already?: boolean }).already).length;
        if (stars) (stars as Row).earned = st.efcOn ? fresh * stars.perClass : 0; // given by the hub from EFC attendance (its daily Stars run)
        return json({ ok: results.every((r) => r.ok), results, efcOn: st.efcOn, stars });
      }
      if (act === "staff") { const p = await pinOk(dev, s(b.pin)); return json(p.ok ? { ok: true } : { ok: false, error: p.error }); }
      if (act === "roster" || act === "remove") { // staff only (PIN): who is in each class today, and taking out a wrong sign-in
        const p = await pinOk(dev, s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        if (act === "remove") {
          const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = 'Staff (check-in tablet)' where id = ${Number(b.signin) || 0} and school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null returning efc_ok`;
          return json({ ok: !!r.length, note: r.length && r[0].efc_ok ? "Taken out of AMA OS's list. It was booked in EFC too: take it out in EFC." : "" });
        }
        const day = await dayAt(dev.school, true), list = await sql`select id, session_id, member_id, student, at, by_staff, efc_ok, efc_result from ama_os.checkin_signins where school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null order by student`;
        const byId = Object.fromEntries((await members()).map((x) => [s(x["Member ID"]), x]));
        return json({ ok: true, classes: day.classes.map((cl) => {
          const rows = list.filter((r) => s(r.session_id) === s(cl.id)), seen = new Set(rows.map((r) => s(r.member_id)));
          const efcOnly = Object.entries(day.booked[s(cl.id)] ?? {}).filter(([id, pres]) => pres && !seen.has(id)).map(([id]) => ({ member_id: id, student: s(byId[id]?.["Student"]) || "Someone (in EFC)", efc: true }));
          return { ...cl, people: rows.map((r) => ({ signin: r.id, member_id: r.member_id, student: r.student, at: r.at, staff: !!r.by_staff, efcOk: r.efc_ok, efcResult: r.efc_result })).concat(efcOnly as never[]) }; }) });
      }
    }

    // ---------- staff, in AMA OS ----------
    const a = await requireStaff(req);
    if (!a.staff) return json({ ok: false, error: a.error }, a.status ?? 401);
    const me = a.staff;
    if (!can(me, "s.ckadmin")) return json({ ok: false, error: "Check-in tablets isn't switched on for you. Ask Mark (Staff access)." }, 403);
    const audit = (action: string, detail: Row) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${action}, ${sql.json(detail as never)})`;
    if (act === "admin") {
      const ymd = ymdNow();
      const [devices, sets, counts, recent] = await Promise.all([
        sql`select id, school, name, created_by, created_at, last_seen from ama_os.checkin_devices where revoked_at is null order by school, name`,
        sql`select school, efc_on, staff_pin_hash is not null as pin, updated_by, updated_at from ama_os.checkin_settings`,
        sql`select school, count(*)::int as n, count(*) filter (where efc_ok = false)::int as efc_failed from ama_os.checkin_signins where ymd = ${ymd} and removed_at is null group by school`,
        sql`select id, school, class_name, class_start, student, at, by_staff, efc_ok, efc_result from ama_os.checkin_signins where ymd = ${ymd} and removed_at is null order by at desc limit 200`]);
      const writable = Object.fromEntries(await Promise.all(SCHOOLS.map(async (x) => [x, await efcCanWrite(x)])));
      return json({ ok: true, schools: SCHOOLS, devices, settings: sets, counts, recent, writable, canEfc: can(me, "admin") });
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
    if (act === "rename") {
      const r = await sql`update ama_os.checkin_devices set name = ${s(b.name).trim().slice(0, 40)} where id = ${s(b.id)} and revoked_at is null returning id`;
      return json({ ok: !!r.length });
    }
    if (act === "pin") {
      const school = SCHOOLS.find((x) => x === s(b.school)), pin = s(b.pin);
      if (!school) return json({ ok: false, error: "Choose the school." });
      if (!/^\d{4,8}$/.test(pin) || /^(\d)\1+$/.test(pin) || "0123456789".includes(pin)) return json({ ok: false, error: "Use 4 to 8 digits, not all the same and not in order." });
      await sql`insert into ama_os.checkin_settings (school, staff_pin_hash, updated_by, updated_at) values (${school}, ${await sha256(school + ":" + pin)}, ${me.name}, now())
        on conflict (school) do update set staff_pin_hash = excluded.staff_pin_hash, updated_by = excluded.updated_by, updated_at = now()`;
      await audit("check-in staff PIN set", { school });
      return json({ ok: true });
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
      const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = ${me.name} where id = ${Number(b.id) || 0} and removed_at is null returning efc_ok, school, student, class_name`;
      if (r.length) await audit("check-in sign-in taken out", { id: Number(b.id), school: r[0].school, class: r[0].class_name });
      return json({ ok: !!r.length, note: r.length && r[0].efc_ok ? "It was booked in EFC too: take it out in EFC." : "" });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    console.error("checkin", String((e as Error).message ?? e));
    return json({ ok: false, error: "Something went wrong. Please see a member of staff." }, 500);
  }
});
