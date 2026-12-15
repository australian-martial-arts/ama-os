-- 15 Dec 2026 (Tate: "build out a section in the texts for meta messages from insta and facebook from ghl").
-- Texts also keeps the Facebook Messenger and Instagram direct messages GHL holds (comments are left out). Each message says
-- which channel it came on; each conversation knows which social channels it has and when the person last wrote on each, because
-- Meta only lets a business reply within 24 hours of the person's last message. social_done: the conversation has been read
-- again since this change, so its older Facebook and Instagram messages are in (a background pass, newest first).
alter table ama_os.sms_messages add column if not exists channel text not null default 'sms';   -- sms, fb, ig
alter table ama_os.sms_threads add column if not exists social text not null default '';         -- '', 'fb', 'ig' or 'fb,ig'
alter table ama_os.sms_threads add column if not exists last_channel text not null default 'sms';
alter table ama_os.sms_threads add column if not exists fb_in_at timestamptz;
alter table ama_os.sms_threads add column if not exists ig_in_at timestamptz;
alter table ama_os.sms_threads add column if not exists social_done boolean not null default false;
create index if not exists sms_threads_social on ama_os.sms_threads (last_at desc) where social <> '';
create index if not exists sms_threads_social_todo on ama_os.sms_threads (conv_at desc) where not social_done;
