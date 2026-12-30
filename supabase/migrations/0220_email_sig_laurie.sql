-- 30 Dec 2026 (Tate): Laurie's email signature role (she can still change it with Edit signature)
insert into ama_os.settings (key, value, set_by, set_at) values ('email_sig:laurie', '{"name":"","pronouns":"","title":"Marketing Director","school":""}', 'Tate', now())
on conflict (key) do update set value = jsonb_set(ama_os.settings.value::jsonb, '{title}', '"Marketing Director"')::text, set_by = 'Tate', set_at = now();
