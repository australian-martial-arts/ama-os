-- 30 Dec 2026 (Tate: "this is marrickville starts look at holds and cancels"): holds and cancels from a school's own weekly sheet, for the time
-- before the hub kept holds, so those weeks don't count as missed classes (_shared/makeup.ts). Loaded by hand; no reasons are kept, and no names
-- are in this file. A row with no member_id wasn't matched to a student and does nothing.
create table if not exists ama_os.makeup_sheet (
  id bigserial primary key,
  kind text not null check (kind in ('hold', 'stop')),
  school text not null,
  name text not null,
  starts date not null,          -- hold: first day; stop: the Monday of the week it was written down
  ends date,                     -- hold: the day they were due back
  member_id text,
  added_at timestamptz not null default now(),
  unique (kind, school, name, starts)
);
create index if not exists makeup_sheet_member on ama_os.makeup_sheet (member_id);
revoke all on ama_os.makeup_sheet from public;
grant select on ama_os.makeup_sheet to ama_os_app;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'postgres') then
    grant select, insert, update, delete on ama_os.makeup_sheet to postgres;
    grant usage, select on sequence ama_os.makeup_sheet_id_seq to postgres;
  end if;
end $$;
