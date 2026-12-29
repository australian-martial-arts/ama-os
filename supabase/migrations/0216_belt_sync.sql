-- 29 Dec 2026 (Tate): the Toolkit's grading passes compared with each student's EFC belt, and the belts AMA OS set in EFC
-- (_shared/efcbelts.ts). Timer beltplan reads EFC only; belts change only when a person presses Update.
create table if not exists ama_os.belt_sync (
  mid text not null,                  -- EFC member id
  programme text not null,            -- the Toolkit's programme name
  name text not null default '',
  school text not null default '',
  belt text not null default '',      -- the Toolkit's newest pass
  grading_date date,
  passed_at timestamptz,
  efc_belt text not null default '',
  programme_id text not null default '',
  grade_id text not null default '',
  status text not null default '',    -- '' (to check) | same | update | ahead | nobelt | noprog | error | done
  error text not null default '',
  checked_at timestamptz,
  applied_at timestamptz,
  applied_by text not null default '',
  primary key (mid, programme)
);
revoke all on ama_os.belt_sync from public;
grant select, insert, update on ama_os.belt_sync to ama_os_app;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosbeltplan', '2-59/5 * * * *', $c$select ama_os.refresh_call('beltplan')$c$);
  end if;
exception when others then raise notice 'belt plan timer not scheduled: %', sqlerrm;
end $$;
