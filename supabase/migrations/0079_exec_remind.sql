-- 12 Dec 2026 (Mark: "yes"): the Monday 9am executive meeting reminder sent by AMA OS (only to those whose update isn't in yet, linking to
-- the meeting page in AMA OS) instead of the hub's execTick_. Switched from Automations.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('exec_remind', 'Monday executive meeting reminder (9am)', 'Staff alert, text if no alerts', 'execTick_')
on conflict (key) do nothing;
