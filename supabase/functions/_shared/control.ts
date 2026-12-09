// 9 Dec 2026 (Tate): AMA OS Control (migration 0036). Remade from the Toolkit's Control page, for AMA OS's own screens.
// beat: every signed-in AMA OS screen says where it is (every 15 s, every 3 s while someone has Control open, 60 s when hidden)
//       and picks up its commands. ctl: the Control screen (permission "diag": Mark and Tate). Nothing here texts or emails anyone.
import { can, sql } from "./amaos.ts";

type Row = Record<string, unknown>;
type Me = { email: string; name?: unknown; first?: string; perms?: string[] };
const s = (v: unknown) => (v == null ? "" : String(v));
const txt = (v: unknown, n: number) => s(v).replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
const TATE = "tate";
let ctlOpenAt = 0; // this worker's copy of "someone has Control open" (also kept in ama_os.cache for other workers)

const CMDS = ["open", "reload", "update", "message", "signout", "follow", "unfollow", "lock", "unlock", "awake", "buzz", "snap", "clearcache"];

export async function beat(me: Me, b: Row) {
  const dev = txt(b.device, 80); if (dev.length < 8) return { ok: false };
  const view = txt(b.view, 60), f = (b.flags && typeof b.flags === "object" ? b.flags : {}) as Row;
  const flags = { lock: txt(f.lock, 60) || null, follow: txt(f.follow, 80) || null, awake: !!f.awake };
  const errs = (Array.isArray(b.errs) ? (b.errs as unknown[]) : []).slice(-5).map((e) => txt(e, 240));
  await sql`insert into ama_os.screens (device_id, email, name, label, view, title, hidden, flags, ver, errs, since, at)
    values (${dev}, ${me.email}, ${s(me.name)}, ${txt(b.label, 40)}, ${view}, ${txt(b.title, 120)}, ${!!b.hidden}, ${sql.json(flags as never)}, ${txt(b.ver, 80)}, ${sql.json(errs as never)}, now(), now())
    on conflict (device_id) do update set email = excluded.email, name = excluded.name, label = excluded.label,
      since = case when ama_os.screens.view is distinct from excluded.view then now() else ama_os.screens.since end,
      view = excluded.view, title = excluded.title, hidden = excluded.hidden, flags = excluded.flags, ver = excluded.ver,
      errs = case when jsonb_array_length(excluded.errs) > 0 then excluded.errs else ama_os.screens.errs end, at = now()`;
  const cmds = await sql`update ama_os.screen_cmds set shown_at = now() where device_id = ${dev} and shown_at is null and created_at > now() - interval '5 minutes' returning id, cmd`;
  let lead = "";
  if (flags.follow) { const r = await sql`select view from ama_os.screens where device_id = ${flags.follow} and at > now() - interval '2 minutes' and not hidden and view <> 'control'`; lead = s(r[0]?.view); }
  if (Date.now() - ctlOpenAt > 10000) { const r = await sql`select 1 from ama_os.cache where key = 'ctl_open' and at > now() - interval '30 seconds'`; if (r.length) ctlOpenAt = Date.now(); }
  return { ok: true, cmds: cmds.map((c) => ({ id: Number(c.id), cmd: c.cmd })), lead, fast: Date.now() - ctlOpenAt < 30000 };
}

export async function cmdAck(me: Me, b: Row) { // a command was read (message OK) or answered (snapshot)
  const id = Number(b.id) || 0; if (!id) return { ok: false };
  const img = s(b.img); const okImg = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img) && img.length < 1500000;
  await sql`update ama_os.screen_cmds c set read_at = coalesce(c.read_at, now()), result = coalesce(${okImg ? img : null}, c.result)
    where c.id = ${id} and exists (select 1 from ama_os.screens x where x.device_id = c.device_id and x.email = ${me.email})`;
  return { ok: true };
}

