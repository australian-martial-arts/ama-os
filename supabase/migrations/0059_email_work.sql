-- 10 Dec 2026 (Mark): Email in AMA OS as a working queue. What each info@ conversation is about (AI tag), who is handling it,
-- done or not, private team notes, email templates (used only after Mark approves each one), and a timer that keeps the
-- "waiting for a reply" count fresh. Nothing here sends an email; every reply is still a person pressing Send.
create table if not exists ama_os.email_threads (
  id text primary key,                 -- Gmail thread id
  subject text not null default '',
  from_addr text not null default '',  -- the family / sender (not info@)
  from_name text not null default '',
  snippet text not null default '',
  n int not null default 0,            -- messages in the conversation
  last_at timestamptz,
  last_in boolean not null default false, -- the newest message came in (so it is waiting for our reply)
  unread boolean not null default false,
  in_inbox boolean not null default true,
  hist text not null default '',       -- Gmail historyId when last read
  tag text not null default '',        -- cancel, hold, enquiry, billing, classes, events, staff, supplier, spam, other
  tag_n int not null default 0,        -- message count when tagged (re-tagged when the conversation grows)
  summary text not null default '',
  handler text not null default '',
  handler_at timestamptz,
  status text not null default 'open', -- open, done
  done_by text not null default '',
  done_at timestamptz,
  alerted_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists email_threads_wait on ama_os.email_threads (in_inbox, status, last_in, last_at desc);
create index if not exists email_threads_tag on ama_os.email_threads (tag, last_at desc);
create index if not exists email_threads_from on ama_os.email_threads (lower(from_addr));

create table if not exists ama_os.email_notes (
  id bigserial primary key,
  thread_id text not null,
  by text not null,
  text text not null,
  at timestamptz not null default now()
);
create index if not exists email_notes_thread on ama_os.email_notes (thread_id, at);

create table if not exists ama_os.email_templates (
  key text primary key,
  section text not null,
  name text not null,
  subject text not null default '',
  text text not null,
  status text not null default 'draft', -- draft (Mark hasn't approved it yet), approved, off
  ord int not null default 0,
  custom boolean not null default false,
  edited_by text not null default '',
  edited_at timestamptz,
  approved_by text not null default '',
  approved_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into ama_os.email_templates (key, section, name, subject, text, ord) values
('enq_info', 'Enquiries and trials', 'New enquiry: how to start', 'Trying a class at AMA',
'Hi {first},

Thanks so much for getting in touch with Australian Martial Arts.

The best way to start is with a free trial class, so {child} can meet the instructors and see what a class is like. We have classes at [check: which school suits them] for [check: age group].

You can book a trial here: [check: booking link], or reply with a day and time that suits and we''ll book it for you.

Kind regards,
{staff}
Australian Martial Arts', 10),
('enq_trialconfirm', 'Enquiries and trials', 'Trial booked: what to bring', 'Your trial class at AMA',
'Hi {first},

{child} is booked in for a trial class on [check: day, date and time] at our {school} school.

Please arrive about 10 minutes early. Comfortable clothes (a t-shirt and track pants) and a water bottle are all they need. Classes are barefoot.

If anything changes, just reply to this email and we''ll move it for you.

Kind regards,
{staff}
Australian Martial Arts', 20),
('hold_received', 'Holds and cancellations', 'Hold request received', 'Your hold request',
'Hi {first},

Thanks for letting us know. We''ve received your request to put {child}''s membership on hold.

We''ll send you a short form to confirm the dates. Once it''s signed, the hold is set up and payments pause for that time.

Kind regards,
{staff}
Australian Martial Arts', 30),
('cancel_received', 'Holds and cancellations', 'Cancellation request received', 'Your cancellation request',
'Hi {first},

Thanks for letting us know, and we''re sorry to see {child} go.

We''ve received your request. We''ll send you a short form to confirm it. Your membership has a 30-day notice period, so [check: last payment date].

If there''s anything we can do to help {child} keep training, such as a different class time or a hold instead, just reply and we''ll sort it out.

Kind regards,
{staff}
Australian Martial Arts', 40),
('bill_failed', 'Billing', 'Payment didn''t go through', 'Your AMA payment',
'Hi {first},

Just a quick note that your latest payment for {child}''s membership didn''t go through.

Could you please check your card or account details? [check: how they can update them]

If you have any questions, just reply to this email.

Kind regards,
{staff}
Australian Martial Arts', 50),
('class_times', 'Classes and gradings', 'Class times question', 'Class times at {school}',
'Hi {first},

Thanks for your email. Here are the class times for {child} at our {school} school:

[check: class times]

Kind regards,
{staff}
Australian Martial Arts', 60),
('grading_info', 'Classes and gradings', 'Grading question', 'Grading at AMA',
'Hi {first},

Thanks for asking about grading for {child}.

[check: grading date, readiness and anything they need]

Kind regards,
{staff}
Australian Martial Arts', 70),
('events_party', 'Events', 'Party enquiry', 'Martial arts parties at AMA',
'Hi {first},

Thanks for your interest in a martial arts party with us.

[check: dates available, price and what''s included]

Kind regards,
{staff}
Australian Martial Arts', 80),
('general_thanks', 'General', 'Thanks, we''re on it', '',
'Hi {first},

Thanks for your email. We''re looking into this and will get back to you by [check: when].

Kind regards,
{staff}
Australian Martial Arts', 90)
on conflict (key) do nothing;

-- Every 5 minutes: read the info@ inbox, tag new conversations and keep "waiting for a reply" up to date.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosmail', '1-59/5 * * * *', $c$select ama_os.refresh_call('email')$c$);
  end if;
exception when others then raise notice 'email timer not scheduled: %', sqlerrm;
end $$;
