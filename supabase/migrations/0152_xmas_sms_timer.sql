-- 21 Dec 2026 (Tate): the Christmas closed-day text to families who usually train that day (not Marrickville), checked four times an hour;
-- it sends once a day, only between 10:00 and 10:59 Sydney, only on a closed day (_shared/xmashours.ts xmasTick).
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosxmassms', '5,20,35,50 * * * *', $c$select ama_os.refresh_call('xmassms')$c$);
  end if;
exception when others then raise notice 'christmas text timer not scheduled: %', sqlerrm;
end $$;
