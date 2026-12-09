-- 9 Dec 2026 (Tate): the belt curriculum for the Member Hub, copied from the hub ("Belt curriculum" and "Move tutorials" tabs).
-- One row per programme and belt: the written content, the whole-belt video, and each move with its own clip
-- (a YouTube link with start and end times, so it plays just that move). Families see a belt only when it is published.
create table if not exists ama_os.mh_curriculum (
  programme   text not null,
  belt        text not null,
  ord         int not null default 0,
  content     text not null default '',
  video       text not null default '',
  published   boolean not null default false,
  towards     text not null default '',
  min_classes int not null default 0,
  moves       jsonb not null default '[]'::jsonb,   -- [{key, sec, text, subs[], cls, video}]
  source      text not null default 'hub',
  updated_by  text,
  updated_at  timestamptz not null default now(),
  primary key (programme, belt)
);
revoke all on ama_os.mh_curriculum from public;

-- Practice videos sent under one move (as in the hub's Member Hub): Claude gives a friendly check from frames the phone takes
-- out of the video; "achieved" signs the move off (as the hub did), and an instructor can change the verdict in AMA OS.
alter table ama_os.mh_practice
  add column if not exists programme     text not null default '',
  add column if not exists move_key      text not null default '',
  add column if not exists move          text not null default '',
  add column if not exists ai_verdict    text not null default '',   -- achieved | work | unclear | error | '' (no check)
  add column if not exists ai_feedback   text not null default '',
  add column if not exists coach_verdict text not null default '',   -- achieved | work | '' (not reviewed)
  add column if not exists signed        boolean not null default false;
create index if not exists mh_practice_move on ama_os.mh_practice (member_id, move_key) where move_key <> '';
