-- Run as the database owner (the ama_os_app login has no rights on ama_ms). Applied 19 Dec 2026; migration 0125 checks it is there.
-- 19 Dec 2026 (Tate: "on with you, show what time they arrived, to managers"): for one shift, when each person on with it at the same
-- school clocked in (their first clock-in for that shift). AMA OS only calls it for managers. Read only.
create or replace function ama_ms.ms_team_arrived(p_shift uuid)
returns json language sql stable security definer set search_path = public, ama_ms as $$
  select coalesce(json_agg(json_build_object(
      'name', split_part(trim(m.display_name), ' ', 1) || coalesce(' ' || nullif(left(split_part(trim(m.display_name), ' ', 2), 1), '') || '.', ''),
      'start_at', o.start_at,
      'arrived', (select min(t.clock_in) from rs_timesheets t where t.member_id = o.member_id
                    and (t.shift_id = o.id or (t.shift_id is null and t.clock_in > o.start_at - interval '2 hours' and t.clock_in < o.end_at))))), '[]'::json)
  from rs_shifts me join rs_shifts o on o.location_id = me.location_id and o.id <> me.id and o.published_at is not null and o.member_id is not null
    and o.start_at < me.end_at and o.end_at > me.start_at
  join rs_members m on m.id = o.member_id
  where me.id = p_shift and me.business_id = ama_ms.ms_biz()
$$;
revoke all on function ama_ms.ms_team_arrived(uuid) from public;
grant execute on function ama_ms.ms_team_arrived(uuid) to ama_os_app;
