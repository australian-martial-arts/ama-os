-- 10 Dec 2026 (Tate): add Tate to the private lesson instructors (both schools, Instructor level; level and mobile can be changed
-- on the Private lessons page, Instructors and prices). Does nothing if he is already there.
insert into ama_os.pv_instructors (name, level, schools, active, added_by)
values ('Tate Heggaton-Klenner', 'instructor', array['Marrickville', 'Sydenham'], true, 'Tate')
on conflict (name) do nothing;
