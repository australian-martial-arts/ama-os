-- 30 Dec 2026 (Tate: "runs out after 12 months, and a note goes into their account saying makeup credit from xx/xx/xxxx expired", and "go
-- through every student and figure out how many make up classes they have"): make-up classes last 12 months, counted from 29 Dec 2025.
insert into ama_os.settings (key, value, set_by) values ('makeup_months', '12', 'Tate Heggaton-Klenner'), ('makeup_from', '2025-12-29', 'AMA OS') on conflict (key) do nothing;
alter table ama_os.makeup_efc add column if not exists added_at timestamptz not null default now();
-- One EFC note per student for each week whose make-up classes ran out while they were on EFC.
create table if not exists ama_os.makeup_expired (
  member_id text not null,
  week date not null,                           -- the Monday of the week the class was missed
  n int not null,                               -- 0: EFC had already taken it for a booking, so there is nothing to say
  body text not null default '',
  idem uuid not null default gen_random_uuid(), -- the same key on a retry, so EFC doesn't add the note twice
  status text not null default 'queued',        -- queued | sent | failed | skip
  tries int not null default 0,
  error text not null default '',
  at timestamptz not null default now(),
  primary key (member_id, week)
);
revoke all on ama_os.makeup_expired from public;
grant select, insert, update on ama_os.makeup_expired to ama_os_app;
