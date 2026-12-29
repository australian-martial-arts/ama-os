-- 29 Dec 2026 (Tate: "why cant i mark as done"): Done for the EFC and GHL messages in Email. They live in EFC and GHL, so AMA OS only remembers
-- which are sorted. k: the conversation ("c|school|id"), or for EFC the same person and subject ("k|school|..."), as EFC starts a new
-- conversation for each reply. upto: sorted up to this time; anything newer brings it back to the list.
create table if not exists ama_os.email_ext_done (
  k text primary key,
  upto timestamptz not null,
  by_name text not null default '',
  at timestamptz not null default now()
);
revoke all on ama_os.email_ext_done from public;
