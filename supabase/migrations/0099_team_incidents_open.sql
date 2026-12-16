-- 16 Dec 2026 (Mark: "open everything for everyone else now with these new systems now"): Team and Incidents switched on for every
-- active staff member. Each has its own switch on Staff access (s.team, s.incidents), so Mark can switch it off per person.
insert into ama_os.permissions (email, perm, set_by)
select email, p, 'Opened for all staff (Mark, 16 Dec 2026)' from ama_os.staff, unnest(array['s.team', 's.incidents']) as p where active
on conflict (email, perm) do nothing;
