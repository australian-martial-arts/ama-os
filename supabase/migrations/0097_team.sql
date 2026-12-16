-- 16 Dec 2026 (Hakan, via Mark: "a team communication system within the Hub as well as a project management system like Slack where
-- certain team members have responsibilities and we can all track progress"; Mark: "look at slack and build an exact system we can
-- use for things like this. end to end"). Team in AMA OS: channels, direct messages, threads, mentions, reactions, files, pins,
-- saved items, search, and projects with tasks (owner, due date, status, progress). Starts with the 45 year anniversary project.
-- People are staff (key "s:<email>") or guests who aren't staff (key "g:<id>"), who open Team from a private link Mark sends them.

create table if not exists ama_os.team_guests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null default '',
  phone text not null default '',
  note text not null default '',            -- who they are (e.g. "Venue, Marrickville Town Hall")
  token_hash text not null,                 -- sha-256 of the private link's key; the key itself is never kept
  created_by text not null default '',
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_seen_at timestamptz
);

create table if not exists ama_os.team_channels (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'channel' check (kind in ('channel', 'dm', 'project')),
  name text not null default '',
  topic text not null default '',
  about text not null default '',
  private boolean not null default false,   -- private: only members see it; public: any staff member can find and join
  dm_key text unique,                       -- for a direct message: the sorted member keys, so each group has one conversation
  due date,                                 -- project: the big day
  status text not null default 'active',    -- project: active, on hold, done
  colour text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  last_at timestamptz not null default now()
);

create table if not exists ama_os.team_members (
  channel_id uuid not null references ama_os.team_channels(id) on delete cascade,
  member text not null,                     -- s:<email> or g:<guest id>
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  read_at timestamptz not null default now(),
  muted boolean not null default false,
  starred boolean not null default false,
  primary key (channel_id, member)
);
create index if not exists team_members_member on ama_os.team_members (member);

create table if not exists ama_os.team_messages (
  id bigserial primary key,
  channel_id uuid not null references ama_os.team_channels(id) on delete cascade,
  parent_id bigint references ama_os.team_messages(id) on delete cascade,  -- a reply in a thread
  task_id bigint,                           -- a comment on a task
  author text not null,
  author_name text not null default '',
  body text not null default '',
  mentions text[] not null default '{}',    -- member keys, or "@channel"
  also_channel boolean not null default false, -- a thread reply also sent to the channel
  pinned_by text,
  pinned_at timestamptz,
  kind text not null default 'msg',         -- msg, event (joined, task done, ...)
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz                    -- kept, shown as "This message was deleted"
);
create index if not exists team_messages_chan on ama_os.team_messages (channel_id, created_at) where parent_id is null;
create index if not exists team_messages_thread on ama_os.team_messages (parent_id, created_at) where parent_id is not null;
create index if not exists team_messages_task on ama_os.team_messages (task_id, created_at) where task_id is not null;
create index if not exists team_messages_body on ama_os.team_messages using gin (to_tsvector('english', body));

create table if not exists ama_os.team_reactions (
  message_id bigint not null references ama_os.team_messages(id) on delete cascade,
  member text not null,
  emoji text not null,
  at timestamptz not null default now(),
  primary key (message_id, member, emoji)
);

create table if not exists ama_os.team_saved (
  member text not null,
  message_id bigint not null references ama_os.team_messages(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (member, message_id)
);

create table if not exists ama_os.team_files (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references ama_os.team_channels(id) on delete cascade,
  message_id bigint references ama_os.team_messages(id) on delete set null,
  task_id bigint,
  name text not null default 'file',
  mime text not null default 'application/octet-stream',
  size int not null default 0,
  data bytea not null,
  by_member text not null default '',
  at timestamptz not null default now()
);
create index if not exists team_files_chan on ama_os.team_files (channel_id, at desc);

create table if not exists ama_os.team_tasks (
  id bigserial primary key,
  channel_id uuid not null references ama_os.team_channels(id) on delete cascade,
  section text not null default '',          -- a group of tasks in the project (e.g. "Venue", "Invitations")
  title text not null,
  notes text not null default '',
  owner text not null default '',             -- member key
  status text not null default 'todo' check (status in ('todo', 'doing', 'blocked', 'done')),
  priority text not null default '' check (priority in ('', 'low', 'high', 'urgent')),
  due date,
  sort double precision not null default 0,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  done_by text not null default '',
  archived_at timestamptz
);
create index if not exists team_tasks_chan on ama_os.team_tasks (channel_id, sort);
create index if not exists team_tasks_owner on ama_os.team_tasks (owner, status);

create table if not exists ama_os.team_subtasks (
  id bigserial primary key,
  task_id bigint not null references ama_os.team_tasks(id) on delete cascade,
  title text not null,
  done boolean not null default false,
  sort double precision not null default 0
);
