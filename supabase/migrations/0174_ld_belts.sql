-- 22 Dec 2026 (Tate): Little Dragons belts and stripes (_shared/ldbelts.ts). One stripe per Little Dragons class attended (from EFC);
-- everyone starts at White with 0 stripes from 22 Dec 2026. Staff promote and correct on the double class app (Mark and Tate first).
create table if not exists ama_os.ld_belts (
  member_id  text primary key,            -- EFC member id
  name       text not null default '',
  school     text not null default '',
  belt       int  not null default 0,     -- 0 White ... 9 Little Dragon Master Belt (LADDER in ldbelts.ts)
  since      timestamptz not null default now(), -- stripes count from classes after this
  adj        int  not null default 0,     -- staff correction to the stripe count
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
create table if not exists ama_os.ld_classes (  -- each Little Dragons class a child attended, once
  member_id  text not null,
  session_id text not null,
  ymd        date not null,
  school     text not null default '',
  class_name text not null default '',
  class_at   timestamptz not null,
  at         timestamptz not null default now(),
  primary key (member_id, session_id, ymd)
);
create index if not exists ld_classes_member on ama_os.ld_classes (member_id, class_at);
create table if not exists ama_os.ld_belt_log (
  id bigserial primary key, at timestamptz not null default now(), member_id text not null, name text not null default '', by_name text not null default '',
  action text not null, from_belt int, to_belt int, from_stripes int, to_stripes int
);
create index if not exists ld_belt_log_member on ama_os.ld_belt_log (member_id, at desc);
grant select, insert, update on ama_os.ld_belts, ama_os.ld_classes, ama_os.ld_belt_log to ama_os_app;
grant usage on sequence ama_os.ld_belt_log_id_seq to ama_os_app;
insert into ama_os.settings (key, value, set_by, set_at) values ('ld_belts', '{"start": "2026-12-22", "all": false}', 'Tate', now()) on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosldbelts', '4,14,24,34,44,54 * * * *', $c$select ama_os.refresh_call('ldbelts')$c$);
    perform cron.schedule('amaosldbeltsnight', '17 11 * * *', $c$select ama_os.refresh_call('ldbelts:night')$c$); -- 10:17pm Sydney (summer)
  end if;
exception when others then raise notice 'ld belts timers not scheduled: %', sqlerrm;
end $$;
