-- 21 Dec 2026 (Tate): GHL conversations whose last message is a finished call are marked read in GHL, every 2 minutes
-- (_shared/ghlcallread.ts). The first run also clears every unread call already there.
do $$ begin
  if has_schema_privilege('cron', 'usage') then
    perform cron.schedule('amaosghlcallread', '*/2 * * * *', $c$select ama_os.refresh_call('ghlcallread')$c$);
  end if;
exception when others then raise notice 'ghl calls read timer not scheduled: %', sqlerrm;
end $$;
