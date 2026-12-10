-- 10 Dec 2026 (Mark: "far too slow to log in, open family took 4-5 seconds"): every AMA OS request slower than 0.8 seconds is noted
-- (what it was, how long, who), so the slow ones can be found and fixed. Kept for 3 days. No family data is stored.
create table if not exists ama_os.slow_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  tag text not null,
  ms int not null,
  who text not null default ''
);
create index if not exists slow_log_at on ama_os.slow_log (at desc);
