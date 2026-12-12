-- 12 Dec 2026 (Mark): after-trial reminders go to whoever Matside has in that school's Admin area that day (plus cover); the fixed list only if no one is.
insert into ama_os.settings (key, value, set_by) values ('tc_to_roster', 'on', 'Mark (via Claude)')
on conflict (key) do update set value = 'on', set_by = excluded.set_by, set_at = now();
