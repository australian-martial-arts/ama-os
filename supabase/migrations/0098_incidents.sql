-- 16 Dec 2026 (Hakan, via Mark: "an AMA incident protocol and an incident form"). Any signed-in staff member logs an incident;
-- Mark, Hakan and Sarah get an AMA OS alert straight away. Nothing is sent to families from here.
-- Records are never deleted from AMA OS: a wrong one is marked "void" with the reason, and every change is kept in the log.
create table if not exists ama_os.incidents (
  id bigserial primary key,
  ref text unique,                          -- INC-2026-0001
  school text not null default '',
  class_name text not null default '',
  happened_at timestamptz not null,
  kind text not null default 'injury',      -- injury, illness, behaviour, child_safety, property, near_miss, complaint, other
  severity text not null default 'minor',   -- minor, moderate, serious
  person_name text not null default '',
  person_type text not null default 'student', -- student, parent, staff, visitor
  person_age text not null default '',
  what text not null default '',            -- what happened, in order
  injury text not null default '',          -- what the injury looked like
  body_part text not null default '',
  first_aid text not null default '',       -- what first aid was given
  first_aid_by text not null default '',
  ambulance boolean not null default false,
  hospital boolean not null default false,
  witnesses text not null default '',
  parent_told boolean not null default false,
  parent_told_how text not null default '',  -- in person, phone
  parent_told_at timestamptz,
  parent_told_by text not null default '',
  parent_said text not null default '',
  child_safety boolean not null default false,
  notifiable boolean not null default false, -- SafeWork NSW notifiable (serious injury or dangerous incident)
  safework_ref text not null default '',
  actions text not null default '',          -- what we'll do so it doesn't happen again
  reported_by text not null default '',
  reported_email text not null default '',
  status text not null default 'open',       -- open, reviewed, closed, void
  reviewed_by text not null default '',
  reviewed_at timestamptz,
  review_notes text not null default '',
  void_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists incidents_at on ama_os.incidents (happened_at desc);
create index if not exists incidents_status on ama_os.incidents (status, happened_at desc);

create table if not exists ama_os.incident_files (
  id uuid primary key default gen_random_uuid(),
  incident_id bigint not null references ama_os.incidents(id),
  name text not null default 'photo',
  mime text not null default 'image/jpeg',
  size int not null default 0,
  data bytea not null,
  by_name text not null default '',
  at timestamptz not null default now()
);
create index if not exists incident_files_inc on ama_os.incident_files (incident_id);

create table if not exists ama_os.incident_log (
  id bigserial primary key,
  incident_id bigint not null references ama_os.incidents(id),
  at timestamptz not null default now(),
  by_name text not null default '',
  what text not null default ''
);
create index if not exists incident_log_inc on ama_os.incident_log (incident_id, at);
