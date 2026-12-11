-- 12 Dec 2026 (Mark): "Start meeting" on the Monday executive meeting page. One row per meeting (its Monday): the transcript from
-- Summary AI (pasted or its PDF), what the AI made of it (notes by section, decisions, actions, a follow-up email draft), section
-- timings, and the audio file if added (kept 30 days in the private bucket amaos-exec-audio, then deleted by the refresh tick).
create table if not exists ama_os.exec_meetings (
  meeting      date primary key,
  started_at   timestamptz,
  started_by   text not null default '',
  timing       jsonb not null default '[]',
  transcript   text not null default '',
  source       text not null default '',          -- 'paste', 'pdf', 'text file'
  ai           jsonb,
  ai_at        timestamptz,
  audio_path   text not null default '',
  audio_until  timestamptz,
  updated_by   text not null default '',
  updated_at   timestamptz not null default now()
);
create index if not exists exec_meetings_fts on ama_os.exec_meetings using gin (to_tsvector('english', transcript));
