-- 27 Dec 2026: building the EFC tabs runs apart from reading EFC (feeds.ts), so neither runs out of the function's CPU time.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosfeedbuild', '0-59/10 * * * *', $c$select ama_os.refresh_call('feedbuild')$c$); end if;
exception when others then raise notice 'feed build timer not scheduled: %', sqlerrm;
end $$;
