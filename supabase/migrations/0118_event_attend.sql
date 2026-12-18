-- 18 Dec 2026 (Tate): holiday camp and Parents' Night Out check-in on the check-in tablet and in AMA OS.
-- One row per child per event: when they arrived, who signed them in, when they went home and who picked them up.
create table if not exists ama_os.event_attend (
  id          bigserial primary key,
  ymd         date not null,
  school      text,
  ev_key      text not null,          -- camp:<yyyy-mm-dd> or pno:<event id>
  ev_title    text,
  person_key  text not null,          -- cb:<camp booking id> or pn:<pno booking id>
  name        text,
  in_at       timestamptz,
  in_by       text,
  in_device   text,
  out_at      timestamptz,
  out_by      text,
  picked_by   text,
  unique (ev_key, person_key)
);
create index if not exists event_attend_ymd on ama_os.event_attend (ymd);
