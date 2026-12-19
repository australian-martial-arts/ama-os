-- 19 Dec 2026 (Tate: "move everything from the hub to AMA OS for bday parties"). AMA OS becomes the master for birthday parties:
-- the parties, staff party availability, suppliers and each staff member's availability link live here. Loaded once from the hub's
-- copy (ama_os.mirror); parties the hub's own booking page still creates are pulled in by _shared/party.ts until that page is switched
-- off, and AMA OS keeps writing every change back to the hub's "Parties" tab (outbox) so the hub copy stays in step meanwhile.
create table if not exists ama_os.parties (
  id text primary key,
  created_at timestamptz not null default now(),
  stage text not null default 'New enquiry',
  parent text not null default '', mobile text not null default '', email text not null default '',
  child text not null default '', turning text not null default '',
  ymd date, school text not null default '', start_hm text not null default '', end_hm text not null default '',
  kids int, upgrades text not null default '', total numeric, deposit text not null default 'Not paid', balance text not null default 'Not paid',
  hold_until timestamptz, host text not null default '', assistants text not null default '',
  contact_id text not null default '', opp_id text not null default '',
  checklist jsonb not null default '{}', notes text not null default '', source text not null default '', extras jsonb not null default '{}',
  updated_at timestamptz not null default now(), updated_by text not null default '', hub_row int
);
create index if not exists parties_ymd on ama_os.parties (ymd);
create table if not exists ama_os.party_avail (
  emp_id int not null, name text not null default '', ymd date not null, school text not null, period text not null,
  yes boolean not null default false, saved_at timestamptz not null default now(),
  primary key (emp_id, ymd, school, period)
);
create table if not exists ama_os.party_suppliers (
  id serial primary key, type text not null default '', name text not null, contact text not null default '', phone text not null default '',
  email text not null default '', link text not null default '', order_by int, notes text not null default '', active boolean not null default true, hub_row int,
  updated_at timestamptz not null default now()
);
create table if not exists ama_os.party_staff_tokens (token text primary key, emp_id int not null unique, created_at timestamptz not null default now());
grant select, insert, update, delete on ama_os.parties, ama_os.party_avail, ama_os.party_suppliers, ama_os.party_staff_tokens to ama_os_app;
grant usage, select on sequence ama_os.party_suppliers_id_seq to ama_os_app;

-- the hub's copy, once
insert into ama_os.parties (id, created_at, stage, parent, mobile, email, child, turning, ymd, school, start_hm, end_hm, kids, upgrades, total, deposit, balance,
  hold_until, host, assistants, contact_id, opp_id, checklist, notes, source, extras, updated_at, updated_by, hub_row)
select d->>'Id',
  coalesce(nullif(d->>'Created', '')::timestamptz, now()), coalesce(nullif(d->>'Stage', ''), 'New enquiry'),
  coalesce(d->>'Parent', ''),
  case when regexp_replace(coalesce(d->>'Mobile', ''), '\D', '', 'g') ~ '^4\d{8}$' then '0' || regexp_replace(d->>'Mobile', '\D', '', 'g') else regexp_replace(coalesce(d->>'Mobile', ''), '\D', '', 'g') end,
  coalesce(d->>'Email', ''), coalesce(d->>'Child', ''), coalesce(d->>'Turning', ''),
  case when replace(coalesce(d->>'Date', ''), '''', '') ~ '^\d{4}-\d\d-\d\d' then left(replace(d->>'Date', '''', ''), 10)::date end,
  coalesce(d->>'School', ''), coalesce(substring(d->>'Start' from '(\d{1,2}:\d\d)'), ''), coalesce(substring(d->>'End' from '(\d{1,2}:\d\d)'), ''),
  case when coalesce(d->>'Kids', '') ~ '^\d+$' then (d->>'Kids')::int end, coalesce(d->>'Upgrades', ''),
  case when coalesce(d->>'Total', '') ~ '^\d+(\.\d+)?$' then (d->>'Total')::numeric end,
  coalesce(nullif(d->>'Deposit', ''), 'Not paid'), coalesce(nullif(d->>'Balance', ''), 'Not paid'),
  case when coalesce(d->>'Hold until', '') ~ '^\d{4}-' then (d->>'Hold until')::timestamptz end,
  coalesce(d->>'Host', ''), coalesce(d->>'Assistants', ''), coalesce(d->>'Contact ID', ''), coalesce(d->>'Opportunity ID', ''),
  case when coalesce(d->>'Checklist', '') like '{%' then (d->>'Checklist')::jsonb else '{}'::jsonb end,
  coalesce(d->>'Notes', ''), coalesce(d->>'Source', ''),
  case when coalesce(d->>'Extras', '') like '{%' then (d->>'Extras')::jsonb else '{}'::jsonb end,
  coalesce(nullif(d->>'Updated', '')::timestamptz, now()), coalesce(d->>'Updated by', ''),
  nullif(regexp_replace(key, '\D', '', 'g'), '')::int
from (select key, data as d from ama_os.mirror where source = 'Parties' and coalesce(data->>'Id', '') <> '') m
on conflict (id) do nothing;

insert into ama_os.party_suppliers (type, name, contact, phone, email, link, order_by, notes, active, hub_row)
select coalesce(d->>'Type', ''), d->>'Name', coalesce(d->>'Contact', ''), coalesce(d->>'Phone', ''), coalesce(d->>'Email', ''), coalesce(d->>'Link', ''),
  case when coalesce(d->>'Order by (days before)', '') ~ '^\d+$' then (d->>'Order by (days before)')::int end, coalesce(d->>'Notes', ''),
  coalesce(d->>'Active', 'true') <> 'false', nullif(regexp_replace(key, '\D', '', 'g'), '')::int
from (select key, data as d from ama_os.mirror where source = 'Party suppliers' and coalesce(data->>'Name', '') <> '') m
where not exists (select 1 from ama_os.party_suppliers);

insert into ama_os.party_avail (emp_id, name, ymd, school, period, yes, saved_at)
select (d->>'Deputy ID')::int, coalesce(d->>'Name', ''), left(replace(d->>'Date', '''', ''), 10)::date, d->>'School', d->>'Period',
  coalesce(d->>'Available', '') in ('true', 'TRUE', 'Yes'), coalesce(nullif(d->>'Saved', '')::timestamptz, now())
from (select data as d from ama_os.mirror where source = 'Party availability') m
where coalesce(d->>'Deputy ID', '') ~ '^\d+$' and replace(coalesce(d->>'Date', ''), '''', '') ~ '^\d{4}-\d\d-\d\d' and coalesce(d->>'School', '') <> '' and coalesce(d->>'Period', '') <> ''
on conflict do nothing;

insert into ama_os.settings (key, value, set_by)
select 'party_paylink', coalesce((data->>'Ticks')::jsonb->>'v', ''), 'hub copy' from ama_os.mirror where source = 'My work ticks' and data->>'Name' = 'setting:party_paylink'
on conflict (key) do nothing;
insert into ama_os.settings (key, value, set_by) values ('party_auto', 'off', 'Tate (hub had these off for Mark)') on conflict (key) do nothing;
