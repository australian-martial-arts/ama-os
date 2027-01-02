-- 2 Jan 2027 (Tate: "lets replace it"): AMA OS can do what the GHL workflow "2. Joining Form to Payment Setup" does (_shared/joinflow.ts).
-- Nothing changes until the setting join_flow is test or on: there is none yet, so GHL carries on. flow says AMA OS looks after that form.
alter table ama_os.joins add column if not exists flow jsonb;
alter table ama_os.joins add column if not exists flow_lock timestamptz;
create index if not exists joins_flow on ama_os.joins (at) where flow is not null;
insert into ama_os.automations (key, name, what, owner, moved_at, moved_by) values
  ('join_flow', 'After the joining form: payment link, signed copy, reminders', 'SMS and email', 'amaos', now(), 'Tate 2 Jan')
on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosjoinflow', '*/2 * * * *', $c$select ama_os.refresh_call('joinflow')$c$);
  end if;
exception when others then raise notice 'joining form timer not scheduled: %', sqlerrm;
end $$;
