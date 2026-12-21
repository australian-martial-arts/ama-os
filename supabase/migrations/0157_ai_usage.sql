-- 22 Dec 2026 (Tate: "add cost tracking for Kate"): what each Claude request used (tokens), so AMA OS can show what the AI costs.
-- Written by _shared/claude.ts (every Messages request); read by _shared/katecost.ts. No message content is kept.
create table if not exists ama_os.ai_usage (
  id bigserial primary key,
  at timestamptz not null default now(),
  model text not null default '',
  purpose text not null default '',
  ref text not null default '',
  in_tok integer not null default 0,
  out_tok integer not null default 0,
  cache_read integer not null default 0,
  cache_write integer not null default 0
);
create index if not exists ai_usage_at on ama_os.ai_usage (at desc);
create index if not exists ai_usage_purpose on ama_os.ai_usage (purpose, at desc);
grant select, insert on ama_os.ai_usage to ama_os_app;
grant usage, select on sequence ama_os.ai_usage_id_seq to ama_os_app;
