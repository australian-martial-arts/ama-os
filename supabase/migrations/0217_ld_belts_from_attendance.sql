-- 29 Dec 2026 (Tate: "using attendance for little dragon belts please make them the correct belt"): everyone was put at White with 0 stripes on
-- 22 Dec 2026. Set each Little Dragon's belt and stripes from every class they have attended (EFC's all-time total, less the classes AMA OS knows
-- were not Little Dragons), using the ladder in _shared/ldbelts.ts: White 8, Yellow 12, Orange 14, Green 16, Blue 18, Purple 20, Brown 22, Red 24, Red & Black 26.
-- Left alone: anyone staff already promoted or corrected, anyone also in another class group (their total mixes programs), and anyone 8 or over.
-- A child graded to the Master Belt keeps it. Every change is in ld_belt_log. Classes from today on are counted by ld_classes as before.
with day0 as (select ((now() at time zone 'Australia/Sydney')::date)::timestamp at time zone 'Australia/Sydney' as at),
m as (
  select distinct on (r->>'Member ID') r->>'Member ID' as id, coalesce(r->>'Student', '') as name, coalesce(r->>'School', '') as school, coalesce(r->>'Age', '') as age,
    coalesce(r->>'Groups', '') as g, (r->>'Total classes')::int as tot, c.at as pulled
  from ama_os.cache c cross join lateral jsonb_array_elements(c.data->'rows') r
  where c.key like 'efc_school_%' and coalesce(r->>'Member ID', '') <> '' and coalesce(r->>'Total classes', '') ~ '^\d+$'
  order by r->>'Member ID', (r->>'Total classes')::int desc),
k as (
  select m.*, greatest(0, m.tot
      - (select count(*) from ama_os.efc_classes e where e.member_id = m.id and e.name !~* 'little dragon')
      - (select count(*) from ama_os.ld_classes l, day0 where l.member_id = m.id and l.class_at > day0.at and l.at <= m.pulled))::int as n,
    exists (select 1 from ama_os.grading_new_belts b where b.efc_member_id = m.id and b.programme ilike '%little dragon%' and b.new_belt ilike '%master%') as master
  from m
  where (m.g ~* 'little dragon' or exists (select 1 from ama_os.efc_classes e where e.member_id = m.id and e.name ~* 'little dragon') or exists (select 1 from ama_os.ld_belts b where b.member_id = m.id))
    and not (m.age ~ '^\d+$' and m.age::int >= 8)
    and regexp_replace(m.g, 'little dragons?', '', 'gi') !~* '(dragons|ninjas|mini|adults|teens|cubs|falcons|tigers|bjj)'
    and not exists (select 1 from ama_os.ld_belt_log x where x.member_id = m.id)),
lad (belt, lo) as (values (0, 0), (1, 8), (2, 20), (3, 34), (4, 50), (5, 68), (6, 88), (7, 110), (8, 134), (9, 160)),
t as (
  select k.id, k.name, k.school, case when k.master then 9 else l.belt end as belt, case when k.master or l.belt = 9 then 0 else k.n - l.lo end as stripes
  from k join lateral (select belt, lo from lad where lo <= k.n order by lo desc limit 1) l on true),
was as (
  select t.id, coalesce(b.belt, 0) as belt, coalesce((select count(*) from ama_os.ld_classes c where c.member_id = t.id and c.class_at > b.since), 0)::int + coalesce(b.adj, 0) as stripes
  from t left join ama_os.ld_belts b on b.member_id = t.id),
up as (
  insert into ama_os.ld_belts (member_id, name, school, belt, since, adj, updated_at, updated_by)
  select t.id, t.name, t.school, t.belt, day0.at, t.stripes, now(), 'Attendance (Tate)' from t, day0
  on conflict (member_id) do update set belt = excluded.belt, since = excluded.since, adj = excluded.adj, updated_at = now(), updated_by = excluded.updated_by
  returning member_id)
insert into ama_os.ld_belt_log (member_id, name, by_name, action, from_belt, to_belt, from_stripes, to_stripes)
select t.id, t.name, 'Attendance (Tate)', 'corrected', was.belt, t.belt, was.stripes, t.stripes from t join was on was.id = t.id join up on up.member_id = t.id;
