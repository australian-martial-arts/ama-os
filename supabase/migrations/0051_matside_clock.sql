-- 9 Dec 2026 (Tate): the check-in tablets can clock staff in and out of Matside (AMA's own rostering app, the rs_* tables in this
-- project) instead of Deputy. Which app is used is the "clockApp" check-in rule (AMA OS, Check-in tablets; Mark or Tate).
-- These functions are the only way AMA OS reaches Matside: run by the ama_os_app login only, scoped to the Australian Martial Arts
-- business, and they use Matside's own clock logic (rs_do_clock_in / rs_do_clock_out), so Matside's audit log, timesheet guard and
-- auto-approval all still apply. Data comes back in the shape AMA OS already uses for Deputy, so the tablet works the same either way.
-- Matside uses uuids; AMA OS's clock code uses numbers, so each uuid gets a stable number in ama_os.ms_ids.

create table if not exists ama_os.ms_ids (
  uid uuid primary key,
  n   bigserial unique
);
revoke all on ama_os.ms_ids from public;

create or replace function ama_os.ms_n(u uuid) returns bigint language plpgsql security definer set search_path = ama_os, public as $$
declare r bigint;
begin
  if u is null then return 0; end if;
  select n into r from ama_os.ms_ids where uid = u;
  if r is null then insert into ama_os.ms_ids (uid) values (u) on conflict (uid) do nothing; select n into r from ama_os.ms_ids where uid = u; end if;
  return r;
end $$;

create or replace function ama_os.ms_u(x bigint) returns uuid language sql stable security definer set search_path = ama_os, public as $$
  select uid from ama_os.ms_ids where n = x;
$$;

create or replace function ama_os.ms_biz() returns uuid language sql stable security definer set search_path = public as $$
  select id from public.rs_businesses where name = 'Australian Martial Arts' order by created_at limit 1;
$$;

-- People, and areas as "units" (school = the Matside location). Each location is also a unit ("General") for timesheets with no area.
create or replace function ama_os.ms_meta() returns json language plpgsql security definer set search_path = ama_os, public as $$
declare b uuid := ama_os.ms_biz();
begin
  return json_build_object(
    'people', coalesce((select json_agg(json_build_object('id', ama_os.ms_n(m.id), 'name', m.display_name) order by m.display_name)
      from public.rs_members m where m.business_id = b and m.status <> 'archived'), '[]'::json),
    'units', coalesce((select json_agg(x) from (
      select json_build_object('id', ama_os.ms_n(a.id), 'name', a.name, 'school', l.name) as x
        from public.rs_areas a join public.rs_locations l on l.id = a.location_id where a.business_id = b and not a.archived and not l.archived
      union all
      select json_build_object('id', ama_os.ms_n(l.id), 'name', 'General', 'school', l.name)
        from public.rs_locations l where l.business_id = b and not l.archived) q), '[]'::json));
end $$;

-- Today's published shifts and today's (or still open) timesheets, Deputy-shaped (times in Unix seconds)
create or replace function ama_os.ms_today(d date) returns json language plpgsql security definer set search_path = ama_os, public as $$
declare b uuid := ama_os.ms_biz(); tz text;
begin
  select timezone into tz from public.rs_businesses where id = b; tz := coalesce(tz, 'Australia/Sydney');
  return json_build_object(
    'ro', coalesce((select json_agg(json_build_object('Id', ama_os.ms_n(sh.id), 'Employee', ama_os.ms_n(sh.member_id),
        'StartTime', floor(extract(epoch from sh.start_at)), 'EndTime', floor(extract(epoch from sh.end_at)), 'OperationalUnit', ama_os.ms_n(sh.area_id),
        'MatchedByTimesheet', (select ama_os.ms_n(t.id) from public.rs_timesheets t where t.shift_id = sh.id order by t.clock_in desc limit 1)))
      from public.rs_shifts sh where sh.business_id = b and sh.published_at is not null and (sh.start_at at time zone tz)::date = d), '[]'::json),
    'ts', coalesce((select json_agg(json_build_object('Id', ama_os.ms_n(t.id), 'Employee', ama_os.ms_n(t.member_id),
        'StartTime', floor(extract(epoch from t.clock_in)), 'EndTime', coalesce(floor(extract(epoch from t.clock_out)), 0),
        'OperationalUnit', ama_os.ms_n(coalesce(t.area_id, t.location_id)), 'IsInProgress', t.clock_out is null, 'Discarded', false))
      from public.rs_timesheets t where t.business_id = b and (t.clock_out is null or (t.clock_in at time zone tz)::date = d)), '[]'::json));
