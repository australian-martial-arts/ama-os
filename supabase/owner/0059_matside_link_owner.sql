-- 12 Dec 2026 (Tate: "completely integrate Matside into AMA OS, keeping the current page and all info in sync"): Matside is served
-- inside AMA OS (/matside/, built from the Matside repo with NEXT_PUBLIC_IN_AMAOS=1) and uses the AMA OS sign-in. This accepts a staff
-- member's Matside invite with that sign-in, the way Matside's own rs_claim_invites does (user_id set, invited -> active), but
-- matched to their AMA OS staff record by email first, then mobile (most Matside profiles hold a mobile, not the AMA OS email).
-- Only a profile with no sign-in yet is linked; one already linked to another sign-in is left alone and reported.
-- Run by an OWNER (postgres), like 0051_matside_clock_owner.sql: AMA OS's login (ama_os_app) has no access to rs_* and may only run this.
create or replace function ama_ms.ms_link(p_uid uuid, p_email text, p_m9 text) returns json
language plpgsql security definer set search_path = public, ama_ms as $$
declare b uuid := ama_ms.ms_biz(); m rs_members; n int;
begin
  if p_uid is null or b is null then return json_build_object('ok', false, 'reason', 'none'); end if;
  select * into m from rs_members where business_id = b and user_id = p_uid and status <> 'archived' limit 1;
  if m.id is not null then return json_build_object('ok', true, 'linked', 'already', 'name', m.display_name); end if;
  -- by email
  select count(*) into n from rs_members x join rs_member_private p on p.member_id = x.id
   where x.business_id = b and x.status <> 'archived' and coalesce(p_email, '') <> '' and lower(p.email) = lower(p_email);
  if n = 1 then
    select x.* into m from rs_members x join rs_member_private p on p.member_id = x.id
     where x.business_id = b and x.status <> 'archived' and lower(p.email) = lower(p_email);
  elsif length(coalesce(p_m9, '')) = 9 then
    select count(*) into n from rs_members x join rs_member_private p on p.member_id = x.id
     where x.business_id = b and x.status <> 'archived' and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = p_m9;
    if n = 1 then
      select x.* into m from rs_members x join rs_member_private p on p.member_id = x.id
       where x.business_id = b and x.status <> 'archived' and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = p_m9;
    end if;
  end if;
  if m.id is null then return json_build_object('ok', false, 'reason', case when n > 1 then 'several' else 'none' end); end if;
  if m.user_id is not null then return json_build_object('ok', false, 'reason', 'other_login', 'name', m.display_name); end if;
  update rs_members set user_id = p_uid, status = case when status = 'invited' then 'active' else status end where id = m.id;
  return json_build_object('ok', true, 'linked', 'now', 'name', m.display_name);
end $$;
revoke all on function ama_ms.ms_link(uuid, text, text) from public;
revoke all on function ama_ms.ms_link(uuid, text, text) from anon, authenticated;
grant execute on function ama_ms.ms_link(uuid, text, text) to ama_os_app;
