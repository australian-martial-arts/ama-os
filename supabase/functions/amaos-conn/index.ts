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
    if (name === "GMAIL_CLIENT_ID") return /\.apps\.googleusercontent\.com$/.test(v) ? { ok: true, result: "Saved. Looks like a Google Client ID." } : { ok: false, result: "Saved, but a Client ID normally ends in .apps.googleusercontent.com" };
    if (name === "SPOTIFY_CLIENT_ID") return /^[0-9a-f]{32}$/i.test(v) ? { ok: true, result: "Saved. Looks like a Spotify Client ID." } : { ok: false, result: "Saved, but a Spotify Client ID is normally 32 letters and numbers" };
    if (name === "SPOTIFY_CLIENT_SECRET") { // 18 Dec 2026: check the pair with Spotify (an app-only token, no account access)
      const id = await get("SPOTIFY_CLIENT_ID"); if (!id) return { ok: true, result: "Saved. Add the Client ID too, then test." };
      const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", Authorization: "Basic " + btoa(id + ":" + v) }, body: "grant_type=client_credentials" });
      return { ok: r.ok, result: r.ok ? "Spotify accepted the app. Now press Connect Spotify (Classes > Check-in tablets)." : "Spotify didn't accept the Client ID and secret (" + r.status + ")" }; }
    if (name === "GMAIL_CLIENT_SECRET") return { ok: true, result: "Saved. It is checked when you press Connect Gmail on My work > Email." };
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
    const body = await req.json().catch(() => ({})) as { act?: string; name?: string; value?: string; keys?: Record<string, string>; by?: string; lists?: boolean; uris?: string[]; phones?: { name?: string; ip?: string; https?: boolean; popup?: boolean; user?: string; pw?: string }[]; all?: boolean; intl?: boolean; ips?: string[] };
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
      const C = await import("../_shared/clockin.ts"), now = await C.adminOn("Marrickville").catch((e) => ({ school: "Marrickville", people: [], errors: [String(e)] }));
      return json({ ok: true, url: (Deno.env.get("SUPABASE_URL") ?? "") + "/functions/v1/amaos-sync?adminon=1&school=Marrickville&key=" + k, people, now });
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
    if (act === "spconnect") { // 18 Dec 2026: the Spotify sign-in link (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate connects Spotify." }, 403);
      const S = await import("../_shared/spotify.ts"); return json(await S.spConnectUrl(g.staff.name)); }
    if (act === "spstate") { const S = await import("../_shared/spotify.ts"); return json(await S.spState(body.lists ? "*" : "", !!body.lists)); }
    if (act === "musreport") { // 19 Dec 2026: how much music each class used (Double class page, AMA's own songs)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate sees the music report." }, 403);
      const days = Math.max(1, Math.min(90, Number((body as Record<string, unknown>).days) || 14));
      const rows = await sql`select ymd::text as ymd, school, class_name, class_start, max(class_end) as class_end, round(sum(seconds) / 60.0, 1)::float as minutes, count(*)::int as plays, count(distinct title)::int as songs, min(started_at) as first, max(started_at + seconds * interval '1 second') as last
        from ama_os.music_plays where ymd >= (now() at time zone 'Australia/Sydney')::date - ${days}::int group by 1, 2, 3, 4 order by 1 desc, 2, 4`;
      const top = await sql`select title, artist, count(*)::int as plays, round(sum(seconds) / 60.0)::int as minutes from ama_os.music_plays where ymd >= (now() at time zone 'Australia/Sydney')::date - ${days}::int group by 1, 2 order by 3 desc limit 10`;
      // 19 Dec 2026 (Tate: "show zero classes", "include mini dragons"): every Little Dragons and Mini Dragons class that day at a school whose tablet logged music, as 0 when none was
      // played. From EFC's timetable for the day (kept: past days for good, today for 5 minutes); today only classes that have started.
      try {
        const E = await import("../_shared/efc.ts"), isLd = (n: unknown) => /(little|mini) dragons?/i.test(String(n ?? "")) && !/grading/i.test(String(n ?? ""));
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date());
        const nowHm = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
        const pairs = [...new Set(rows.map((r) => r.ymd + "|" + r.school))];
        await Promise.all(pairs.map(async (pk) => { const [ymd, school] = pk.split("|"), ck = "musday2:" + school + ":" + ymd;
          const hit = await sql`select data from ama_os.cache where key = ${ck} and (${ymd < today} or at > now() - interval '5 minutes')`;
          let cls = hit.length ? (hit[0].data as { c: { name: string; start: string; end: string }[] }).c : null;
          if (!cls) { const loc = await E.efcLoc(school), r = await E.efcGet(school, "/version/1/locations/" + loc + "/calendar/sessions?dateFrom=" + ymd + "&dateTo=" + ymd);
            if (r.code !== 200 || !Array.isArray(r.body)) return;
            cls = (r.body as Record<string, unknown>[]).filter((x) => (x.location as Record<string, unknown>)?.id === loc && String(x.date ?? "").slice(0, 10) === ymd && isLd(x.name))
              .map((x) => ({ name: String(x.name ?? ""), start: String(x.startTime ?? "").slice(0, 5), end: String(x.endTime ?? "").slice(0, 5) }));
            await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json({ c: cls } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; }
          for (const c of cls) { if (ymd === today && c.start > nowHm) continue;
            if (rows.some((r) => r.ymd === ymd && r.school === school && r.class_start === c.start && String(r.class_name).toLowerCase() === c.name.toLowerCase())) continue;
            rows.push({ ymd, school, class_name: c.name, class_start: c.start, class_end: c.end, minutes: 0, plays: 0, songs: 0, first: null, last: null } as never); } }));
      } catch (e) { console.log("musreport classes " + String(e).slice(0, 200)); }
      return json({ ok: true, days, rows, top });
    }
    if (act === "muslist" || act === "musup" || act === "musdel") { // 18 Dec 2026: AMA's own music for the Double class page (Mark or Tate)
      if (!["mark", "tate"].includes(g.staff.first)) return json({ ok: false, error: "Mark or Tate looks after the music." }, 403);
      const M = await import("../_shared/music.ts"); return json(act === "muslist" ? await M.musList() : act === "musup" ? await M.musUp(body) : await M.musDel(body));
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
