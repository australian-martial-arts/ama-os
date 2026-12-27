-- 27 Dec 2026 (Tate: "do the 13 hub timers"): the hub timers that had no AMA OS version (docs/hub-change-2026-12-27.md). Every one starts with
-- the hub and does nothing in AMA OS until Mark or Tate switch it in Automations. Only efc_use reads EFC before that, to build its lists.
insert into ama_os.automations (key, name, what, hub_trigger) values
  ('promo_staff', 'Promotion messages to staff', 'Tomorrow''s promotion families to the front desk at 5pm; at 7pm hand-outs not ticked, not ticked in, finished but not joined, not booked, new joins, and Mark after 2 days', 'payClockTick'),
  ('pay_report', 'Weekly pay report', 'Mondays from 9am: last week''s pay report to accounts, copy to Mark, a text to Busra; checked again hourly until nothing needs fixing', 'sendDueTick'),
  ('updates_summary', 'Staff updates summary', '8:30pm to Mark, Hakan and Sarah: what each has not seen on Staff updates today', 'mydayWarm'),
  ('closed_reply', 'Reply on closed days', 'One reply a day to a text that comes in on a Christmas closed day (families)', 'payClockTick'),
  ('mail_in', 'Emails to info@ into GHL', 'Each email a person sends to info@ goes into their GHL conversation', 'mailInTick'),
  ('efc_billing', 'New members EFC billing', 'Checks each new member''s billing in EFC, moves them to Enrolled once the first payment is taken, tells Bianca and Busra about a problem after 24 hours', 'sendDueTick'),
  ('ldg_asks', 'Little Dragons: ask their instructor', 'The text to an instructor asking if a child is ready to grade, and reading the answer', 'mydayWarm'),
  ('efc_use', 'EFC memberships: usage, moves, revenue', 'Upgrades and downgrades, Revenue movement and Enrolled vs attending, worked out from EFC (read only)', 'cxCareHourly'),
  ('shop_checks', 'Shop sales and website stock', 'Finishes card sales on the Sell screen (stock, GHL note) and brings items and prices from the website hourly', 'mydayWarm'),
  ('toolkit_photos', 'Grading photos to Member Hub', 'Copies grading photos from the Toolkit to the student''s Member Hub page', 'hubMgmtWarm')
on conflict (key) do nothing;

-- What each member pays for in EFC: the active subscriptions (for upgrades and downgrades) and all of them (for revenue movement)
alter table ama_os.efc_subs add column if not exists subs jsonb, add column if not exists hist jsonb;
-- Who is in each family, those who left since 1 Nov 2025 included
create table if not exists ama_os.efc_people (member_id text primary key, school text not null, student text not null default '', parent text not null default '', mobile text not null default '', m9 text not null default '', left_on date);
create index if not exists efc_people_m9 on ama_os.efc_people (m9);
revoke all on ama_os.efc_people from public;
alter table ama_os.efc_people enable row level security;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') and has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaospromo', '*/10 * * * *', $c$select ama_os.refresh_call('promostaff')$c$);
    perform cron.schedule('amaospay', '6-59/10 * * * *', $c$select ama_os.refresh_call('payreport')$c$);
    perform cron.schedule('amaosupd', '2-59/10 * * * *', $c$select ama_os.refresh_call('updsummary')$c$);
    perform cron.schedule('amaosclosed', '3-59/5 * * * *', $c$select ama_os.refresh_call('closedreply')$c$);
    perform cron.schedule('amaosmailin', '1-59/5 * * * *', $c$select ama_os.refresh_call('mailin')$c$);
    perform cron.schedule('amaosefcbill', '8-59/15 * * * *', $c$select ama_os.refresh_call('efcbill')$c$);
    perform cron.schedule('amaosldgask', '7-59/10 * * * *', $c$select ama_os.refresh_call('ldgask')$c$);
    perform cron.schedule('amaosefcuse', '5-59/10 * * * *', $c$select ama_os.refresh_call('efcuse')$c$);
    perform cron.schedule('amaosshop', '4-59/10 * * * *', $c$select ama_os.refresh_call('shoptick')$c$);
    perform cron.schedule('amaostkph', '12,42 * * * *', $c$select ama_os.refresh_call('tkphotos')$c$);
  end if;
exception when others then raise notice 'hub timers not scheduled: %', sqlerrm;
end $$;
