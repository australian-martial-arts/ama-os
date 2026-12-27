-- 27 Dec 2026 (Tate): the hub's Google jobs, ready for AMA OS (gjobs.ts). Both start with the hub (owner 'hub'); calendar_sync is already listed.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('grading_sheet', 'Grading numbers sheet', 'Writes grading results, the live tab and the daily booking log in the Grading Numbers sheet', 'gnSync')
on conflict (key) do nothing;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaoscalsync', '23 * * * *', $c$select ama_os.refresh_call('calsync')$c$);
    perform cron.schedule('amaosgnsheet', '37 * * * *', $c$select ama_os.refresh_call('gnsheet')$c$); end if;
exception when others then raise notice 'google job timers not scheduled: %', sqlerrm;
end $$;
