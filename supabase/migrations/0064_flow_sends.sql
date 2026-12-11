-- 11 Dec 2026 (Mark: "move all things to run natively through the OS"): AMA OS sends the hold (and later cancellation and
-- membership change) texts and emails itself. Each message is worked out from what changed on the record, wherever the change was
-- made (AMA OS, the hub, a text reply, the signing page), and recorded here once, so nothing is sent twice.
-- While the hub still owns a flow (ama_os.automations owner 'hub', or the master switch off), AMA OS only records what it WOULD
-- send ('would send'), so its wording and timing can be checked against the hub's real sends before the switch.
create table if not exists ama_os.flow_sends (
  key        text primary key,                 -- e.g. hold:H1234:link
  flow       text not null,                    -- holds | cancels | changes
  record_id  text not null,
  kind       text not null,                    -- ask, link, decided, declined, signed, care-start ...
  channel    text not null,                    -- sms | email | staff
  to_who     text not null default '',
  subject    text not null default '',
  body       text not null default '',
  status     text not null,                    -- sent | would send | failed | skipped | queued
  result     text not null default '',
  tries      int  not null default 1,
  at         timestamptz not null default now()
);
create index if not exists flow_sends_rec on ama_os.flow_sends (flow, record_id);
create index if not exists flow_sends_at on ama_os.flow_sends (at desc);

-- Staff texts wait for the person's next Deputy shift (hub staffTell_ / staffQueue_).
create table if not exists ama_os.staff_queue (
  id       bigserial primary key,
  send_key text not null,
  name     text not null,
  mobile   text not null,
  body     text not null,
  due_at   timestamptz not null,
  at       timestamptz not null default now(),
  sent_at  timestamptz,
  result   text not null default ''
);
create index if not exists staff_queue_due on ama_os.staff_queue (due_at) where sent_at is null;

-- Signed agreements made by AMA OS's own signing page (the PDF lives in the private bucket amaos-agreements).
create table if not exists ama_os.signatures (
  id         bigserial primary key,
  flow       text not null,
  record_id  text not null,
  name       text not null,
  signed_at  timestamptz not null default now(),
  pdf_path   text not null default '',
  ip         text not null default '',
  ua         text not null default ''
);
create index if not exists signatures_rec on ama_os.signatures (flow, record_id);
-- The link in each sign email: a random token per record (no key in the link that could open another family's record).
create table if not exists ama_os.sign_links (
  token      text primary key,
  flow       text not null,
  record_id  text not null,
  created_at timestamptz not null default now()
);
create index if not exists sign_links_rec on ama_os.sign_links (flow, record_id);

update ama_os.automations set name = 'Holds: every text and email', what = 'SMS + email: sign links, signed copies, care texts, and texts to Mark, Sarah and staff'
  where key = 'hold_care';
update ama_os.automations set name = 'Cancellations: every text and email', what = 'SMS + email: sign links, signed copies, early stop dates, care texts, and texts to Mark, Sarah and staff'
  where key = 'cancel_care';
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('change_texts', 'Membership changes: every text and email', 'SMS + email', 'mcStart_')
on conflict (key) do nothing;

revoke all on ama_os.flow_sends, ama_os.staff_queue, ama_os.signatures, ama_os.sign_links from public;
