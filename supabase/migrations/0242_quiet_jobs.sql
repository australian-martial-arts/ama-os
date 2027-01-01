-- 2 Jan 2027 (Tate: "Switch the six"): trial calendars, grading numbers sheet, grading photos, shop checks, EFC memberships and emails to
-- info@ into GHL move from the hub to AMA OS. The hub is told to stop first (AMAOS_OWNS); AMA OS takes over within seconds of the hub
-- saving that, so nothing runs twice. Emails: AMA OS looks back 5 minutes from then, the longest the hub's own check could have been waiting.
insert into ama_os.hub_outbox (tab, record_id, key_col, op, fields, actor)
select '(setting)', 'AMAOS_OWNS', '', 'prop', fields || '{"calsync":1,"gnsheet":1,"tkphotos":1,"shoptick":1,"efcuse":1,"mailin":1}'::jsonb, 'Tate'
  from ama_os.hub_outbox where record_id = 'AMAOS_OWNS' and op = 'prop' and jsonb_typeof(fields) = 'object' order by id desc limit 1;

create or replace function ama_os.quiet_jobs_take() returns text language plpgsql as $$
declare o record; n int := 0;
begin
  select id, done_at, result, fields into o from ama_os.hub_outbox where record_id = 'AMAOS_OWNS' and op = 'prop' order by id desc limit 1;
  if o.id is null or o.done_at is null or o.result is distinct from 'ok' or coalesce(o.fields->>'calsync', '') <> '1' then return 'waiting for the hub'; end if;
  update ama_os.automations set owner = 'amaos', moved_at = case when key = 'mail_in' then o.done_at - interval '5 minutes' else now() end, moved_by = 'Tate'
    where key in ('calendar_sync', 'grading_sheet', 'toolkit_photos', 'shop_checks', 'efc_use', 'mail_in') and owner = 'hub';
  get diagnostics n = row_count;
  if n > 0 then insert into ama_os.audit (actor, role, action, detail) values ('Tate (via Claude)', 'admin', 'flow owner', jsonb_build_object('on', true, 'flags', o.fields, 'flows', '["calsync","gnsheet","tkphotos","shoptick","efcuse","mailin"]'::jsonb)); end if;
  perform cron.unschedule('amaosquiettake');
  return n || ' moved';
end $$;
revoke all on function ama_os.quiet_jobs_take() from public;

do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosquiettake', '5 seconds', $c$select ama_os.quiet_jobs_take()$c$);
  end if;
exception when others then raise notice 'switch timer not scheduled: %', sqlerrm;
end $$;
