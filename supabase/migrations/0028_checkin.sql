-- 8 Dec 2026 (Tate): class check-in tablets (replacing EFC's check-in), built from the Toolkit mock-up.
-- A tablet is connected with a 6-digit code made in AMA OS (Testing > Check-in tablets) and then keeps a device key (only its hash
-- is stored here). Each school starts in practice mode: sign-ins are recorded here only. With efc_on (an admin, after Mark's OK),
-- each sign-in is also booked into the EFC class and marked present, the same way Live attendance adds a student.
create table if not exists ama_os.checkin_devices (
  id          uuid primary key default gen_random_uuid(),
  school      text not null,
  name        text not null default '',
  token_hash  text not null unique,
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  last_seen   timestamptz,
  revoked_at  timestamptz,
  revoked_by  text
);
create table if not exists ama_os.checkin_codes (
  code_hash   text primary key,
  school      text not null,
  name        text not null default '',
  created_by  text not null default '',
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create table if not exists ama_os.checkin_signins (
  id          bigserial primary key,
  school      text not null,
  ymd         date not null,
  session_id  text not null,
  class_name  text not null default '',
  class_start text not null default '',
  member_id   text not null,
  student     text not null default '',
  device_id   uuid,
  by_staff    text,                       -- signed in by a staff member (PIN) rather than the student
  at          timestamptz not null default now(),
  efc_result  text,                       -- what EFC said, when EFC booking is on (null in practice mode)
  efc_ok      boolean,
  removed_at  timestamptz,
  removed_by  text
);
create index if not exists checkin_signins_day on ama_os.checkin_signins (school, ymd);
create unique index if not exists checkin_signins_once on ama_os.checkin_signins (ymd, session_id, member_id) where removed_at is null;
create table if not exists ama_os.checkin_settings (
  school          text primary key,
  efc_on          boolean not null default false,
  staff_pin_hash  text,
  updated_by      text,
  updated_at      timestamptz not null default now()
);
revoke all on ama_os.checkin_devices, ama_os.checkin_codes, ama_os.checkin_signins, ama_os.checkin_settings from public;