end $$;

create or replace function ama_os.ms_ts_json(t public.rs_timesheets) returns json language sql volatile security definer set search_path = ama_os, public as $$
  select json_build_object('Id', ama_os.ms_n(t.id), 'Employee', ama_os.ms_n(t.member_id), 'StartTime', floor(extract(epoch from t.clock_in)),
    'EndTime', coalesce(floor(extract(epoch from t.clock_out)), 0), 'OperationalUnit', ama_os.ms_n(coalesce(t.area_id, t.location_id)),
    'IsInProgress', t.clock_out is null, 'Discarded', false);
$$;

-- This person's open timesheets
create or replace function ama_os.ms_open(emp bigint) returns json language sql security definer set search_path = ama_os, public as $$
  select coalesce(json_agg(ama_os.ms_ts_json(t)), '[]'::json) from public.rs_timesheets t
   where t.member_id = ama_os.ms_u(emp) and t.business_id = ama_os.ms_biz() and t.clock_out is null;
$$;

-- Clock in: to the rostered shift (rid), else at the unit's location (and area). at: an earlier start (a manager: "they forgot").
create or replace function ama_os.ms_start(emp bigint, unit bigint, rid bigint, at bigint, note text) returns json
language plpgsql security definer set search_path = ama_os, public as $$
declare b uuid := ama_os.ms_biz(); mid uuid := ama_os.ms_u(emp); u uuid := ama_os.ms_u(unit); sid uuid; ar public.rs_areas; loc uuid; t public.rs_timesheets;
begin
  if mid is null or not exists (select 1 from public.rs_members where id = mid and business_id = b) then raise exception 'That person is not in Matside'; end if;
  if coalesce(rid, 0) > 0 then sid := ama_os.ms_u(rid); end if;
  select * into ar from public.rs_areas where id = u and business_id = b;
  if ar.id is not null then loc := ar.location_id; elsif exists (select 1 from public.rs_locations where id = u and business_id = b) then loc := u; end if;
  t := public.rs_do_clock_in(mid, sid, loc, null, null, 'kiosk', false);
  if t.area_id is null and ar.id is not null and ar.location_id = t.location_id then update public.rs_timesheets set area_id = ar.id where id = t.id returning * into t; end if;
  if coalesce(at, 0) > 0 and to_timestamp(at) < t.clock_in then update public.rs_timesheets set clock_in = to_timestamp(at) where id = t.id returning * into t; end if;
  if coalesce(btrim(note), '') <> '' then update public.rs_timesheets set notes = btrim(note) where id = t.id returning * into t; end if;
  return ama_os.ms_ts_json(t);
end $$;

