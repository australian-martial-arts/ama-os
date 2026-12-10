-- 10 Dec 2026 (Tate): Matside shows each instructor this week's lesson on their shifts, through AMA OS (amaos-dash act "mscurr")
-- with the person's Matside sign-in. This says which AMA OS staff member (ama_os.staff email) a signed-in Matside user is:
-- their Matside member's mobile (last 9 digits), else email, against AMA OS staff. Only the AMA OS email comes back.
-- Owned by postgres, run by ama_os_app only. Applied by hand as postgres (not a migration: migrations run as ama_os_app).
create or replace function ama_ms.ms_staff_of(p_uid uuid) returns text
language sql stable security definer set search_path = public, ama_os as $$
  select s.email from rs_members m join rs_member_private p on p.member_id = m.id
    join ama_os.staff s on s.active and (
      (length(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9)) = 9 and right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9))
      or (coalesce(p.email, '') like '%@%' and lower(s.email) = lower(p.email)))
  where p_uid is not null and m.user_id = p_uid and m.status <> 'archived'
  order by (right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9)) desc
  limit 1
$$;
revoke all on function ama_ms.ms_staff_of(uuid) from public;
revoke all on function ama_ms.ms_staff_of(uuid) from anon, authenticated;
grant execute on function ama_ms.ms_staff_of(uuid) to ama_os_app;
