-- 9 Dec 2026 (Tate): Member Hub requests from families (as the hub's Member Hub preview): report an absence, a make-up class,
-- update details, add a guardian, private lesson / birthday party / Parents' Night Out / camp enquiries, a reward claim,
-- account deletion. Kept in AMA OS for the office to action (Testing > Member Hub admin). Nothing is texted or emailed.
create table if not exists ama_os.mh_requests (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  fam_key    text not null,
  family     text not null default '',
  member_id  text,
  student    text not null default '',
  school     text not null default '',
  what       text not null,                      -- absence | makeup | details | guardian | pv | party | pno | camp | claim | deletion
  data       jsonb not null default '{}'::jsonb,
  status     text not null default 'new' check (status in ('new', 'done')),
  done_by    text,
  done_at    timestamptz
);
create index if not exists mh_requests_status on ama_os.mh_requests (status, at desc);
create index if not exists mh_requests_fam on ama_os.mh_requests (fam_key, at desc);
revoke all on ama_os.mh_requests from public;
