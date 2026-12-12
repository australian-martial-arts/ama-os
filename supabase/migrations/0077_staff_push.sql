-- 12 Dec 2026 (Mark: "all staff texts should become push notifications through the OS"): every one-way text the hub sends to a staff
-- member goes as an AMA OS alert instead (same words), a text only if they have no device with alerts on. Switched on from Automations.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('staff_push', 'Staff texts as AMA OS alerts (every one-way text to staff)', 'Push, text if no alerts', 'sendSms_ (staff mobiles)')
on conflict (key) do nothing;
