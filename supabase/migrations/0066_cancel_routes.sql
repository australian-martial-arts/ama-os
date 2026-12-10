-- 11 Dec 2026 (Mark): cancellation staff alerts, to only the people chosen (Settings > Automations). Defaults are who the hub texts today.
alter table ama_os.alert_routes add column if not exists school_day boolean not null default false; -- also the staff on that school's day list (hub TRIALCHECK_TO)
insert into ama_os.alert_routes (kind, flow, label, people, logger, school_day, ord) values
  ('cx_ask',       'cancels', 'A family wants to stop before their 30 days: approve the early stop', '{mark,sarah}', false, false, 11),
  ('cx_others',    'cancels', 'An early stop was decided: let the other approvers know', '{mark,sarah}', false, false, 12),
  ('cx_staff',     'cancels', 'An early stop was decided: tell the family', '{}', true, false, 13),
  ('cx_coord',     'cancels', 'A cancellation was signed: action it in EFC', '{sarah,busra}', false, false, 14),
  ('cx_complaint', 'cancels', 'A cancellation came with a complaint', '{sarah}', false, false, 15),
  ('cx_early',     'cancels', 'An early leaver (under 3 months): call them', '{mark,sarah}', false, false, 16),
  ('cx_lastday',   'cancels', 'A student''s last class is today: give them a send-off', '{}', false, true, 17),
  ('cx_lowrating', 'cancels', 'A leaving family rated their time 1 or 2 out of 5', '{sarah}', false, false, 18)
on conflict (kind) do nothing;
