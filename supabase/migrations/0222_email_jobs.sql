-- 30 Dec 2026 (Tate: "build a way for u to do it under my account"): email jobs Claude queues for Tate, run by the 5-minute timer
-- (_shared/emailjobs.ts). Reads, Done, Reopen and reply drafts only. There is no send: a person presses Send, once Mark has OK'd the wording.
create table if not exists ama_os.email_jobs (
  id bigint generated always as identity primary key,
  op text not null check (op in ('unread', 'thread', 'done', 'reopen', 'draft')),
  args jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'running', 'ok', 'failed')),
  result jsonb,                     -- emptied after 7 days (it can hold families' emails)
  at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists email_jobs_new on ama_os.email_jobs (id) where status = 'new';
revoke all on ama_os.email_jobs from public;
grant select, insert, update on ama_os.email_jobs to ama_os_app;
grant select, insert, update on ama_os.email_jobs to postgres; -- queued from the database side only; no web request can add one
