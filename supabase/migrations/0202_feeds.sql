-- 27 Dec 2026 (Tate: "AMA OS pulls EFC and GHL itself and its own tables become the master"): the four EFC tabs, made by AMA OS (feeds.ts).
-- A feed is a whole tab rebuilt from its source, not a list people change. Until it is handed over AMA OS only builds it on the side and
-- notes how it differs from the hub's tab (ama_os.cache 'feed_check'; counts and column names only).
alter table ama_os.tab_owner add column if not exists feed boolean not null default false;
insert into ama_os.tab_owner (tab, owner, to_hub, feed) values ('EFC live', 'hub', false, true), ('EFC students', 'hub', false, true), ('EFC parents', 'hub', false, true), ('Grading EFC', 'hub', false, true)
  on conflict (tab) do update set feed = true, to_hub = false;

-- Who was present in which class (EFC day registers), kept 120 days: usual classes, classes last month and last 6 weeks.
create table if not exists ama_os.efc_classes (
  school text not null, ymd date not null, session_id text not null, member_id text not null, name text not null default '', start text not null default '',
  primary key (session_id, ymd, member_id));
create index if not exists efc_classes_member on ama_os.efc_classes (member_id, ymd);
create index if not exists efc_classes_day on ama_os.efc_classes (ymd, school);
create table if not exists ama_os.efc_class_scans (school text not null, ymd date not null, at timestamptz not null default now(), present int not null default 0, primary key (school, ymd));
-- Each member's active EFC subscriptions as classes a week (hub efcUsePerWeek_), refreshed a few at a time.
create table if not exists ama_os.efc_subs (member_id text primary key, school text not null, per_week numeric, base_week numeric, unlimited boolean not null default false, at timestamptz not null default now());
revoke all on ama_os.efc_classes, ama_os.efc_class_scans, ama_os.efc_subs from public;

-- As 0200, plus: a feed can move either way at any time (AMA OS rebuilds it at once; back with the hub, its next copy replaces ours).
create or replace function ama_os.tab_move(p_tab text, p_owner text, p_by text) returns text language plpgsql as $$
declare o ama_os.tab_owner; last timestamptz; sent timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('own:' || p_tab)); -- waits for any save or hub copy part-way through
  insert into ama_os.tab_owner (tab) values (p_tab) on conflict (tab) do nothing;
  select * into o from ama_os.tab_owner where tab = p_tab for update;
  if o.owner = p_owner then return 'ok'; end if;
  if p_owner not in ('hub', 'amaos') then return 'Unknown owner.'; end if;
  if o.feed then
    update ama_os.tab_owner set owner = p_owner, moved_at = now(), moved_by = p_by, drift = null, drift_at = null where tab = p_tab;
    return 'ok';
  end if;
  if p_owner = 'amaos' then
    if exists (select 1 from ama_os.hub_outbox where tab = p_tab and done_at is null) then return 'Changes are still waiting to be copied into the hub. Try again in a few minutes.'; end if;
    select max(at) into last from ama_os.mirror_runs where source = p_tab;
    select max(done_at) into sent from ama_os.hub_outbox where tab = p_tab;
    if last is null or last < now() - interval '35 minutes' then return 'The hub has not sent this tab in the last 35 minutes, so our copy may be behind.'; end if;
    if sent is not null and last < sent then return 'The hub has not sent this tab since our last change. Try again in a few minutes.'; end if;
    update ama_os.tab_owner set owner = 'amaos', to_hub = true, moved_at = now(), moved_by = p_by, drift = null, drift_at = null where tab = p_tab;
  else
    if not o.to_hub then return 'The hub''s sheet stopped getting changes for this tab, so it can''t go back.'; end if;
    if exists (select 1 from ama_os.hub_outbox where tab = p_tab and hub_due) then return 'Changes are still being copied into the hub''s sheet. Try again in a few minutes.'; end if;
    update ama_os.tab_owner set owner = 'hub', moved_at = now(), moved_by = p_by where tab = p_tab;
  end if;
  return 'ok';
end $$;
revoke all on function ama_os.tab_move(text, text, text) from public;

-- An owned feed is only fresh when it was really rebuilt, so the 10-minute mark leaves feeds alone (feeds.ts records each build).
create or replace function ama_os.tab_beat() returns void language sql as $$
  insert into ama_os.mirror_runs (source, rows, cols, note)
  select o.tab, (select count(*) from ama_os.mirror m where m.source = o.tab),
    (select r.cols from ama_os.mirror_runs r where r.source = o.tab and r.cols is not null order by r.at desc limit 1), 'AMA OS owns this tab'
  from ama_os.tab_owner o where o.owner = 'amaos' and not o.feed;
$$;
revoke all on function ama_os.tab_beat() from public;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosfeeds', '6-59/10 * * * *', $c$select ama_os.refresh_call('feeds')$c$);
    perform cron.schedule('amaostabkeep', '8-59/10 * * * *', $c$select ama_os.refresh_call('tabkeep')$c$); end if;
exception when others then raise notice 'feed timers not scheduled: %', sqlerrm;
end $$;
