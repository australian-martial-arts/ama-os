-- 8 Dec 2026 (Tate): AMA Stars moves into AMA OS and becomes a game (it had never been switched on in the hub).
-- Stars are given the moment a student signs in on a check-in tablet, and within 5 minutes of attendance marked in EFC
-- (each class once, whichever comes first). Students level up by their lifetime stars (spending never lowers a level),
-- earn badges for class milestones and bonuses for training every week. Families spend their stars on rewards.
-- Off until switched on; AMA OS refuses to switch on while the hub's own Stars is on (one owner).
create table if not exists ama_os.stars_settings (
  id            int primary key default 1 check (id = 1),
  is_on         boolean not null default false,
  started_at    timestamptz,
  earn          jsonb not null default '{}'::jsonb,
  rewards       jsonb not null default '[]'::jsonb,
  expire_months int not null default 12,
  game          jsonb not null default '{}'::jsonb,
  updated_by    text,
  updated_at    timestamptz not null default now()
);
insert into ama_os.stars_settings (id) values (1) on conflict do nothing;
create table if not exists ama_os.stars_ledger (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  fam_key    text not null,               -- last 9 digits of the family's mobile (the wallet)
  family     text not null default '',
  member_id  text,                        -- the EFC member, for class stars, badges and streaks (levels are per student)
  student    text not null default '',
  school     text not null default '',
  source     text not null,               -- Class, Badge, Streak, Grading, Referral, Party, Camp, Review, Engage, Other, Reward
  ref        text not null unique,        -- each thing is only ever given once
  stars      int not null,                -- negative for a reward
  note       text not null default '',
  by_who     text not null default '',
  voided_at  timestamptz,
  voided_by  text
);
create index if not exists stars_ledger_fam on ama_os.stars_ledger (fam_key);
create index if not exists stars_ledger_member on ama_os.stars_ledger (member_id);
create index if not exists stars_ledger_at on ama_os.stars_ledger (at);
revoke all on ama_os.stars_settings, ama_os.stars_ledger from public;

create or replace function ama_os.start_timers() returns text
language plpgsql security definer set search_path = ama_os, public as $$
declare j record;
begin
  if not has_schema_privilege('cron', 'usage') then return 'waiting: AMA OS login cannot use pg_cron yet'; end if;
  for j in select jobname from cron.job where jobname like 'amaos-%' loop perform cron.unschedule(j.jobname); end loop;
  perform cron.schedule('amaos-efc',    '* * * * *',      $c$select ama_os.refresh_call('efcnext')$c$);
  perform cron.schedule('amaos-trials', '*/5 * * * *',    $c$select ama_os.refresh_call('trials')$c$);
  perform cron.schedule('amaos-absent', '1-59/5 * * * *', $c$select ama_os.refresh_call('absent')$c$);
  perform cron.schedule('amaos-dash',   '3-59/5 * * * *', $c$select ama_os.refresh_call('dash')$c$);
  perform cron.schedule('amaos-hubwarm', '2-59/5 * * * *', $c$select ama_os.refresh_call('hubwarm')$c$);
  perform cron.schedule('amaos-photos', '4-59/10 * * * *', $c$select ama_os.refresh_call('photos')$c$);
  perform cron.schedule('amaos-stars',  '4-59/5 * * * *', $c$select ama_os.refresh_call('stars')$c$);
  perform cron.schedule('amaos-reap',   '* * * * *',      $c$select ama_os.reap()$c$);
  return 'started';
end $$;

do $$ begin raise notice '%', ama_os.start_timers(); end $$;
