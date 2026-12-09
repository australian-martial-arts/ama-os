-- 9 Dec 2026 (Tate): AMA OS Control, remade from the Toolkit's Control page (its own tables; the Toolkit's tk_screens and tk_cmds
-- are not touched). Every AMA OS screen reports which screen it is on (amaos-dash act "beat"); Mark and Tate (permission "diag")
-- see them live and can send a command: open a screen, reload, update, message (with read receipt), lock, follow, keep awake,
-- flash, snapshot, clear saved copies, sign out. Commands only work on AMA OS's own screens. Mark can't send to Tate's screens.
create table if not exists ama_os.screens (
  device_id  text primary key,
  email      text not null,
  name       text not null default '',
  label      text not null default '',     -- iPhone, iPad, Mac, Windows...
  view       text not null default '',     -- the AMA OS screen key
  title      text not null default '',
  hidden     boolean not null default false,
  flags      jsonb not null default '{}'::jsonb, -- {lock, follow, awake}
  ver        text not null default '',     -- the page version it loaded (ETag), to spot old copies
  errs       jsonb not null default '[]'::jsonb, -- the last few script errors on that screen
  since      timestamptz not null default now(), -- when it opened this screen
  at         timestamptz not null default now()
);
create index if not exists screens_at on ama_os.screens (at desc);
create table if not exists ama_os.screen_cmds (
  id         bigserial primary key,
  device_id  text not null,
  cmd        jsonb not null,
  by_name    text not null default '',
  created_at timestamptz not null default now(),
  shown_at   timestamptz,
  read_at    timestamptz,
  result     text                           -- a snapshot (JPEG data URL) for "snap"
);
create index if not exists screen_cmds_pending on ama_os.screen_cmds (device_id) where shown_at is null;
create index if not exists screen_cmds_dev on ama_os.screen_cmds (device_id, id desc);
revoke all on ama_os.screens, ama_os.screen_cmds from public;
