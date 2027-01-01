-- 2 Jan 2027 (Tate): one more job Claude can queue (_shared/emailjobs.ts): "payments" re-reads one family's memberships from EFC, students who
-- have left included, so a breakdown is worked out from what EFC has now. EFC is only read.
alter table ama_os.email_jobs drop constraint if exists email_jobs_op_check;
alter table ama_os.email_jobs add constraint email_jobs_op_check check (op in ('unread', 'thread', 'done', 'reopen', 'draft', 'payments'));
