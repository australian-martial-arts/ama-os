-- 15 Dec 2026 (Tate: "it takes forever to get an insta notification into ama os ... 5 min after GHL's"). A quick texts check every
-- 20 seconds: GHL's newest conversations and the ones that changed (texts, Messenger, Instagram). The 2-minute 'amaostexts' job
-- keeps doing the history and the background pass for older Facebook and Instagram messages.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaostextsq', '20 seconds', $c$select ama_os.refresh_call('textsq')$c$);
  end if;
exception when others then raise notice 'quick texts timer not scheduled: %', sqlerrm;
end $$;
