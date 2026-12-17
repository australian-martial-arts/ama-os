-- 17 Dec 2026 (Tate: "make the calling now card faster"): when AMA OS first saw each call, to measure how long the card takes to appear.
alter table ama_os.calls add column if not exists seen_at timestamptz default now();
