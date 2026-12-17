-- 17 Dec 2026 (Tate): snooze a text conversation until a time, or until the family replies.
-- status 'snoozed'; snooze_until null means "until they reply". A family text reopens it; the minute tick wakes timed ones.
alter table ama_os.sms_threads add column if not exists snooze_until timestamptz;
alter table ama_os.sms_threads add column if not exists snooze_by text not null default '';
create index if not exists sms_threads_snoozed on ama_os.sms_threads (snooze_until) where status = 'snoozed';
