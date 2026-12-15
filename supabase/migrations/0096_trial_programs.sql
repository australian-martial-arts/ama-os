-- 15 Dec 2026 (Tate): trial programs bought through a promotion (2-class offer, School readiness, 1-month trial, other):
-- how many classes each student is owed, so Book a trial can show trials done, booked and left ("credit").
create table if not exists ama_os.trial_programs (
  id bigserial primary key,
  cid text not null,            -- GHL contact
  student text not null,
  program text not null,
  size int not null check (size between 1 and 20),
  booked_by text,
  created_at timestamptz not null default now(),
  closed_at timestamptz         -- set when staff close a program early (credits no longer offered)
);
create index if not exists trial_programs_cid on ama_os.trial_programs (cid);
