-- 15 Dec 2026 (Mark, 27 Nov request): Member Hub news cards. Staff post a card to families in the Member Hub (e.g. "Buddy week coming:
-- book your friend in"), for the schools and programmes they choose, between two dates, with a button: bring a friend (the friend's
-- details come to the office as a Member Hub request, marked as a referral) or open a link. Draft cards show only in staff preview and
-- to test families. Never deleted (archived).
create table if not exists ama_os.mh_news (
  id bigserial primary key,
  title text not null,
  body text not null default '',
  img text not null default '',
  button text not null default 'none',      -- 'friend' | 'link' | 'none'
  label text not null default '',
  link text not null default '',
  schools text[] not null default '{}',     -- empty = every school
  programmes text[] not null default '{}',  -- empty = everyone; else matched against the child's programmes (contains, any case)
  starts date, ends date,
  live boolean not null default false,
  created_by text not null default '', created_at timestamptz not null default now(),
  updated_by text not null default '', updated_at timestamptz not null default now(),
  archived_at timestamptz);
revoke all on ama_os.mh_news from public;