-- Clock out now, or (endat) finish at a given time (forgot to clock out: the rostered finish)
create or replace function ama_os.ms_end(ts bigint, endat bigint, note text) returns json
language plpgsql security definer set search_path = ama_os, public as $$
declare t public.rs_timesheets;
begin
  select * into t from public.rs_timesheets where id = ama_os.ms_u(ts) and business_id = ama_os.ms_biz();
  if t.id is null then raise exception 'Timesheet not found'; end if;
  if t.clock_out is not null then return ama_os.ms_ts_json(t); end if;
  if coalesce(endat, 0) > 0 then
    update public.rs_timesheet_breaks set end_at = least(now(), to_timestamp(endat)) where timesheet_id = t.id and end_at is null;
    update public.rs_timesheets set clock_out = greatest(to_timestamp(endat), clock_in + interval '1 minute'), status = 'pending',
           break_minutes = (select coalesce(round(sum(extract(epoch from (end_at - start_at))) / 60), 0) from public.rs_timesheet_breaks where timesheet_id = t.id),
           notes = coalesce(nullif(btrim(note), ''), notes)
     where id = t.id returning * into t;
  else
    t := public.rs_do_clock_out(t.member_id, null, null, note, null, false);
  end if;
  return ama_os.ms_ts_json(t);
end $$;

-- A shift taken over by someone else (replacing)
create or replace function ama_os.ms_reassign(rid bigint, emp bigint) returns json
language plpgsql security definer set search_path = ama_os, public as $$
declare b uuid := ama_os.ms_biz(); sh public.rs_shifts; was text;
begin
  select * into sh from public.rs_shifts where id = ama_os.ms_u(rid) and business_id = b;
  if sh.id is null then return json_build_object('ok', false); end if;
  select display_name into was from public.rs_members where id = sh.member_id;
  update public.rs_shifts set member_id = ama_os.ms_u(emp) where id = sh.id returning * into sh;
  return json_build_object('ok', true, 'was', coalesce(was, ''), 'start', floor(extract(epoch from sh.start_at)), 'end', floor(extract(epoch from sh.end_at)), 'unit', ama_os.ms_n(sh.area_id));
end $$;

-- An extra shift (published), made by a manager on the tablet
create or replace function ama_os.ms_add_shift(emp bigint, unit bigint, st bigint, en bigint, note text) returns bigint
language plpgsql security definer set search_path = ama_os, public as $$
declare b uuid := ama_os.ms_biz(); u uuid := ama_os.ms_u(unit); a uuid; sh public.rs_shifts;
begin
  select id into a from public.rs_areas where id = u and business_id = b;
  if a is null then select id into a from public.rs_areas where location_id = u and business_id = b and not archived order by sort_order, name limit 1; end if;
  if a is null then raise exception 'No Matside area for that school'; end if;
  insert into public.rs_shifts (business_id, location_id, area_id, member_id, start_at, end_at, notes, published_at, has_unpublished_changes)
    values (b, (select location_id from public.rs_areas where id = a), a, ama_os.ms_u(emp), to_timestamp(st), to_timestamp(en), nullif(btrim(note), ''), now(), false)
    returning * into sh;
  return ama_os.ms_n(sh.id);
end $$;

-- Hours extended past the rostered finish (a manager confirmed it on the tablet)
create or replace function ama_os.ms_extend(rid bigint, mins int) returns json
language plpgsql security definer set search_path = ama_os, public as $$
declare sh public.rs_shifts;
begin
  update public.rs_shifts set end_at = end_at + make_interval(mins => least(greatest(mins, 1), 240))
   where id = ama_os.ms_u(rid) and business_id = ama_os.ms_biz() returning * into sh;
  return json_build_object('ok', sh.id is not null, 'newEnd', floor(extract(epoch from sh.end_at)));
end $$;

do $$ declare f text; begin
  foreach f in array array['ms_n(uuid)', 'ms_u(bigint)', 'ms_biz()', 'ms_meta()', 'ms_today(date)', 'ms_ts_json(public.rs_timesheets)', 'ms_open(bigint)',
    'ms_start(bigint, bigint, bigint, bigint, text)', 'ms_end(bigint, bigint, text)', 'ms_reassign(bigint, bigint)', 'ms_add_shift(bigint, bigint, bigint, bigint, text)', 'ms_extend(bigint, int)'] loop
    execute format('revoke all on function ama_os.%s from public', f);
    execute format('grant execute on function ama_os.%s to ama_os_app', f);
  end loop;
end $$;
