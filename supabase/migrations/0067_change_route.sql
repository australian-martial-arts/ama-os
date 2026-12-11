-- 11 Dec 2026: membership changes in AMA OS. A new staff alert when a family signs a change ("update EFC"): nobody until Mark ticks names.
insert into ama_os.alert_routes (kind, flow, label, people, logger, ord) values
  ('mc_signed', 'changes', 'A family signed a membership change: update EFC', '{}', false, 21)
on conflict (kind) do nothing;
