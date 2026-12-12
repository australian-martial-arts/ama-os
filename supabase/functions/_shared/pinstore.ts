// AMA OS's own copy of staff PINs (12 Dec 2026, Mark: "yes move pins"). Never the PIN itself: a salted PBKDF2 hash keyed with the
// HUB_SECRET server secret (not in the database), in ama_os.staff_pins (one row per staff mobile, as ama_os.staff keeps it).
// Filled when the hub/Toolkit has said the PIN is right (the clock-in tablet since 9 Dec, the AMA OS sign-in from 12 Dec), so AMA OS
// can check PINs itself once the hub's PIN check is switched off (stage 2, with Tate).
import { sql } from "./amaos.ts";

export const PIN_ITERS = 150000;
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export async function pinHash(pin: string, salt: string, iters: number) {
  const pepper = Deno.env.get("HUB_SECRET") ?? ""; if (!pepper) return "";
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper + ":" + pin), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: iters }, k, 256));
}
export const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export async function pinRemember(phone: string, pin: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await pinHash(pin, salt, PIN_ITERS); if (!h) return;
  await sql`insert into ama_os.staff_pins (phone, salt, hash, iters, verified_at) values (${phone}, ${salt}, ${h}, ${PIN_ITERS}, now())
    on conflict (phone) do update set salt = excluded.salt, hash = excluded.hash, iters = excluded.iters, verified_at = now()`.catch((e) => console.error("pin save", String(e)));
}
/** A PIN the hub/Toolkit has just accepted for this mobile: refresh the copy if it already matches, otherwise save the new one. */
export async function pinConfirmed(mobile: string, pin: string) {
  const m9 = String(mobile ?? "").replace(/\D/g, "").slice(-9); if (m9.length !== 9 || !/^\d{4,8}$/.test(pin)) return;
  const st = await sql`select phone from ama_os.staff where right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 9) = ${m9} and coalesce(phone, '') <> '' limit 1`;
  if (!st.length) return;
  const phone = String(st[0].phone), r = await sql`select salt, hash, iters from ama_os.staff_pins where phone = ${phone}`;
  const agreed = r.length ? same(await pinHash(pin, String(r[0].salt), Number(r[0].iters)), String(r[0].hash)) : null;
  await sql`insert into ama_os.pin_agree (mobile9, agreed) values (${m9}, ${agreed})`.catch(() => {}); // would AMA OS's own check have said yes? (stage 2 readiness)
  if (agreed) { await sql`update ama_os.staff_pins set verified_at = now() where phone = ${phone}`; return; }
  await pinRemember(phone, pin);
}
/** How many staff AMA OS holds a PIN copy for (names only for Mark/Tate's check; never hashes). */
export async function pinCoverage() {
  const r = await sql`select s.name, p.verified_at from ama_os.staff s left join ama_os.staff_pins p on p.phone = s.phone where s.active and coalesce(s.phone, '') <> '' order by s.name`;
  const ag = await sql`select count(*) filter (where agreed) as yes, count(*) filter (where agreed = false) as no, count(*) filter (where agreed is null) as first from ama_os.pin_agree`.catch(() => [{}] as Record<string, unknown>[]) as Record<string, unknown>[];
  return { ok: true, staff: r.length, held: r.filter((x) => x.verified_at).length, missing: r.filter((x) => !x.verified_at).map((x) => String(x.name)),
    agree: { yes: Number(ag[0]?.yes ?? 0), no: Number(ag[0]?.no ?? 0), firstCopy: Number(ag[0]?.first ?? 0) }, secrets: { pin: (Deno.env.get("AMAOS_PIN_SECRET") ?? "").length >= 32, token: (Deno.env.get("AMAOS_TOKEN_KEY") ?? "").length >= 32 } };
}

// 12 Dec 2026 (Tate: production): the hub's own mobile + PIN check (with its lockouts), as the clock-in tablet asks it. Used while PINs
// move: when AMA OS has no copy for someone, or its copy doesn't match (a PIN changed in the hub), the hub decides and a yes is remembered.
const HUB_EXEC = "https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec";
export async function pinHubCheck(mobile: string, pin: string): Promise<{ ok: boolean; error?: string; slow?: boolean }> {
  const secret = Deno.env.get("HUB_SECRET") ?? ""; if (!secret) return { ok: false, slow: true, error: "The PIN check isn't set up yet." };
  const r = await fetch(Deno.env.get("HUB_URL") || HUB_EXEC, { method: "POST", headers: { "content-type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ kind: "login", mobile, pin, secret }) }).catch(() => null);
  if (!r) return { ok: false, slow: true, error: "The PIN check took too long. Try again." };
  const j = await r.json().catch(() => null) as { ok?: boolean; error?: string } | null;
  if (!j) return { ok: false, slow: true, error: "The PIN check is having trouble. Try again." };
  return j.ok ? { ok: true } : { ok: false, error: j.error || "That mobile and PIN didn't match." };
}
/** The hub's own token check (a token the hub issued before PINs moved, e.g. a Toolkit session or the hub's grading card). */
export async function pinHubWhoami(token: string): Promise<Record<string, unknown> | null> {
  const secret = Deno.env.get("HUB_SECRET") ?? ""; if (!secret) return null;
  const r = await fetch(Deno.env.get("HUB_URL") || HUB_EXEC, { method: "POST", headers: { "content-type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ kind: "whoami", token, secret }) }).catch(() => null);
  return r ? await r.json().catch(() => null) as Record<string, unknown> | null : null;
}
