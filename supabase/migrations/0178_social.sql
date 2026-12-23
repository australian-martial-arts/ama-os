-- 23 Dec 2026 (Laurie's brief, via Tate): Social posts. One post and one thumbnail in AMA OS, sent to each of AMA's channels through GHL.
-- AMA OS keeps the schedule itself and only hands a post to GHL when it is due, so nothing can go out before it is approved and a post
-- can be changed or cancelled until then. Posts are never deleted (cancelled instead).
create table if not exists ama_os.social_posts (
  id bigserial primary key,
  rev int not null default 1,                  -- goes up with every change, so nobody approves or overwrites a version they haven't seen
  kind text not null check (kind in ('reel', 'video', 'photo', 'story')),
  -- draft, waiting (for approval), back (sent back with a note), scheduled, sending, done, problem (a channel failed), cancelled,
  -- missed (its time passed before it was approved, or AMA OS couldn't post in time), test (due while posting was switched off)
  status text not null default 'draft' check (status in ('draft', 'waiting', 'back', 'scheduled', 'sending', 'done', 'problem', 'cancelled', 'missed', 'test')),
  needs_ok boolean not null default false,     -- submitted by Stories level: only Laurie or Mark can let it go out
  accounts jsonb not null default '[]',        -- [{id, platform, name}]
  caption text not null default '',
  tags text not null default '',
  per jsonb not null default '{}',             -- per account id: {caption, tags} where it differs
  mentions jsonb not null default '{}',        -- {instagram: "a, b", tiktok: "c"}
  media jsonb not null default '{}',
  thumb jsonb not null default '{}',
  publish_at timestamptz,                      -- null = as soon as it is approved
  by_name text not null default '', by_email text not null default '', by_first text not null default '',
  decided_by text not null default '', decided_at timestamptz, note text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists social_posts_due on ama_os.social_posts (publish_at) where status in ('scheduled', 'waiting');
create index if not exists social_posts_at on ama_os.social_posts (coalesce(publish_at, updated_at) desc);

create table if not exists ama_os.social_targets (
  post_id bigint not null references ama_os.social_posts(id),
  account_id text not null, platform text not null, name text not null default '',
  -- queued, sending, sent (GHL has it), live, failed, check (no clear answer: look at the channel before trying again)
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'live', 'failed', 'check')),
  ghl_id text not null default '', link text not null default '', error text not null default '', detail jsonb,
  sent_at timestamptz, updated_at timestamptz not null default now(),
  primary key (post_id, account_id)
);
create index if not exists social_targets_open on ama_os.social_targets (status, updated_at) where status in ('queued', 'sending', 'sent');

create table if not exists ama_os.social_partners (
  id bigserial primary key, name text not null, instagram text not null default '', tiktok text not null default '',
  active boolean not null default true, by_name text not null default '', updated_at timestamptz not null default now()
);
grant select, insert, update on ama_os.social_posts, ama_os.social_targets, ama_os.social_partners to ama_os_app;
grant usage, select on sequence ama_os.social_posts_id_seq, ama_os.social_partners_id_seq to ama_os_app;

-- Starts switched off ('hub' = AMA OS may not post). Mark or Tate turns it on from Social posts once a test post has been checked.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('social_posts', 'Social posts to AMA''s channels', 'Posts made and scheduled in AMA OS go out through GHL. The hub never posted these.', null)
on conflict (key) do nothing;

do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaossocial', '* * * * *', $c$select ama_os.refresh_call('social')$c$);
  end if;
exception when others then raise notice 'social timer not scheduled: %', sqlerrm;
end $$;
