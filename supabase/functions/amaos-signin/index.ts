// amaos-signin (12 Dec 2026, Mark: "yes move pins"): AMA OS's staff sign-in.
// 21 Dec 2026 (Tate: "yes", sign-in in about a second; stage 2): AMA OS checks the mobile + PIN itself against its own copy
// (ama_os.staff_pins: a salted, peppered PBKDF2 hash, never the PIN) and makes the session for the same Toolkit login, so the Toolkit's
// slow check (5 to 12 seconds) is skipped. Only when all of these hold:
//   - the staff member is active in AMA OS (ama_os.staff.active, kept in step with the hub's Active switch),
//   - not locked out (ama_os.pin_locks: 5 wrong PINs in a row locks the mobile for 15 minutes),
//   - AMA OS holds a PIN copy that matches, and knows the Toolkit login it belongs to (remembered from a sign-in the Toolkit accepted).
// Anything else goes to the Toolkit's "hub" function exactly as before (it keeps its own lockouts and Active check), and a yes there
// refreshes the copy and remembers the login. A wrong PIN counts towards the lockout either way.
// Public (deployed with --no-verify-jwt), like the Toolkit function it fronts. The PIN is never logged, stored as text or sent anywhere
// but the Toolkit's sign-in.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { claims, cors, sql } from "../_shared/amaos.ts";
import { pinConfirmed, pinHash, same } from "../_shared/pinstore.ts";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "", TOOLKIT = URL_ + "/functions/v1/hub";
const MAX_FAILS = 5, LOCK_MIN = 15;
function bg(p: Promise<unknown>) { const q = p.catch((e) => console.error("signin bg", String(e).slice(0, 120)));
  try { (globalThis as unknown as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(q); } catch (_) { /* runs anyway */ } }

async function locked(m9: string) {
  const r = await sql`select locked_until from ama_os.pin_locks where mobile9 = ${m9} and locked_until > now()`.catch(() => []);
  return r.length ? Math.max(1, Math.ceil((new Date(r[0].locked_until as string).getTime() - Date.now()) / 60000)) : 0;
}
async function failed(m9: string) {
  await sql`insert into ama_os.pin_locks (mobile9, failed, updated_at) values (${m9}, 1, now())
    on conflict (mobile9) do update set failed = case when pin_locks.locked_until is not null and pin_locks.locked_until <= now() then 1 else pin_locks.failed + 1 end,
      locked_until = case when (case when pin_locks.locked_until is not null and pin_locks.locked_until <= now() then 1 else pin_locks.failed + 1 end) >= ${MAX_FAILS}
        then now() + make_interval(mins => ${LOCK_MIN}) else null end, updated_at = now()`.catch(() => {});
}
const cleared = (m9: string) => sql`delete from ama_os.pin_locks where mobile9 = ${m9}`.catch(() => {});

/** AMA OS's own check: a session for the remembered Toolkit login, or null to ask the Toolkit. "wrong" when the copy says no. */
async function fast(m9: string, pin: string): Promise<{ session?: Record<string, unknown>; wrong?: boolean } | null> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", anon = Deno.env.get("SUPABASE_ANON_KEY") ?? ""; if (!key || !anon) return null;
  const r = await sql`select p.salt, p.hash, p.iters, p.login_email, p.user_id from ama_os.staff_pins p join ama_os.staff s on s.phone = p.phone
    where s.active and right(regexp_replace(p.phone, '\\D', '', 'g'), 9) = ${m9} and p.verified_at > now() - interval '60 days' limit 1`;
  if (!r.length) return null;
  if (!same(await pinHash(pin, String(r[0].salt), Number(r[0].iters)), String(r[0].hash))) return { wrong: true };
  const admin = createClient(URL_, key, { auth: { persistSession: false, autoRefreshToken: false } });
  if (!r[0].login_email || !r[0].user_id) { // 22 Dec 2026 (Tate: "ama os should take it straight away"): a first sign-in. Use the sign-in account that
    // already exists for their staff email (never creates one); with none, the Toolkit makes it as before.
    const em = String((await sql`select s.email from ama_os.staff s where s.active and right(regexp_replace(coalesce(s.phone, ''), '\\D', '', 'g'), 9) = ${m9} limit 1`)[0]?.email ?? "").toLowerCase();
    if (!em) return null;
    let uid = "";
    for (let page = 1; page <= 10 && !uid; page++) { const l = await admin.auth.admin.listUsers({ page, perPage: 1000 }); if (l.error) return null;
      uid = l.data.users.find((u) => (u.email ?? "").toLowerCase() === em)?.id ?? ""; if (l.data.users.length < 1000) break; }
    if (!uid) return null;
    r[0].login_email = em; r[0].user_id = uid;
    await sql`update ama_os.staff_pins set login_email = ${em}, user_id = ${uid} where right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${m9}`.catch(() => {});
  }
  const u = await admin.auth.admin.getUserById(String(r[0].user_id));
  const email = String(r[0].login_email);
  if (u.error || !u.data?.user || (u.data.user.email ?? "").toLowerCase() !== email.toLowerCase() || (u.data.user as { banned_until?: string }).banned_until) return null;
  const g = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const th = g.data?.properties?.hashed_token; if (g.error || !th) return null;
  const pub = createClient(URL_, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const v = await pub.auth.verifyOtp({ token_hash: th, type: "magiclink" });
  if (v.error || !v.data?.session) return null;
  const s = v.data.session;
  return { session: { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, expires_at: s.expires_at, token_type: s.token_type } };
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: c.headers });
  const out = (status: number, body: string) => new Response(body, { status, headers: { ...c.headers, "content-type": "application/json" } });
  if (req.method !== "POST") return out(405, JSON.stringify({ ok: false, error: "Use POST." }));
  const raw = await req.text();
  let b: Record<string, unknown> = {}; try { b = JSON.parse(raw); } catch (_) { return out(400, JSON.stringify({ ok: false, error: "Bad request." })); }
  const isPin = typeof b.pin === "string" && !!b.mobile, m9 = String(b.mobile ?? "").replace(/\D/g, "").slice(-9), pin = String(b.pin ?? "").replace(/\D/g, "");
  const t0 = Date.now();
  if (isPin && m9.length === 9) {
    const mins = await locked(m9);
    if (mins) return out(200, JSON.stringify({ ok: false, error: "Too many wrong PINs. Try again in " + mins + " minute" + (mins === 1 ? "" : "s") + ", or ask Mark or Tate." }));
    if (/^\d{4,8}$/.test(pin)) {
      const f = await fast(m9, pin).catch((e) => { console.error("signin fast", String(e).slice(0, 160)); return null; });
      if (f?.session) { bg(cleared(m9)); console.log("signin fast", Date.now() - t0, "ms"); return out(200, JSON.stringify({ ok: true, session: f.session, fast: true })); }
      // a copy that says no: the PIN may have been changed in the hub, so the Toolkit decides (and its own lockout counts too)
    }
  }
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "", fwd = req.headers.get("x-forwarded-for") ?? "";
  const r = await fetch(TOOLKIT, { method: "POST", body: raw, signal: AbortSignal.timeout(40000),
    headers: { "content-type": "application/json", apikey: anon, Authorization: "Bearer " + anon, ...(fwd ? { "x-forwarded-for": fwd } : {}) } }).catch(() => null);
  if (!r) return out(502, JSON.stringify({ ok: false, error: "Could not reach the sign-in service. Please try again." }));
  const text = await r.text();
  if (isPin && m9.length === 9) {
    let j: { ok?: boolean; session?: { access_token?: string } } | null = null; try { j = JSON.parse(text); } catch (_) { /* not JSON: pass through */ }
    if (r.ok && j && j.ok && j.session) {
      // remember which Toolkit login this mobile signed in as (awaited: the app asks who this is straight after)
      const cl = claims("Bearer " + String(j.session.access_token ?? "")), em = String(cl.email ?? "").toLowerCase(), uid = String(cl.sub ?? "");
      await pinConfirmed(String(b.mobile), pin).catch(() => {});
      if (em && /^[0-9a-f-]{36}$/.test(uid)) await sql`update ama_os.staff_pins set login_email = ${em}, user_id = ${uid} where right(regexp_replace(phone, '\\D', '', 'g'), 9) = ${m9}`.catch(() => {});
      bg(cleared(m9));
    } else if (j && j.ok === false) bg(failed(m9));
  }
  return out(r.status, text);
});
