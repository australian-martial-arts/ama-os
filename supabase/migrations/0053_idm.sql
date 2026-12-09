-- 9 Dec 2026 (Tate): IDM (AMA's helper / Leadership Development Program) in the Member Hub. Staff add a student in AMA OS
-- (Member Hub admin); the student's family then sees the IDM page: getting started (read and sign), the Bronze, Silver, Gold and
-- Platinum checklists (an instructor signs each item off; the next level opens when an instructor passes the one before) and a
-- weekly log of times and reflections that instructors can reply to. Nothing is texted or emailed.
create table if not exists ama_os.mh_idm (
  member_id   text primary key,
  student     text not null default '',
  school      text not null default '',
  status      text not null default 'active',          -- active | paused
  steps       jsonb not null default '{}'::jsonb,      -- getting started: { welcome: {at, student, parent, answers, agree, days}, rules: {...}, safety: {...}, course: {at} }
  ticks       jsonb not null default '{}'::jsonb,      -- instructor sign-offs: { itemKey: { by, at } }
  self        jsonb not null default '{}'::jsonb,      -- the student's "I've done this": { itemKey: at }
  passed      jsonb not null default '{}'::jsonb,      -- levels passed: { bronze: { by, at, note } }
  added_by    text,
  added_at    timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
revoke all on ama_os.mh_idm from public;

create table if not exists ama_os.mh_idm_log (
  id          bigserial primary key,
  member_id   text not null,
  d           date not null,
  start_t     text not null default '',
  end_t       text not null default '',
  class       text not null default '',
  reflection  text not null default '',
  reply       text not null default '',
  reply_by    text,
  reply_at    timestamptz,
  at          timestamptz not null default now()
);
create index if not exists mh_idm_log_member on ama_os.mh_idm_log (member_id, d desc);
revoke all on ama_os.mh_idm_log from public;
