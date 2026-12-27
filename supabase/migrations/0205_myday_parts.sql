-- 27 Dec 2026 (Tate, "Retiring the hub" item 10): My day cards marked "not a customer" (the hub's md_spam setting), kept by AMA OS.
create table if not exists ama_os.md_spam (key text primary key, by text not null default '', at timestamptz not null default now());
revoke all on ama_os.md_spam from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on ama_os.md_spam from anon, authenticated; end if;
end $$;
-- what the hub has marked so far, from the copy it already sends
insert into ama_os.md_spam (key, by, at)
  select x.v, 'Hub', now() - interval '1 minute' from ama_os.cache c, jsonb_array_elements_text(case when jsonb_typeof(c.data->'spam') = 'array' then c.data->'spam' else '[]'::jsonb end) x(v) where c.key = 'mydayparts:all'
  on conflict (key) do nothing;
-- The end-of-shift check to the manager on duty (hub payEosTick_), ready for AMA OS (clock.ts eosTick). Starts with the hub.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('shift_end', 'End-of-shift check', 'Alert or text to the manager on duty 15 minutes after the last shift', 'payClockTick2')
on conflict (key) do nothing;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaoseos', '4-59/5 * * * *', $c$select ama_os.refresh_call('eos')$c$); end if;
exception when others then raise notice 'end-of-shift timer not scheduled: %', sqlerrm;
end $$;
