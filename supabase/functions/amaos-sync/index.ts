// amaos-sync: receives the nightly read-only copy of the Apps Script hub sheets.
// Called by the hub (Apps Script), not by people, so it is checked with a shared sync key
// (AMAOS_SYNC_KEY, set by Tate in Supabase secrets and in the hub's script properties) instead of a sign-in.
// Uses the ama_os_app database login only. Never writes to the hub, EFC or GHL itself: the hub collects AMA OS changes (outbox) and writes them.
import { sha256, sql } from "../_shared/amaos.ts";
import { type Drift, tabDrift } from "../_shared/tabdrift.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
const STAFF_PUSH_ON = true; // 11 Dec 2026 (Mark: "all staff texts should become push notifications through the OS"). 10 Dec 2026: true = staff alerts (new enquiry, later starts) go as AMA OS alerts to people with alerts on
const SECRET = /pin|password|passcode|token|secret|api.?key|card|bsb|account.?number/i;
const FULL = ["mark", "sarah", "hakan", "ridvan", "tate"]; // 8 Dec 2026 (Mark): Tate has full access to everything in AMA OS
const PREVIEW = ["mark", "sarah", "hakan", "ridvan", "busra", "laurie", "bianca", "mady", "tate"];

function mapRole(name: string, hubRole: string) {
  const first = name.trim().split(/\s+/)[0].toLowerCase(), r = hubRole.toLowerCase();
  if (FULL.includes(first)) return "full";
  if (/market/.test(r)) return "marketing";
  if (/junior/.test(r)) return "junior";
  if (/admin|office|holds|reception|manag|head|owner/.test(r)) return "admin";
  return "instructor";
}

