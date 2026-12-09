-- 9 Dec 2026 (Tate): the AMA Member Hub in AMA OS (the family app at /member, run by amaos-member) and its admin screen.
-- Families sign in with their own login, kept here (not Supabase Auth, which staff and the Toolkit share): a one-time code
-- for the family's mobile, then a device key (only its hash is stored). Codes are made by staff in AMA OS and given in person;
-- texting a code to the family stays off until Mark approves the wording (mh_settings.send_codes).
-- Nothing in this migration sends anything to families.

create table if not exists ama_os.mh_settings (
  id          int primary key default 1 check (id = 1),
  is_open     boolean not null default false,  -- families can sign in (off = staff preview only)
  send_codes  boolean not null default false,  -- text sign-in codes to families (off until Mark approves the text)
  game        jsonb not null default '{}'::jsonb,
  updated_by  text,
  updated_at  timestamptz not null default now()
);
insert into ama_os.mh_settings (id) values (1) on conflict do nothing;

create table if not exists ama_os.mh_codes (
  code_hash   text primary key,
  fam_key     text not null,                   -- last 9 digits of the family's mobile (as AMA Stars)
  family      text not null default '',
  created_by  text not null,
  expires_at  timestamptz not null,
  used_at     timestamptz
);

create table if not exists ama_os.mh_sessions (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  fam_key     text not null,
  family      text not null default '',
  via         text not null default 'code',    -- code | staff (a staff member viewing as the family; read-only)
  staff       text,
  device      text not null default '',
  created_at  timestamptz not null default now(),
  last_seen   timestamptz,
  revoked_at  timestamptz,
  revoked_by  text
);
create index if not exists mh_sessions_fam on ama_os.mh_sessions (fam_key) where revoked_at is null;

-- what a child did in real life or in the Member Hub that opens parts of the game (one row per thing, never twice)
create table if not exists ama_os.mh_events (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  member_id   text not null,
  fam_key     text not null,
  kind        text not null,                   -- video (watched their grading video) | practice (sent a practice video) | grade (new belt) | streak | referral
  ref         text not null unique,
  data        jsonb not null default '{}'::jsonb
);
create index if not exists mh_events_member on ama_os.mh_events (member_id, at desc);

-- each child's game: coins, best results, outfits, the belt and class count it last saw
create table if not exists ama_os.mh_game (
  member_id   text primary key,
  fam_key     text not null,
  state       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- grading (belt) videos staff add for each programme and belt; families watch them in the Member Hub
create table if not exists ama_os.mh_belt_videos (
  id          bigserial primary key,
  programme   text not null,
  belt        text not null,
  title       text not null default '',
  url         text not null,
  notes       text not null default '',
  updated_by  text,
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (programme, belt)
);

-- practice videos families send from the Member Hub; staff watch and reply in AMA OS
create table if not exists ama_os.mh_practice (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  member_id   text not null,
  fam_key     text not null,
  student     text not null default '',
  school      text not null default '',
  belt        text not null default '',
  path        text not null,                   -- in the private storage bucket amaos-member-videos
  note        text not null default '',
  status      text not null default 'new',     -- new | seen | archived
  feedback    text not null default '',
  by_who      text,
  seen_at     timestamptz
);
create index if not exists mh_practice_new on ama_os.mh_practice (status, at desc);

revoke all on ama_os.mh_settings, ama_os.mh_codes, ama_os.mh_sessions, ama_os.mh_events, ama_os.mh_game, ama_os.mh_belt_videos, ama_os.mh_practice from public;
