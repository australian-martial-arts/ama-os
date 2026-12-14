-- 14 Dec 2026 (Mark: "look at what mailchimp does, and make sure we are set up to do something similar"): Family emails reports and
-- unsubscribes. Each email AMA OS sends carries its own signed code (which send, which family on it), so opens, link clicks and
-- unsubscribes can be counted per send and per school. Unsubscribed families are skipped on every later family email.
create table if not exists ama_os.mail_events (
  id bigserial primary key,
  job text not null,                 -- the send (FM...)
  n int not null,                    -- the family's place on that send
  kind text not null,                -- open, click, unsub
  link int,                          -- for a click: which link in that email
  ua text not null default '',
  at timestamptz not null default now()
);
create index if not exists mail_events_job on ama_os.mail_events (job, kind);
revoke all on ama_os.mail_events from public;

create table if not exists ama_os.mail_suppress (
  email text primary key,            -- lower case
  cid text not null default '',      -- GHL contact
  why text not null default '',      -- unsubscribed (from the link), or added by staff
  job text not null default '',
  by text not null default '',
  at timestamptz not null default now()
);
revoke all on ama_os.mail_suppress from public;
