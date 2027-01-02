-- 2 Jan 2027 (Tate: "Switch the skip list"): the Toolkit skip list (who isn't invited to grade) moves from the hub to AMA OS.
-- Today's list is kept first (cache tkskip_before). The hub is told to stop, then AMA OS takes over, as in 0242.
insert into ama_os.cache (key, data, at)
select 'tkskip_before', coalesce(jsonb_agg(jsonb_build_object('efc_id', efc_id, 'name', full_name, 'reason', reason)), '[]'::jsonb), now() from ama_os.tk_skip_now() where source = 'hub'
on conflict (key) do update set data = excluded.data, at = now();

insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select '(setting)', 'AMAOS_OWNS', '', 'prop', fields || '{"tkskip":1}'::jsonb, 'Tate'
  from ama_os.hub_outbox where record_id = 'AMAOS_OWNS' and op = 'prop' and jsonb_typeof(fields) = 'object' order by id desc limit 1;

create or replace function ama_os.skip_list_take() returns text language plpgsql as $$
declare o record; n int := 0;
begin
  select id, done_at, result, fields into o from ama_os.hub_outbox where record_id = 'AMAOS_OWNS' and op = 'prop' order by id desc limit 1;
  if o.id is null or o.done_at is null or o.result is distinct from 'ok' or coalesce(o.fields->>'tkskip', '') <> '1' then return 'waiting for the hub'; end if;
  update ama_os.automations set owner = 'amaos', moved_at = now(), moved_by = 'Tate' where key = 'toolkit_skip' and owner = 'hub';
  get diagnostics n = row_count;
  if n > 0 then insert into ama_os.audit (actor, role, action, detail) values ('Tate (via Claude)', 'admin', 'flow owner', jsonb_build_object('on', true, 'flags', o.fields, 'flow', 'tkskip')); end if;
  perform cron.unschedule('amaosskiptake');
  return n || ' moved';
end $$;
revoke all on function ama_os.skip_list_take() from public;
drop function if exists ama_os.quiet_jobs_take(); -- 0242's, done

do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosskiptake', '5 seconds', $c$select ama_os.skip_list_take()$c$);
  end if;
exception when others then raise notice 'switch timer not scheduled: %', sqlerrm;
end $$;