export async function ctl(me: Me, b: Row) {
  if (!can(me, "diag")) return { ok: false, error: "Only Mark and Tate can use Control." };
  const op = s(b.op), isTate = s(me.first).toLowerCase() === TATE;
  if (op === "list") {
    ctlOpenAt = Date.now();
    await sql`insert into ama_os.cache (key, data, at) values ('ctl_open', '{}'::jsonb, now()) on conflict (key) do update set at = now()`;
    const hrs = Math.min(Math.max(Number(b.hours) || 12, 1), 168);
    const rows = await sql`select s.device_id, s.email, s.name, s.label, s.view, s.title, s.hidden, s.flags, s.ver, s.errs,
        extract(epoch from s.since)::float8 as since, extract(epoch from s.at)::float8 as at,
        (select jsonb_build_object('id', c.id, 'cmd', c.cmd, 'at', extract(epoch from c.created_at), 'shown', extract(epoch from c.shown_at), 'read', extract(epoch from c.read_at))
           from ama_os.screen_cmds c where c.device_id = s.device_id order by c.id desc limit 1) as last,
        (select extract(epoch from c.created_at)::float8 from ama_os.screen_cmds c where c.device_id = s.device_id and c.result is not null order by c.id desc limit 1) as snap_at
      from ama_os.screens s where s.at > now() - make_interval(hours => ${hrs}) order by s.at desc limit 300`;
    const log = await sql`select c.id, c.device_id, c.cmd, c.by_name, extract(epoch from c.created_at)::float8 as at, c.shown_at is not null as shown, c.read_at is not null as read, coalesce(s.name, '') as name, coalesce(s.label, '') as label
      from ama_os.screen_cmds c left join ama_os.screens s on s.device_id = c.device_id order by c.id desc limit 40`;
    return { ok: true, now: Date.now() / 1000, screens: rows.map((r) => ({ ...r, mine: r.email === me.email, tate: s(r.name).toLowerCase().startsWith(TATE) })), log };
  }
  if (op === "send") {
    const cmd = (b.cmd && typeof b.cmd === "object" ? b.cmd : {}) as Row, k = s(cmd.do);
    if (!CMDS.includes(k)) return { ok: false, error: "Unknown command." };
    const clean: Row = { do: k, from: s(me.first) ? s(me.first)[0].toUpperCase() + s(me.first).slice(1) : "AMA OS" };
    if (k === "open" || k === "lock") { clean.view = txt(cmd.view, 60); if (!clean.view) return { ok: false, error: "Pick a screen." }; }
    if (k === "message") { clean.text = txt(cmd.text, 500); if (!clean.text) return { ok: false, error: "Type the message." }; }
    if (k === "follow") { clean.leader = txt(cmd.leader, 80); if (!clean.leader) return { ok: false, error: "This screen has no device id yet. Reload it." }; }
    if (k === "awake") clean.on = cmd.on !== false;
    const ids = (Array.isArray(b.devices) ? (b.devices as unknown[]) : []).map((d) => txt(d, 80)).filter(Boolean).slice(0, 100);
    if (!ids.length) return { ok: false, error: "Pick a screen first." };
    const targets = await sql`select device_id, name from ama_os.screens where device_id in ${sql(ids)}`;
    const ok = targets.filter((t) => isTate || !s(t.name).toLowerCase().startsWith(TATE)); // Mark can't control Tate's screens (as in the Toolkit)
    for (const t of ok) await sql`insert into ama_os.screen_cmds (device_id, cmd, by_name) values (${t.device_id}, ${sql.json(clean as never)}, ${s(me.name)})`;
    await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${s(me.name)}, ${me.email}, '', 'control send', ${sql.json({ do: k, n: ok.length } as never)})`.catch(() => {});
    return { ok: true, sent: ok.length, skipped: targets.length - ok.length };
  }
  if (op === "snap") {
    const r = await sql`select result, extract(epoch from created_at)::float8 as at from ama_os.screen_cmds where device_id = ${txt(b.device, 80)} and result is not null order by id desc limit 1`;
    return { ok: true, img: s(r[0]?.result), at: Number(r[0]?.at ?? 0) };
  }
  return { ok: false, error: "Unknown." };
}
