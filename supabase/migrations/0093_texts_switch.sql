-- 15 Dec 2026 (Mark: "texts are not an option here"): Texts gets its own switch on Staff access (s.texts). Everyone who has Email
-- switched on gets Texts on to start (Mark OK'd Texts for the Email staff at 9:32pm), so nobody loses it; Mark can switch it off per person.
insert into ama_os.permissions (email, perm, set_by)
select email, 's.texts', 'Texts for the Email staff (Mark, 15 Dec 2026)' from ama_os.permissions where perm = 's.email'
on conflict (email, perm) do nothing;
