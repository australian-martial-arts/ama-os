-- 2 Jan 2027 (Tate: "Look is good, build it"): the staff emails in the new layout (_shared/staffmailrun.ts). AMA OS's own messages, so its
-- automation is AMA OS's, but each email has its own switch (settings staffmail_<kind>) and there are none yet: nothing is sent until one is
-- switched on in Messages, at the same moment as the matching email step in GHL is switched off.
insert into ama_os.automations (key, name, what, owner, moved_at, moved_by) values
  ('staff_emails', 'Staff emails: recommendations, joining forms, enrolments, enquiries, trials', 'Email', 'amaos', now(), 'Tate 2 Jan')
on conflict (key) do nothing;
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosstaffmail', '1-59/2 * * * *', $c$select ama_os.refresh_call('staffmail')$c$);
  end if;
exception when others then raise notice 'staff emails timer not scheduled: %', sqlerrm;
end $$;
