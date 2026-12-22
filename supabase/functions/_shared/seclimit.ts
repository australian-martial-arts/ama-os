// 22 Dec 2026 (security review, Tate: "yes"): brute-force limits that hold under many requests at once.
// Each attempt is counted in the database BEFORE the PIN or code is checked, in one atomic statement (the row lock serialises
// requests that arrive together), and windows reset properly once they have passed. `sql` is passed in so the tests can use a local
// database. Used by amaos-signin, amaos-pin, amaos-checkin and amaos-member.
// deno-lint-ignore no-explicit-any
type Sql = any;

/** A PIN attempt for a mobile: counts it first and says whether it may go ahead. `max` attempts in a row are allowed; the next one
 *  locks the mobile for `lockMin` minutes. A right PIN calls pinClear, so only wrong ones build up. */
export async function pinAttempt(sql: Sql, m9: string, max = 5, lockMin = 15): Promise<{ ok: boolean; mins: number }> {
  const r = await sql`insert into ama_os.pin_locks (mobile9, failed, updated_at) values (${m9}, 1, now())
    on conflict (mobile9) do update set
      failed = case when pin_locks.locked_until is not null and pin_locks.locked_until <= now() then 1
                    when pin_locks.updated_at < now() - interval '1 day' then 1 else pin_locks.failed + 1 end,
      locked_until = case when pin_locks.locked_until > now() then pin_locks.locked_until
                          when (case when pin_locks.locked_until is not null and pin_locks.locked_until <= now() then 1
                                     when pin_locks.updated_at < now() - interval '1 day' then 1 else pin_locks.failed + 1 end) > ${max}
                            then now() + make_interval(mins => ${lockMin}) else null end,
      updated_at = now()
    returning failed, locked_until`;
  const until = r[0]?.locked_until ? new Date(r[0].locked_until as string).getTime() : 0;
  if (until > Date.now()) return { ok: false, mins: Math.max(1, Math.ceil((until - Date.now()) / 60000)) };
  return { ok: true, mins: 0 };
}
export const pinClear = (sql: Sql, m9: string) => sql`delete from ama_os.pin_locks where mobile9 = ${m9}`;

/** A fixed-window counter in ama_os.cache: counts one hit and says whether it is within `max` for the last `windowSec` seconds.
 *  The window starts again once it has passed (the old counters never reset their time, so they stopped working). */
export async function hitLimit(sql: Sql, key: string, max: number, windowSec: number): Promise<boolean> {
  const r = await sql`insert into ama_os.cache (key, data, at) values (${key}, ${sql.json({ n: 1 })}, now())
    on conflict (key) do update set
      data = case when ama_os.cache.at < now() - make_interval(secs => ${windowSec}) then '{"n":1}'::jsonb
                  else jsonb_build_object('n', coalesce((ama_os.cache.data->>'n')::int, 0) + 1) end,
      at = case when ama_os.cache.at < now() - make_interval(secs => ${windowSec}) then now() else ama_os.cache.at end
    returning (data->>'n')::int as n`;
  return Number(r[0]?.n ?? 0) <= max;
}

/** Whether a counter is already over `max` in its window, without counting (for "failures only" counters checked before a try). */
export async function overLimit(sql: Sql, key: string, max: number, windowSec: number): Promise<boolean> {
  const r = await sql`select (data->>'n')::int as n from ama_os.cache where key = ${key} and at > now() - make_interval(secs => ${windowSec})`;
  return r.length > 0 && Number(r[0].n ?? 0) >= max;
}

/** The caller's address, as Supabase's edge passes it (first entry of x-forwarded-for). Only used for extra limits. */
export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || "unknown";
}
