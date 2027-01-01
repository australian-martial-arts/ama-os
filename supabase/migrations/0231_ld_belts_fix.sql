-- 2 Jan 2027 (Tate: "Fix the belts"): two fixes to 0217_ld_belts_from_attendance.sql, which set belts from attendance on 29 Dec 2026.
-- 1) 13 children were too high: some Mini Dragons, Family and Dragons & Ninjas classes reached efc_classes later, so they had been counted as
--    Little Dragons. Only changed if the child still has exactly the belt and count 0217 gave them, so a staff correction or promotion since is kept.
-- 2) 5 children also in another class group were skipped: set from the Little Dragons classes in efc_classes before 29 Dec (later ones are in ld_classes).
-- Every change is in ld_belt_log. Safe to run twice.
with day0 as (select '2026-12-29'::timestamp at time zone 'Australia/Sydney' as at),
fix (id, b0, a0, b1, a1) as (values
  ('a632030b-65d5-4535-bf98-8d6ce9e73d89', 4, 11, 4, 10), ('6bc209a7-fe18-4b63-863b-7596c7cc1a20', 4, 14, 4, 13), ('1c552d04-0906-4fd0-856b-cc7b57917755', 1, 8, 1, 7),
  ('a97e825c-c64c-4163-8ce6-1121c241beed', 2, 2, 2, 1), ('ded96f53-93e5-4e9c-b96f-33ef549b5e94', 4, 0, 3, 15), ('6dcb2ef1-2038-4352-b43f-019eceaa44b2', 5, 1, 5, 0),
  ('25cffbbc-bb9a-4ec9-ab7f-4c5699ab57f0', 3, 13, 3, 12), ('54e38ced-d6da-44a1-8d74-e535080667ee', 3, 4, 3, 2), ('996591f7-6633-4232-bce6-6b6bdae433db', 3, 2, 3, 0),
  ('d0f8098f-272f-4415-9b94-91a244c33992', 3, 9, 3, 4), ('47bdaf73-b705-48fa-a5fd-0c62c633e275', 1, 2, 0, 4), ('6d0e0861-2a22-412c-b55d-b601fcb8a6c6', 2, 1, 1, 2),
  ('593765d5-6231-4936-942b-f6c7dfd1e7e0', 3, 12, 3, 1)),
was as (
  select b.member_id, b.name, f.b0, f.a0, f.b1, f.a1, (select count(*) from ama_os.ld_classes c where c.member_id = b.member_id and c.class_at > b.since)::int as n
  from ama_os.ld_belts b join fix f on f.id = b.member_id and f.b0 = b.belt and f.a0 = b.adj, day0
  where b.updated_by = 'Attendance (Tate)' and b.since = day0.at),
up as (update ama_os.ld_belts b set belt = w.b1, adj = w.a1, updated_at = now() from was w where b.member_id = w.member_id returning b.member_id),
five (id) as (values ('84ad98b1-a376-42fd-b0c8-092a9a8efca9'), ('507833fe-fafe-4458-a359-52581d903436'), ('ec14a576-6882-4a12-8df1-72985c9d5cd5'),
  ('10fc0137-22cf-4d06-8041-1b3a2436c7b8'), ('00288f52-b89a-485f-a917-f8a7ea932810')),
m as (select distinct r->>'Member ID' as id, r->>'Student' as name, r->>'School' as school
  from ama_os.cache c cross join lateral jsonb_array_elements(c.data->'rows') r where c.key like 'efc_school_%' and coalesce(r->>'Member ID', '') <> ''),
k as (
  select m.*, (select count(*) from ama_os.efc_classes e where e.member_id = m.id and e.name ~* 'little dragon' and e.ymd < '2026-12-29')::int as n
  from m join five using (id)),
lad (belt, lo) as (values (0, 0), (1, 8), (2, 20), (3, 34), (4, 50), (5, 68), (6, 88), (7, 110), (8, 134), (9, 160)),
t as (select k.id, k.name, k.school, l.belt, k.n - l.lo as stripes from k join lateral (select belt, lo from lad where lo <= k.n order by lo desc limit 1) l on true),
ins as (
  insert into ama_os.ld_belts (member_id, name, school, belt, since, adj, updated_at, updated_by)
  select t.id, t.name, t.school, t.belt, day0.at, t.stripes, now(), 'Attendance (Tate)' from t, day0
  on conflict (member_id) do nothing returning member_id)
insert into ama_os.ld_belt_log (member_id, name, by_name, action, from_belt, to_belt, from_stripes, to_stripes)
select w.member_id, w.name, 'Attendance (Tate)', 'corrected', w.b0, w.b1, w.a0 + w.n, w.a1 + w.n from was w join up using (member_id)
union all
select t.id, t.name, 'Attendance (Tate)', 'corrected', 0, t.belt, 0, t.stripes from t join ins on ins.member_id = t.id;
