// amaos-stars: AMA Stars for staff (8 Dec 2026, Tate). The game itself is in _shared/stars.ts (migration 0029).
// Screen permission s.stars: find a family, see each child's level, badges and streak, award stars, spend them on a reward,
// take back a wrong entry (kept, marked voided). Settings (rates, rewards, levels, badges, streak, board): admin or mgmt.
// Switching Stars on or off: admin, and never while the hub's own Stars is on (one owner).
// Signed-in staff only (deployed with the normal sign-in check). ama_os_app login only.
import { can, cors, requireStaff, sql } from "../_shared/amaos.ts";
import { members, s } from "../_shared/checkday.ts";
import { EARN_DEF, EARN_LABELS, famKey, famWallet, forgetCfg, GAME_DEF, hubStarsOn, MANUAL, manualStars, redeem, starsCfg, studentGame } from "../_shared/stars.ts";

type Row = Record<string, unknown>;
const nameKey = (n: unknown) => s(n).toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const int = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const txt = (v: unknown, n = 60) => s(v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const a = await requireStaff(req);
    if (!a.staff) return json({ ok: false, error: a.error }, a.status ?? 401);
    const me = a.staff;
    if (!can(me, "s.stars")) return json({ ok: false, error: "AMA Stars isn't switched on for you. Ask Mark (Staff access)." }, 403);
    const b = await req.json().catch(() => ({})) as Row, act = s(b.act || "home");
    const canEdit = can(me, "admin") || can(me, "mgmt"), canSwitch = can(me, "admin");
    const audit = (action: string, detail: Row) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${action}, ${sql.json(detail as never)})`;

    if (act === "home") {
      const [cfg, hubOn, recent, top, today] = await Promise.all([starsCfg(true), hubStarsOn(),
        sql`select id, at, family, student, school, source, stars, note, by_who, voided_at is not null as voided from ama_os.stars_ledger order by id desc limit 40`,
        sql`select member_id, max(student) as student, max(school) as school, sum(stars)::int as n from ama_os.stars_ledger where voided_at is null and stars > 0 and member_id is not null and at > now() - interval '30 days' group by member_id order by n desc limit 10`,
        sql`select count(*)::int as n, coalesce(sum(stars), 0)::int as stars, count(distinct member_id)::int as kids from ama_os.stars_ledger where voided_at is null and stars > 0 and at >= date_trunc('day', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney'`]);
      return json({ ok: true, cfg, hubOn, recent, top, today: today[0], labels: EARN_LABELS, manual: MANUAL, defaults: { earn: EARN_DEF, game: GAME_DEF }, canEdit, canSwitch });
    }
    if (act === "find") { // families from AMA OS's copy of EFC, by mobile or by a parent's or student's name
      const q = s(b.q).trim(), k = famKey(q), words = nameKey(q).split(" ").filter(Boolean);
      if (!k && (words.join("").length < 2)) return json({ ok: true, families: [] });
      const fams = new Map<string, { key: string; family: string; mobile: string; students: { id: string; name: string; school: string }[] }>();
      for (const m of await members()) {
        const fk = famKey(m["Mobile"]); if (!fk) continue;
        const hit = k ? fk === k : words.every((w) => (nameKey(m["Student"]) + " " + nameKey(m["Parent"])).split(" ").some((x) => x.startsWith(w)));
        if (!hit) continue;
        const f = fams.get(fk) ?? { key: fk, family: s(m["Parent"]) || s(m["Student"]), mobile: s(m["Mobile"]), students: [] };
        if (!f.students.some((x) => x.id === s(m["Member ID"]))) f.students.push({ id: s(m["Member ID"]), name: s(m["Student"]), school: m.school });
        fams.set(fk, f); if (fams.size >= 12) break;
      }
      return json({ ok: true, families: [...fams.values()] });
    }
    const key = famKey(b.key);
    if (act === "family") {
      if (!key) return json({ ok: false, error: "Add their mobile." });
      const cfg = await starsCfg(), kids = (await members()).filter((m) => famKey(m["Mobile"]) === key);
      const uniq = [...new Map(kids.map((m) => [s(m["Member ID"]), m])).values()];
      const [wallet, history, games] = await Promise.all([famWallet(key, cfg),
        sql`select id, at, student, school, source, stars, note, by_who, voided_at is not null as voided from ama_os.stars_ledger where fam_key = ${key} order by id desc limit 60`,
        Promise.all(uniq.map(async (m) => ({ id: s(m["Member ID"]), name: s(m["Student"]), school: m.school, ...(await studentGame(s(m["Member ID"]), cfg)) })))]);
      return json({ ok: true, key, family: s(uniq[0]?.["Parent"]), wallet, history, students: games, rewards: cfg.rewards, earn: cfg.earn, on: cfg.on });
    }
    if (act === "award") {
      if (!key) return json({ ok: false, error: "Add their mobile." });
      const src = s(b.src); if (!MANUAL[src]) return json({ ok: false, error: "Pick what it is for." });
      const cfg = await starsCfg(), n = int(b.stars || cfg.earn[src], 0, 2000); if (!n) return json({ ok: false, error: "How many stars?" });
      await manualStars(key, txt(b.family, 80), src, n, txt(b.note, 200), me.name, s(b.member), txt(b.student, 80));
      await audit("stars awarded", { key, src, n });
      return json({ ok: true });
    }
    if (act === "redeem") {
      if (!key) return json({ ok: false, error: "Add their mobile." });
      const cfg = await starsCfg(), rw = cfg.rewards[int(b.reward, 0, 99)]; if (!rw) return json({ ok: false, error: "Pick the reward." });
      const r = await redeem(key, txt(b.family, 80), rw, txt(b.note, 120), me.name);
      if (r.ok) await audit("stars reward", { key, reward: rw.t, s: rw.s });
      return json(r);
    }
    if (act === "void") { // a wrong entry is kept and marked, never deleted
      const r = await sql`update ama_os.stars_ledger set voided_at = now(), voided_by = ${me.name} where id = ${int(b.id, 0, 2e12)} and voided_at is null returning fam_key, source, stars`;
      if (r.length) await audit("stars entry taken back", { id: Number(b.id), source: r[0].source, stars: r[0].stars });
      return json({ ok: !!r.length });
    }
    if (act === "save") {
      if (!canEdit) return json({ ok: false, error: "Only management can change the Stars settings." }, 403);
      const x = (b.cfg ?? {}) as Row, e = (x.earn ?? {}) as Row, g = (x.game ?? {}) as Row;
      const earn = Object.fromEntries(Object.keys(EARN_DEF).map((k) => [k, int(e[k], 0, 10000)]));
      const rewards = (Array.isArray(x.rewards) ? x.rewards as Row[] : []).map((r) => ({ s: int(r.s, 1, 100000), t: txt(r.t, 60) })).filter((r) => r.t).slice(0, 20).sort((p, q) => p.s - q.s);
      const levels = (Array.isArray(g.levels) ? g.levels as Row[] : []).map((r) => ({ s: int(r.s, 0, 1e6), t: txt(r.t, 30) })).filter((r) => r.t).slice(0, 15).sort((p, q) => p.s - q.s);
      if (levels.length && levels[0].s !== 0) levels[0].s = 0;
      const badges = (Array.isArray(g.badges) ? g.badges as Row[] : []).map((r) => ({ n: int(r.n, 1, 5000), t: txt(r.t, 30), s: int(r.s, 0, 10000) })).filter((r) => r.t).slice(0, 20).sort((p, q) => p.n - q.n);
      const st = (g.streak ?? {}) as Row, game = { levels, badges, streak: { weeks: int(st.weeks, 0, 52), bonus: int(st.bonus, 0, 10000) }, board: !!g.board };
      await sql`update ama_os.stars_settings set earn = ${sql.json(earn as never)}, rewards = ${sql.json(rewards as never)}, expire_months = ${int(x.expireMonths, 1, 60)},
        game = ${sql.json(game as never)}, updated_by = ${me.name}, updated_at = now() where id = 1`;
      forgetCfg(); await audit("stars settings saved", { earn, rewards: rewards.length, levels: levels.length, badges: badges.length });
      return json({ ok: true });
    }
    if (act === "switch") {
      if (!canSwitch) return json({ ok: false, error: "Only an admin can switch AMA Stars on or off." }, 403);
      if (b.on && await hubStarsOn()) return json({ ok: false, error: "The hub's own Stars is on. Switch it off in the hub first, so stars are only given once." });
      await sql`update ama_os.stars_settings set is_on = ${!!b.on}, started_at = case when ${!!b.on} and started_at is null then now() else started_at end, updated_by = ${me.name}, updated_at = now() where id = 1`;
      forgetCfg(); await audit("stars " + (b.on ? "on" : "off"), {});
      return json({ ok: true });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    console.error("stars", String((e as Error).message ?? e));
    return json({ ok: false, error: "Something went wrong." }, 500);
  }
});
