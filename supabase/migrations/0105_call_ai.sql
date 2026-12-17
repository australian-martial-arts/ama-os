-- 17 Dec 2026 (Tate: "see the call recordings on AMA OS, AI the transcription, and if there is a problem alert selected people").
-- One row per answered call: GHL's transcript, Claude's short summary and whether something needs a manager's look. Alerts go only to
-- the people picked in settings key 'call_alert' ({"on": false, "people": []}), and stay off until Mark or Tate switch them on.
create table if not exists ama_os.call_ai (
  call_id text primary key,
  conv_id text,
  at timestamptz,
  status text not null default 'waiting',   -- waiting | done | no transcript | error
  tries int not null default 0,
  tried_at timestamptz,
  transcript jsonb,
  summary text,
  problem boolean,
  kind text,
  severity text,
  why text,
  alerted_to text[],
  alerted_at timestamptz,
  error text,
  updated_at timestamptz not null default now()
);
create index if not exists call_ai_problem on ama_os.call_ai (problem, at desc);
insert into ama_os.settings (key, value, set_by) values ('call_alert', '{"on": false, "people": []}', 'system') on conflict (key) do nothing;
