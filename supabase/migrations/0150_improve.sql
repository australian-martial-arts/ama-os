-- 20 Dec 2026 (Tate, from Mark: "put a report a problem button ... ideally with evidence ... not telling on someone, but legitimate
-- training and room for improvement ... we are always looking to improve as a team"). A staff member reports something that went
-- wrong or could be better, with evidence if they have it. Mark and Tate get an AMA OS alert, decide what to do (training, a fix),
-- and reply; the person who reported it sees the reply. Nothing goes to families. Never deleted: a report is closed instead.
create table if not exists ama_os.improve (
  id bigserial primary key,
  school text not null default '',
  area text not null default 'other',
  happened_on date,
  what text not null default '',
  better text not null default '',
  link text not null default '',
  by_name text not null default '',
  by_email text not null default '',
  status text not null default 'new',        -- new, looking, training, fixed, closed
  reply text not null default '',            -- what we did, shown to the person who reported it
  reply_by text not null default '',
  reply_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists improve_at on ama_os.improve (created_at desc);
create index if not exists improve_by on ama_os.improve (by_email, created_at desc);

create table if not exists ama_os.improve_files (
  id uuid primary key default gen_random_uuid(),
  improve_id bigint not null references ama_os.improve(id),
  name text not null default 'file',
  mime text not null default 'image/jpeg',
  size int not null default 0,
  data bytea not null,
  at timestamptz not null default now()
);
create index if not exists improve_files_i on ama_os.improve_files (improve_id);

grant select, insert, update on ama_os.improve, ama_os.improve_files to ama_os_app;
grant usage, select on sequence ama_os.improve_id_seq to ama_os_app;
