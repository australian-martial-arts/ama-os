// amaos-display: the dojang TV and the tablet slideshow, run by AMA OS (15 Dec 2026, Tate: "move it all into AMA OS", "also the tv too").
// A port of the Toolkit's TV display functions (tv-setup.sql: tv_feed, tv_checkin, tv_remote_poll, tv_override and the editor's
// tables and rpcs) onto AMA OS's own tables (migration 0097, ama_os.disp_*), so the ported pages (site/display/) work the same.
//
// Screens (no sign-in): a TV sends its screen code (Displays > Settings); a check-in tablet sends its check-in device key (the
//   slideshow runs inside the check-in page, /display/?embed=1). Acts: tv_feed, tv_checkin, tv_remote_poll, tv_override.
// Staff (signed in to AMA OS, screen permission s.displays; screen codes, staff code and the import also need dispboss):
//   db (the editor's reads and writes on the disp_* tables, column-checked), rpc (the editor's tv_* calls), upload/rm (files
//   in AMA OS's own public bucket "amaos-display", under a/), import (a one-off copy of the Toolkit's slides, parties,
//   posters, events and settings; the Toolkit is read with the service key, read-only, never written).
// Live slides: events and month themes are AMA OS's own; birthdays, the next black belt grading and the grading schedule are
//   taken from the Toolkit's own live feed (its tv_feed_full, read-only, kept 10 minutes), as the Toolkit works them out.
// Deployed with --no-verify-jwt. Uses the ama_os_app login (and the service key only for the read-only Toolkit reads and storage).
import { can, cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "");
const SB = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, ""), SK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUCKET = "amaos-display";
const SCREEN_RE = /^[A-Za-z0-9_-]{6,40}$/;

// ---------- which display is asking ----------
type Who = { set: Row; screen: string; loc: string | null; dev?: Row };
async function who(b: Row): Promise<Who | null> {
  if (b.tok) {
    const d = await sql`select id, school, name from ama_os.checkin_devices where token_hash = ${await sha256(s(b.tok))} and revoked_at is null`;
    if (!d.length) return null;
    const set = await sql`select to_jsonb(t) j from ama_os.disp_settings t where id = 2`;
    return { set: set[0].j as Row, screen: "ck-" + d[0].id, loc: s(d[0].school).toLowerCase(), dev: d[0] as Row };
  }
  const set = await sql`select to_jsonb(t) j from ama_os.disp_settings t where screen_code = ${s(b.p_code).trim().toUpperCase()}`;
  if (!set.length) return null;
  return { set: set[0].j as Row, screen: s(b.p_screen), loc: s(b.p_loc).trim().toLowerCase() || null };
}

