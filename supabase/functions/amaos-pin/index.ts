// amaos-pin (12 Dec 2026, Mark: "yes move pins"; contract from Tate): AMA OS's staff PIN check, for the Toolkit's server to call
// instead of the hub once PINs move (stage 2). Server to server only: every request carries the shared AMAOS_PIN_SECRET (a Supabase
// secret both projects' functions read; never in a browser). The two requests the Toolkit makes, answered exactly as the hub does:
//  - { kind: 'login', mobile, pin } -> { ok: true, token, name, role } or { ok: false, error: '<shown to staff>' }
//  - { kind: 'whoami', token }       -> { ok: true }, or { ok: false, error: 'signin' } only when the token is no good or the person is off
// Lockouts: 5 wrong PINs, then 15 minutes (the hub's HUB.maxTries / lockMinutes), counted per mobile in ama_os.pin_locks.
// The PIN is never logged or stored; AMA OS keeps only its salted hash (ama_os.staff_pins, see _shared/pinstore.ts).
import { sql } from "../_shared/amaos.ts";
import { pinHash, pinHubCheck, pinHubWhoami, pinRemember, same } from "../_shared/pinstore.ts";
import { pinAttempt } from "../_shared/seclimit.ts";

const MAX_TRIES = 5, LOCK_MIN = 15, SESSION_H = 12;
const s = (v: unknown) => String(v ?? "").trim();
const enc = new TextEncoder();
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (t: string) => { const p = t.replace(/-/g, "+").replace(/_/g, "/"); return Uint8Array.from(atob(p + "===".slice((p.length + 3) % 4)), (c) => c.charCodeAt(0)); };
async function sign(data: string) {
  const k = Deno.env.get("AMAOS_TOKEN_KEY") ?? ""; if (k.length < 32) throw new Error("token key missing");
  const key = await crypto.subtle.importKey("raw", enc.encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}
/** The person for this mobile, if active. 27 Dec 2026 (Tate, hub move): AMA OS's own staff list first (ama_os.staff: same names, roles and
 *  Active as Hub staff, all 41 checked), so the Toolkit's sign-in no longer needs the hub's tab; the hub's copy only for someone not in it. */
async function who(m9: string) {
  const o = await sql`select name, hub_role, role, active from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${m9} order by active desc limit 1`;
  if (o.length) return { name: s(o[0].name), role: s(o[0].hub_role) || "staff", active: !!o[0].active };
  const r = await sql`select data from ama_os.mirror where source = 'Hub staff' and right(regexp_replace(coalesce(data->>'Mobile', ''), '\\D', '', 'g'), 9) = ${m9} limit 1`;
  if (!r.length) return null;
  const d = r[0].data as Record<string, unknown>, act = s(d["Active"]).toLowerCase();
  return { name: s(d["Name"]), role: s(d["Role"]) || "staff", active: !["no", "false", "n", "0", "inactive"].includes(act) };
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

async function login(mobile: string, pin: string) {
  const m9 = mobile.replace(/\D/g, "").slice(-9);
  if (m9.length !== 9 || !/^\d{4,8}$/.test(pin)) return { ok: false, error: "That mobile and PIN didn't match." };
  // 22 Dec 2026 (security review): the try is counted before the check, in one step (many tries at once used to all write n=1)
  const at = await pinAttempt(sql, m9, MAX_TRIES, LOCK_MIN);
  if (!at.ok) return { ok: false, error: "Too many wrong tries. Wait " + at.mins + " minute" + (at.mins === 1 ? "" : "s") + ", or tap Forgot PIN." };
  const p = await who(m9);
  const st = await sql`select p.salt, p.hash, p.iters from ama_os.staff s join ama_os.staff_pins p on p.phone = s.phone where right(regexp_replace(coalesce(s.phone, ''), '\\D', '', 'g'), 9) = ${m9} limit 1`;
  let ok = !!st.length && same(await pinHash(pin, s(st[0].salt), Number(st[0].iters)), s(st[0].hash)), hubErr = "";
  if (!ok) { // 12 Dec 2026 (production while PINs move): no copy yet, or a PIN changed in the hub: the hub decides, and a yes is remembered
    const ph = s((await sql`select phone from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${m9} and coalesce(phone, '') <> '' limit 1`)[0]?.phone);
    const h = await pinHubCheck(ph || "0" + m9, pin);
    if (h.slow) return { ok: false, error: h.error };
    if (h.ok) { ok = true; if (ph) await pinRemember(ph, pin); } else hubErr = s(h.error);
  }
  if (!ok) {
    const n = Number((await sql`select failed from ama_os.pin_locks where mobile9 = ${m9}`)[0]?.failed ?? 1);
    if (n < MAX_TRIES && /locked|too many|turned off|not active|access/i.test(hubErr)) return { ok: false, error: hubErr }; // the hub's own reason
    return { ok: false, error: n >= MAX_TRIES ? "Too many wrong tries. Wait " + LOCK_MIN + " minutes, or tap Forgot PIN." : "That mobile and PIN didn't match." };
  }
  if (!p || !p.active) return { ok: false, error: "Your AMA staff access is turned off. Ask your manager." };
  await sql`delete from ama_os.pin_locks where mobile9 = ${m9}`;
  await sql`update ama_os.staff_pins set verified_at = now() where phone in (select phone from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${m9})`;
  const body = b64u(enc.encode(JSON.stringify({ n: p.name, r: p.role, m: m9, e: Date.now() + SESSION_H * 3600e3 })));
  return { ok: true, token: body + "." + await sign(body), name: p.name, role: p.role };
}
async function whoami(token: string) {
  const [body, sig] = token.split("."); if (!body || !sig) return { ok: false, error: "signin" };
  let good = false; try { good = same(await sign(body), sig); } catch (_) { return { ok: false, error: "check unavailable" }; }
  if (!good) { // 12 Dec 2026: a token the hub issued (before the switch, or the hub's own pages): the hub still answers for its own tokens
    const h = await pinHubWhoami(token); if (!h) return { ok: false, error: "check unavailable" };
    return h.ok ? { ok: true, name: s(h.name), role: s(h.role) } : { ok: false, error: s(h.error) || "signin" };
  }
  let t: { m?: string; e?: number }; try { t = JSON.parse(new TextDecoder().decode(unb64u(body))); } catch (_) { return { ok: false, error: "signin" }; }
  if (!t.m || !t.e || t.e < Date.now()) return { ok: false, error: "signin" };
  const p = await who(String(t.m)).catch(() => undefined); if (p === undefined) return { ok: false, error: "check unavailable" };
  return p && p.active ? { ok: true, name: p.name, role: p.role } : { ok: false, error: "signin" };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "Use POST." }, 405);
  // 27 Dec 2026: the Toolkit's hub function sends its secret (PIN_CHECK_SECRET) as "x-ama-secret"; AMA OS's own name is "x-amaos-pin-secret".
  // Both are accepted, against either secret name (same Supabase project), so flipping the Toolkit's PIN_CHECK_URL doesn't lock everyone out.
  const got = req.headers.get("x-amaos-pin-secret") ?? req.headers.get("x-ama-secret") ?? "";
  const wants = [Deno.env.get("AMAOS_PIN_SECRET") ?? "", Deno.env.get("PIN_CHECK_SECRET") ?? ""].filter((w) => w.length >= 32);
  if (!wants.length || !got || !wants.some((w) => same(w, got))) return json({ ok: false, error: "Not allowed." }, 403);
  try {
    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (b.kind === "login") return json(await login(s(b.mobile), s(b.pin).replace(/\D/g, "")));
    if (b.kind === "whoami") return json(await whoami(s(b.token)));
    return json({ ok: false, error: "Unknown request." }, 400);
  } catch (e) { console.error("amaos-pin", String(e).slice(0, 120)); return json({ ok: false, error: "The PIN check is having trouble. Try again." }, 500); }
});
