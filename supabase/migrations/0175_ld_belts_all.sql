-- 22 Dec 2026: Little Dragons belts (double class app Belts tab, family card) for all staff. Mark OK'd (via Tate: "yes").
update ama_os.settings set value = jsonb_set(value::jsonb, '{all}', 'true')::text, set_by = 'Tate (Mark OK)', set_at = now() where key = 'ld_belts';
