// 27 Dec 2026: asking the hub as a signed-in staff member, and keeping an answer in ama_os.cache. Moved here unchanged from amaos-dash so that
// amaos-bg (the heavy background jobs) can use them without loading the whole of amaos-dash.
import { sql } from "./amaos.ts";
export const HUB_EXEC = "https://script.google.com/macros/s/AKfycby0ZH6268IMypMEv7gjQFRdBxZ0L1jxe7LB780wEya8XRjiOAKf4pbO6MOFOrJVO35J/exec";
export async function hubCall(who: string, mobile: string, body: Record<string, unknown>) {
  const key = Deno.env.get("AMAOS_SYNC_KEY") ?? ""; if (!key) return { ok: false, error: "AMA OS can't reach the hub yet (no sync key)." } as Record<string, unknown>;
  const r = await fetch(HUB_EXEC, { method: "POST", headers: { "content-type": "application/json" }, redirect: "follow",
    body: JSON.stringify({ kind: "amaoswrite", key, who, act: "route", mobile, body }), signal: AbortSignal.timeout(100000) }).catch(() => new Response(JSON.stringify({ ok: false, error: "The hub took too long to answer. Try again." }), { status: 504 }));
  return await r.json().catch(() => ({ ok: false, error: "The hub didn't answer properly (" + r.status + ")." })) as Record<string, unknown>;
}
export async function hubSave(ck: string, data: Record<string, unknown>) {
  await sql`insert into ama_os.cache (key, data, at) values (${ck}, ${sql.json(data as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`;
}
/** The heavy background jobs, which the database's timers start in amaos-bg (ama_os.refresh_call, migration 0209: keep the two lists the same). */
export const isBgJob = (what: string) => what === "bgjobs" || what === "staffnums" || what === "w3check" || what.startsWith("w3check:");
