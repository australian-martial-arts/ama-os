-- 27 Dec 2026 (Tate: "its own tables become the master, then stop amaosHoldsPush and amaosOutboxTick"): who owns each hub tab.
-- A tab with no row here (or owner 'hub') works exactly as before: the hub's copy replaces ama_os.mirror every few minutes.
-- owner 'amaos': ama_os.mirror is the master. Every change AMA OS queues in hub_outbox is applied to it at once (same transaction),
--   and the hub's copy is no longer taken in: amaos-sync only compares it and notes any difference (drift = a hub job still writes there).
-- to_hub: while true the change is still copied into the hub's sheet by amaosOutboxTick, for hub screens and timers that read it.
--   Only when nothing in the hub reads the tab is it turned off. While it is true the tab can go back to the hub with nothing lost.
create table if not exists ama_os.tab_owner (
  tab       text primary key,
  owner     text not null default 'hub' check (owner in ('hub', 'amaos')),
  to_hub    boolean not null default true,
  moved_at  timestamptz,
  moved_by  text,
  drift     jsonb,          -- the hub's last copy against ours: counts, row keys and column names only (never what is in them)
  drift_at  timestamptz,    -- when they last differed
  hub_at    timestamptz     -- when the hub last sent this tab
);
revoke all on ama_os.tab_owner from public;

