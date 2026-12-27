// amaos-conn: AMA OS's own keys for EFC and GHL (owners only), so AMA OS reads from the source systems directly.
// Keys are saved privately and never returned. "test" checks each key works with a read-only call.
// The hub can hand over the keys it already uses ("import"), when an owner taps the button in the hub's Connections box;
// that call is checked with the AMA OS sync key, not a sign-in.
import { cors, requireStaff, sha256, sql } from "../_shared/amaos.ts";

const OWNERS = ["mark", "sarah", "hakan", "ridvan", "tate"]; // 8 Dec 2026 (Mark): Tate full access
const SCHOOLS = ["Marrickville", "Concord", "Sydenham", "Auburn", "Sylvania"];
const NAMES: Record<string, string> = {
  GHL_TOKEN: "GHL (GoHighLevel) private integration token",
  GMAIL_CLIENT_ID: "Email (info@): Google app Client ID",
  GMAIL_CLIENT_SECRET: "Email (info@): Google app Client secret",
  YT_CLIENT_ID: "YouTube (Social posts): Google app Client ID",
  YT_CLIENT_SECRET: "YouTube (Social posts): Google app Client secret",
  SPOTIFY_CLIENT_ID: "Spotify (Double class music): app Client ID",
  SPOTIFY_CLIENT_SECRET: "Spotify (Double class music): app Client secret",
  ...Object.fromEntries(SCHOOLS.map((s) => ["EFC_KEY_" + s.toUpperCase(), "EFC read key: " + s])),
};
const GHL = { base: "https://services.leadconnectorhq.com", version: "2021-04-15", location: "mJHWOMMUzCTf7U6UVESA" };
const EFC_BASES = ["https://api.efcaquila.com", "https://api.efcaquila.net"];

