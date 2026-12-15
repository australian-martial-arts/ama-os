-- 15 Dec 2026 (Tate): James (Deputy only, employee 35) is EFC "James Lehner" (Marrickville).
insert into ama_os.staff_efc_link (staff_email, member_id, set_by)
values ('deputy:35', 'c17d2c8a-015f-4688-b59d-00ec45963a3c', 'Tate (via Claude)')
on conflict do nothing;
