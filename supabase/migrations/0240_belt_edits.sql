-- 2 Jan 2027 (Tate: "what about for other programs"): belts changed by hand from the family page, set in EFC (_shared/beltedit.ts). Kept so an
-- older grading pass doesn't win over the correction on any screen, and as the record of who changed what.
create table if not exists ama_os.belt_edits (
  id bigserial primary key,
  at timestamptz not null default now(),
  mid text not null,                   -- EFC member id
  name text not null default '',
  school text not null default '',
  programme text not null,             -- EFC's programme name
  from_belt text not null default '',
  belt text not null,
  promoted_on date not null,
  by_name text not null default ''
);
create index if not exists belt_edits_mid on ama_os.belt_edits (mid, at desc);
revoke all on ama_os.belt_edits from public;
grant select, insert on ama_os.belt_edits to ama_os_app;
grant usage on sequence ama_os.belt_edits_id_seq to ama_os_app;
