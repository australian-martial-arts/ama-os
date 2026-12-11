-- 11 Dec 2026 (Mark: rebuild the joining form in AMA OS). The family's joining form now lives at ama-os.train-ama.com/join/.
-- join_drafts: what a family has typed so far (saved as they type, so a half-finished form can be picked up on any device and
-- staff can see who started and stopped). joins: each submitted form (what was saved to GHL, the signature and the signed PDF).
create table if not exists ama_os.join_drafts (
  cid   text primary key,
  data  jsonb not null default '{}',
  step  int not null default 0,
  at    timestamptz not null default now()
);
create table if not exists ama_os.joins (
  id        bigserial primary key,
  cid       text not null,
  data      jsonb not null,
  sig_path  text not null default '',
  pdf_path  text not null default '',
  result    text not null default '',
  ip        text not null default '',
  ua        text not null default '',
  at        timestamptz not null default now()
);
create index if not exists joins_cid on ama_os.joins (cid, at desc);
revoke all on ama_os.join_drafts, ama_os.joins from public;
