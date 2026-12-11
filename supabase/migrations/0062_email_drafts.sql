-- 10 Dec 2026 (Mark): email drafts in AMA OS. Saved as you type (also as a Gmail draft in info@), shown under Drafts with who started
-- each one, reopened when you go back to the email, and removed once sent or discarded.
create table if not exists ama_os.email_drafts (
  id bigserial primary key,
  gmail_id text not null default '',
  thread_id text not null default '',
  by text not null,
  to_addr text not null default '',
  cc text not null default '',
  subject text not null default '',
  body text not null default '',
  in_reply_to text not null default '',
  refs text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists email_drafts_thread on ama_os.email_drafts (thread_id);
