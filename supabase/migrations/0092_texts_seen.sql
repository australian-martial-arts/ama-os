-- 15 Dec 2026 (Mark: texts like the best SMS systems): AMA OS's own read state for each text conversation, like Quo and Front.
-- seen_at: when someone last opened it in AMA OS (null = never; GHL's unread count is used until then). "Mark as unread" clears it.
alter table ama_os.sms_threads add column if not exists seen_at timestamptz;
alter table ama_os.sms_threads add column if not exists seen_by text not null default '';
