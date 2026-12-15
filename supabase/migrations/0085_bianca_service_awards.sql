-- 15 Dec 2026 (Tate): Bianca gets the Service awards screen (Staff access switch s.lsa).
insert into ama_os.permissions (email, perm, set_by)
select s.email, 's.lsa', 'Tate (via Claude)' from ama_os.staff s
where s.name = 'Bianca' and s.active
  and not exists (select 1 from ama_os.permissions p where p.email = s.email and p.perm = 's.lsa');
