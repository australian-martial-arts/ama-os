// 27 Dec 2026 (Tate, CPU limit): the heavy background jobs: My Day's lists, the watchdog, the scorecard, the coach's 4-week numbers and the hourly
// side-by-side check with the hub. A worker has 2 seconds of CPU for everything it does, so these run in their own function (amaos-bg), away from
// the staff screens and the family timers in amaos-dash. Moved here unchanged.
import { sql } from "./amaos.ts";
import { hubCall, hubSave } from "./hubcall.ts";
export async function bgRun(what: string): Promise<Record<string, unknown>> {
  if (what === "bgjobs") { // 15 Dec 2026: background builders (BJJ and BBC courses, watchdog, My Day warm-up, scorecard, coach numbers), one after another
    // 15 Dec 2026: My Day first (staff wait on it), the course writers last (they can use the rest of the time)
    // 27 Dec 2026 (CPU limit): started by its own timer (amaosbgjobs), away from the email run; that run starts it only if the timer hasn't
    await sql`insert into ama_os.cache (key, data, at) values ('bgjobs_at', '{}'::jsonb, now()) on conflict (key) do update set at = now()`.catch(() => {});
    try { const hr = Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date())); // 15 Dec 2026 (Mark: "it should be instant"): My Day's shared lists kept fresh in business hours, so nobody waits for them
      if (hr >= 6 && hr < 21 && !(await sql`select 1 from ama_os.cache where key = 'mdwarm' and at > now() - interval '4 minutes'`).length) { await sql`insert into ama_os.cache (key, data, at) values ('mdwarm', '{}'::jsonb, now()) on conflict (key) do update set at = now()`; const MD = await import("./myday.ts"); const t = Date.now(); await MD.mydayQueues({} as never); console.log("myday lists warmed " + (Date.now() - t) + "ms");
        const mk0 = (await sql`select name, coalesce(phone, '') as mobile from ama_os.staff where lower(split_part(name, ' ', 1)) = 'mark' and active limit 1`)[0]; // 15 Dec 2026: the shared hub part of My Day
        if (mk0) { const p = await (await import("./mdparts.ts")).partsShared(() => hubCall(String(mk0.name), String(mk0.mobile), { kind: "mydayparts" }).catch(() => null) as Promise<Record<string, unknown> | null>); // 27 Dec 2026: AMA OS's own once switched, compared until then
          if (p?.ok) await hubSave("mydayparts:all", p); } } } catch (e) { console.log("mdwarm " + String(e).slice(0, 160)); }
    try { if (!(await sql`select 1 from ama_os.cache where key = 'watchdog' and at > now() - interval '9 minutes'`).length) { const WD = await import("./watchdog.ts"); console.log("watchdog: " + JSON.stringify(await WD.watchScan()).slice(0, 300)); } } catch (e) { console.log("watchdog " + String(e).slice(0, 200)); } // 15 Dec 2026: every 10 minutes
    try { await sql`select ama_os.refresh_call('staffnums')`; } catch (e) { console.log("staffnums start " + String(e).slice(0, 160)); }
    return { ok: true, bg: true }; }
  if (what === "staffnums") { // 27 Dec 2026 (CPU limit): the scorecard and the coach's 4-week numbers in their own run, after the background jobs
    try { if (!(await sql`select 1 from ama_os.cache where key = 'kpiboard_all' and at > now() - interval '25 minutes'`).length) { const K = await import("./kpi.ts"); const x = await K.kpiBoard(); await sql`insert into ama_os.cache (key, data, at) values ('kpiboard_all', ${sql.json(x as never)}, now()) on conflict (key) do update set data = excluded.data, at = now()`; } } catch (e) { console.log("kpiboard " + String(e).slice(0, 160)); } // 15 Dec 2026: the My Day coach reads this kept copy
    try { const CO = await import("./coach.ts"); const n = await CO.coachPrep(2); if (n) console.log("coach 4-week numbers built for " + n); } catch (e) { console.log("coachprep " + String(e).slice(0, 160)); }
    return { ok: true, bg: true }; }
  if (what === "w3check" || what.startsWith("w3check:")) { // 14 Dec 2026: wave 3 side-by-side checks, as Mark (also hourly from the scheduled refresh)
    const mk = (await sql`select name, coalesce(phone, '') as mobile, coalesce(hub_role, '') as hub_role from ama_os.staff where lower(split_part(name, ' ', 1)) = 'mark' limit 1`)[0];
    if (!mk) return { ok: false };
    const W = await import("./wave3.ts");
    const r3 = { ok: true, log: await W.w3Check((b: Record<string, unknown>) => hubCall(String(mk.name), String(mk.mobile), b), { name: String(mk.name), first: "mark", hubRole: String(mk.hub_role) }, what.split(":")[1] || undefined, what.split(":")[2] === "dev") };
    if (what === "w3check") console.log("wave3 check: " + JSON.stringify(r3).slice(0, 400)); return r3;
  }
  return { ok: false, error: "Not a background job." };
}