-- a change already applied here that the hub still has to copy (done_at is set, so readers don't lay it on top a second time)
alter table ama_os.hub_outbox add column if not exists hub_due boolean not null default false;
create index if not exists hub_outbox_due on ama_os.hub_outbox (id) where hub_due;

-- One value as the hub sends it back: {$date} a moment and {$day} a calendar day, both written in Sydney time with the offset.
create or replace function ama_os.tab_value(v jsonb) returns jsonb language plpgsql stable as $$
declare t timestamptz; mins int;
begin
  if v is null or jsonb_typeof(v) <> 'object' then return v; end if;
  if v ? '$date' then t := (v->>'$date')::timestamptz;
  elsif v ? '$day' then t := ((v->>'$day')::date)::timestamp at time zone 'Australia/Sydney';
  else return v; end if;
  if t is null then return to_jsonb(''::text); end if;
  mins := round(extract(epoch from (t at time zone 'Australia/Sydney') - (t at time zone 'UTC')) / 60);
  return to_jsonb(to_char(t at time zone 'Australia/Sydney', 'YYYY-MM-DD"T"HH24:MI:SS') || '+' || lpad((mins / 60)::text, 2, '0') || ':' || lpad((mins % 60)::text, 2, '0'));
end $$;

-- The same rules amaosOutboxTick uses on the sheet. Returns 'ok', or why it could not be saved.
create or replace function ama_os.tab_apply(p_tab text, p_record text, p_key_col text, p_op text, p_fields jsonb) returns text language plpgsql as $$
declare k text; cur jsonb; f jsonb := '{}'; c text; v jsonb; n bigint;
begin
  perform pg_advisory_xact_lock(hashtext('tab:' || p_tab)); -- two people saving at once never get the same row number
  for c, v in select * from jsonb_each(case when jsonb_typeof(p_fields) = 'object' then p_fields else '{}'::jsonb end) loop
    if c !~* 'pin|password|passcode|token|secret|api.?key|card|bsb|account.?number' then f := f || jsonb_build_object(c, ama_os.tab_value(v)); end if; -- never kept here, as amaos-sync
  end loop;
  if p_op = 'add' then
    select coalesce(max(substring(key from '^r(\d+)$')::bigint), 1) + 1 into n from ama_os.mirror where source = p_tab;
    if coalesce(p_key_col, '') not in ('', '-', '_row') then f := f || jsonb_build_object(p_key_col, p_record); end if;
    select coalesce(jsonb_object_agg(e.key, e.value), '{}') into f from jsonb_each(f) e where e.value not in ('""'::jsonb, 'null'::jsonb); -- empty cells aren't kept
    insert into ama_os.mirror (source, key, data) values (p_tab, 'r' || n, f);
  else
    if p_key_col = '_row' then select key, data into k, cur from ama_os.mirror where source = p_tab and key = 'r' || p_record;
    else select key, data into k, cur from ama_os.mirror where source = p_tab and data->>p_key_col = p_record order by nullif(substring(key from '^r(\d+)$'), '')::bigint limit 1; end if;
    if k is null then return 'Row not found: ' || p_record; end if;
    if p_op = 'delete' then
      n := substring(k from '^r(\d+)$')::bigint; delete from ama_os.mirror where source = p_tab and key = k;
      -- the sheet's rows below move up one, so ours do too (some changes go by row number)
      for c in select key from ama_os.mirror where source = p_tab and substring(key from '^r(\d+)$')::bigint > n order by substring(key from '^r(\d+)$')::bigint loop
        update ama_os.mirror set key = 'r' || (substring(c from 2)::bigint - 1) where source = p_tab and key = c;
      end loop;
    else
      for c, v in select * from jsonb_each(f) loop
        if p_op = 'append' then v := to_jsonb(coalesce(cur->>c, '') || coalesce(v #>> '{}', '')); end if;
        if v in ('""'::jsonb, 'null'::jsonb) then cur := cur - c; else cur := cur || jsonb_build_object(c, v); end if;
      end loop;
      update ama_os.mirror set data = cur, synced_at = now() where source = p_tab and key = k;
    end if;
  end if;
  perform ama_os.import_mirror(p_tab); -- holds, cancellations, trials, members, enrolments and bookings also have their own tables
  return 'ok';
end $$;

create or replace function ama_os.outbox_owned() returns trigger language plpgsql as $$
declare o ama_os.tab_owner; r text;
begin
  if new.op = 'prop' or new.done_at is not null then return new; end if; -- hub settings still go to the hub
  perform pg_advisory_xact_lock_shared(hashtext('own:' || new.tab)); -- a save never lands in the middle of a tab changing hands
  select * into o from ama_os.tab_owner where tab = new.tab;
  if not found or o.owner <> 'amaos' then return new; end if;
  r := ama_os.tab_apply(new.tab, new.record_id, new.key_col, new.op, new.fields);
  if r <> 'ok' then raise exception '% (%)', r, new.tab; end if; -- the save fails where the person can see it, not later in a queue
  new.done_at := now(); new.result := 'ok'; new.hub_due := o.to_hub;
  return new;
end $$;
drop trigger if exists outbox_owned on ama_os.hub_outbox;
create trigger outbox_owned before insert on ama_os.hub_outbox for each row execute function ama_os.outbox_owned();

-- Hands a tab over, or back. Everything waiting must have reached the sheet and come back first, so nothing is lost either way.
create or replace function ama_os.tab_move(p_tab text, p_owner text, p_by text) returns text language plpgsql as $$
declare o ama_os.tab_owner; last timestamptz; sent timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('own:' || p_tab)); -- waits for any save or hub copy part-way through
  insert into ama_os.tab_owner (tab) values (p_tab) on conflict (tab) do nothing;
  select * into o from ama_os.tab_owner where tab = p_tab for update;
  if o.owner = p_owner then return 'ok'; end if;
  if p_owner = 'amaos' then
    if exists (select 1 from ama_os.hub_outbox where tab = p_tab and done_at is null) then return 'Changes are still waiting to be copied into the hub. Try again in a few minutes.'; end if;
    select max(at) into last from ama_os.mirror_runs where source = p_tab;
    select max(done_at) into sent from ama_os.hub_outbox where tab = p_tab;
    if last is null or last < now() - interval '35 minutes' then return 'The hub has not sent this tab in the last 35 minutes, so our copy may be behind.'; end if;
    if sent is not null and last < sent then return 'The hub has not sent this tab since our last change. Try again in a few minutes.'; end if;
    update ama_os.tab_owner set owner = 'amaos', to_hub = true, moved_at = now(), moved_by = p_by, drift = null, drift_at = null where tab = p_tab;
  elsif p_owner = 'hub' then
    if not o.to_hub then return 'The hub''s sheet stopped getting changes for this tab, so it can''t go back.'; end if;
    if exists (select 1 from ama_os.hub_outbox where tab = p_tab and hub_due) then return 'Changes are still being copied into the hub''s sheet. Try again in a few minutes.'; end if;
    update ama_os.tab_owner set owner = 'hub', moved_at = now(), moved_by = p_by where tab = p_tab;
  else return 'Unknown owner.'; end if;
  return 'ok';
end $$;

-- Screens check a tab is fresh by when it last arrived. An owned tab is always current, so it is marked every 10 minutes.
create or replace function ama_os.tab_beat() returns void language sql as $$
  insert into ama_os.mirror_runs (source, rows, cols, note)
  select o.tab, (select count(*) from ama_os.mirror m where m.source = o.tab),
    (select r.cols from ama_os.mirror_runs r where r.source = o.tab and r.cols is not null order by r.at desc limit 1), 'AMA OS owns this tab'
  from ama_os.tab_owner o where o.owner = 'amaos';
$$;
revoke all on function ama_os.tab_apply(text, text, text, text, jsonb), ama_os.tab_move(text, text, text), ama_os.tab_beat(), ama_os.tab_value(jsonb) from public;
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaostabbeat', '7-59/10 * * * *', 'select ama_os.tab_beat()'); end if;
end $$;
