-- 11 Dec 2026 (Mark): "all staff texts should become push notifications through the OS, relevant to only the people we want".
-- Who gets each staff alert. people: first names; logger: also the staff member who logged the record.
-- Someone with no AMA OS alerts set up on any device gets a text instead (so nothing is missed).
create table if not exists ama_os.alert_routes (
  kind    text primary key,
  flow    text not null,
  label   text not null,
  people  text[] not null default '{}',
  logger  boolean not null default false,
  ord     int not null default 0,
  set_by  text,
  set_at  timestamptz not null default now()
);
insert into ama_os.alert_routes (kind, flow, label, people, logger, ord) values
  ('hold_ask',      'holds', 'A hold outside the terms needs approving', '{mark,sarah}', false, 1),
  ('hold_others',   'holds', 'A hold was approved: let the other approvers know', '{mark,sarah}', false, 2),
  ('hold_staff',    'holds', 'A hold was approved, declined or signed: let staff know', '{}', true, 3),
  ('hold_call',     'holds', 'A hold was declined: who calls the family', '{sarah}', false, 4)
on conflict (kind) do nothing;
revoke all on ama_os.alert_routes from public;

-- The reminder to sign, 3 days after the link (Mark said yes to the idea on 11 Dec; off until he OKs the wording).
insert into ama_os.settings (key, value, set_by) values ('hold_remind', 'off', 'system') on conflict (key) do nothing;

-- Staff alerts waiting for a shift keep their title and screen link (they go as AMA OS alerts first).
alter table ama_os.staff_queue add column if not exists title text not null default 'AMA';
alter table ama_os.staff_queue add column if not exists url text not null default '/';
alter table ama_os.staff_queue add column if not exists sms text not null default '';
