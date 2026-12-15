-- 15 Dec 2026 (Mark: "an SMS feature ... see the entire SMS history (import GHL) here and have it set as its own system", like Email).
-- Texts in AMA OS: every GHL text conversation and message copied here (the whole history, then kept in step every 2 minutes),
-- with AMA OS's own working state on top: done or not, who is handling it, private team notes. GHL still sends every text
-- (AMA's number, delivery, STOP opt-outs) and still owns its automatic texts; AMA OS only shows them.
create table if not exists ama_os.sms_threads (
  id text primary key,                  -- GHL conversation id
  contact_id text not null default '',
  name text not null default '',
  phone text not null default '',
  n int not null default 0,             -- texts in the conversation
  last_at timestamptz,                  -- newest text (either way)
  last_in boolean not null default false, -- the newest text came from the family (so it is waiting for our reply)
  last_body text not null default '',
  last_auto boolean not null default false, -- the newest text was an automatic one (GHL workflow or campaign)
  unread int not null default 0,        -- GHL's unread count
  conv_at timestamptz,                  -- GHL's last activity on the conversation (any channel), to know what to read again
  synced_at timestamptz,                -- texts read up to conv_at
  full_done boolean not null default false, -- the whole history of this conversation has been read
  handler text not null default '',
  handler_at timestamptz,
  status text not null default 'open',  -- open, done
  done_by text not null default '',
  done_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists sms_threads_last on ama_os.sms_threads (last_at desc nulls last);
create index if not exists sms_threads_wait on ama_os.sms_threads (status, last_in, last_at desc);
create index if not exists sms_threads_contact on ama_os.sms_threads (contact_id);
create index if not exists sms_threads_sync on ama_os.sms_threads (full_done, conv_at desc);

create table if not exists ama_os.sms_messages (
  id text primary key,                  -- GHL message id
  conv_id text not null,
  contact_id text not null default '',
  dir text not null default '',         -- in, out
  body text not null default '',
  at timestamptz not null,
  status text not null default '',      -- GHL delivery status
  source text not null default '',      -- GHL source: app, workflow, campaign, api, ...
  auto boolean not null default false,  -- sent by a GHL automation (not a person)
  user_id text not null default '',     -- the GHL user who sent it, when a person did
  by_name text not null default '',     -- that person's name (or the AMA OS staff member who sent it)
  files jsonb
);
create index if not exists sms_messages_conv on ama_os.sms_messages (conv_id, at);
create index if not exists sms_messages_at on ama_os.sms_messages (at desc);
create index if not exists sms_messages_body on ama_os.sms_messages using gin (to_tsvector('simple', body));

create table if not exists ama_os.sms_notes (
  id bigserial primary key,
  conv_id text not null,
  by_name text not null default '',
  at timestamptz not null default now(),
  text text not null default ''
);
create index if not exists sms_notes_conv on ama_os.sms_notes (conv_id, at);

-- Every 2 minutes: read new texts from GHL (and work through the history import until it is done).
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaostexts', '*/2 * * * *', $c$select ama_os.refresh_call('texts')$c$);
  end if;
exception when others then raise notice 'texts timer not scheduled: %', sqlerrm;
end $$;
