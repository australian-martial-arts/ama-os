-- 18 Dec 2026 (Tate): an email counts as answered when AMA replied somewhere else (GHL email or text, a call back, a new Gmail email).
alter table ama_os.email_threads add column if not exists ext_reply_at timestamptz;
alter table ama_os.email_threads add column if not exists ext_reply_via text not null default '';
alter table ama_os.email_threads add column if not exists ext_reply_by text not null default '';
alter table ama_os.email_threads add column if not exists ext_checked_at timestamptz;
