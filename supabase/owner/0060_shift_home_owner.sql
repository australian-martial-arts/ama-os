-- 12 Dec 2026 (Tate: "a staff homepage with info for their day, their shift and what's happening on it"): AMA OS's home page shows the
-- signed-in person's shifts from Matside with who else is on, whether they've clocked in, their Matside checklists and newsfeed, and the
-- gradings at that school that day. AMA OS's login (ama_os_app) can't read rs_* or the Toolkit's cb_* tables, so these two functions
-- (owned by postgres, run by ama_os_app only) return just what the page needs. Run by an OWNER, like 0057_my_shifts_owner.sql.

-- One person's published shifts between two times (found like ms_my_shifts: Matside sign-in, then mobile, then email), each with:
-- the team on at the same school at the same time (first name and last initial, area, times, clocked in), their own clock-in and
-- clock-out, and the Matside checklists due that day at that school (done / total). Plus up to 3 newsfeed posts for their schools
-- (pinned, or from the last 7 days).
create or replace function ama_ms.ms_shift_home(p_uid uuid, p_phone text, p_email text, p_from timestamptz, p_to timestamptz) returns json
language plpgsql stable security definer set search_path = public, ama_ms as $$
declare ids uuid[]; b uuid := ama_ms.ms_biz(); tz text; m9 text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9); locs uuid[];
begin
  if p_to - p_from > interval '10 days' then p_to := p_from + interval '10 days'; end if;
  select coalesce(timezone, 'Australia/Sydney') into tz from rs_businesses where id = b;
  if p_uid is not null then select array_agg(m.id) into ids from rs_members m where m.business_id = b and m.user_id = p_uid and m.status <> 'archived'; end if;
  if ids is null and length(m9) = 9 then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.business_id = b and m.status <> 'archived' and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = m9;
  end if;
  if ids is null and coalesce(p_email, '') like '%@%' then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.business_id = b and m.status <> 'archived' and lower(p.email) = lower(trim(p_email));
  end if;
  if ids is null then return json_build_object('linked', false, 'shifts', '[]'::json, 'posts', '[]'::json); end if;
  select array_agg(distinct s.location_id) into locs from rs_shifts s where s.member_id = any(ids) and s.published_at is not null and s.start_at >= p_from and s.start_at < p_to;
  return json_build_object('linked', true,
    'shifts', coalesce((select json_agg(json_build_object(
        'start_at', s.start_at, 'end_at', s.end_at, 'area', a.name, 'location', l.name, 'notes', s.notes, 'confirmed', s.confirmed_at is not null,
        'clock_in', (select t.clock_in from rs_timesheets t where t.member_id = s.member_id and (t.shift_id = s.id or (t.shift_id is null and t.clock_in < s.end_at and coalesce(t.clock_out, now()) > s.start_at - interval '1 hour')) order by t.clock_in desc limit 1),
        'clock_out', (select t.clock_out from rs_timesheets t where t.member_id = s.member_id and (t.shift_id = s.id or (t.shift_id is null and t.clock_in < s.end_at and coalesce(t.clock_out, now()) > s.start_at - interval '1 hour')) order by t.clock_in desc limit 1),
        'team', coalesce((select json_agg(json_build_object(
            'name', split_part(trim(m.display_name), ' ', 1) || coalesce(' ' || nullif(left(split_part(trim(m.display_name), ' ', 2), 1), '') || '.', ''),
            'area', a2.name, 'start_at', o.start_at, 'end_at', o.end_at,
            'in', exists (select 1 from rs_timesheets t where t.member_id = o.member_id and t.clock_out is null and t.clock_in > now() - interval '16 hours'))
            order by o.start_at, m.display_name)
          from rs_shifts o join rs_members m on m.id = o.member_id left join rs_areas a2 on a2.id = o.area_id
          where o.location_id = s.location_id and o.published_at is not null and o.member_id is not null and not (o.member_id = any(ids))
            and o.start_at < s.end_at and o.end_at > s.start_at), '[]'::json),
        'tasks', coalesce((select json_agg(json_build_object('name', tl.name,
            'total', (select count(*) from rs_task_items i where i.list_id = tl.id),
            'done', (select count(*) from rs_task_items i join rs_task_done d on d.item_id = i.id and d.on_date = (s.start_at at time zone tz)::date where i.list_id = tl.id))
            order by tl.sort_order, tl.name)
          from rs_task_lists tl where tl.business_id = b and not tl.archived and tl.location_id = s.location_id and (tl.area_id is null or tl.area_id = s.area_id)
            and (case when tl.recurrence = 'once' then tl.on_date = (s.start_at at time zone tz)::date
                      else extract(dow from (s.start_at at time zone tz))::int = any(tl.weekdays) end)), '[]'::json))
      order by s.start_at)
      from rs_shifts s left join rs_areas a on a.id = s.area_id left join rs_locations l on l.id = s.location_id
      where s.member_id = any(ids) and s.published_at is not null and s.start_at >= p_from and s.start_at < p_to), '[]'::json),
    'posts', coalesce((select json_agg(x) from (select json_build_object('body', left(p.body, 400), 'at', p.created_at, 'pinned', p.pinned,
        'by', split_part(trim(coalesce(au.display_name, '')), ' ', 1)) as x
      from rs_posts p left join rs_members au on au.id = p.author_id
      where p.business_id = b and (p.location_id is null or p.location_id = any(coalesce(locs, '{}'::uuid[]))) and (p.pinned or p.created_at > now() - interval '7 days')
      order by p.pinned desc, p.created_at desc limit 3) q), '[]'::json));
end $$;
revoke all on function ama_ms.ms_shift_home(uuid, text, text, timestamptz, timestamptz) from public;
revoke all on function ama_ms.ms_shift_home(uuid, text, text, timestamptz, timestamptz) from anon, authenticated;
grant execute on function ama_ms.ms_shift_home(uuid, text, text, timestamptz, timestamptz) to ama_os_app;

-- The gradings at one school on one day (from the Toolkit's grading days): start time, programme, black belt or not, and how many are
-- booked (booked and not "can't make it"). Private grading days are left out. No names come back.
create or replace function ama_os.shift_gradings(p_school text, p_day date) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('time', to_char(d.start_time, 'HH24:MI'), 'programme', coalesce(d.programme, ''), 'bb', coalesce(d.bb, false),
      'booked', (select count(*) from cb_entries e where e.day_id = d.day_id and e.booked_at is not null and e.cant_make_at is null)) order by d.start_time), '[]'::json)
  from cb_days d
  where d.grading_date = p_day and not coalesce(d.private, false) and length(coalesce(p_school, '')) > 2
    and (lower(d.location) like '%' || lower(p_school) || '%' or p_school = any(coalesce(d.schools, '{}'::text[])));
$$;
revoke all on function ama_os.shift_gradings(text, date) from public;
revoke all on function ama_os.shift_gradings(text, date) from anon, authenticated;
grant execute on function ama_os.shift_gradings(text, date) to ama_os_app;
