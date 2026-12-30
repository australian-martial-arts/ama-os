-- 30 Dec 2026 (Tate): email signature role "Admin" for Bianca, Mady and Tate (each can still change it with Edit signature)
insert into ama_os.settings (key, value, set_by, set_at)
select k, '{"name":"","pronouns":"","title":"Admin","school":""}', 'Tate', now() from unnest(array['email_sig:bianca','email_sig:mady','email_sig:madeleine','email_sig:tate']) k
on conflict (key) do update set value = jsonb_set(ama_os.settings.value::jsonb, '{title}', '"Admin"')::text, set_by = 'Tate', set_at = now();
