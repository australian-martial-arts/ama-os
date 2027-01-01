-- 2 Jan 2027 (Tate: "add a step" to the joining form for a photo of the student). The family's photo waits here until the student is in
-- EFC, then it becomes their profile photo (ama_os.profile_photos) and this copy is emptied (_shared/joinphoto.ts, every 10 minutes).
-- Switch: ama_os.settings join_photo (off | test | on), starts on test (only contacts whose name has "test").
create table if not exists ama_os.join_photos (
  id         bigserial primary key,
  cid        text not null,               -- GHL contact
  name       text not null default '',    -- the student, as typed on the form
  m9         text not null default '',    -- last 9 digits of the parent's mobile
  school     text not null default '',
  mime       text not null default 'image/jpeg',
  img        bytea,                       -- empty once it is on the profile
  at         timestamptz not null default now(),
  member_key text,                        -- efc:<EFC member id>, once placed
  placed_at  timestamptz
);
create index if not exists join_photos_wait on ama_os.join_photos (at) where placed_at is null;
alter table ama_os.join_photos enable row level security;
revoke all on ama_os.join_photos from public;
insert into ama_os.settings (key, value, set_by, set_at) values ('join_photo', 'test', 'AMA OS (migration 0239)', now()) on conflict (key) do nothing;
