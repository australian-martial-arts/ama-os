-- 2 Jan 2027 (Tate: "Build the links"): a payment link that doesn't expire. EFC's sign-up links last 7 days; the family now gets
-- https://ama-os.train-ama.com/pay/?c=<contact>, which opens the current EFC link or makes a fresh one on the same terms (_shared/efcpay.ts).
-- Kept with the family's place in the enrolment queue. Switch: ama_os.settings join_pay_link (off | test | on), starts on test.
alter table ama_os.join_enrol add column if not exists url text;              -- the EFC link now in use
alter table ama_os.join_enrol add column if not exists expires timestamptz;   -- when EFC ends it
alter table ama_os.join_enrol add column if not exists terms jsonb;           -- the agreed terms, as sent to EFC
alter table ama_os.join_enrol add column if not exists renewing timestamptz;  -- one new link at a time
alter table ama_os.join_enrol add column if not exists checked_at timestamptz; -- when the timer last asked EFC
create index if not exists join_enrol_cid on ama_os.join_enrol (cid, id desc);
insert into ama_os.settings (key, value, set_by, set_at) values ('join_pay_link', 'test', 'AMA OS (migration 0231)', now()) on conflict (key) do nothing;
