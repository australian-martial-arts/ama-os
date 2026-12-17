-- 17 Dec 2026 (Tate: "go thru the open texts ... check what has already been sorted and close them"): a one-off tidy of open
-- conversations last active before 17 Dec 2026 11:30 UTC. Each one looked at gets a row here (closed or kept, the rule or the AI's reason),
-- so any closed by the tidy can be found and reopened. Closed ones are marked done by "AMA OS tidy"; a new text from the family reopens them as usual.
create table if not exists ama_os.sms_tidy (
  conv_id text primary key,
  at timestamptz not null default now(),
  closed boolean not null,
  rule text not null,
  why text not null default '',
  last_at timestamptz
);
