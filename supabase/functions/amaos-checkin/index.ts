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
import { efcCanWrite, SCHOOLS } from "../_shared/efc.ts";
import { dayAt, groupsOf, members, mins, minsNow, type Row, s, ymdNow } from "../_shared/checkday.ts";
import { liveAdd } from "../_shared/liveatt.ts";
import { tab } from "../_shared/wave1.ts";
import { classStar, famKey, famWallet, starsCfg, studentGame, voidClassStar, weekBoard } from "../_shared/stars.ts";

const OPEN_BEFORE = 30, CLOSE_AFTER = 15; // sign-in opens 30 minutes before a class and closes 15 minutes after it starts
const nameKey = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

function newToken(n = 24) { const b = new Uint8Array(n); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function newCode() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(b[0] % 1000000).padStart(6, "0"); }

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

/** A student's stars for the tablet: their level, badges and streak, and the family's balance. Null while Stars is off. */
async function starsFor(m: Row) {
  try {
    const cfg = await starsCfg(); if (!cfg.on) return null;
    const fam = famKey(m["Mobile"]), [game, wallet] = await Promise.all([studentGame(s(m["Member ID"]), cfg), fam ? famWallet(fam, cfg) : Promise.resolve(null)]);
    return { game, wallet, perClass: Number(cfg.earn.cls) || 0, streakWeeks: cfg.game.streak.weeks };
  } catch (e) { console.error("stars", String(e)); return null; }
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
    if (["state", "search", "student", "signin", "staff", "remove", "roster", "faces", "photos", "undo"].includes(act)) {
      const dev = await deviceOf(s(b.device));
      if (!dev) return json({ ok: false, unpaired: true, error: "This tablet isn't connected. Ask a staff member for a code." }, 401);
      const st = await settingsOf(dev.school);
      if (act === "state") {
        const day = await dayAt(dev.school, !!b.fresh), now = minsNow(), sc = await starsCfg();
        return json({ ok: true, starsOn: sc.on, board: sc.on && sc.game.board ? await weekBoard(dev.school) : null, school: dev.school, name: dev.name, efcOn: st.efcOn, pin: !!st.pinHash, now, error: day.error,
          classes: day.classes.filter((x) => mins(s(x.end || x.start)) + 5 > now).map((x) => { const w = winOf(x); return { id: x.id, name: x.name, start: x.start, end: x.end, open: now >= w.opens && now <= w.closes, on: now >= mins(s(x.start)) && now < mins(s(x.end || x.start)) }; }) });
      }
      if (act === "search") { // names only show after 2 letters, and only up to 12, so no one can scroll the member list
        const q = nameKey(b.q); if (q.replace(/ /g, "").length < 2) return json({ ok: true, results: [] });
        const words = q.split(" "), all = await members();
        const hits = all.filter((m) => { const n = nameKey(m["Student"]).split(" "); return words.every((w) => n.some((x) => x.startsWith(w))); })
          .sort((x, y) => (x.school === dev.school ? 0 : 1) - (y.school === dev.school ? 0 : 1) || s(x["Student"]).localeCompare(s(y["Student"]))).slice(0, 12);
        return json({ ok: true, results: hits.map((m) => ({ id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), away: m.school !== dev.school ? m.school : "" })) });
      }
      if (act === "faces") { // the photo wall: who we expect in each class that is open now (booked in EFC, or comes to it lately)
        const day = await dayAt(dev.school), now = minsNow(), all = await members(), ymd = ymdNow();
        const signedRows = await sql`select session_id, member_id from ama_os.checkin_signins where school = ${dev.school} and ymd = ${ymd} and removed_at is null`;
        const signed = new Set(signedRows.map((r) => s(r.session_id) + "|" + s(r.member_id)));
        const recent = new Date(Date.now() - 35 * 864e5).toISOString().slice(0, 10), byId = new Map(all.map((m) => [s(m["Member ID"]), m]));
        const havePh = new Set((await sql`select member_key from ama_os.profile_photos`).map((r) => s(r.member_key).replace(/^efc:/, "")));
        const open = day.classes.filter((c) => { const w = winOf(c); return now >= w.opens && now <= w.closes; });
        return json({ ok: true, classes: open.map((c) => {
          const bk = day.booked[s(c.id)] ?? {}, ids = new Set(Object.keys(bk));
          for (const m of all) if (m.school === dev.school && s(m["Last attended"]) >= recent && fits(groupsOf(m), s(c.name))) ids.add(s(m["Member ID"]));
          const people = [...ids].map((id) => byId.get(id)).filter(Boolean).map((m) => { const id = s(m!["Member ID"]);
            return { id, name: s(m!["Student"]), booked: id in bk, signed: signed.has(s(c.id) + "|" + id) || bk[id] === true, ph: havePh.has(id) }; })
            .sort((x, y) => x.name.localeCompare(y.name)).slice(0, 150);
          return { id: c.id, name: c.name, start: c.start, end: c.end, people }; }) });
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
      const m = s(b.id) ? (await members()).find((x) => s(x["Member ID"]) === s(b.id)) : null;
      if (act === "student") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        const ph = await sql`select mime, encode(img, 'base64') as b64 from ama_os.profile_photos where member_key = ${"efc:" + s(m["Member ID"])}`.catch(() => []);
        const [r, stars] = await Promise.all([classesFor(dev, m, !!b.all), starsFor(m)]);
        const fk = famKey(m["Mobile"]), sibs = fk ? [...new Map((await members()).filter((x) => famKey(x["Mobile"]) === fk && s(x["Member ID"]) !== s(m["Member ID"])).map((x) => [s(x["Member ID"]), { id: s(x["Member ID"]), name: s(x["Student"]) }])).values()].slice(0, 6) : [];
        return json({ stars, siblings: sibs, ok: true, id: m["Member ID"], name: m["Student"], prog: groupsOf(m).join(", "), age: m["Age"], away: m.school !== dev.school ? m.school : "",
          photo: ph.length ? "data:" + ph[0].mime + ";base64," + s(ph[0].b64).replace(/\s/g, "") : "", ...r });
      }
      if (act === "signin") {
        if (!m) return json({ ok: false, error: "We couldn't find you. Please see a member of staff." });
        let byStaff = "";
        if (s(b.pin)) { const p = await pinOk(dev, s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error }); byStaff = "Staff"; }
        const tap = Number(b.at) || 0, late = tap > Date.now() - 2 * 3600e3 && tap <= Date.now() + 60e3 ? Math.round((Date.now() - tap) / 60000) : 0; // saved on the tablet while offline: judged at the time it was tapped
        const day = await dayAt(dev.school), now = minsNow() - late, want = (Array.isArray(b.sessions) ? b.sessions : []).map(s).slice(0, 6);
        const results = [];
        for (const sid of want) {
          const cl = day.classes.find((x) => s(x.id) === sid); if (!cl) { results.push({ id: sid, ok: false, error: "That class isn't on today" }); continue; }
          const w = winOf(cl); if (!byStaff && (now < w.opens || now > w.closes)) { results.push({ id: sid, ok: false, error: now < w.opens ? "Sign-in hasn't opened yet" : "Sign-in has closed" }); continue; }
          results.push(await signIn(dev, m, cl, byStaff, st.efcOn));
        }
        // the stars were given there and then; the tablet celebrates the stars, any badge or streak bonus, and a level-up
        const got = results.map((r) => (r as { star?: Awaited<ReturnType<typeof classStar>> }).star).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof classStar>>>[];
        const stars = got.length ? { earned: got.reduce((a, x) => a + x.earned, 0), unlocked: got.flatMap((x) => x.unlocked), levelUp: got.map((x) => x.levelUp).filter(Boolean).pop() ?? null,
          ...(await starsFor(m)) } : await starsFor(m);
        const fk = famKey(m["Mobile"]), siblings = fk ? [...new Map((await members()).filter((x) => famKey(x["Mobile"]) === fk && s(x["Member ID"]) !== s(m["Member ID"])).map((x) => [s(x["Member ID"]), { id: s(x["Member ID"]), name: s(x["Student"]) }])).values()].slice(0, 6) : [];
        return json({ ok: results.every((r) => r.ok), results: results.map((r) => ({ ...r, star: undefined })), efcOn: st.efcOn, stars, siblings, name: m["Student"] });
      }
      if (act === "staff") { const p = await pinOk(dev, s(b.pin)); return json(p.ok ? { ok: true } : { ok: false, error: p.error }); }
      if (act === "roster" || act === "remove") { // staff only (PIN): who is in each class today, and taking out a wrong sign-in
        const p = await pinOk(dev, s(b.pin)); if (!p.ok) return json({ ok: false, pinError: p.error });
        if (act === "remove") {
          const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = 'Staff (check-in tablet)' where id = ${Number(b.signin) || 0} and school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null returning efc_ok, ymd::text, session_id, member_id`;
          if (r.length) await voidClassStar(s(r[0].ymd), s(r[0].session_id), s(r[0].member_id), "Staff (check-in tablet)");
          return json({ ok: !!r.length, note: r.length && r[0].efc_ok ? "Taken out of AMA OS's list. It was booked in EFC too: take it out in EFC." : "" });
        }
        const day = await dayAt(dev.school, true), list = await sql`select id, session_id, member_id, student, at, by_staff, efc_ok, efc_result from ama_os.checkin_signins where school = ${dev.school} and ymd = ${ymdNow()} and removed_at is null order by student`;
        const byId = Object.fromEntries((await members()).map((x) => [s(x["Member ID"]), x]));
        return json({ ok: true, classes: day.classes.map((cl) => {
          const rows = list.filter((r) => s(r.session_id) === s(cl.id)), seen = new Set(rows.map((r) => s(r.member_id)));
          const efcOnly = Object.entries(day.booked[s(cl.id)] ?? {}).filter(([id, pres]) => pres && !seen.has(id)).map(([id]) => ({ member_id: id, student: s(byId[id]?.["Student"]) || "Someone (in EFC)", efc: true }));
          const waiting = Object.entries(day.booked[s(cl.id)] ?? {}).filter(([id, pres]) => !pres && !seen.has(id)).map(([id]) => ({ member_id: id, student: s(byId[id]?.["Student"]) || "Someone (in EFC)" })).sort((x, y) => x.student.localeCompare(y.student));
          return { ...cl, waiting, people: rows.map((r) => ({ signin: r.id, member_id: r.member_id, student: r.student, at: r.at, staff: !!r.by_staff, efcOk: r.efc_ok, efcResult: r.efc_result })).concat(efcOnly as never[]) }; }) });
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
      const r = await sql`update ama_os.checkin_signins set removed_at = now(), removed_by = ${me.name} where id = ${Number(b.id) || 0} and removed_at is null returning efc_ok, school, student, class_name, ymd::text, session_id, member_id`;
      if (r.length) await voidClassStar(s(r[0].ymd), s(r[0].session_id), s(r[0].member_id), me.name);
      if (r.length) await audit("check-in sign-in taken out", { id: Number(b.id), school: r[0].school, class: r[0].class_name });
      return json({ ok: !!r.length, note: r.length && r[0].efc_ok ? "It was booked in EFC too: take it out in EFC." : "" });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    console.error("checkin", String((e as Error).message ?? e));
    return json({ ok: false, error: "Something went wrong. Please see a member of staff." }, 500);
  }
});
