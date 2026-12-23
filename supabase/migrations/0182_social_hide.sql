-- 23 Dec 2026 (Tate: "delete these"): finished posts can be taken off the Social posts calendar. They are archived here, never deleted.
alter table ama_os.social_posts add column if not exists hidden_at timestamptz;
alter table ama_os.social_posts add column if not exists hidden_by text;
