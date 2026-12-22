-- 22 Dec 2026 (Tate: "put it all in OS, we are trying not to use AMA hub anymore"): the holiday camp moves from the hub's sheets
-- ('Camp bookings', 'Camp checkouts', 'Camp staff', 'Camp roster', 'Camp roster log') into AMA OS's own tables. The engine is
-- supabase/functions/_shared/camp.ts, the public booking calls are amaos-camp.
-- NOTHING CHANGES UNTIL THE SWITCH IS FLIPPED: setting 'camp_native' starts as {"on": false}. While it is off the hub keeps running the
-- camp exactly as today, the 5-minute timer below does nothing, and the tables are only filled by the 'campimport' refresh (a copy of the hub).
-- The tables start EMPTY here: run the import (refresh what 'campimport') when ready; it is safe to run again (it replaces the copy while off).

-- One row per child, every hub column. row_no is the row number the staff screen uses (kids[].row): the hub's sheet row for rows
-- copied from the hub (hub_row), and 100000 upwards for rows AMA OS makes itself.
create sequence if not exists ama_os.camp_bookings_row_seq start with 100000;
create table if not exists ama_os.camp_bookings (
  row_no            int primary key default nextval('ama_os.camp_bookings_row_seq'),
  booking_id        text not null,                      -- 'Booking ID' (HC + MMdd + 5 letters; one booking, many children)
  at                timestamptz,                        -- 'At'
  status            text not null default '',           -- 'Status': paid | held - waiting for payment | cancelled - refund due | refunded | TEST ...
  parent_first      text not null default '',
  parent_last       text not null default '',
  mobile            text not null default '',
  email             text not null default '',
  child             text not null default '',
  age               int,
  member            text not null default '',           -- Yes | No | Not sure
  days              text not null default '',           -- 'Days': yyyy-mm-dd, comma and space separated
  day_count         int,
  price_per_day     numeric,
  total             numeric,
  paid_at           timestamptz,
  payment_ref       text not null default '',           -- Square order id, or 'Cash, taken by ...'
  medical           text not null default '',
  allergies         text not null default '',
  medication        text not null default '',
  pickup_people     text not null default '',
  emergency_contact text not null default '',
  photo_ok          text not null default '',
  heard_about       text not null default '',
  notes             text not null default '',
  trial_offered     text not null default '',           -- text or a date (ISO), as in the hub
  trial_booked      text not null default '',
  instructor_notes  text not null default '',
  follow_up_stage   text not null default '',
  texts             text not null default '',           -- what was sent: '[22 Dec confirm sent, staff alerted, email sent]'
  source            text not null default '',
  topup_ref         text not null default '',           -- 'Top-up ref' (Square order for days added to a paid booking)
  topup_paid_at     timestamptz,                        -- 'Top-up paid at'
  topup_owing       numeric,                            -- 'Top-up owing'
  hub_row           int unique,                         -- the hub sheet row it was copied from (null for AMA OS's own rows)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  updated_by        text not null default ''
);
create index if not exists camp_bookings_id on ama_os.camp_bookings (booking_id);
create index if not exists camp_bookings_status on ama_os.camp_bookings (status);

-- The hub's 'Camp checkouts': a family that started the booking form. Not a booking (takes no place) until Square shows it paid.
create table if not exists ama_os.camp_checkouts (
  booking_id   text primary key,
  at           timestamptz not null default now(),
  status       text not null default 'checkout',        -- checkout | booked | not paid - closed
  parent       text not null default '',
  mobile       text not null default '',
  total        numeric,
  order_id     text not null default '',
  link         text not null default '',
  rows         jsonb not null default '[]',             -- the booking rows, an array of arrays in the hub's column order (as the hub keeps them)
  reminded     text not null default '',
  done_at      timestamptz,
  hub_row      int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists camp_checkouts_status on ama_os.camp_checkouts (status);

-- The hub's 'Camp staff': the days each staff member said they can work.
create table if not exists ama_os.camp_staff_avail (
  emp_id     int not null,
  name       text not null default '',
  ymd        date not null,
  available  text not null default 'Yes',
  updated_at timestamptz not null default now(),
  primary key (emp_id, ymd)
);
-- The hub's 'Camp roster': who is approved to work each day (locked in for them).
create table if not exists ama_os.camp_roster (
  emp_id      int not null,
  name        text not null default '',
  ymd         date not null,
  approved_by text not null default '',
  at          timestamptz not null default now(),
  primary key (emp_id, ymd)
);
-- The hub's 'Camp roster log': every roster change, and the staff text it would send (staff texts stay off).
create table if not exists ama_os.camp_roster_log (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  by_name text not null default '',
  change  text not null default '',
  staff   text not null default '',
  ymd     text not null default '',
  other   text not null default '',
  mobile  text not null default '',
  text    text not null default '',
  sent    text not null default '',
  hub_row int unique
);

grant select, insert, update, delete on ama_os.camp_bookings, ama_os.camp_checkouts, ama_os.camp_staff_avail, ama_os.camp_roster, ama_os.camp_roster_log to ama_os_app;
grant usage, select, update on sequence ama_os.camp_bookings_row_seq, ama_os.camp_roster_log_id_seq to ama_os_app; -- update: campimport moves the row counter past the hub's rows (setval)

-- The switch. OFF: the hub runs the camp. ON: AMA OS runs it (see camp.ts for the flip steps).
insert into ama_os.settings (key, value, set_by) values ('camp_native', '{"on": false}', 'Tate (camp move, 22 Dec 2026)') on conflict (key) do nothing;

-- Camp timer: paid checks (Square), paid checkouts into bookings, the unpaid-checkout reminder and the day-before reminder.
-- Does nothing at all while camp_native is off (camp.ts campTick).
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaoscamptick', '1-59/5 * * * *', $c$select ama_os.refresh_call('camptick')$c$);
  end if;
exception when others then raise notice 'camptick timer not scheduled: %', sqlerrm;
end $$;
