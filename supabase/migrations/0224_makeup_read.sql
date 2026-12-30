-- 30 Dec 2026 (Tate: "be faster"): the make-up count's reading from EFC gets its own small run every minute: a year of class registers once, then only each student's enrolments, once a day.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmakeupread', '* * * * *', $c$select ama_os.refresh_call('makeupread')$c$);
  end if;
exception when others then raise notice 'make-up reading timer not scheduled: %', sqlerrm;
end $$;
