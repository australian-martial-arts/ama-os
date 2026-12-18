-- 18 Dec 2026 (Tate: "add spam filter and spam button on sms thing"): a Spam box in Texts.
-- A conversation marked spam (by a person or the spam filter) leaves every other box; "Not spam" puts it back and the filter
-- never flags it again. Senders marked spam by a person are remembered, so their next message goes straight to Spam.
alter table ama_os.sms_threads add column if not exists spam_by text not null default '';
alter table ama_os.sms_threads add column if not exists spam_at timestamptz;
alter table ama_os.sms_threads add column if not exists spam_why text not null default '';
alter table ama_os.sms_threads add column if not exists spam_ok boolean not null default false;
create table if not exists ama_os.sms_spam_senders (
  key      text primary key,          -- p:<last 9 digits of the mobile> or c:<GHL contact id>
  by_name  text,
  at       timestamptz not null default now()
);
