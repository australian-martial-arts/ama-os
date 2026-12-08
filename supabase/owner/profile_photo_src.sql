-- 8 Dec 2026 (Tate): run once as the database owner (the ama_os_app login can't read the Toolkit's tables), like the Toolkit's
-- amaos-photos-1.sql. Lists the Toolkit's student profile photos (cropped from grading photos, one per student, replaced when a
-- newer grading photo comes in) so AMA OS can keep its own copy (ama_os.profile_photos, migration 0027). Read-only.
create or replace view ama_os.profile_photo_src as
select p.member_key,
       p.full_name,
       p.path,
       p.updated_at,
       m.efc_reference,
       m.location,
       right(regexp_replace(coalesce(nullif(m.phone, ''), m.guardian_phone, ''), '[^0-9]', '', 'g'), 9) as m9,
       right(regexp_replace(coalesce(m.guardian_phone, ''), '[^0-9]', '', 'g'), 9) as m9b
from public.cb_profile_photos p
left join public.efc_members m on m.member_key = p.member_key;
comment on view ama_os.profile_photo_src is 'Toolkit student profile photos for AMA OS (read-only). The image is in the private profile-photos bucket at path.';
revoke all on ama_os.profile_photo_src from public, anon, authenticated;
grant select on ama_os.profile_photo_src to ama_os_app;
