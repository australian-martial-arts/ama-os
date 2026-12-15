-- Run as the database owner (the ama_os_app login has no rights on ama_ms). Applied 15 Dec 2026; migration 0084 checks it is there.
-- 15 Dec 2026 (Tate): the AMA OS home card shows a clock-in that has no shift (an extra shift clocked in on the tablet without a finish
-- time, or unscheduled time clocked in on the phone), so the person sees they're clocked in and can clock out there. Read only.
-- The person is found the same way as ama_ms.ms_shift_home (sign-in, then mobile, then email).
create or replace function ama_ms.ms_open_clock(p_uid uuid, p_phone text, p_email text)
returns json language plpgsql stable security definer set search_path = public, ama_ms as $$
declare ids uuid[]; b uuid := ama_ms.ms_biz(); m9 text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
begin
  if p_uid is not null then select array_agg(m.id) into ids from rs_members m where m.business_id = b and m.user_id = p_uid and m.status <> 'archived'; end if;
  if ids is null and length(m9) = 9 then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.business_id = b and m.status <> 'archived' and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = m9;
  end if;
  if ids is null and coalesce(p_email, '') like '%@%' then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.business_id = b and m.status <> 'archived' and lower(p.email) = lower(trim(p_email));
  end if;
  if ids is null then return null; end if;
  return (select json_build_object('clock_in', t.clock_in, 'shift_id', t.shift_id, 'location', l.name, 'area', a.name,
      'phone_in', coalesce(l.phone_clock_in, true), 'photo_out', coalesce(l.photo_clock_out, false))
    from rs_timesheets t left join rs_locations l on l.id = t.location_id left join rs_areas a on a.id = t.area_id
    where t.member_id = any(ids) and t.clock_out is null and t.clock_in > now() - interval '16 hours'
    order by t.clock_in desc limit 1);
end $$;
revoke all on function ama_ms.ms_open_clock(uuid, text, text) from public;
grant execute on function ama_ms.ms_open_clock(uuid, text, text) to ama_os_app;
