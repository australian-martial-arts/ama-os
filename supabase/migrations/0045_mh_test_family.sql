-- 9 Dec 2026 (Tate): test families for the Member Hub. A test child is not in EFC: the Member Hub adds it to the family with that
-- mobile, gives it the programme and belt here, and never asks EFC about it. Test families also see draft belts.
create table if not exists ama_os.mh_test_kids (
  member_id text primary key check (member_id like 'TEST-%'),
  mobile text not null,
  student text not null,
  parent text not null default '',
  school text not null default 'Marrickville',
  age text not null default '',
  programme text not null default 'Taekwondo',
  belt text not null default 'White Belt',
  added_by text not null default '',
  added_at timestamptz not null default now()
);
revoke all on ama_os.mh_test_kids from public;
insert into ama_os.mh_test_kids (member_id, mobile, student, parent, school, age, programme, belt, added_by)
values ('TEST-TATE-1', '0483896150', 'Test Kid (Tate)', 'Tate Heggaton-Klenner', 'Marrickville', '9', 'Taekwondo', 'Yellow Belt', 'Tate')
on conflict (member_id) do nothing;
-- Tate's number can sign in while the Member Hub is closed
update ama_os.mh_settings set testers = array(select distinct unnest(testers || array['483896150']::text[])) where id = 1;
