-- 16 Dec 2026: the AI receptionist (amaos-voice). Every call it makes is logged here; booking stays in test mode until
-- ama_os.settings 'voice_booking' is 'on' (after Mark's OK on the agent's script).
create table if not exists ama_os.voice_calls (
  id bigserial primary key,
  at timestamptz not null default now(),
  act text not null,
  input jsonb,
  result jsonb,
  booked boolean not null default false
);
create index if not exists voice_calls_at on ama_os.voice_calls (at desc);
insert into ama_os.settings (key, value, set_by) values ('voice_booking', 'off', 'system') on conflict (key) do nothing;
