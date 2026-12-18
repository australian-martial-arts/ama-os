-- 18 Dec 2026 (Mark): the camp morning text to that day's approved staff, checked at 7:31 and 7:46 (sends once a day, 7:30-8:30am only).
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaoscampam', '31,46 * * * *', $c$select ama_os.refresh_call('campam')$c$);
  end if;
exception when others then raise notice 'camp morning timer not scheduled: %', sqlerrm;
end $$;
