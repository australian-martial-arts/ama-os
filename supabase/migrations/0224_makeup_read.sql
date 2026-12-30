-- 30 Dec 2026 (Tate: "be faster"): the make-up count's reading from EFC gets its own small run every 2 minutes, on odd minutes, away from the
-- other EFC timers: a year of class registers once, then only each student's enrolments, once a day.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmakeupread', '1-59/2 * * * *', $c$select ama_os.refresh_call('makeupread')$c$);
  end if;
exception when others then raise notice 'make-up reading timer not scheduled: %', sqlerrm;
end $$;
