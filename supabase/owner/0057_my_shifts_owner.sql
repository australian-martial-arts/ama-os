-- 10 Dec 2026 (Tate): the curriculum shows each instructor the lesson for the programme they're rostered on this week.
-- The roster lives in Matside (public rs_* tables), which ama_os_app can't read. This function (owned by postgres, run by
-- ama_os_app only) returns one staff member's published shifts between two dates: area, location, start, end and notes.
-- The staff member is found by Matside sign-in (user id), then mobile (last 9 digits), then email. Archived members are skipped.
-- No names, phones or emails come back. Applied by hand as postgres (not a migration: migrations run as ama_os_app).
create or replace function ama_ms.ms_my_shifts(p_uid uuid, p_phone text, p_email text, p_from timestamptz, p_to timestamptz)
returns table (start_at timestamptz, end_at timestamptz, area text, location text, notes text)
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; m9 text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
begin
  if p_to - p_from > interval '35 days' then p_to := p_from + interval '35 days'; end if;
  if p_uid is not null then select array_agg(m.id) into ids from rs_members m where m.user_id = p_uid and m.status <> 'archived'; end if;
  if ids is null and length(m9) = 9 then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.status <> 'archived' and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = m9;
  end if;
  if ids is null and coalesce(p_email, '') like '%@%' then
    select array_agg(m.id) into ids from rs_members m join rs_member_private p on p.member_id = m.id
      where m.status <> 'archived' and lower(p.email) = lower(trim(p_email));
  end if;
  if ids is null then return; end if;
  return query select s.start_at, s.end_at, a.name::text, l.name::text, s.notes::text
    from rs_shifts s left join rs_areas a on a.id = s.area_id left join rs_locations l on l.id = s.location_id
    where s.member_id = any(ids) and s.published_at is not null and s.start_at >= p_from and s.start_at < p_to
    order by s.start_at;
end $$;
revoke all on function ama_ms.ms_my_shifts(uuid, text, text, timestamptz, timestamptz) from public;
revoke all on function ama_ms.ms_my_shifts(uuid, text, text, timestamptz, timestamptz) from anon, authenticated;
grant execute on function ama_ms.ms_my_shifts(uuid, text, text, timestamptz, timestamptz) to ama_os_app;
