-- 30 Dec 2026 (Tate: "also look at what they have in their enrollments"): each student's programmes in EFC and the classes a week on each one
-- (_shared/makeup.ts). Read daily. Used for the make-up count when a package's name can't be read, and shown next to the package in the list.
create table if not exists ama_os.makeup_enrol (
  member_id text primary key,
  progs jsonb,                      -- [{name, n}]; n null: EFC has no weekly number for it. Null: not read yet
  tried_at timestamptz not null default now()
);
revoke all on ama_os.makeup_enrol from public;
grant select, insert, update on ama_os.makeup_enrol to ama_os_app;
