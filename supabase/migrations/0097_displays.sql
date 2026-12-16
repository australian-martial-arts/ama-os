-- 15 Dec 2026 (Tate: "move it all into AMA OS", "also the tv too"): the dojang TV and the tablet slideshow, run by AMA OS.
-- The same model as the Toolkit's TV display (tv-setup.sql, tv_* tables), so slides, parties and settings carry over as they are:
-- display 'tv' (the dojang TV, landscape) and 'tablet' (the check-in tablets, upright). AMA OS's own tables; the Toolkit's are
-- only read once, by the import in amaos-display (service key, read-only), and never written.
-- Media: imported slides keep pointing at the Toolkit's public "tv" files; new uploads go to AMA OS's own public bucket
-- "amaos-display" under a/ (made by amaos-display the first time it is needed).

create table if not exists ama_os.disp_settings (
  id            int primary key check (id in (1, 2)),
  display       text not null unique check ((id = 1 and display = 'tv') or (id = 2 and display = 'tablet')),
  screen_code   text not null default upper(substr(md5(random()::text), 1, 6)) check (screen_code ~ '^[A-Z0-9]{4,12}$'),
  seconds       int not null default 10 check (seconds between 3 and 600),
  show_clock    boolean not null default true,
  show_logo     boolean not null default true,
  banner        text,
  signin_idle   int not null default 60 check (signin_idle between 10 and 900),   -- tablets: no taps on check-in for this long, then the slides
  signin_url    text,                                    -- kept for the editor (AMA OS tablets' main page is always AMA OS check-in)
  signin_open   text not null default 'frame',
  kiosk_port    int not null default 8080 check (kiosk_port between 1 and 65535),
  kiosk_key     text,
  battery_warn  int not null default 25 check (battery_warn between 0 and 100),
  party_qr_url  text check (party_qr_url is null or (party_qr_url ~* '^https?://\S+$' and length(party_qr_url) <= 1000)),
  party_qr_text text,
  shuffle       boolean not null default false,
  only_slide    uuid,
  only_until    timestamptz,
  only_at       timestamptz,
  reload_at     timestamptz,
  quiet_on      boolean not null default false,
  quiet_from    time not null default '21:00',
  quiet_to      time not null default '07:00',
  quiet_style   text not null default 'logo' check (quiet_style in ('black', 'logo')),
  quiet_days    jsonb,
  offs          jsonb not null default '[]'::jsonb,
  blackout      boolean not null default false,
  blackout_at   timestamptz,
  remote_until  timestamptz,
  remote_seq    bigint not null default 0,
  remote_cmd    jsonb,
  remote_at     timestamptz,
  updated_at    timestamptz not null default now()
);
create unique index if not exists disp_settings_code on ama_os.disp_settings (screen_code);
insert into ama_os.disp_settings (id, display, banner) values (1, 'tv', ''), (2, 'tablet', '') on conflict (id) do nothing;

create table if not exists ama_os.disp_locations (
  slug       text primary key check (slug ~ '^[a-z0-9-]{2,30}$'),
  name       text not null,
  position   int not null default 0,
  hours      jsonb,
  signin_url text
);
insert into ama_os.disp_locations (slug, name, position) values
  ('marrickville', 'Marrickville', 1), ('sydenham', 'Sydenham', 2), ('concord', 'Concord', 3), ('auburn', 'Auburn', 4), ('sylvania', 'Sylvania', 5)
  on conflict (slug) do nothing;

create table if not exists ama_os.disp_slides (
  id          uuid primary key default gen_random_uuid(),
  display     text not null default 'tv' check (display in ('tv', 'tablet')),
  kind        text not null check (kind in ('photo', 'video', 'text', 'live', 'countdown', 'qr')),
  title       text,
  body        text,
  media_path  text,
  theme       text not null default 'green' check (theme in ('green', 'dark', 'gold', 'light', 'party')),
  live_kind   text check (live_kind in ('next_grading', 'events', 'month', 'birthdays', 'gradings')),
  seconds     int check (seconds is null or seconds between 3 and 600),
  position    int not null default 0,
  enabled     boolean not null default true,
  party       boolean not null default false,
  starts_on   date,
  ends_on     date,
  event_on    date,
  count_to    text,
  link        text,
  linked      uuid,
  show_from   time,
  show_to     time,
  show_days   int[],
  locations   text[],
  src         text unique,             -- the Toolkit slide it was imported from
  created_by  text,
  updated_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists disp_slides_pos on ama_os.disp_slides (display, position);

create table if not exists ama_os.disp_party_bookings (
  id          uuid primary key default gen_random_uuid(),
  slide_id    uuid not null references ama_os.disp_slides on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null check (ends_at > starts_at),
  src         text unique,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists disp_party_bookings_time on ama_os.disp_party_bookings (starts_at);

create table if not exists ama_os.disp_screens (
  screen_id      text primary key,
  display        text not null default 'tv',
  name           text,
  location       text references ama_os.disp_locations (slug) on update cascade on delete set null,
  device_id      bigint,                -- a check-in tablet (ama_os.checkin_devices)
  last_seen      timestamptz not null default now(),
  first_seen     timestamptz not null default now(),
  started_at     timestamptz,
  loaded_at      timestamptz,
  showing        text,
  details        jsonb not null default '{}'::jsonb,
  loads          jsonb not null default '{}'::jsonb,
  blackout       boolean not null default false,
  blackout_at    timestamptz,
  override_at    timestamptz,
  override_until timestamptz,
  ident_at       timestamptz,
  home_url       text,                  -- kept for the editor's per-tablet home page
  home_until     timestamptz
);

create table if not exists ama_os.disp_poster_templates (
  id                uuid primary key default gen_random_uuid(),
  title             text not null,
  image_path        text not null,
  settings          jsonb not null,
  tablet_image_path text,
  tablet_settings   jsonb,
  position          int not null default 0,
  src               text unique,
  created_by        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists ama_os.disp_events (
  id          uuid primary key default gen_random_uuid(),
  starts_on   date not null,
  ends_on     date check (ends_on is null or ends_on >= starts_on),
  title       text not null,
  note        text,
  src         text unique,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists ama_os.disp_months (
  month  date primary key check (extract(day from month) = 1),
  theme  text not null
);

create table if not exists ama_os.disp_staff_code (
  id           int primary key default 1 check (id = 1),
  code_hash    text,
  updated_at   timestamptz not null default now(),
  updated_by   text,
  fails        int not null default 0,
  fails_since  timestamptz,
  locked_until timestamptz
);
insert into ama_os.disp_staff_code (id) values (1) on conflict (id) do nothing;

-- Stamps (as the Toolkit's tv_stamp / tv_settings_stamp / tv_takeover_stamp). Who: set by amaos-display (set_config 'amaos.who').
create or replace function ama_os.disp_slide_stamp() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, nullif(current_setting('amaos.who', true), ''));
    if new.position is null or new.position = 0 then select coalesce(max(position), 0) + 1 into new.position from ama_os.disp_slides; end if;
  end if;
  new.updated_by := coalesce(nullif(current_setting('amaos.who', true), ''), new.updated_by);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists disp_slide_stamp on ama_os.disp_slides;
create trigger disp_slide_stamp before insert or update on ama_os.disp_slides for each row execute function ama_os.disp_slide_stamp();

create or replace function ama_os.disp_settings_stamp() returns trigger language plpgsql as $$
begin
  if new.remote_seq is distinct from old.remote_seq and (to_jsonb(new) - 'remote_seq' - 'remote_cmd' - 'remote_at' - 'remote_until' - 'blackout' - 'blackout_at')
     = (to_jsonb(old) - 'remote_seq' - 'remote_cmd' - 'remote_at' - 'remote_until' - 'blackout' - 'blackout_at') and new.blackout = old.blackout then return new; end if;
  new.updated_at := now(); new.screen_code := upper(new.screen_code);
  if new.reload_at is distinct from old.reload_at and new.reload_at is not null then new.reload_at := now(); end if;
  if new.blackout and not coalesce(old.blackout, false) then new.blackout_at := now(); end if;
  if new.only_slide is not null and new.only_slide is distinct from old.only_slide then new.only_at := now(); end if;
  return new;
end $$;
drop trigger if exists disp_settings_stamp on ama_os.disp_settings;
create trigger disp_settings_stamp before update on ama_os.disp_settings for each row execute function ama_os.disp_settings_stamp();

create or replace function ama_os.disp_touch() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(new.created_by, nullif(current_setting('amaos.who', true), '')); end if;
  new.updated_at := now(); return new;
end $$;
drop trigger if exists disp_touch on ama_os.disp_party_bookings;
create trigger disp_touch before insert or update on ama_os.disp_party_bookings for each row execute function ama_os.disp_touch();
drop trigger if exists disp_touch on ama_os.disp_poster_templates;
create trigger disp_touch before insert or update on ama_os.disp_poster_templates for each row execute function ama_os.disp_touch();
drop trigger if exists disp_touch on ama_os.disp_events;
create trigger disp_touch before insert or update on ama_os.disp_events for each row execute function ama_os.disp_touch();
