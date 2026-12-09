-- 9 Dec 2026 (Tate): practice videos are marked by Claude first, then an instructor approves (Claude no longer signs a move off
-- on its own). Claude compares the child's frames with an example of the move done properly: frames from an instructor's clip
-- (uploaded in Member Hub admin) or from a child's video an instructor chose as the example. Only frames are kept, not the clip.
create table if not exists ama_os.mh_move_refs (
  programme  text not null,
  belt       text not null,
  move_key   text not null,
  move       text not null default '',
  frames     jsonb not null default '[]'::jsonb,   -- small JPEG data URLs, in order
  source     text not null default '',              -- 'upload' or 'practice:<id>'
  set_by     text,
  set_at     timestamptz not null default now(),
  primary key (programme, belt, move_key)
);
revoke all on ama_os.mh_move_refs from public;

alter table ama_os.mh_practice
  add column if not exists frames jsonb not null default '[]'::jsonb,  -- the frames Claude saw (for a re-check or to use as the example)
  add column if not exists ai_ref boolean not null default false;      -- Claude compared with an example of the move

