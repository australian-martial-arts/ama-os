-- 23 Dec 2026 (Laurie asked for the Valentine's night; Tate: "why dont we just move it all to ama os" / "yes"):
-- Parents' Night Out bookings run by AMA OS (supabase/functions/_shared/pno.ts, public function amaos-pno).
-- The hub's own PNO booking code (Code.gs PNOPUB) stays on its past Christmas night, so it never touches these bookings:
-- one owner. Each booking is also copied into the hub's 'PNO bookings' tab (hub_outbox) so the hub's PNO screen shows it.

create table if not exists ama_os.pno_nights (
  id          text primary key,              -- e.g. val2027
  date        date not null,
  title       text not null,
  label       text not null,                 -- 'Saturday 13 February'
  day_word    text not null default '',      -- '13th'
  start_lbl   text not null,                 -- '5:00pm'
  end_lbl     text not null,
  price       int  not null default 60,
  cap         int  not null default 40,
  min_age     int  not null default 3,
  max_age     int  not null default 12,
  theme       text not null default '',      -- what the night includes (email)
  dress       text not null default '',      -- 'Red and pink outfits welcome.'
  page_url    text not null,
  hub_event   text not null default '',      -- the night's Id in the hub's 'PNO events' tab
  open        boolean not null default false, -- taking real bookings (Square). Off: the page says "Bookings open soon"
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);

create table if not exists ama_os.pno_bookings (
  row_no      bigserial primary key,
  booking_id  text not null,                 -- PX + MMDD + 5 letters, one per family booking
  night_id    text not null references ama_os.pno_nights(id),
  status      text not null default 'checkout', -- checkout | paid | paid (cash) | paid (comp) | cancelled | not paid - closed | TEST
  parent_first text not null default '', parent_last text not null default '',
  mobile      text not null default '', email text not null default '',
  child       text not null default '', age int, member text not null default '',
  medical     text not null default '', allergies text not null default '',
  collectors  text not null default '', emergency text not null default '',
  heard       text not null default '', notes text not null default '',
  photos      boolean not null default false, marketing boolean not null default false,
  utm         jsonb not null default '{}'::jsonb,
  ref_by      text not null default '',
  price       int not null default 0,
  order_id    text not null default '', link text not null default '',
  paid_at     timestamptz, paid_how text not null default '',
  texts       text not null default '',
  at          timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  text not null default ''
);
create index if not exists pno_bookings_night on ama_os.pno_bookings (night_id, status);
create index if not exists pno_bookings_booking on ama_os.pno_bookings (booking_id);

grant select, insert, update on ama_os.pno_nights, ama_os.pno_bookings to ama_os_app;
grant usage, select on sequence ama_os.pno_bookings_row_no_seq to ama_os_app;

-- The Valentine's night (Laurie's event in the hub, PNMXZJXAZ9). Not open: Mark OKs the page and texts first.
insert into ama_os.pno_nights (id, date, title, label, day_word, start_lbl, end_lbl, price, cap, min_age, max_age, theme, dress, page_url, hub_event, updated_by)
values ('val2027', '2027-02-13', 'Valentine''s Parents'' Night Out', 'Saturday 13 February', '13th', '5:00pm', '8:00pm', 60, 40, 3, 12,
  'martial arts games, Valentine''s challenges and heart craft, and a pizza dinner', 'Red and pink outfits welcome.',
  'https://ama-os.train-ama.com/pno/valentines-2027.html', 'PNMXZJXAZ9', 'Tate (23 Dec 2026)')
on conflict (id) do nothing;

-- Texts and emails to families: only once AMA OS owns this (Mark's OK of the exact wording), and the master 'sending' switch is on.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('pno_texts', 'Parents'' Night Out booking texts and email (AMA OS bookings)', 'SMS + email', 'none: the hub''s PNOPUB is a past night')
on conflict (key) do nothing;

-- Timer: Square paid check, closing unpaid checkouts, the day-before reminder.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaospnotick', '2-59/5 * * * *', $c$select ama_os.refresh_call('pnotick')$c$);
  end if;
exception when others then raise notice 'pnotick timer not scheduled: %', sqlerrm;
end $$;
