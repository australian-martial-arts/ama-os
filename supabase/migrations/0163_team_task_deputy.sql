-- 22 Dec 2026 (Tate: "a task thing where we can assign it to a person, and it shows when their next shift is from Deputy and then when that
-- happens it adds the task to their shift on Deputy"): Team tasks can go on the owner's next Deputy shift. Shortly before that shift starts
-- AMA OS adds the task to the shift's note in Deputy (_shared/deptask.ts, every 10 minutes).
alter table ama_os.team_tasks add column if not exists dep_on boolean not null default false;
alter table ama_os.team_tasks add column if not exists dep_roster bigint;
alter table ama_os.team_tasks add column if not exists dep_at timestamptz;
alter table ama_os.team_tasks add column if not exists dep_shift text not null default '';
alter table ama_os.team_tasks add column if not exists dep_err text not null default '';
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosdeptasks', '2,12,22,32,42,52 * * * *', $c$select ama_os.refresh_call('deptasks')$c$);
  end if;
exception when others then raise notice 'deptasks timer not scheduled: %', sqlerrm;
end $$;
