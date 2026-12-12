-- 12 Dec 2026 (Mark: "can i have all those suggestions?"): who attended, the AI brief before the meeting, and decisions to bring back.
alter table ama_os.exec_meetings add column if not exists attendance jsonb not null default '{}';
alter table ama_os.exec_meetings add column if not exists brief jsonb;
alter table ama_os.exec_meetings add column if not exists brief_at timestamptz;
create table if not exists ama_os.exec_revisit (
  id          bigserial primary key,
  meeting     date not null,                 -- the meeting it was decided at
  text        text not null,
  due         date not null,                 -- the meeting (or day) it comes back up
  done_at     timestamptz,
  done_by     text not null default '',
  created_by  text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists exec_revisit_due on ama_os.exec_revisit (due) where done_at is null;
