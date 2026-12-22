-- 22 Dec 2026 (Tate: "make sure they cant sign in yet"): Geri, Martyn Smith and Oscar Loudon can choose their PIN but not open AMA OS yet
-- (the other six without a PIN were already off). Undo: set preview = true for the names in settings 'signin_hold'. The clock-in tablet is not affected.
insert into ama_os.settings (key, value, set_by, set_at)
select 'signin_hold', json_build_object('names', json_agg(name order by name))::text, 'Tate', now() from ama_os.staff
 where active and preview and name in ('Geri', 'Martyn Smith', 'Oscar Loudon')
on conflict (key) do update set value = excluded.value, set_by = excluded.set_by, set_at = now();
update ama_os.staff set preview = false where active and name in ('Geri', 'Martyn Smith', 'Oscar Loudon');
insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Tate', '', 'owner', 'sign-in hold', '{"names": ["Geri", "Martyn Smith", "Oscar Loudon"]}'::jsonb);
