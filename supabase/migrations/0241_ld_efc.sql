-- 2 Jan 2027 (Tate): Little Dragons belts copied to EFC (_shared/ldefc.ts). Reads EFC and works out what would change; EFC is only changed once
-- settings ld_belts_efc is 'on' (or lists EFC member ids for a first try).
create table if not exists ama_os.ld_efc (
  mid text primary key,               -- EFC member id
  name text not null default '', school text not null default '',
  want int not null,                  -- AMA OS's belt (0 White ... 9 Master)
  efc_belt text not null default '',  -- what EFC has
  ours text not null default '',      -- the belt AMA OS last set in EFC
  status text not null,               -- same | update | done | ahead (EFC higher) | noprog | nobelt | left | error
  error text not null default '',
  promoted_on date, checked_at timestamptz not null default now(), applied_at timestamptz
);
revoke all on ama_os.ld_efc from public;
grant select, insert, update on ama_os.ld_efc to ama_os_app;
insert into ama_os.settings (key, value, set_by) values ('ld_belts_efc', 'off', 'Tate') on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosldefc', '3-59/5 * * * *', $c$select ama_os.refresh_call('ldefc')$c$);
  end if;
exception when others then raise notice 'ld efc timer not scheduled: %', sqlerrm;
end $$;
