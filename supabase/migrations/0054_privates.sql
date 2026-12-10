-- 10 Dec 2026 (Tate): private lessons move from the hub's sheets (Private instructors, Private availability, Private bookings)
-- into AMA OS's own tables. AMA OS copies the hub's rows in once (then on request by Mark or Tate, adding only what is missing),
-- and from then on every list, booking, availability change, paid/cancelled/no-show and instructor change is saved here.
-- Nothing is texted: the hub's private-lesson texts were never switched on (PV.send false) and stay off until Mark approves them.
create table if not exists ama_os.pv_instructors (
  name        text primary key,
  mobile      text not null default '',
  level       text not null default 'instructor',      -- head | senior | instructor (sets the price)
  schools     text[] not null default '{}',
  active      boolean not null default true,
  added_by    text,
  added_at    timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
revoke all on ama_os.pv_instructors from public;

create table if not exists ama_os.pv_avail (
  id          bigserial primary key,
  inst        text not null,
  month       text not null,                           -- yyyy-mm (an instructor's month is saved as a whole)
  d           date not null,
  from_t      text not null,                           -- HH:MM
  to_t        text not null,
  school      text not null,
  updated_by  text,
  updated_at  timestamptz not null default now()
);
create index if not exists pv_avail_inst_month on ama_os.pv_avail (inst, month);
create index if not exists pv_avail_d on ama_os.pv_avail (d);
revoke all on ama_os.pv_avail from public;

create table if not exists ama_os.pv_bookings (
  id          text primary key,                        -- PLyyMMddHHmmss, as the hub made them
  booked_at   timestamptz,
  booked_by   text not null default '',
  inst        text not null,
  d           date not null,
  start_t     text not null,                           -- HH:MM
  mins        int not null default 45,
  school      text not null default '',
  type        text not null default '',
  family      text not null default '',
  mobile      text not null default '',
  student     text not null default '',
  price       numeric not null default 0,
  till        numeric not null default 0,              -- the part that goes in the AMA till
  status      text not null default 'booked',          -- booked | paid | cancelled | no show
  done_at     timestamptz,
  done_by     text not null default '',
  notes       text not null default '',
  reminded    text not null default '',
  source      text not null default 'amaos',           -- hub (copied from the hub's sheet) | amaos
  touched     boolean not null default false,          -- changed in AMA OS (a copy again from the hub then leaves it alone)
  updated_at  timestamptz not null default now()
);
create index if not exists pv_bookings_d on ama_os.pv_bookings (d);
create index if not exists pv_bookings_inst_d on ama_os.pv_bookings (inst, d);
revoke all on ama_os.pv_bookings from public;
