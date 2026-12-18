-- 18 Dec 2026 (Mark): class milestone congratulations (100, 150, 200... classes). Every 30 minutes; texts only go once
-- Mark has switched it on in AMA OS (milestones_cfg), and only 9am to 7pm. The first run just records where everyone is up to.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmilestones', '13,43 * * * *', $c$select ama_os.refresh_call('milestones')$c$);
  end if;
exception when others then raise notice 'milestones timer not scheduled: %', sqlerrm;
end $$;
