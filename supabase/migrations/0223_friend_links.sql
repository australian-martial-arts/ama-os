-- 30 Dec 2026 (Tate): bring-a-friend links (_shared/friendlink.ts). One per booking: the friend's page opens on the same school, class and
-- time, so they only add their details. The page is only ever given the first name of whoever sent it, never a child's name or any contact details.
create table if not exists ama_os.friend_links (
  code text primary key,
  at timestamptz not null default now(),
  kind text not null default 'trial',     -- trial | pass
  event_id text unique,                   -- the GHL booking it came from (none for a preview)
  src text not null default '',           -- the class pass it came from
  web boolean not null default false,     -- booked on the website (its confirmation is sent however far ahead the class is)
  cid text not null default '',
  first text not null default '',
  name text not null default '',          -- full name, for "Referred by" on the friend's booking; staff only
  calendar_id text not null,
  slot timestamptz not null,
  slot2 timestamptz,
  friends int not null default 0          -- friends booked with it
);
create index if not exists friend_links_src on ama_os.friend_links (src) where src <> '';
