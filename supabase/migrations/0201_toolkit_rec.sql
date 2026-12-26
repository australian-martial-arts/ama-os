-- 27 Dec 2026 (Tate): the hub's Toolkit jobs and the recommendation log, ready for AMA OS. Every one starts with the hub (owner 'hub').
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('toolkit_skip', 'Toolkit skip list', 'Tells the AMA Toolkit which families are cancelling, on hold or not enrolled, so they are not invited to grade (6am and 1pm)', 'cbSkipSync'),
  ('rec_log', 'Recommendations: log and walk-ins', 'Logs each recommendation, adds walk-ins to the after-trial list, texts a family in the joining chase whose recommendation changed, and tells the front desk about later starts', 'recLog_'),
  ('deputy_autopilot', 'Deputy clock-on check', 'Texts staff who have not clocked on, clocked on late or are still clocked on, acts on their replies, and lists clock-ons away from the school', 'payClockTick'),
  ('shift_reminder', 'Shift starts in 30 minutes', 'Text to rostered staff 30 minutes before each shift', 'payPreTick_')
on conflict (key) do nothing;
-- joining links from a send that was refused (a price only Mark, Sarah or Busra may set): the join page closes them
create table if not exists ama_os.rec_blocked (ref text primary key, why text not null default '', by_name text not null default '', at timestamptz not null default now());
-- the key in GHL's "Grading replies -> AMA Toolkit" address once it points at AMA OS. Made here so it is never written down anywhere else.
insert into ama_os.connections (name, value, set_by) values ('GHL_REPLY_HOOK', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'migration 0201') on conflict (name) do nothing;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on ama_os.rec_blocked from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on ama_os.rec_blocked from authenticated'; end if;
end $$;
