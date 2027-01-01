-- 30 Dec 2026 (Tate: "do 300 every min"): the payment notes job runs every minute, up to 300 notes a run.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosefcnotes', '* * * * *', $c$select ama_os.refresh_call('efcnotes')$c$);
  end if;
exception when others then raise notice 'efc notes timer not changed: %', sqlerrm;
end $$;
