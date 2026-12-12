-- 12 Dec 2026 (Tate: "from the staff end you can change location", "it should only show classes they can do"): ms_shift_home also
-- returns 'places': the schools this person may work at (Matside's member locations; all when none are set), each with the areas they
-- can work there (member areas; all when none are set) and its phone/photo clock-in rules, for the shift card's Clock in at another
-- school. Otherwise the same as 0061. Run by an OWNER.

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
  return json_build_object('linked', true, 'business', b,
    'break_after', coalesce(nullif((select settings->>'break_after_hours' from rs_businesses where id = b), '')::numeric, 5),
    'places', coalesce((select json_agg(json_build_object('loc', l.name, 'phone_in', coalesce(l.phone_clock_in, true), 'photo_in', coalesce(l.photo_clock_in, false),
        'areas', coalesce((select json_agg(json_build_object('id', a.id, 'name', a.name) order by a.sort_order nulls last, a.name) from rs_areas a
          where a.location_id = l.id and not coalesce(a.archived, false)
            and (not exists (select 1 from rs_member_areas ma where ma.member_id = any(ids)) or exists (select 1 from rs_member_areas ma where ma.member_id = any(ids) and ma.area_id = a.id))), '[]'::json))
      order by l.name) from rs_locations l where l.business_id = b and not coalesce(l.archived, false)
        and (not exists (select 1 from rs_member_locations ml where ml.member_id = any(ids)) or exists (select 1 from rs_member_locations ml where ml.member_id = any(ids) and ml.location_id = l.id))), '[]'::json),
    'shifts', coalesce((select json_agg(json_build_object(
        'id', s.id, 'photo_in', coalesce(l.photo_clock_in, false), 'photo_out', coalesce(l.photo_clock_out, false), 'phone_in', coalesce(l.phone_clock_in, true),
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

