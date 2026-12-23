-- 23 Dec 2026 (Mark: "let's get it done"): the after-trial thank-you and Close the sale day 7 email / day 14 text (hub stage3Tick_)
-- as their own automation, owned by the hub until Mark switches it to AMA OS in Automations.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('close_sale_texts', 'Close the sale: thank-you after the trial, day 7 email, day 14 text', 'SMS + email', 'stage3Tick_ (s3Thanks_, s3Chase_)')
on conflict (key) do nothing;
