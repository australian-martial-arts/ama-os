-- 9 Dec 2026 (Mark): instructor courses in AMA OS. The kids curriculum (programme > month > weekly lesson), the Start Here guides,
-- month packs and family sheets. Read by signed-in staff through amaos-dash (act "course"); nothing here is public.
create table if not exists ama_os.instr_course (
  id         bigserial primary key,
  programme  text not null,            -- Little Dragons | Dragons | Ninjas
  kind       text not null,            -- intro | guide | month | lesson | sheet
  month      int not null default 0,   -- 1..12 (0 = not month-bound)
  week       int not null default 0,   -- 1..52 (0 = not week-bound)
  ord        int not null default 0,   -- order in the course
  title      text not null,
  body       text not null default '',
  source     text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists instr_course_prog on ama_os.instr_course (programme, ord);
revoke all on ama_os.instr_course from public;
-- Who opened which lesson and when (so Mark can see the curriculum being used).
create table if not exists ama_os.instr_course_views (
  id      bigserial primary key,
  email   text not null,
  name    text not null default '',
  item    bigint not null,
  at      timestamptz not null default now()
);
create index if not exists instr_course_views_at on ama_os.instr_course_views (at desc);
revoke all on ama_os.instr_course_views from public;