async function get(name: string) { const r = await sql`select value from ama_os.connections where name = ${name}`; return r.length ? String(r[0].value) : ""; }
async function test(name: string) {
  const v = await get(name); if (!v) return { ok: false, result: "Not set yet" };
  try {
    if (name === "GMAIL_CLIENT_ID" || name === "YT_CLIENT_ID") return /\.apps\.googleusercontent\.com$/.test(v) ? { ok: true, result: "Saved. Looks like a Google Client ID." } : { ok: false, result: "Saved, but a Client ID normally ends in .apps.googleusercontent.com" };
    if (name === "SPOTIFY_CLIENT_ID") return /^[0-9a-f]{32}$/i.test(v) ? { ok: true, result: "Saved. Looks like a Spotify Client ID." } : { ok: false, result: "Saved, but a Spotify Client ID is normally 32 letters and numbers" };
    if (name === "SPOTIFY_CLIENT_SECRET") { // 18 Dec 2026: check the pair with Spotify (an app-only token, no account access)
      const id = await get("SPOTIFY_CLIENT_ID"); if (!id) return { ok: true, result: "Saved. Add the Client ID too, then test." };
      const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(id + ":" + v) }, body: "grant_type=client_credentials" });
      return { ok: r.ok, result: r.ok ? "Spotify accepted the app. Now press Connect Spotify (Classes > Check-in tablets)." : "Spotify didn't accept the Client ID and secret (" + r.status + ")" }; }
    if (name === "GMAIL_CLIENT_SECRET") return { ok: true, result: "Saved. It is checked when you press Connect Gmail on My work > Email." };
    if (name === "YT_CLIENT_SECRET") return { ok: true, result: "Saved. It is checked when you press Connect YouTube on Social posts > Settings." };
    if (name === "GHL_TOKEN") {
      // Same call the hub makes (calendar groups), so it only needs the access the hub's key already has.
      const r = await fetch(`${GHL.base}/calendars/groups?locationId=${GHL.location}`, { headers: { Authorization: "Bearer " + v, Version: GHL.version, Accept: "application/json" } });
      const j = r.ok ? await r.json().catch(() => ({})) : {};
      return { ok: r.ok, result: r.ok ? "Connected to GHL (" + ((j as { groups?: unknown[] }).groups ?? []).length + " calendar groups)" : "GHL said " + r.status + (r.status === 401 ? " (key not accepted)" : "") };
    }
    // Try every EFC address the hub knows; the key only works on one of them.
    const tried: string[] = [];
    for (const base of EFC_BASES) {
      const r = await fetch(base + "/version/1/identity", { headers: { "X-API-KEY": v, Accept: "application/json" } });
      if (r.ok) { const j = await r.json().catch(() => ({})); const loc = j?.locations?.[0]?.name ?? j?.locations?.[0]?.id ?? ""; return { ok: true, result: "Connected to EFC" + (loc ? " (" + loc + ")" : "") }; }
      tried.push(base.replace("https://api.", "") + " " + r.status);
    }
    return { ok: false, result: "EFC did not accept the key (" + tried.join(", ") + ")" };
  } catch (_e) { return { ok: false, result: "Could not reach it" }; }
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...c.headers, "content-type": "application/json" } });
  try {
    const body = await req.json().catch(() => ({})) as { act?: string; name?: string; value?: string; keys?: Record<string, string>; by?: string; lists?: boolean; uris?: string[]; phones?: { name?: string; ip?: string; https?: boolean; popup?: boolean; user?: string; pw?: string }[]; all?: boolean; intl?: boolean; ips?: string[]; force?: string };
    // From the hub, when an owner taps "Send to AMA OS" (checked with the sync key).
    const sk = req.headers.get("x-amaos-sync-key");
    if (sk) {
      const want = Deno.env.get("AMAOS_SYNC_KEY") ?? "";
      if (!want || (await sha256(sk)) !== (await sha256(want))) return json({ ok: false, error: "Not allowed." }, 401);
      if (body.act !== "import" || !body.keys) return json({ ok: false, error: "Nothing to import." }, 400);
      const by = String(body.by ?? "hub").slice(0, 60) + " (from the hub)"; let n = 0;
      for (const [k, v] of Object.entries(body.keys)) {
        if (!NAMES[k] || !String(v ?? "").trim()) continue;
        await sql`insert into ama_os.connections (name, value, set_by) values (${k}, ${String(v).trim()}, ${by}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
        n++;
      }
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${by}, 'hub', 'owner', 'connections-import', ${sql.json({ count: n })})`;
      return json({ ok: true, imported: n });
    }
    const g = await requireStaff(req);
    if (!g.staff) return json({ ok: false, error: g.error }, g.status ?? 403);
    // 18 Dec 2026 (Tate: "can i set up for everyone so its the same for ip address"): the office desk phones, shared by every computer.
    if (body.act === "phones") {
      const r = await sql`select value, set_by, set_at from ama_os.connections where name = 'DESK_PHONES'`;
      let v: Record<string, unknown> = {}; try { v = JSON.parse(String(r[0]?.value ?? "{}")); } catch { v = {}; }
      // "can u make it so u need to be on the wifi": the desk phones show only from the office's internet address(es)
      const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || req.headers.get("x-real-ip") || "").trim();
      const ips = Array.isArray(v.ips) ? (v.ips as unknown[]).map(String) : [];
      // 18 Dec 2026: a phone's limited "user" login goes only to computers on the office internet (the browser needs it to dial)
      const here = !ips.length || ips.includes(ip), own = OWNERS.includes(g.staff.first);
      const phones = (Array.isArray(v.phones) ? v.phones as Record<string, unknown>[] : []).map((x) => { const o: Record<string, unknown> = { ...x, haspw: !!x.pw }; if (!here && !own) { delete o.user; delete o.pw; } return o; });
      return json({ ok: true, phones, all: !!v.all, intl: !!v.intl, ips, ip, here, by: String(r[0]?.set_by ?? ""), canEdit: own });
    }
    if (!OWNERS.includes(g.staff.first)) return json({ ok: false, error: "Owners only." }, 403);
    const act = String(body.act ?? "list");
    if (act === "adminon") { // 18 Dec 2026 (Tate): the "is an admin clocked in?" link for GHL workflows, and its set list of admin people
      let k = String((await sql`select value from ama_os.connections where name = 'ADMIN_ON_KEY'`)[0]?.value ?? "");
      if (!k || body.value === "newkey") { k = [...crypto.getRandomValues(new Uint8Array(18))].map((x) => x.toString(16).padStart(2, "0")).join("");
        await sql`insert into ama_os.connections (name, value, set_by) values ('ADMIN_ON_KEY', ${k}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`; }
      if (Array.isArray(body.uris)) { const list = body.uris.map((x) => String(x ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 60)).filter(Boolean).slice(0, 40);
        await sql`insert into ama_os.connections (name, value, set_by) values ('ADMIN_ON_PEOPLE', ${JSON.stringify(list)}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`; }
      let people: string[] = []; try { people = JSON.parse(String((await sql`select value from ama_os.connections where name = 'ADMIN_ON_PEOPLE'`)[0]?.value ?? "[]")); } catch { people = []; }
      // 20 Dec 2026 (Tate): test switch: auto = the real check, yes / no = every call check gets that answer (Tate and Mark only)
      if (typeof body.force === "string" && ["tate", "mark"].includes(String(g.staff.name).toLowerCase().split(" ")[0])) { const f = ["yes", "no"].includes(body.force) ? body.force : "auto";
        await sql`insert into ama_os.connections (name, value, set_by) values ('ADMIN_ON_FORCE', ${f}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`; }
      const fr = await sql`select value, set_by, set_at from ama_os.connections where name = 'ADMIN_ON_FORCE'`, force = ["yes", "no"].includes(String(fr[0]?.value)) ? String(fr[0].value) : "auto";
      const C = await import("../_shared/clockin.ts"), now = await C.adminOn("Marrickville", true).catch((e) => ({ school: "Marrickville", people: [], errors: [String(e)] }));
      return json({ ok: true, url: (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-sync?adminon=1&school=Marrickville&key=" + k, people, now, force, force_by: force === "auto" ? "" : String(fr[0]?.set_by ?? ""), canforce: ["tate", "mark"].includes(String(g.staff.name).toLowerCase().split(" ")[0]) });
    }
    if (act === "phonesset") {
      const r0 = await sql`select value from ama_os.connections where name = 'DESK_PHONES'`;
      let old: { ip?: string; pw?: string }[] = []; try { old = JSON.parse(String(r0[0]?.value ?? "{}")).phones || []; } catch { old = []; }
      const list = (Array.isArray(body.phones) ? body.phones : []).slice(0, 12).map((x) => {
        const ipx = String(x?.ip ?? "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").slice(0, 60), user = String(x?.user ?? "").trim().slice(0, 40);
        // a blank password keeps the one already saved for that phone; no username = no login
        const pw = !user ? "" : (x?.pw ? String(x.pw).slice(0, 80) : String(old.find((o) => o.ip === ipx)?.pw ?? ""));
        return { name: String(x?.name ?? "").trim().slice(0, 40), ip: ipx, https: !!x?.https, popup: !!x?.popup, user, pw };
      }).filter((x) => /^[\w.-]+(:\d+)?$/.test(x.ip));
      const ips = (Array.isArray(body.ips) ? body.ips : []).map((x) => String(x ?? "").trim()).filter((x) => /^[0-9a-fA-F:.]{3,45}$/.test(x)).slice(0, 10);
      const v = JSON.stringify({ phones: list, all: !!body.all, intl: !!body.intl, ips });
      await sql`insert into ama_os.connections (name, value, set_by) values ('DESK_PHONES', ${v}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${g.staff.name}, ${g.staff.login}, ${g.staff.role}, 'desk-phones', ${sql.json({ n: list.length, all: !!body.all })})`;
      return json({ ok: true, phones: list.map((x) => ({ ...x, haspw: !!x.pw })), all: !!body.all, intl: !!body.intl, ips });
    }
    if (act === "set") {
      const name = String(body.name ?? ""), v = String(body.value ?? "").trim();
      if (!NAMES[name]) return json({ ok: false, error: "Unknown connection." }, 400);
      if (v.length < 10) return json({ ok: false, error: "That doesn't look like a full key." }, 400);
      await sql`insert into ama_os.connections (name, value, set_by) values (${name}, ${v}, ${g.staff.name}) on conflict (name) do update set value = excluded.value, set_by = excluded.set_by, set_at = now()`;
      await sql`insert into ama_os.audit (actor, actor_login, role, action, detail) values (${g.staff.name}, ${g.staff.login}, ${g.staff.role}, 'connection-set', ${sql.json({ name })})`;
      return json({ ok: true, ...(await test(name)) });
    }
    if (act === "google" || act === "googleconnect") { // 27 Dec 2026: Connect Google (info@'s Sheets, Drive and Calendar), pressed once by Mark
      const GG = await import("../_shared/google.ts");
      if (act === "google") return json(await GG.googleStatus());
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate connects Google." }, 403);
      return json(await GG.googleConnectUrl(g.staff.name)); }
    if (act === "hubcode") { // 27 Dec 2026 (Tate): copy the hub's live code into ama_os.hub_backup (read only; the Hub backup workflow commits it)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate copies the hub's code." }, 403);
      const GG = await import("../_shared/google.ts"); return json(await GG.hubCodeCopy(g.staff.name, body as Record<string, unknown>)); }
    if (act === "spconnect") { // 18 Dec 2026: the Spotify sign-in link (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate connects Spotify." }, 403);
      const S = await import("../_shared/spotify.ts"); return json(await S.spConnectUrl(g.staff.name)); }
    if (act === "spstate") { const S = await import("../_shared/spotify.ts"); return json(await S.spState(body.lists ? "*" : "", !!body.lists)); }
    if (act === "musreport") { // 19 Dec 2026: how much music each class used (Double class page, AMA's own songs)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate sees the music report." }, 403);
      const days = Math.max(1, Math.min(90, Number((body as Record<string, unknown>).days) || 14));
      // 20 Dec 2026 (Tate: "music was played for the mini dragons, also don't count changeover, it should be in a class time"): each stretch the
      // tablet played is matched to the Little and Mini Dragons classes in EFC's timetable for that day by time, and only the part inside a
      // class counts (changeovers, and before and after classes, don't). The tablet's own class tag is used only if EFC can't be read.
      const raw = await sql`select ymd::text as ymd, school, started_at, seconds, title, artist, class_name, class_start, class_end from ama_os.music_plays
        where ymd >= (now() at time zone 'Australia/Sydney')::date - ${days}::int order by started_at`;
      const E = await import("../_shared/efc.ts"), isLd = (n: unknown) => /(little|mini) dragons?/i.test(String(n ?? "")) && !/grading/i.test(String(n ?? ""));
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
      const nowHm = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
      const hms = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
      const secOfDay = (d: Date) => { const [h, m, x] = hms.format(d).split(":").map(Number); return h * 3600 + m * 60 + x; };
      const hm2s = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 3600 + m * 60; };
      type Cls = { name: string; start: string; end: string };
      const classesFor = async (ymd: string, school: string): Promise<Cls[] | null> => { const ck = "musday2:" + school + ":" + ymd;
        try {
          const hit = await sql`select data from ama_os.cache where key = ${ck} and (${ymd < today} or at > now() - interval '5 minutes')`;
          if (hit.length) return (hit[0].data as { c: Cls[] }).c;
          const loc = await E.efcLoc(school), r = await E.efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd);
          if (r.code !== 200 || !Array.isArray(r.body)) return null;
          const c = (r.body as Record<string, unknown>[]).filter((x) => (x.location as Record<string, unknown>)?.id === loc && String(x.date ?? "").slice(0, 10) === ymd && isLd(x.name))
            .map((x) => ({ name: String(x.name ?? ""), start: String(x.startTime ?? "").slice(0, 5), end: String(x.endTime ?? "").slice(0, 5) }));
          await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json({ c } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
          return c;
        } catch (e) { console.log("musreport classes " + String(e).slice(0, 200)); return null; } };
      const rows: Record<string, unknown>[] = [], tally = new Map<string, { title: string; artist: string; plays: number; sec: number }>();
      const pairs = [...new Set(raw.map((r) => r.ymd + "|" + r.school))];
      const cl = await Promise.all(pairs.map((pk) => classesFor(pk.split("|")[0], pk.split("|")[1])));
      pairs.forEach((pk, i) => { const [ymd, school] = pk.split("|"), plays = raw.filter((r) => r.ymd === ymd && r.school === school);
        let cls = cl[i];
        if (!cls) { const seen = new Map<string, Cls>(); for (const p of plays) if (p.class_start && p.class_end) seen.set(p.class_start + p.class_name, { name: String(p.class_name), start: String(p.class_start), end: String(p.class_end) }); cls = [...seen.values()]; }
        for (const c of cls) { if (!c.start || !c.end || (ymd === today && c.start > nowHm)) continue;
          const a0 = hm2s(c.start), a1 = hm2s(c.end); let sec = 0, n = 0, first: Date | null = null, last: Date | null = null; const titles = new Set<string>();
          for (const p of plays) { const t = new Date(p.started_at as string), s0 = secOfDay(t), s1 = s0 + Number(p.seconds), o = Math.min(s1, a1) - Math.max(s0, a0);
            if (o < 3) continue; sec += o; n++; titles.add(String(p.title));
            const f = new Date(+t + Math.max(0, a0 - s0) * 1000), l = new Date(+t + (Math.min(s1, a1) - s0) * 1000); if (!first || f < first) first = f; if (!last || l > last) last = l;
            const k = p.title + "|" + p.artist, x = tally.get(k) ?? { title: String(p.title), artist: String(p.artist), plays: 0, sec: 0 }; x.plays++; x.sec += o; tally.set(k, x); }
          rows.push({ ymd, school, class_name: c.name, class_start: c.start, class_end: c.end, minutes: Math.round(sec / 6) / 10, plays: n, songs: titles.size, first, last }); } });
      rows.sort((x, y) => String(y.ymd).localeCompare(String(x.ymd)) || String(x.school).localeCompare(String(y.school)) || String(x.class_start).localeCompare(String(y.class_start)));
      const top = [...tally.values()].sort((x, y) => y.plays - x.plays).slice(0, 10).map((x) => ({ title: x.title, artist: x.artist, plays: x.plays, minutes: Math.round(x.sec / 60) }));
      return json({ ok: true, days, rows, top });
    }
    if (act === "muslist" || act === "musup" || act === "musdel" || act === "musset") { // 18 Dec 2026: AMA's own music for the Double class page (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate looks after the music." }, 403);
      const M = await import("../_shared/music.ts"); return json(act === "muslist" ? await M.musList() : act === "musup" ? await M.musUp(body) : act === "musset" ? await M.musSet(body, g.staff.name) : await M.musDel(body));
    }
    if (act === "spallow") { // 18 Dec 2026: the playlists the Double class tablet may play (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate chooses the playlists." }, 403);
      const S = await import("../_shared/spotify.ts"); return json(await S.spSetAllowed(body.uris, g.staff.name)); }
    if (act === "test") { const name = String(body.name ?? ""); if (!NAMES[name]) return json({ ok: false, error: "Unknown connection." }, 400); return json(await test(name)); }
    const rows = await sql`select name, set_by, set_at from ama_os.connections`;
    const have = Object.fromEntries(rows.map((r) => [r.name, { by: r.set_by, at: new Date(r.set_at as string).toISOString() }]));
    return json({ ok: true, list: Object.entries(NAMES).map(([name, label]) => ({ name, label, set: !!have[name], by: have[name]?.by ?? "", at: have[name]?.at ?? "" })) });
  } catch (e) {
    return json({ ok: false, error: "Something went wrong. Please try again.", detail: String((e as Error).message ?? e).slice(0, 200) }, 500);
  }
});
