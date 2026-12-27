-- 27 Dec 2026: the background jobs (My Day lists, watchdog, then scorecard and coach numbers) start on their own minute, not in the middle of the
-- email run, so the two never share one worker's CPU time. The email run still starts them if this timer hasn't in the last 4 minutes.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosbgjobs', '3-59/5 * * * *', $c$select ama_os.refresh_call('bgjobs')$c$); end if;
exception when others then raise notice 'background jobs timer not scheduled: %', sqlerrm;
end $$;
