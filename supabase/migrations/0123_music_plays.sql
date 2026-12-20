-- 19 Dec 2026 (Tate: "give me a report on how much music they use each class"): each stretch of a song the Double class page plays
-- (AMA's own songs), with the class that was on at the time. Written by amaos-checkin (act musiclog), read by amaos-conn (musreport).
create table if not exists ama_os.music_plays (
  id          bigserial primary key,
  device_id   uuid,
  school      text not null,
  ymd         date not null,
  started_at  timestamptz not null,
  seconds     integer not null check (seconds between 1 and 3600),
  title       text not null default '',
  artist      text not null default '',
  playlist    text not null default '',
  class_name  text not null default '',
  class_start text not null default '',
  at          timestamptz not null default now()
);
create index if not exists music_plays_day on ama_os.music_plays (ymd, school);
revoke all on ama_os.music_plays from public;
