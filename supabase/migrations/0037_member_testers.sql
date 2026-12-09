-- 9 Dec 2026 (Tate): Member Hub testers. While the Member Hub is closed to families, these families (fam_key) can still sign in,
-- by a front-desk code or by text, with a normal (not preview) login, to test it. Set on the admin screen (Find a family).
-- Starts with the families staff have already made codes for (Tate's test family). Opening the hub to everyone stays Mark's call.
alter table ama_os.mh_settings add column if not exists testers text[] not null default '{}';
update ama_os.mh_settings set testers = coalesce((select array_agg(distinct fam_key) from ama_os.mh_codes where created_by <> 'Text'), '{}') where id = 1 and testers = '{}';
