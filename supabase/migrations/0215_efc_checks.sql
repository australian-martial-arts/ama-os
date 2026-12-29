-- 29 Dec 2026 (Tate): after a hold or cancellation is marked "Done in EFC", AMA OS reads the family's EFC payment schedules and
-- records whether EFC matches (_shared/efcverify.ts, timer efcverify every 30 minutes). Read only on EFC.
create table if not exists ama_os.efc_checks (
  kind text not null,               -- cancel | hold
  record_id text not null,          -- the request's Request ID
  level text not null default '',   -- ok | wait | check | problem
  text text not null default '',
  detail jsonb,
  at timestamptz not null default now(),
  primary key (kind, record_id)
);
revoke all on ama_os.efc_checks from public;
grant select, insert, update on ama_os.efc_checks to ama_os_app;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosefcverify', '17,47 * * * *', $c$select ama_os.refresh_call('efcverify')$c$);
  end if;
exception when others then raise notice 'efc verify timer not scheduled: %', sqlerrm;
end $$;
