-- 29 Dec 2026 (Tate): files on a staff member's file in Staff management (_shared/staffm.ts). The files themselves are in the private
-- storage bucket amaos-staff; a removed file is archived here (archived_at), never deleted.
create table if not exists ama_os.staff_files (
  id bigserial primary key,
  sid integer not null,              -- Deputy employee id
  rid text not null default '',      -- the Staff records Id it belongs to ('' = the person's file as a whole)
  name text not null,
  mime text not null default '',
  size integer not null default 0,
  path text not null,
  by text not null default '',
  at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by text not null default ''
);
create index if not exists staff_files_sid on ama_os.staff_files (sid) where archived_at is null;
revoke all on ama_os.staff_files from public;
grant select, insert, update on ama_os.staff_files to ama_os_app;
grant usage, select on sequence ama_os.staff_files_id_seq to ama_os_app;
