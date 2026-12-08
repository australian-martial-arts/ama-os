-- 9 Dec 2026 (Tate): check-in tablets, round 2.
-- rules (on the settings row for school '*'): the tablet rules staff can change in AMA OS (Check-in tablets) instead of in code:
--   closeAfter (minutes after a class starts that check-in closes), staffMinutes, clearAfter / idleAfter (seconds), offlineHours,
--   offlineNames (keep the names list on the tablet for when the internet drops), newHere (show "New here?"), and
--   classes: { "<class name, lower case>": "open" | "booking" | "hidden" } (no entry = automatic: a grading needs booking).
alter table ama_os.checkin_settings add column if not exists rules jsonb not null default '{}'::jsonb;

-- "New here? Register your interest" on the tablet. Kept in AMA OS only: nothing is sent to GHL and no text or email goes out.
-- Staff see them in AMA OS (Check-in tablets) and mark each one done when they have followed up. Never deleted.
create table if not exists ama_os.checkin_leads (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  school      text not null,
  device_id   uuid,
  child       text not null,
  parent      text not null default '',
  mobile      text not null default '',
  age         text not null default '',
  done_at     timestamptz,
  done_by     text
);
create index if not exists checkin_leads_open on ama_os.checkin_leads (school, at desc) where done_at is null;
revoke all on ama_os.checkin_leads from public;
