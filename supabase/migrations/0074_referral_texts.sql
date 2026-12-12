-- 12 Dec 2026: the referral texts (to the member who referred, after a voicemail and when the reward is booked) as their own automation,
-- so AMA OS can take the Referrals actions and their texts over from the hub at one moment. Starts with the hub.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('referral_texts', 'Referrals: thank-you texts to the member who referred, and the instructor''s reward notice', 'SMS + staff alert', 'refAction_ / refMemberText_')
on conflict (key) do nothing;
