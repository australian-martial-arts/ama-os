-- 10 Dec 2026 (Mark): Email, faster and quieter. The family each email is from (shown on the list), who is replying right now,
-- starred, and a pre-written suggested reply for emails waiting for an answer.
alter table ama_os.email_threads add column if not exists starred boolean not null default false;
alter table ama_os.email_threads add column if not exists fam_checked boolean not null default false;
alter table ama_os.email_threads add column if not exists fam_name text not null default '';
alter table ama_os.email_threads add column if not exists fam_label text not null default '';
alter table ama_os.email_threads add column if not exists fam_key text not null default '';
alter table ama_os.email_threads add column if not exists replying_by text not null default '';
alter table ama_os.email_threads add column if not exists replying_at timestamptz;
create index if not exists email_threads_inbox on ama_os.email_threads (in_inbox, last_at desc);
