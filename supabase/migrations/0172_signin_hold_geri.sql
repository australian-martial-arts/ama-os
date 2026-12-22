-- 22 Dec 2026 (Tate: "geri can do it only seeing christmas roster"): Geri keeps signing in; their only screen is the Christmas roster (view).
update ama_os.staff set preview = true where active and name = 'Geri';
update ama_os.settings set value = '{"names": ["Martyn Smith", "Oscar Loudon"]}', set_at = now() where key = 'signin_hold';
insert into ama_os.audit (actor, actor_login, role, action, detail) values ('Tate', '', 'owner', 'sign-in hold', '{"lifted": ["Geri"]}'::jsonb);