const sameKey = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
Deno.serve(async (req) => {
  // 27 Dec 2026 (Tate): the Sydenham desk phone (Grandstream GRP2601) downloads its phonebook from .../amaos-sync/pb/<PHONEBOOK_KEY>/phonebook.xml
  // 2 Jan 2027: .../yealink.xml is the same list for the Marrickville Yealink phones
  { const m = /\/pb\/([A-Za-z0-9_-]{20,80})\/(phonebook|yealink)\.xml$/.exec(new URL(req.url).pathname);
    if (m && req.method === "GET") { const P = await import("../_shared/phonebook.ts");
      if (!(await P.phonebookKeyOk(m[1]))) return new Response("Not found", { status: 404 });
      const pb = await P.phonebook(); return new Response(m[2] === "yealink" ? pb.yxml : pb.xml, { headers: { "content-type": "text/xml; charset=utf-8", "cache-control": "no-store" } }); } }
  if (req.method === "GET" && new URL(req.url).searchParams.get("spotify") === "cb") { const S = await import("../_shared/spotify.ts"); return await S.spCallback(new URL(req.url)); } // 18 Dec 2026: Spotify sends Mark or Tate back here
  if (req.method === "GET" && new URL(req.url).searchParams.get("youtube") === "cb") { const Y = await import("../_shared/youtube.ts"); return await Y.ytCallback(new URL(req.url)); } // 23 Dec 2026: Google sends an admin back here after connecting YouTube (the link is signed)
  if (req.method === "GET" && new URL(req.url).searchParams.get("gmail") === "cb" && /^g[0-9a-z]+\./.test(new URL(req.url).searchParams.get("state") ?? "")) { const GG = await import("../_shared/google.ts"); return await GG.googleCallback(new URL(req.url)); } // 27 Dec 2026: Connect Google (Sheets, Drive, Calendar) comes back to the Gmail return address
  if (req.method === "GET" && new URL(req.url).searchParams.get("gmail") === "cb") { const G = await import("../_shared/gmail.ts"); return await G.gmailCallback(new URL(req.url)); } // 10 Dec 2026: Google sends Mark back here after he connects info@ (no AMA OS sign-in on this hop; the link is signed)
  // 20 Dec 2026 (Tate: transfers took 10 to 15 seconds): GHL asks from America, where this ran 4 seconds across the Pacific. Handed to a copy in Sydney first.
  if (new URL(req.url).searchParams.get("adminon") === "1" && !req.headers.get("x-ama-hop") && (Deno.env.get("SB_REGION") ?? "ap-southeast-2") !== "ap-southeast-2") {
    try { const r = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/amaos-sync" + new URL(req.url).search, { headers: { "x-region": "ap-southeast-2", "x-ama-hop": "1", "x-caller": req.headers.get("x-caller") ?? "" } }), t = await r.text();
      if (r.status < 500) return new Response(t, { status: r.status, headers: { "content-type": "application/json" } }); } catch (e) { console.log("sydney: " + e); }
  }
  if (new URL(req.url).searchParams.get("adminon") === "1") { // 18 Dec 2026 (Tate): for GHL workflows: is an admin clocked in at a school right now? (key in Connections: ADMIN_ON_KEY)
    const u = new URL(req.url), phone = (req.headers.get("x-caller") || "").slice(0, 30), V = await import("../_shared/voicemissedcall.ts"), kind = u.searchParams.get("answered") === "1" ? "answered" : u.searchParams.get("kate") === "1" ? "kate" : "roster";
    const school = (u.searchParams.get("school") || "Marrickville").slice(0, 40);
    // the every-minute job's knock (admWarm): loads everything a call needs, says nothing, so a caller never waits for this to wake up
    if (u.searchParams.get("ping") === "1") { await Promise.all([sql`select 1`, import("../_shared/clockin.ts").then((C) => C.adminOn(school))]).catch((e) => console.log("ping: " + e)); return json({ ok: true }); }
    // 20 Dec 2026 (Tate: "calls still take a while to answer from the lookup"): the key, Kate's note and who is clocked in are read side by side (all reads; nothing is answered before the key is checked)
    const noteP = kind === "answered" ? null : V.staffBrief(phone).catch(() => ""), onP = kind === "roster" ? import("../_shared/clockin.ts").then((C) => C.adminOn(school)) : null; onP?.catch(() => {});
    const k = await sql`select value from ama_os.connections where name = 'ADMIN_ON_KEY'`, want = String(k[0]?.value ?? "");
    // 22 Dec 2026 (security review M7): compared in constant time; the key can come in an x-ama-key header (GHL still sends ?key= for now)
    const given = req.headers.get("x-ama-key") ?? u.searchParams.get("key") ?? "";
    if (!want || !sameKey(given, want)) return json({ ok: false, error: "Wrong key." }, 401);
    // 20 Dec 2026 (Tate): the "Phone call" workflow also sends the caller's number: from_kate = Kate is putting them through now; answered=1 = staff picked up
    if (kind === "answered") return json({ ok: true, cleared: await V.putThrough(phone) });
    const note = await noteP!, fk = !!note, brief = note || "Call for AMA."; // brief = what staff hear before they are joined to the caller
    if (kind === "kate") return json({ ok: true, from_kate: fk, from_kate_answer: fk ? "yes" : "no", brief });
    // Kate only puts someone through after checking who is clocked in, so don't look again: ring the phones now
    if (fk) return json({ ok: true, school, admin_on: true, answer: "yes", from_kate: true, from_kate_answer: "yes", brief, count: 1, names: "", people: [], errors: [], at: new Date().toISOString() });
    const r = await onP!;
    const on = r.people.length > 0;
    return json({ ok: true, school, admin_on: on, answer: on ? "yes" : "no", ...(r.forced ? { forced: r.forced } : {}), from_kate: fk, from_kate_answer: fk ? "yes" : "no", brief, count: r.people.length, names: r.people.map((p) => p.name).join(", "), people: r.people, errors: r.errors, at: new Date().toISOString() });
  }
  if (req.method !== "POST") return json({ ok: false, error: "POST only." }, 405);
  // 7 Dec 2026 (Mark): hub code backup from the hub editor page (plain-text post, so no browser pre-check). Checked against the backup code's SHA-256.
  if (new URL(req.url).searchParams.get("backup") === "1") {
    try {
      const b = JSON.parse(await req.text()) as { code?: string; version?: string; files?: { name: string; content: string }[] };
      const want = await sql`select value from ama_os.settings where key = 'backup_code_sha'`;
      if (!want.length || !b.code || (await sha256(String(b.code))) !== String(want[0].value)) return json({ ok: false, error: "Not allowed." }, 401);
      const ok = ["Code.gs", "HubUi.html", "CalendarAdmin.gs", "appsscript.json", "staff-recommend.html"]; // 7 Dec 2026: + the recommendation page (to rebuild it in AMA OS)
      let n = 0;
      for (const f of (b.files ?? []).filter((x) => ok.includes(String(x.name)))) {
        await sql`insert into ama_os.hub_backup (name, content, version) values (${f.name}, ${String(f.content)}, ${String(b.version ?? "").slice(0, 80)})
          on conflict (name) do update set content = excluded.content, version = excluded.version, at = now()`; n++;
      }
      return json({ ok: true, saved: n });
    } catch (e) { return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 200) }, 400); }
  }
  const want = Deno.env.get("AMAOS_SYNC_KEY") ?? "";
  const got = req.headers.get("x-amaos-sync-key") ?? "";
  if (!want || !got || (await sha256(got)) !== (await sha256(want))) return json({ ok: false, error: "Not allowed." }, 401);
  try {
    const b = await req.json() as { source?: string; rows?: { key: string; data: Record<string, unknown> }[]; outbox?: string; done?: { id: number; result: string }[] };
    // 8 Dec 2026 (Mark): the hub sends staff alerts here first; AMA OS pushes them to each person's devices and says who has none set up.
    const nb = b as { notify?: { to?: string[]; title?: string; body?: string; url?: string; tag?: string; eos?: { school: string; text: string } | null } };
    if (nb.notify && nb.notify.eos) { /* 8 Dec 2026: an end-of-shift check waiting for the manager to confirm in AMA OS */
      for (const f of (nb.notify.to ?? []).map((x: string) => String(x).trim().toLowerCase().split(" ")[0])) {
        const k = "eos_" + f, cur = await sql`select data from ama_os.cache where key = ${k}`, list = ((cur[0]?.data as { items?: unknown[] })?.items ?? []) as { school: string }[];
        const e = nb.notify.eos as { school: string; text: string };
        const items = list.filter((x) => x.school !== e.school).concat([{ school: String(e.school), text: String(e.text).slice(0, 1500), at: new Date().toISOString() } as never]);
        await sql`insert into ama_os.cache (key, data, at) values (${k}, ${sql.json({ items } as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
      } }
    // 10 Dec 2026 (Mark): staff alerts the hub used to text (tag "staff-..."): pushed only once Mark has OK'd it; until then the hub texts everyone as before.
    if (nb.notify && String(nb.notify.tag ?? "").startsWith("staff-") && !STAFF_PUSH_ON) return json({ ok: true, sent: [], none: nb.notify.to ?? [], off: true });
    if (nb.notify) { const { notify } = await import("../_shared/push.ts"); // 27 Dec 2026: notify tidies the hub's text-style alerts (alerttidy.ts)
      return json(await notify(nb.notify.to ?? [], { title: String(nb.notify.title ?? "AMA"), body: String(nb.notify.body ?? ""), url: nb.notify.url, tag: nb.notify.tag })); }
    // 7 Dec 2026 (Mark): the hub collects changes made natively in AMA OS and writes them into its sheets (oldest first).
    if (b.outbox === "take") {
      const list = await sql`update ama_os.hub_outbox set taken_at = now() where id in (select id from ama_os.hub_outbox where (done_at is null or hub_due) and (taken_at is null or taken_at < now() - interval '5 minutes') order by id limit 100)
        returning id, tab, record_id, key_col, op, fields, actor, created_at`;
      return json({ ok: true, items: list.sort((x, y) => Number(x.id) - Number(y.id)) });
    }
    if (b.outbox === "done") {
      for (const d of (Array.isArray(b.done) ? b.done : []).slice(0, 100)) { const r = String(d.result ?? "").slice(0, 500); await sql`update ama_os.hub_outbox set done_at = case when ${r} = 'ok' then coalesce(done_at, now()) when hub_due then done_at else null end, hub_due = hub_due and ${r} <> 'ok', result = ${r}, fields = case when ${r} = 'ok' and fields ? 'New PIN' then fields - 'New PIN' else fields end where id = ${Number(d.id)}`; } // 9 Dec 2026: a PIN isn't kept once the hub has it // a failed write is tried again 5 minutes later
      return json({ ok: true });
    }
    const source = String(b.source ?? "").slice(0, 80);
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 20000) : null;
    if (!source || !rows) return json({ ok: false, error: "Missing source or rows." }, 400);

    // Strip anything that looks like a secret, whatever the hub sends.
    const clean = rows.map((r) => {
      const d: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r.data ?? {})) if (!SECRET.test(k)) d[k] = v;
      return { key: String(r.key).slice(0, 200), data: d };
    });

    // 10 Dec 2026: the tab's column order, as the hub sent it (each row sends its filled cells in sheet order).
    const cols: string[] = []; for (const r of clean) { let prev = -1; for (const k of Object.keys(r.data)) { let i = cols.indexOf(k); if (i < 0) { cols.splice(prev + 1, 0, k); i = prev + 1; } prev = i; } } // a column missing from earlier rows goes in after the one before it
    let staff = 0, owned = null as Drift | null;
    await sql.begin(async (tx) => {
      // 27 Dec 2026: a tab AMA OS owns is never replaced by the hub's copy; the copy is only compared, to find hub jobs still writing there (tab_owner)
      await tx`select pg_advisory_xact_lock_shared(hashtext(${"own:" + source}))`;
      const own = await tx`select feed from ama_os.tab_owner where tab = ${source} and owner = 'amaos'`;
      if (own.length) {
        if (own[0].feed) { await tx`update ama_os.tab_owner set hub_at = now() where tab = ${source}`; owned = { n: 0 }; return; } // a tab AMA OS builds itself (feeds.ts): the hub's older copy says nothing
        const mine = await tx`select key, data from ama_os.mirror where source = ${source}`;
        const wait = await tx`select 1 from ama_os.hub_outbox where tab = ${source} and hub_due limit 1`; // our changes not in the sheet yet: a difference means nothing
        if (wait.length) { await tx`update ama_os.tab_owner set hub_at = now() where tab = ${source}`; owned = { waiting: true, n: 0 }; return; }
        owned = tabDrift(mine.map((r) => ({ key: String(r.key), data: r.data as Record<string, unknown> })), clean);
        await tx`update ama_os.tab_owner set hub_at = now(), drift = ${owned.n ? tx.json(owned as never) : null}, drift_at = case when ${owned.n > 0} then now() else drift_at end where tab = ${source}`;
        return;
      }
      await tx`delete from ama_os.mirror where source = ${source}`;
      for (let i = 0; i < clean.length; i += 500) {
        const part = clean.slice(i, i + 500).map((r) => ({ source, key: r.key, data: tx.json(r.data as never) }));
        await tx`insert into ama_os.mirror ${tx(part, "source", "key", "data")} on conflict (source, key) do update set data = excluded.data, synced_at = now()`;
      }
      if (source === "Hub staff") {
        const seen: string[] = [];
        for (const r of clean) {
          const name = String(r.data["Name"] ?? "").trim(), hubRole = String(r.data["Role"] ?? "").trim();
          const last9 = String(r.data["Mobile"] ?? "").replace(/\D/g, "").slice(-9);
          const active = r.data["Active"] === true || String(r.data["Active"]).toUpperCase() === "TRUE";
          if (!name || last9.length !== 9) continue;
          const digits = "61" + last9; seen.push(digits);
          const ex = await tx`select email from ama_os.staff where regexp_replace(coalesce(phone, ''), '\\D', '', 'g') = ${digits} limit 1`;
          if (ex.length) {
            await tx`update ama_os.staff set name = ${name}, hub_role = ${hubRole}, active = ${active}, synced_at = now(), updated_at = now() where email = ${ex[0].email}`;
          } else {
            const first = name.split(/\s+/)[0].toLowerCase();
            await tx`insert into ama_os.staff (email, name, role, preview, active, phone, hub_role, synced_at)
              values (${"hub-" + last9 + "@staff.amatoolkit.local"}, ${name}, ${mapRole(name, hubRole)}, ${PREVIEW.includes(first)}, ${active}, ${"+" + digits}, ${hubRole}, now())
              on conflict (email) do update set name = excluded.name, hub_role = excluded.hub_role, active = excluded.active, phone = excluded.phone, synced_at = now(), updated_at = now()`;
          }
          staff++;
        }
        // Anyone the hub no longer lists is switched off (only rows this sync created or matched).
        if (seen.length) await tx`update ama_os.staff set active = false, updated_at = now() where synced_at is not null and regexp_replace(coalesce(phone, ''), '\\D', '', 'g') <> all(${seen})`;
      }
      // 26 Nov 2026: hub tabs for the critical flows also go into AMA OS's own record tables (hub rows only; AMA OS's own rows are never overwritten).
      const imp = await tx`select ama_os.import_mirror(${source}) as n`;
      await tx`insert into ama_os.mirror_runs (source, rows, cols, note) values (${source}, ${clean.length}, ${cols}, ${[staff ? staff + " staff" : "", imp[0].n ? imp[0].n + " records" : ""].filter(Boolean).join(", ") || null})`;
    });
    if (owned) return json({ ok: true, source, rows: 0, owned: true });
    // 11 Dec 2026: a change to a hold made in the hub (a YES/NO text reply, its signing page) gets its texts and emails from AMA OS straight away
    if (source === "Holds" || source === "Cancellations") { const p = (source === "Holds" ? import("../_shared/holdflow.ts").then((H) => H.holdTick()) : import("../_shared/cxflow.ts").then((C) => C.cxTick())).catch((e) => console.log("flow " + e));
      const rt = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime; if (rt) rt.waitUntil(p); }
    return json({ ok: true, source, rows: clean.length, staff });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message ?? e).slice(0, 300) }, 500);
  }
});
