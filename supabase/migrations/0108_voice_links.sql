-- 17 Dec 2026 (Tate): the AI receptionist texts a caller the booking link for a holiday camp or Parents' Night Out, when they ask for it on the call.
-- The hub never sent this. It starts off ('hub' = AMA OS may not send) and is switched on from Testing > AI receptionist once Mark has OK'd the text.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('voice_links', 'AI receptionist: booking link texts', 'One text with the booking page for a holiday camp or Parents'' Night Out, only when the caller asks for it on the phone', null)
on conflict (key) do nothing;
