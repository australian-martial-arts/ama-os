-- 29 Dec 2026 (Tate: "some of the emails have been replied to but are in unread ... make it work like gmail works with reading emails")
-- email_threads.hand_unread: someone pressed "Mark as unread", so an answered email stays unread until it is next opened (Gmail does the same).
alter table ama_os.email_threads add column if not exists hand_unread boolean not null default false;
-- EFC's API can't mark a message read, so AMA OS keeps what has been opened or answered for the EFC and GHL emails it shows (shared by everyone, like info@).
create table if not exists ama_os.efc_mail_seen (
  key text primary key,            -- school|conversation id (school "GHL" for GHL's emails)
  seen_at timestamptz,             -- read up to here; anything newer is unread again
  checked_at timestamptz,          -- last looked for a reply sent from EFC itself
  forced boolean not null default false, -- "Mark as unread" pressed
  by text not null default ''
);
revoke all on ama_os.efc_mail_seen from public;
