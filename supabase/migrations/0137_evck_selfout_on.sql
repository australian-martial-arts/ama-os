-- 19 Dec 2026 (Tate: "sign out isn't working on iPad"): switch on parent sign-out (Event check-in > Settings > Going home), which
-- had never been turned on. The Google review prompt stays off until the schools' review links are added.
update ama_os.settings set value = (value::jsonb || '{"selfOut": true}'::jsonb)::text, set_by = 'Tate'
where key = 'evck_rules';
