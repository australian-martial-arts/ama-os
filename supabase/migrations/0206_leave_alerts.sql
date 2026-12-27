-- 27 Dec 2026 (Tate, "Retiring the hub" item 11): leave requests, shifts needing cover and head instructors' leave, ready for AMA OS
-- (leavealerts.ts). Starts with the hub; Mark or Tate switch it in Automations.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('leave_alerts', 'Leave and cover alerts', 'New leave requests to Busra, Sarah, Mark and Hakan; shifts with no cover at 3 days and 24 hours; head instructors'' leave asked of Grand Master', 'payClockTick2')
on conflict (key) do nothing;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosleave', '3-59/5 * * * *', $c$select ama_os.refresh_call('leavealerts')$c$); end if;
exception when others then raise notice 'leave timer not scheduled: %', sqlerrm;
end $$;
