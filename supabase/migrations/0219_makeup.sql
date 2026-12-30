-- 30 Dec 2026 (Tate: "if they miss a class it shows how many credits on their page", then "add it as a efc class credit and subtract from
-- there"): make-up classes (_shared/makeup.ts). How many each student has is worked out from EFC's attendance and memberships each time. This
-- is what AMA OS has put on each student's credit balance in EFC, so credits the family bought are never touched and none is taken twice.
create table if not exists ama_os.makeup_efc (
  member_id text primary key,
  school text not null,
  active boolean not null default true,       -- false: taken out of EFC by Mark or Tate, and left alone by the timer
  programme_id text not null default '',      -- the EFC programme the credits are on
  programme text not null default '',
  ours int not null default 0,                -- make-up classes now in the EFC balance
  bal int not null default 0,                 -- EFC's whole balance when last read
  pend jsonb not null default '[]',           -- credits EFC took for a booking whose class hasn't been attended yet: [{exp, n}]
  seen jsonb not null default '{}',           -- make-up classes used, by week, that have been counted already
  op jsonb,                                   -- the change being made: {idem, delta, at}; finished with the same key if EFC didn't answer
  error text not null default '',
  busy_at timestamptz,
  checked_at timestamptz
);
create table if not exists ama_os.makeup_log (id bigserial primary key, at timestamptz not null default now(), member_id text not null, delta int not null, bal int not null, who text not null);
create index if not exists makeup_log_member on ama_os.makeup_log (member_id, at desc);
revoke all on ama_os.makeup_efc, ama_os.makeup_log from public;
grant select, insert, update on ama_os.makeup_efc, ama_os.makeup_log to ama_os_app;
grant usage, select on sequence ama_os.makeup_log_id_seq to ama_os_app;
insert into ama_os.settings (key, value, set_by) values ('makeup_efc', 'off', 'AMA OS'), ('makeup_weeks', '4', 'AMA OS') on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmakeup', '4-59/10 * * * *', $c$select ama_os.refresh_call('makeup')$c$);
  end if;
exception when others then raise notice 'make-up timer not scheduled: %', sqlerrm;
end $$;
