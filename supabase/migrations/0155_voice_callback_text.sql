-- 21 Dec 2026 (Tate): when Kate promises a callback, the caller gets one text saying the message got through. Starts off ('hub' = AMA OS may not send);
-- switched on from Testing > AI receptionist once Mark has OK'd the exact text.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('voice_cb_text', 'AI receptionist: callback text', 'One text to a caller when Kate says a team member will call them back, at most once a day per number', null)
on conflict (key) do nothing;
