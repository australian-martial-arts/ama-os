-- 10 Dec 2026 (Mark): the one-on-one review form in Staff reviews. Each saved review is kept here in full and also written to the
-- person's staff profile in the hub ("Staff records" tab) through the outbox, so it shows on their profile within minutes.
create table if not exists ama_os.staff_one_on_ones (
  id          text primary key,            -- 'SR...' = the hub Staff records Id
  staff_email text not null,
  staff_name  text not null,
  deputy_id   int,
  kind        text not null,               -- Monthly one-on-one, Quarterly check-in, Annual review, Career conversation, Other chat
  held_on     date not null,
  form        jsonb not null,              -- the answers, ratings and actions
  private     text not null default '',    -- manager-only notes (a separate private record on the profile)
  pack        jsonb,                       -- key numbers from the review pack at the time
  by_name     text not null,
  created_at  timestamptz not null default now()
);
create index if not exists staff_one_on_ones_staff on ama_os.staff_one_on_ones (staff_email, held_on desc);
