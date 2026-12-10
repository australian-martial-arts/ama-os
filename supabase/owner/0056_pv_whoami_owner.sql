-- 10 Dec 2026 (Tate): Matside saves an instructor's private-lesson times through AMA OS (amaos-dash, myavail savepv) with the
-- person's Matside sign-in. AMA OS can't read Matside's rs_* tables, so this function (owned by postgres, run by ama_os_app only)
-- says which private-lesson instructor a signed-in Matside user is: an active member of a business with private lessons on,
-- matched by mobile, or by first name when exactly one active instructor has that first name. Returns null otherwise.
-- Applied by hand as postgres (not a migration: migrations run as ama_os_app).
create or replace function ama_ms.ms_pv_whoami(p_uid uuid) returns text
language plpgsql stable security definer set search_path = public, ama_os as $$
declare m rs_members; m9 text; v text; n int;
begin
  if p_uid is null then return null; end if;
  for m in select * from rs_members where user_id = p_uid and status = 'active' loop
    if coalesce(rs_setting(m.business_id, 'private_lessons', 'false'), 'false') <> 'true' then continue; end if;
    select right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 9) into m9 from rs_member_private where member_id = m.id;
    if length(coalesce(m9, '')) = 9 then
      select x.name into v from ama_os.pv_instructors x where x.active and right(regexp_replace(x.mobile, '\D', '', 'g'), 9) = m9 limit 1;
      if v is not null then return v; end if;
    end if;
    select count(*), min(x.name) into n, v from ama_os.pv_instructors x where x.active and lower(split_part(trim(x.name), ' ', 1)) = lower(split_part(trim(m.display_name), ' ', 1));
    if n = 1 then return v; end if;
  end loop;
  return null;
end $$;
revoke all on function ama_ms.ms_pv_whoami(uuid) from public;
revoke all on function ama_ms.ms_pv_whoami(uuid) from anon, authenticated;
grant execute on function ama_ms.ms_pv_whoami(uuid) to ama_os_app;