// ---------- the Toolkit's live slides (birthdays, next grading, grading schedule), read-only ----------
async function svc(path: string, init: RequestInit = {}) {
  if (!SB || !SK) throw new Error("no service key");
  const r = await fetch(SB + path, { ...init, signal: AbortSignal.timeout(12000), headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status + " " + (await r.text()).slice(0, 120));
  return r;
}
async function toolkitLive(): Promise<Row> {
  const hit = await sql`select data, at from ama_os.cache where key = 'disp_tk_live'`;
  if (hit.length && Date.now() - new Date(hit[0].at as string).getTime() < 600000) return hit[0].data as Row;
  try {
    const st = await (await svc("/rest/v1/tv_settings?select=screen_code&display=eq.tv")).json() as Row[];
    const f = await (await svc("/rest/v1/rpc/tv_feed_full", { method: "POST", body: JSON.stringify({ p_code: s(st[0]?.screen_code), p_screen: null, p_loc: null }) })).json() as Row;
    const lv = (f && f.live ? f.live : {}) as Row, out: Row = {};
    for (const k of ["birthdays", "next_grading", "gradings"]) if (k in lv) out[k] = lv[k];
    if (Object.keys(out).length || !hit.length) { // the Toolkit sends no live part in its quiet hours or a party: keep the last one
      await sql`insert into ama_os.cache (key, data, at) values ('disp_tk_live', ${sql.json(out as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
      return out;
    }
  } catch (e) { console.log("toolkit live: " + String((e as Error).message ?? e).slice(0, 160)); }
  if (hit.length) { await sql`update ama_os.cache set at = now() - interval '7 minutes' where key = 'disp_tk_live'`; return hit[0].data as Row; } // try again in 3 minutes
  return {};
}

// ---------- the feed (as tv_feed_full) ----------
async function feedFull(b: Row): Promise<Row> {
  const W = await who(b); if (!W) return { error: "wrong_code" };
  const S = W.set, display = s(S.display);
  const scr = SCREEN_RE.test(W.screen) ? (await sql`select location, blackout, blackout_at, override_at, override_until from ama_os.disp_screens where screen_id = ${W.screen}`)[0] : undefined;
  const ov = !!(scr && scr.override_at && scr.override_until && new Date(scr.override_until as string) > new Date());
  const ovAt = ov ? new Date(scr!.override_at as string).getTime() : 0;
  let blackout = !!S.blackout, devDark = !!scr?.blackout, skipped = false;
  if (ov && blackout && new Date(s(S.blackout_at) || 0).getTime() <= ovAt) { blackout = false; skipped = true; }
  if (ov && devDark && new Date(s(scr!.blackout_at) || 0).getTime() <= ovAt) { devDark = false; skipped = true; }
  let loc: string | null = s(scr?.location) || null;
  if (!loc && W.loc) { const l = await sql`select slug from ama_os.disp_locations where slug = ${W.loc}`; loc = l.length ? s(l[0].slug) : null; }
  const hasCode = (await sql`select code_hash is not null as y from ama_os.disp_staff_code where id = 1`)[0]?.y === true;
  const base = { seconds: S.seconds, signin: null, signin_idle: S.signin_idle, signin_open: "frame", kiosk_port: S.kiosk_port, kiosk_key: null, battery_warn: S.battery_warn };
  const remote = !!(S.remote_until && new Date(s(S.remote_until)) > new Date());
  const today = (await sql`select (now() at time zone 'Australia/Sydney')::date::text d`)[0].d as string;
  if (blackout || devDark) {
    return { settings: { ...base, show_clock: false, show_logo: false, shuffle: S.shuffle }, version: S.updated_at, slides: [], live: {}, today, quiet: "black", blackout: true, override_ok: hasCode, remote, display };
  }
  // party mode: started now, or booked
  let one: Row | null = null, oneUntil: unknown = null, oneChanged: unknown = null;
  const locOk = sql`(coalesce(cardinality(t.locations), 0) = 0 or ${loc} = any(t.locations))`;
  if (S.only_slide && S.only_until && new Date(s(S.only_until)) > new Date()) {
    const r = await sql`select to_jsonb(t) j from ama_os.disp_slides t where t.id = ${s(S.only_slide)} and ${locOk}`;
    if (r.length) { if (ov && new Date(s(S.only_at) || 0).getTime() <= ovAt) skipped = true; else { one = r[0].j as Row; oneUntil = S.only_until; oneChanged = S.updated_at; } }
  }
  if (!one) {
    const r = await sql`select to_jsonb(t) j, b.ends_at::text ends_at, b.updated_at::text updated_at, b.starts_at from ama_os.disp_party_bookings b join ama_os.disp_slides t on t.id = b.slide_id
      where b.starts_at <= now() and b.ends_at > now() and t.display = ${display} and ${locOk}
      order by (coalesce(cardinality(t.locations), 0) = 0), b.starts_at desc`;
    const ok = r.find((x) => !(ov && new Date(x.starts_at as string).getTime() <= ovAt));
    if (ok) { one = ok.j as Row; oneUntil = ok.ends_at; oneChanged = ok.updated_at; } else if (r.length) skipped = true;
  }
  if (one) {
    const slide = { id: one.id, kind: one.kind, title: one.title, body: one.body, media_path: one.media_path, theme: one.theme, live_kind: one.live_kind, seconds: one.seconds };
    const ver = new Date(s(oneChanged)) > new Date(s(S.updated_at)) ? oneChanged : S.updated_at;
    return { settings: { ...base, show_clock: false, show_logo: false, party_qr: s(S.party_qr_url).trim() || null, party_qr_text: s(S.party_qr_text).trim() || null },
      version: ver, slides: [slide], live: {}, today, only: true, only_until: oneUntil, override_ok: hasCode, remote, display };
  }
  // scheduled screen-off times and slideshow hours
  const q = (await sql`with n as (select (now() at time zone 'Australia/Sydney')::time t, extract(dow from (now() at time zone 'Australia/Sydney'))::int dow),
      s as (select * from ama_os.disp_settings where id = ${S.id as number}), l as (select hours from ama_os.disp_locations where slug = ${loc})
    select exists (select 1 from s, n, jsonb_array_elements(coalesce(s.offs, '[]'::jsonb)) e,
             lateral (select (e ->> 'at')::time a, (e ->> 'at')::time + make_interval(mins => greatest(1, least(720, coalesce((e ->> 'minutes')::int, 0)))) z) w
           where jsonb_typeof(e -> 'days') = 'array' and (e -> 'days') @> to_jsonb(n.dow)
             and (coalesce(e ->> 'for', 'all') = 'all' or e ->> 'for' = 'loc:' || coalesce(${loc}::text, '') or e ->> 'for' = 'dev:' || ${W.screen})
             and (case when w.z > w.a then n.t >= w.a and n.t < w.z else n.t >= w.a or n.t < w.z end)) as off_now,
      (select case when coalesce((select hours from l), s.quiet_days) is not null or s.quiet_on then
         (case when coalesce((select hours from l), s.quiet_days) is not null then
            (select dh is null or jsonb_typeof(dh) <> 'object' or not (n.t >= (dh ->> 'on')::time and n.t < (dh ->> 'off')::time)
               from (select coalesce((select hours from l), s.quiet_days) -> n.dow::text dh) x)
          else s.quiet_from <> s.quiet_to and (case when s.quiet_from < s.quiet_to then n.t >= s.quiet_from and n.t < s.quiet_to else n.t >= s.quiet_from or n.t < s.quiet_to end) end)
         else false end from s, n) as quiet`)[0];
  if (q.off_now || q.quiet) {
    return { settings: { ...base, show_clock: false, show_logo: false, shuffle: S.shuffle }, version: S.updated_at, slides: [], live: {}, today,
      quiet: S.quiet_style, off: !!q.off_now, remote, display };
  }
  const sl = (await sql`with n as (select (now() at time zone 'Australia/Sydney')::time nt, (now() at time zone 'Australia/Sydney')::date td, extract(dow from (now() at time zone 'Australia/Sydney'))::int dow)
    select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'title', t.title, 'body', t.body, 'media_path', t.media_path, 'theme', t.theme, 'live_kind', t.live_kind,
             'seconds', t.seconds, 'event_on', t.event_on, 'count_to', t.count_to, 'link', t.link) order by t.position, t.created_at), '[]'::jsonb) slides, max(t.updated_at)::text changed
    from ama_os.disp_slides t, n
    where t.enabled and not t.party and t.display = ${display} and ${locOk}
      and (t.starts_on is null or t.starts_on <= n.td) and (t.ends_on is null or t.ends_on >= n.td)
      and not (t.kind = 'countdown' and t.count_to = 'date' and t.event_on < n.td)
      and (t.show_days is null or cardinality(t.show_days) = 0 or n.dow = any(t.show_days))
      and (case when t.show_from is null and t.show_to is null then true when t.show_to is null then n.nt >= t.show_from when t.show_from is null then n.nt < t.show_to
                when t.show_from < t.show_to then n.nt >= t.show_from and n.nt < t.show_to when t.show_from > t.show_to then n.nt >= t.show_from or n.nt < t.show_to else true end)`)[0];
  const ev = (await sql`with d as (select (now() at time zone 'Australia/Sydney')::date td, date_trunc('month', (now() at time zone 'Australia/Sydney'))::date m0,
        (date_trunc('month', (now() at time zone 'Australia/Sydney')) + interval '1 month')::date m1),
      two as (select d.*, (d.td >= d.m1 - 10 or not exists (select 1 from ama_os.disp_events e where coalesce(e.ends_on, e.starts_on) >= d.td and e.starts_on < d.m1)) two from d)
    select (select coalesce(jsonb_agg(jsonb_build_object('month', q.mm, 'theme', (select mt.theme from ama_os.disp_months mt where mt.month = q.mm), 'events', (
             select coalesce(jsonb_agg(jsonb_build_object('start', e.starts_on, 'end', e.ends_on, 'title', e.title, 'note', e.note) order by e.starts_on, e.ends_on nulls first, e.title), '[]'::jsonb)
               from ama_os.disp_events e where coalesce(e.ends_on, e.starts_on) >= two.td and greatest(date_trunc('month', e.starts_on)::date, two.m0) = q.mm)) order by q.mm), '[]'::jsonb)
             from two, lateral (select two.m0 mm union all select two.m1 where two.two) q) events,
      (select jsonb_build_object('month', mt.month, 'theme', mt.theme) from ama_os.disp_months mt, d where mt.month = d.m0) as "month"`)[0];
  const live: Row = { ...(await toolkitLive()), events: ev.events, month: ev.month };
  const changed = s(sl.changed), ver = changed && new Date(changed) > new Date(s(S.updated_at)) ? changed : S.updated_at;
  return { settings: { ...base, show_clock: S.show_clock, show_logo: S.show_logo, banner: s(S.banner).trim() || null, shuffle: S.shuffle },
    remote, display, location: loc, override: skipped, version: ver, slides: sl.slides, live, today };
}
async function hashOf(x: unknown) { const h = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(JSON.stringify(x))); return Array.from(new Uint8Array(h)).map((c) => c.toString(16).padStart(2, "0")).join(""); }

// ---------- a screen checks in (as tv_checkin) ----------
async function checkin(b: Row) {
  const W = await who(b); if (!W) return { error: "wrong_code" };
  if (!SCREEN_RE.test(W.screen)) return { error: "bad_screen" };
  const k = s(b.p_started), S = W.set;
  const prev = (await sql`select loads, ident_at, name, location from ama_os.disp_screens where screen_id = ${W.screen}`)[0];
  let loads = (prev?.loads ?? {}) as Record<string, string>, loaded = loads[k];
  if (!loaded) {
    loaded = new Date().toISOString(); loads = { ...loads, [k]: loaded };
    const keys = Object.keys(loads).sort((a, c) => (loads[c] > loads[a] ? 1 : -1)).slice(0, 6); loads = Object.fromEntries(keys.map((x) => [x, loads[x]]));
  }
  const linkLoc = W.loc ? s((await sql`select slug from ama_os.disp_locations where slug = ${W.loc}`)[0]?.slug) || null : null;
  const det = (b.p_details && typeof b.p_details === "object" ? b.p_details : {}) as Row;
  await sql`insert into ama_os.disp_screens as t (screen_id, display, name, location, device_id, last_seen, started_at, loaded_at, showing, details, loads)
    values (${W.screen}, ${s(S.display)}, ${W.dev ? s(W.dev.name) : null}, ${linkLoc}, ${W.dev ? s(W.dev.id) : null}, now(), ${k || null}, ${loaded}, ${s(b.p_showing).slice(0, 200)}, ${sql.json(det as never)}, ${sql.json(loads as never)})
    on conflict (screen_id) do update set display = excluded.display, name = coalesce(excluded.name, t.name), location = coalesce(t.location, excluded.location), device_id = coalesce(excluded.device_id, t.device_id),
      last_seen = now(), started_at = excluded.started_at, loaded_at = excluded.loaded_at, showing = excluded.showing, details = excluded.details, loads = excluded.loads`;
  await sql`delete from ama_os.disp_screens where last_seen < now() - interval '30 days'`;
  const ident = prev?.ident_at && Date.now() - new Date(prev.ident_at as string).getTime() < 45000 ? (s(prev.name) || "This screen") : null;
  return { reload: !!(S.reload_at && new Date(s(S.reload_at)) > new Date(loaded)), identify: ident };
}

// ---------- phone remote (as tv_remote_poll / tv_remote_send) ----------
async function remotePoll(b: Row) {
  const W = await who(b); if (!W) return { error: "wrong_code" };
  const st = (b.p_state && typeof b.p_state === "object" ? b.p_state : {}) as Row;
  if (SCREEN_RE.test(W.screen)) {
    const rest = { ...st }; delete rest.showing;
    await sql`update ama_os.disp_screens set last_seen = now(), showing = left(coalesce(${st.showing == null ? null : s(st.showing)}, showing), 200),
      details = details || ${sql.json({ ...rest, remote_seq: b.p_after ?? null } as never)} where screen_id = ${W.screen}`;
  }
  const S = W.set, seq = Number(S.remote_seq), after = b.p_after == null ? null : Number(b.p_after);
  return { on: !!(S.remote_until && new Date(s(S.remote_until)) > new Date()), seq,
    cmd: after != null && seq > after && S.remote_at && Date.now() - new Date(s(S.remote_at)).getTime() < 30000 ? S.remote_cmd : null };
}

// ---------- staff code (as tv_staff_code_* / tv_override); stored as salt$sha256(salt:code), never readable ----------
async function codeHash(code: string, salt?: string) { salt = salt ?? crypto.randomUUID().replace(/-/g, "").slice(0, 16); return salt + "$" + await sha256(salt + ":" + code); }
async function override(b: Row) {
  const W = await who(b); if (!W) return { error: "wrong_code" };
  if (!(await sql`select 1 from ama_os.disp_screens where screen_id = ${W.screen}`).length) return { error: "unknown_screen" };
  return await sql.begin(async (tx) => {
    const r = (await tx`select * from ama_os.disp_staff_code where id = 1 for update`)[0];
    if (!r?.code_hash) return { error: "no_code" };
    if (r.locked_until && new Date(r.locked_until as string) > new Date()) return { error: "locked", until: r.locked_until };
    const h = s(r.code_hash);
    if (await codeHash(s(b.p_pin), h.split("$")[0]) !== h) {
      let fails = Number(r.fails), since = r.fails_since as string | null;
      if (!since || Date.now() - new Date(since).getTime() > 15 * 60000) { fails = 0; since = new Date().toISOString(); }
      fails++;
      const lock = fails >= 10;
      await tx`update ama_os.disp_staff_code set fails = ${lock ? 0 : fails}, fails_since = ${lock ? null : since}, locked_until = ${lock ? new Date(Date.now() + 15 * 60000).toISOString() : (r.locked_until as string | null)} where id = 1`;
      return { error: lock ? "locked" : "wrong" };
    }
    await tx`update ama_os.disp_staff_code set fails = 0, fails_since = null where id = 1`;
    await tx`update ama_os.disp_screens set override_at = now(), override_until = now() + interval '12 hours', blackout = false where screen_id = ${W.screen}`;
    return { ok: true };
  });
}

// ---------- the editor's table reads and writes (the Toolkit editor's sb.from('tv_...') calls) ----------
const TABLES: Record<string, string> = { tv_slides: "disp_slides", tv_settings: "disp_settings", tv_party_bookings: "disp_party_bookings", tv_locations: "disp_locations",
  tv_screens: "disp_screens", tv_poster_templates: "disp_poster_templates", tv_events: "disp_events", tv_months: "disp_months" };
const BOSS_ONLY_COLS = new Set(["screen_code", "kiosk_port", "kiosk_key"]); // screen codes and the kiosk link: Set up displays (dispboss)
let COLS: Record<string, Record<string, string>> | null = null;
async function cols() {
  if (COLS) return COLS;
  const r = await sql`select table_name, column_name, data_type, udt_name from information_schema.columns where table_schema = 'ama_os' and table_name like 'disp\\_%'`;
  const out: Record<string, Record<string, string>> = {};
  for (const x of r) (out[s(x.table_name)] ??= {})[s(x.column_name)] = s(x.data_type) === "ARRAY" ? s(x.udt_name) : s(x.udt_name);
  return COLS = out;
}
function cast(udt: string, v: unknown, P: unknown[]): string {
  if (v === null || v === undefined) return "null";
  if (udt === "jsonb" || udt === "json") { P.push(JSON.stringify(v)); return "$" + P.length + "::jsonb"; }
  if (udt.startsWith("_")) { P.push(JSON.stringify(Array.isArray(v) ? v : [v])); const el = udt.slice(1); return "array(select x::" + el + " from jsonb_array_elements_text($" + P.length + "::jsonb) x)"; }
  P.push(typeof v === "object" ? JSON.stringify(v) : String(v)); return "$" + P.length + "::" + udt;
}
async function db(b: Row, me: { name: string }, boss: boolean) {
  const tn = TABLES[s(b.t)]; if (!tn) throw new Error("Unknown table " + s(b.t));
  const C = (await cols())[tn] ?? {}, op = s(b.op), P: unknown[] = [];
  const col = (c: unknown) => { const n = s(c); if (!C[n]) throw new Error("Unknown column " + n); return '"' + n + '"'; };
  const where = ((b.f ?? []) as unknown[][]).map(([c, o, v]) => {
    const name = col(c), u = C[s(c)];
    if (o === "eq") return v === null ? name + " is null" : name + " = " + cast(u, v, P);
    if (o === "neq") return v === null ? name + " is not null" : name + " <> " + cast(u, v, P);
    if (o === "is") return name + (v === null ? " is null" : v === true ? " is true" : " is false");
    if (o === "in") { P.push(JSON.stringify((v as unknown[]) ?? [])); return name + " in (select x::" + u + " from jsonb_array_elements_text($" + P.length + "::jsonb) x)"; }
    const ops: Record<string, string> = { gt: ">", gte: ">=", lt: "<", lte: "<=" }; if (!ops[s(o)]) throw new Error("Unknown filter " + s(o));
    return name + " " + ops[s(o)] + " " + cast(u, v, P);
  });
  const W = where.length ? " where " + where.join(" and ") : "";
  const order = ((b.o ?? []) as unknown[][]).map(([c, asc]) => col(c) + (asc === false ? " desc" : "")).join(", ");
  const T = "ama_os." + tn;
  const pick = (r: Row[]) => r.map((x) => x.j as Row);
  if (op === "select") {
    const lim = Math.max(1, Math.min(2000, Number(b.lim) || 2000));
    const r = await sql.unsafe("select to_jsonb(t) j from " + T + " t" + W + (order ? " order by " + order : "") + " limit " + lim, P as never[]);
    return pick(r as unknown as Row[]);
  }
  const check = (v: Row) => { for (const k of Object.keys(v)) { col(k); if (BOSS_ONLY_COLS.has(k) && !boss) throw new Error("Screen codes and the kiosk link need Set up displays (Staff access)."); } };
  return await sql.begin(async (tx) => {
    await tx`select set_config('amaos.who', ${me.name}, true)`;
    if (op === "insert" || op === "upsert") {
      const rows = (Array.isArray(b.vals) ? b.vals : [b.vals]) as Row[]; const out: Row[] = [];
      for (const v of rows) {
        check(v); const ks = Object.keys(v); const PP: unknown[] = [];
        const vals = ks.map((k) => cast(C[k], v[k], PP));
        const conflict = op === "upsert" ? " on conflict (" + col(s(b.on) || (tn === "disp_months" ? "month" : tn === "disp_locations" ? "slug" : tn === "disp_screens" ? "screen_id" : "id")) + ") do update set " + ks.map((k) => '"' + k + '" = excluded."' + k + '"').join(", ") : "";
        const r = await tx.unsafe("with r as (insert into " + T + " (" + ks.map((k) => '"' + k + '"').join(", ") + ") values (" + vals.join(", ") + ")" + conflict + " returning *) select to_jsonb(r) j from r", PP as never[]);
        out.push(...pick(r as unknown as Row[]));
      }
      return out;
    }
    if (!where.length) throw new Error("A change needs a filter");
    if (op === "update") {
      const v = (b.vals ?? {}) as Row; check(v);
      const set = Object.keys(v).map((k) => '"' + k + '" = ' + cast(C[k], v[k], P)).join(", "); if (!set) return [];
      return pick(await tx.unsafe("with r as (update " + T + " t set " + set + W + " returning *) select to_jsonb(r) j from r", P as never[]) as unknown as Row[]);
    }
    if (op === "delete") return pick(await tx.unsafe("with r as (delete from " + T + " t" + W + " returning *) select to_jsonb(r) j from r", P as never[]) as unknown as Row[]);
    throw new Error("Unknown change " + op);
  });
}

// ---------- the editor's rpc calls ----------
async function bump(display: string, cmd: Row) { await sql`update ama_os.disp_settings set remote_seq = remote_seq + 1, remote_at = now(), remote_cmd = ${sql.json(cmd as never)} where display = ${display}`; }
async function staffCodeInfo() { const r = (await sql`select code_hash is not null as set, updated_at, updated_by from ama_os.disp_staff_code where id = 1`)[0]; return { set: !!r?.set, updated_at: r?.updated_at ?? null, updated_by: r?.updated_by ?? null }; }
async function rpc(b: Row, me: { name: string }, boss: boolean, admin: boolean) {
  const fn = s(b.fn), a = (b.args ?? {}) as Row;
  if (fn === "tv_can") return s(a.p_perm) === "admin" ? admin : true;
  if (fn === "tv_is_staff") return true;
  if (fn === "tv_feed") { const f = await feedFull({ p_code: a.p_code, p_screen: a.p_screen ?? null, p_loc: a.p_loc ?? null }); return f; }
  if (fn === "tv_identify") { const r = await sql`update ama_os.disp_screens set ident_at = now() where screen_id = ${s(a.p_screen)} returning display`; if (!r.length) throw new Error("That device isn't here any more"); await bump(s(r[0].display), { cmd: "refresh" }); return { ok: true }; }
  if (fn === "tv_remote_send") {
    const cmd = s(a.p_cmd); if (!["hello", "next", "back", "pause", "play", "show", "done", "blackout", "wake"].includes(cmd)) throw new Error("Unknown button");
    const r = await sql`update ama_os.disp_settings set blackout = case ${cmd} when 'blackout' then true when 'wake' then false else blackout end,
        remote_seq = remote_seq + 1, remote_at = now(), remote_cmd = ${sql.json({ cmd, slide: a.p_slide ?? null } as never)},
        remote_until = case when ${cmd} = 'done' then now() + interval '30 seconds' else now() + interval '10 minutes' end
      where display = ${s(a.p_display) || "tv"} returning remote_seq, blackout`;
    if (!r.length) throw new Error("Unknown display");
    return { seq: Number(r[0].remote_seq), blackout: r[0].blackout };
  }
  if (fn === "tv_screen_blackout") {
    const on = !!a.p_on, r = await sql`update ama_os.disp_screens set blackout = ${on}, blackout_at = ${on ? new Date().toISOString() : null} where screen_id = ${s(a.p_screen)} returning display`;
    if (!r.length) throw new Error("That device isn't here any more"); await bump(s(r[0].display), { cmd: "refresh" }); return { blackout: on };
  }
  if (fn === "tv_screen_normal") {
    const on = !!a.p_on, r = await sql`update ama_os.disp_screens set override_at = ${on ? new Date().toISOString() : null}, override_until = ${on ? new Date(Date.now() + 12 * 3600000).toISOString() : null},
      blackout = case when ${on} then false else blackout end where screen_id = ${s(a.p_screen)} returning display`;
    if (!r.length) throw new Error("That device isn't here any more"); await bump(s(r[0].display), { cmd: "refresh" }); return { normal: on };
  }
  if (fn === "tv_staff_code_info") return await staffCodeInfo();
  if (fn === "tv_staff_code_set") {
    if (!boss) throw new Error("The staff code needs Set up displays (Staff access).");
    const c = s(a.p_code).replace(/\s/g, ""); if (c && !/^[0-9]{4,8}$/.test(c)) throw new Error("The staff code needs 4 to 8 digits");
    await sql`update ama_os.disp_staff_code set code_hash = ${c ? await codeHash(c) : null}, updated_at = now(), updated_by = ${me.name}, fails = 0, fails_since = null, locked_until = null where id = 1`;
    return await staffCodeInfo();
  }
  throw new Error("Unknown call " + fn);
}

// ---------- files: AMA OS's own public bucket (a/...) ----------
let bucketOk = false;
async function ensureBucket() {
  if (bucketOk) return;
  const r = await fetch(SB + "/storage/v1/bucket/" + BUCKET, { headers: { apikey: SK, Authorization: "Bearer " + SK } });
  if (r.status === 200) { await r.body?.cancel(); bucketOk = true; return; }
  await r.body?.cancel();
  const c = await fetch(SB + "/storage/v1/bucket", { method: "POST", headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true, file_size_limit: 52428800 }) }); // 22 Dec 2026 (bill review): 50 MB a file
  const t = await c.text(); if (!c.ok && !/already exists/i.test(t)) throw new Error("Could not make the files bucket: " + t.slice(0, 120));
  bucketOk = true;
}
const safePath = (p: unknown) => { const x = s(p).replace(/^\/+/, ""); if (!/^a\/[A-Za-z0-9._\/-]{3,200}$/.test(x) || x.includes("..")) throw new Error("Bad file name"); return x; };
async function uploadUrl(b: Row) {
  await ensureBucket();
  const path = safePath("a/" + s(b.path).replace(/^a\//, ""));
  const r = await fetch(SB + "/storage/v1/object/upload/sign/" + BUCKET + "/" + path, { method: "POST", headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "application/json" }, body: "{}" });
  const j = await r.json() as Row; if (!r.ok) throw new Error("Could not start the upload: " + s(j.message || j.error).slice(0, 120));
  return { path, url: SB + "/storage/v1" + s(j.url) };
}
async function removeFiles(b: Row) {
  const paths = ((b.paths ?? []) as unknown[]).map(s).filter((p) => /^a\//.test(p)).map(safePath); // never the Toolkit's files
  if (!paths.length) return { removed: 0 };
  const r = await fetch(SB + "/storage/v1/object/" + BUCKET, { method: "DELETE", headers: { apikey: SK, Authorization: "Bearer " + SK, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }) });
  await r.body?.cancel(); return { removed: r.ok ? paths.length : 0 };
}

// ---------- one-off import from the Toolkit (read-only) ----------
async function importToolkit(me: { name: string }) {
  const get = async (q: string) => await (await svc("/rest/v1/" + q)).json() as Row[];
  const [slides, sets, books, temps, evs, months, locs] = await Promise.all([get("tv_slides?select=*"), get("tv_settings?select=*"), get("tv_party_bookings?select=*&ends_at=gt." + new Date().toISOString()),
    get("tv_poster_templates?select=*"), get("tv_events?select=*"), get("tv_months?select=*"), get("tv_locations?select=*")]);
  const n = { slides: 0, parties: 0, posters: 0, events: 0, months: 0, settings: 0, locations: 0 };
  await sql.begin(async (tx) => {
    await tx`select set_config('amaos.who', ${me.name}, true)`;
    for (const l of locs) { await tx`insert into ama_os.disp_locations (slug, name, position, hours) values (${s(l.slug)}, ${s(l.name)}, ${Number(l.position) || 0}, ${l.hours ? sql.json(l.hours as never) : null})
      on conflict (slug) do update set name = excluded.name, position = excluded.position, hours = excluded.hours`; n.locations++; }
    const idMap: Record<string, string> = {};
    for (const x of slides) {
      const r = await tx`insert into ama_os.disp_slides (display, kind, title, body, media_path, theme, live_kind, seconds, position, enabled, party, starts_on, ends_on, event_on, count_to, link, show_from, show_to, show_days, locations, src, created_by)
        values (${s(x.display) || "tv"}, ${s(x.kind)}, ${x.title as string | null}, ${x.body as string | null}, ${x.media_path as string | null}, ${s(x.theme) || "green"}, ${x.live_kind as string | null}, ${x.seconds as number | null},
          ${Number(x.position) || 1}, ${x.enabled !== false}, ${!!x.party}, ${x.starts_on as string | null}, ${x.ends_on as string | null}, ${x.event_on as string | null}, ${x.count_to as string | null}, ${x.link as string | null},
          ${x.show_from as string | null}, ${x.show_to as string | null}, ${x.show_days as number[] | null}, ${x.locations as string[] | null}, ${s(x.id)}, ${s(x.created_by) || me.name})
        on conflict (src) do update set display = excluded.display, kind = excluded.kind, title = excluded.title, body = excluded.body, media_path = excluded.media_path, theme = excluded.theme, live_kind = excluded.live_kind,
          seconds = excluded.seconds, position = excluded.position, enabled = excluded.enabled, party = excluded.party, starts_on = excluded.starts_on, ends_on = excluded.ends_on, event_on = excluded.event_on,
          count_to = excluded.count_to, link = excluded.link, show_from = excluded.show_from, show_to = excluded.show_to, show_days = excluded.show_days, locations = excluded.locations returning id`;
      idMap[s(x.id)] = s(r[0].id); n.slides++;
    }
    for (const x of slides) if (x.linked && idMap[s(x.linked)]) await tx`update ama_os.disp_slides set linked = ${idMap[s(x.linked)]} where id = ${idMap[s(x.id)]}`;
    for (const x of books) { if (!idMap[s(x.slide_id)]) continue;
      await tx`insert into ama_os.disp_party_bookings (slide_id, starts_at, ends_at, src, created_by) values (${idMap[s(x.slide_id)]}, ${s(x.starts_at)}, ${s(x.ends_at)}, ${s(x.id)}, ${s(x.created_by) || me.name})
        on conflict (src) do update set slide_id = excluded.slide_id, starts_at = excluded.starts_at, ends_at = excluded.ends_at`; n.parties++; }
    for (const x of temps) { await tx`insert into ama_os.disp_poster_templates (title, image_path, settings, tablet_image_path, tablet_settings, position, src, created_by)
        values (${s(x.title)}, ${s(x.image_path)}, ${sql.json((x.settings ?? {}) as never)}, ${x.tablet_image_path as string | null}, ${x.tablet_settings ? sql.json(x.tablet_settings as never) : null}, ${Number(x.position) || 0}, ${s(x.id)}, ${s(x.created_by) || me.name})
        on conflict (src) do update set title = excluded.title, image_path = excluded.image_path, settings = excluded.settings, tablet_image_path = excluded.tablet_image_path, tablet_settings = excluded.tablet_settings, position = excluded.position`; n.posters++; }
    for (const x of evs) { await tx`insert into ama_os.disp_events (starts_on, ends_on, title, note, src, created_by) values (${s(x.starts_on)}, ${x.ends_on as string | null}, ${s(x.title)}, ${x.note as string | null}, ${s(x.id)}, ${s(x.created_by) || me.name})
        on conflict (src) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on, title = excluded.title, note = excluded.note`; n.events++; }
    for (const x of months) { await tx`insert into ama_os.disp_months (month, theme) values (${s(x.month)}, ${s(x.theme)}) on conflict (month) do update set theme = excluded.theme`; n.months++; }
    for (const x of sets) { // the slideshow settings (not the screen codes: AMA OS's screens get their own, and not a party or blackout that is on now)
      const id = s(x.display) === "tablet" ? 2 : 1;
      await tx`update ama_os.disp_settings set seconds = ${Number(x.seconds) || 10}, show_clock = ${x.show_clock !== false}, show_logo = ${x.show_logo !== false}, banner = ${x.banner as string | null},
          signin_idle = ${Math.max(10, Math.min(900, Number(x.signin_idle) || 60))}, battery_warn = ${Number(x.battery_warn ?? 25)}, party_qr_url = ${x.party_qr_url as string | null}, party_qr_text = ${x.party_qr_text as string | null},
          shuffle = ${!!x.shuffle}, quiet_on = ${!!x.quiet_on}, quiet_from = ${s(x.quiet_from) || "21:00"}, quiet_to = ${s(x.quiet_to) || "07:00"}, quiet_style = ${s(x.quiet_style) || "logo"},
          quiet_days = ${x.quiet_days ? sql.json(x.quiet_days as never) : null}, offs = ${sql.json((x.offs ?? []) as never)} where id = ${id}`; n.settings++; }
  });
  return { ok: true, ...n };
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...c.headers, "Content-Type": "application/json" } });
  let b: Row = {}; try { b = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const act = s(b.act);
  try {
    // ---------- screens (no sign-in) ----------
    if (act === "tv_feed") {
      const f = await feedFull(b); if (f.error) return json(f);
      const h = await hashOf(f);
      return json(b.p_have && b.p_have === h ? { same: true, hash: h } : { ...f, hash: h });
    }
    if (act === "tv_checkin") return json(await checkin(b));
    if (act === "tv_remote_poll") return json(await remotePoll(b));
    if (act === "tv_override") return json(await override(b));

    // ---------- staff, in AMA OS ----------
    const a = await requireStaff(req);
    if (!a.staff) return json({ error: a.error }, a.status ?? 401);
    const me = a.staff;
    if (!can(me, "s.displays")) return json({ error: "Displays isn't switched on for you. Ask Mark (Staff access)." }, 403);
    const boss = can(me, "dispboss"), admin = can(me, "admin");
    const audit = (action: string, detail: Row) => sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${me.name}, ${me.login}, ${me.role}, ${action}, ${sql.json(detail as never)})`;
    if (act === "db") {
      const data = await db(b, me, boss);
      if (s(b.op) !== "select") await audit("displays " + s(b.op) + " " + s(b.t), { n: data.length, f: b.f ?? null });
      return json({ data });
    }
    if (act === "rpc") { const data = await rpc(b, me, boss, admin); if (!["tv_can", "tv_is_staff", "tv_feed", "tv_staff_code_info"].includes(s(b.fn))) await audit("displays " + s(b.fn), { args: b.fn === "tv_staff_code_set" ? null : b.args ?? null }); return json({ data }); }
    if (act === "upload") return json({ data: await uploadUrl(b) });
    if (act === "rm") return json({ data: await removeFiles(b) });
    if (act === "import") {
      if (!boss) return json({ error: "Bringing the slides over needs Set up displays (Staff access)." }, 403);
      const r = await importToolkit(me); await audit("displays import from Toolkit", r); return json(r);
    }
    if (act === "codes") return json({ data: (await sql`select id, display, screen_code from ama_os.disp_settings order by id`) });
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.log("amaos-display " + act + ": " + String((e as Error).message ?? e).slice(0, 300));
    return json({ error: String((e as Error).message ?? e).slice(0, 200) }, act.startsWith("tv_") ? 200 : 400);
  }
});
